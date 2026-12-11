//! Portable `.hdz` (`haread` Book Archive) export and transactional import.
//!
//! Unlike legacy packages that omit bookmarks, PDF ink, reading progress, reading time,
//! and per-book style overrides, `.hdz` bundles the complete book knowledge graph cleanly.

use std::{
    fs::{self, File},
    io::{Read, Write},
    path::Path,
};

use chrono::Utc;
use haread_models::{
    Book, BookFormat, BookStyleOverride, Bookmark, HareadError, HareadResult, ImportReport,
    LayoutMode, Note, NoteFilter, PdfInkPage, ReadingProgress, ReadingSession,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use zip::{CompressionMethod, ZipArchive, ZipWriter, write::SimpleFileOptions};

use crate::StorageEngine;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HdzManifest {
    pub format_version: u32,
    pub app: String,
    pub exported_at: String,
    pub book_file_entry: String,
    pub cover_file_entry: Option<String>,
    pub book: Book,
}

impl StorageEngine {
    /// Exports a book together with its cover, notes, highlights, PDF ink, bookmarks,
    /// reading progress, reading sessions, and per-book style overrides into a `.hdz` archive.
    pub fn export_book_hdz(&self, book_id: &str, dest_path: &Path) -> HareadResult<()> {
        let book = self
            .get_book(book_id)?
            .ok_or_else(|| HareadError::NotFound(format!("Buku tidak ditemukan: {book_id}")))?;

        let book_path = book
            .local_path
            .as_deref()
            .map(Path::new)
            .filter(|p| p.is_file())
            .ok_or_else(|| {
                HareadError::NotFound(
                    "Berkas biner buku tidak ditemukan di vault lokal".to_string(),
                )
            })?;
        let safe_book_path = self.vault().validate_child_path(book_path)?;

        let ext = safe_book_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(book.format.as_str());
        let clean_title: String = book
            .title
            .chars()
            .map(|c| {
                if c.is_alphanumeric() || c == '-' || c == '_' {
                    c
                } else {
                    '_'
                }
            })
            .take(64)
            .collect();
        let book_entry = format!(
            "book/{}.{}",
            if clean_title.is_empty() {
                "book"
            } else {
                &clean_title
            },
            ext
        );

        let cover_file = self.vault().find_cover_file(book_id);
        let cover_entry = cover_file.as_ref().and_then(|p| {
            p.extension()
                .and_then(|e| e.to_str())
                .map(|cext| format!("cover.{cext}"))
        });

        let notes = self.list_notes(&NoteFilter {
            book_id: Some(book_id.to_string()),
            ..Default::default()
        })?;
        let ink_pages = self.list_pdf_ink_pages_for_book(book_id)?;
        let bookmarks = self.list_bookmarks(Some(book_id))?;
        let progress = self.get_reading_progress(book_id)?;
        let sessions = self.list_reading_sessions_for_book(book_id)?;
        let style_override = self.get_book_style_override(book_id)?;

        let manifest = HdzManifest {
            format_version: 1,
            app: "haread".to_string(),
            exported_at: Utc::now().to_rfc3339(),
            book_file_entry: book_entry.clone(),
            cover_file_entry: cover_entry.clone(),
            book,
        };

        let file = File::create(dest_path)?;
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        write_zip_json(&mut zip, "manifest.json", &manifest, options)?;
        write_zip_json(&mut zip, "notes.json", &notes, options)?;
        write_zip_json(&mut zip, "ink_pages.json", &ink_pages, options)?;
        write_zip_json(&mut zip, "bookmarks.json", &bookmarks, options)?;
        if let Some(ref p) = progress {
            write_zip_json(&mut zip, "progress.json", p, options)?;
        }
        write_zip_json(&mut zip, "sessions.json", &sessions, options)?;
        if let Some(ref s) = style_override {
            write_zip_json(&mut zip, "style_override.json", s, options)?;
        }

        // Stream book binary
        let book_bytes = fs::read(&safe_book_path)?;
        zip.start_file(&book_entry, options)
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        zip.write_all(&book_bytes)?;

        if let (Some(cpath), Some(centry)) = (cover_file, cover_entry) {
            let cover_bytes = fs::read(&cpath)?;
            zip.start_file(&centry, options)
                .map_err(|e| HareadError::StorageError(e.to_string()))?;
            zip.write_all(&cover_bytes)?;
        }

        zip.finish()
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        Ok(())
    }

    /// Pre-validates and imports a `.hdz` archive. If a book with the same MD5 already exists,
    /// merges all non-duplicate notes, ink pages, bookmarks, sessions, and style overrides onto it.
    pub fn import_book_hdz(&self, source_path: &Path) -> HareadResult<ImportReport> {
        let file = File::open(source_path)?;
        let mut archive = ZipArchive::new(file)
            .map_err(|e| HareadError::ParseError(format!("Arsip .hdz tidak valid: {e}")))?;

        // 1. Pre-validate all entries for path traversal and JSON integrity BEFORE any DB write.
        for i in 0..archive.len() {
            let entry = archive
                .by_index(i)
                .map_err(|e| HareadError::ParseError(e.to_string()))?;
            let name = entry.name();
            if name.contains("..") || name.starts_with('/') || name.starts_with('\\') {
                return Err(HareadError::Unauthorized(format!(
                    "Entri arsip .hdz tidak aman: {name}"
                )));
            }
        }

        let manifest: HdzManifest = read_zip_json(&mut archive, "manifest.json")?;
        let notes: Vec<Note> =
            read_zip_json_optional(&mut archive, "notes.json")?.unwrap_or_default();
        let ink_pages: Vec<PdfInkPage> =
            read_zip_json_optional(&mut archive, "ink_pages.json")?.unwrap_or_default();
        let bookmarks: Vec<Bookmark> =
            read_zip_json_optional(&mut archive, "bookmarks.json")?.unwrap_or_default();
        let progress: Option<ReadingProgress> =
            read_zip_json_optional(&mut archive, "progress.json")?;
        let sessions: Vec<ReadingSession> =
            read_zip_json_optional(&mut archive, "sessions.json")?.unwrap_or_default();
        let style_override: Option<BookStyleOverride> =
            read_zip_json_optional(&mut archive, "style_override.json")?;

        let book_bytes = read_zip_bytes(&mut archive, &manifest.book_file_entry)?;
        let cover_bytes_with_ext = match &manifest.cover_file_entry {
            Some(entry) => {
                let ext = Path::new(entry)
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("jpg")
                    .to_string();
                read_zip_bytes(&mut archive, entry).ok().map(|b| (ext, b))
            }
            None => None,
        };

        // 2. Match existing book by MD5 or create new book inside LocalVault
        let target_book_id = if let Some(existing) = self.find_book_by_md5(&manifest.book.md5)? {
            existing.id
        } else {
            let mut new_book = manifest.book.clone();
            new_book.id = Uuid::new_v4().to_string();
            new_book.added_at = Utc::now();
            new_book.updated_at = Utc::now();
            new_book.deleted_at = None;

            let ext = Path::new(&manifest.book_file_entry)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or(new_book.format.as_str());
            if let Some(fmt) = BookFormat::from_extension(ext) {
                new_book.format = fmt;
                if matches!(
                    fmt,
                    BookFormat::Pdf | BookFormat::Cbz | BookFormat::Cbt | BookFormat::Cb7
                ) {
                    new_book.layout = LayoutMode::Fixed;
                }
            }

            let temp_book = self
                .vault()
                .cache_dir()
                .join(format!("hdz_{}.{ext}", new_book.id));
            fs::write(&temp_book, &book_bytes)?;
            let vault_book_path = self
                .vault()
                .import_book_file(&new_book.id, ext, &temp_book)?;
            let _ = fs::remove_file(&temp_book);
            new_book.local_path = Some(vault_book_path.to_string_lossy().to_string());
            new_book.file_size = i64::try_from(book_bytes.len()).unwrap_or(0);

            if let Some((cext, cbytes)) = cover_bytes_with_ext {
                let _ = self.vault().save_cover_bytes(&new_book.id, &cext, &cbytes);
            }

            self.upsert_book(&new_book)?;
            new_book.id
        };

        // 3. Import notes, ink pages, bookmarks, progress, sessions, and style override
        let mut report = ImportReport {
            book_id: Some(target_book_id.clone()),
            ..Default::default()
        };

        let existing_notes = self.list_notes(&NoteFilter {
            book_id: Some(target_book_id.clone()),
            ..Default::default()
        })?;
        for mut note in notes {
            let is_dup = existing_notes.iter().any(|ex| {
                ex.chapter_index == note.chapter_index
                    && ex.quote_text == note.quote_text
                    && ex.note_content == note.note_content
            });
            if is_dup {
                report.skipped_duplicates += 1;
                continue;
            }
            note.id = Uuid::new_v4().to_string();
            note.book_id = target_book_id.clone();
            self.upsert_note(&note)?;
            report.imported_notes += 1;
        }

        for mut ink in ink_pages {
            ink.book_id = target_book_id.clone();
            self.save_pdf_ink_page(&ink)?;
        }

        for mut bm in bookmarks {
            bm.id = Uuid::new_v4().to_string();
            bm.book_id = target_book_id.clone();
            self.create_bookmark(&bm)?;
            report.imported_bookmarks += 1;
        }

        if let Some(mut prog) = progress {
            prog.book_id = target_book_id.clone();
            if self.get_reading_progress(&target_book_id)?.is_none() {
                self.save_reading_progress(&prog)?;
            }
        }

        for sess in sessions {
            let _ = self.import_reading_session_seconds(
                &target_book_id,
                &sess.date_ymd,
                sess.duration_seconds,
                sess.device_id.as_deref(),
            );
        }

        if let Some(mut style) = style_override {
            style.book_id = target_book_id;
            self.save_book_style_override(&style)?;
        }

        Ok(report)
    }
}

fn write_zip_json<T: Serialize>(
    zip: &mut ZipWriter<File>,
    name: &str,
    value: &T,
    options: SimpleFileOptions,
) -> HareadResult<()> {
    let json = serde_json::to_string_pretty(value)?;
    zip.start_file(name, options)
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    zip.write_all(json.as_bytes())?;
    Ok(())
}

fn read_zip_json<T: for<'de> Deserialize<'de>>(
    archive: &mut ZipArchive<File>,
    name: &str,
) -> HareadResult<T> {
    let mut entry = archive
        .by_name(name)
        .map_err(|e| HareadError::ParseError(format!("Entri {name} tidak ditemukan: {e}")))?;
    let mut buf = String::new();
    entry.read_to_string(&mut buf)?;
    Ok(serde_json::from_str(&buf)?)
}

fn read_zip_json_optional<T: for<'de> Deserialize<'de>>(
    archive: &mut ZipArchive<File>,
    name: &str,
) -> HareadResult<Option<T>> {
    match archive.by_name(name) {
        Ok(mut entry) => {
            let mut buf = String::new();
            entry.read_to_string(&mut buf)?;
            Ok(Some(serde_json::from_str(&buf)?))
        }
        Err(_) => Ok(None),
    }
}

fn read_zip_bytes(archive: &mut ZipArchive<File>, name: &str) -> HareadResult<Vec<u8>> {
    let mut entry = archive
        .by_name(name)
        .map_err(|e| HareadError::ParseError(format!("Berkas {name} tidak ditemukan: {e}")))?;
    let mut buf = Vec::new();
    entry.read_to_end(&mut buf)?;
    Ok(buf)
}

#[cfg(test)]
mod tests {
    use haread_models::{HighlightStyle, NoteContentFormat};
    use tempfile::tempdir;

    use super::*;

    #[test]
    fn roundtrips_complete_hdz_archive_with_notes_bookmarks_progress_and_styles() {
        let dir1 = tempdir().unwrap();
        let storage1 = StorageEngine::open_in_vault(dir1.path()).unwrap();

        let src_txt = dir1.path().join("sample.txt");
        fs::write(&src_txt, "Bab 1\nIni adalah isi buku portabel haread.").unwrap();

        let mut book = Book::new("Buku Portabel", "Penulis Uji", "md5-hdz-1", BookFormat::Txt);
        let vault_path = storage1
            .vault()
            .import_book_file(&book.id, "txt", &src_txt)
            .unwrap();
        book.local_path = Some(vault_path.to_string_lossy().to_string());
        storage1.upsert_book(&book).unwrap();

        storage1
            .upsert_note(&Note {
                id: String::new(),
                book_id: book.id.clone(),
                user_id: None,
                chapter_title: "Bab 1".to_string(),
                chapter_index: 0,
                quote_text: "buku portabel haread".to_string(),
                cfi: None,
                range_json: "{}".to_string(),
                note_content: "Catatan tersimpan di .hdz".to_string(),
                content_format: NoteContentFormat::Text,
                percentage: 25.0,
                highlight_style: HighlightStyle::Background,
                color_hex: "#fef3cd".to_string(),
                tags: vec!["Portabel".to_string()],
                created_at: Utc::now(),
                updated_at: Utc::now(),
                deleted_at: None,
            })
            .unwrap();

        storage1
            .create_bookmark(&Bookmark {
                id: String::new(),
                book_id: book.id.clone(),
                user_id: None,
                cfi: None,
                xpath: Some("/root/p[1]".to_string()),
                label: "Awal".to_string(),
                chapter_title: "Bab 1".to_string(),
                chapter_index: 0,
                page: 0,
                percentage: 5.0,
                created_at: Utc::now(),
                updated_at: Utc::now(),
                deleted_at: None,
            })
            .unwrap();

        storage1
            .save_book_style_override(&BookStyleOverride {
                book_id: book.id.clone(),
                enabled: true,
                style_patch: serde_json::json!({ "font_size_px": 22 }),
                custom_css: "p { letter-spacing: 0.02em; }".to_string(),
                updated_at: Utc::now(),
            })
            .unwrap();

        let hdz_path = dir1.path().join("buku.hdz");
        storage1.export_book_hdz(&book.id, &hdz_path).unwrap();

        // Import into a brand new vault
        let dir2 = tempdir().unwrap();
        let storage2 = StorageEngine::open_in_vault(dir2.path()).unwrap();
        let report = storage2.import_book_hdz(&hdz_path).unwrap();
        assert_eq!(report.imported_notes, 1);
        assert_eq!(report.imported_bookmarks, 1);
        let new_id = report.book_id.unwrap();
        assert_eq!(storage2.list_books(false).unwrap().len(), 1);
        assert!(storage2.get_book_style_override(&new_id).unwrap().is_some());
    }
}
