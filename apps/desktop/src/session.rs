//! Open book session pool and LocalVault import pipeline for `haread-desktop`.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use chrono::Utc;
use haread_formats::{
    BookDocument, SectionPayload, compute_file_fingerprint, guess_image_extension, md5_bytes_hex,
    open_book, rewrite_html_asset_urls,
};
use haread_models::{
    Book, BookMetadata, HareadError, HareadResult, LayoutMode, ReadingProgress, SectionInfo,
    TocNode,
};
use haread_storage::StorageEngine;
use serde::Serialize;
use uuid::Uuid;

/// Payload returned to the frontend when opening a book in the reader workspace.
#[derive(Debug, Clone, Serialize)]
pub struct OpenedBookSession {
    pub book: Book,
    pub metadata: BookMetadata,
    pub layout: LayoutMode,
    pub toc: Vec<TocNode>,
    pub sections: Vec<SectionInfo>,
    pub progress: Option<ReadingProgress>,
}

/// Thread-safe in-memory cache of opened `BookDocument` handles for instant `haread://` streaming.
#[derive(Default)]
pub struct BookSessionPool {
    open_docs: Mutex<HashMap<String, Arc<dyn BookDocument>>>,
}

impl BookSessionPool {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn get(&self, book_id: &str) -> Option<Arc<dyn BookDocument>> {
        self.open_docs
            .lock()
            .ok()
            .and_then(|map| map.get(book_id).cloned())
    }

    pub fn insert(&self, book_id: String, doc: Arc<dyn BookDocument>) {
        if let Ok(mut map) = self.open_docs.lock() {
            map.insert(book_id, doc);
        }
    }

    pub fn remove(&self, book_id: &str) {
        if let Ok(mut map) = self.open_docs.lock() {
            map.remove(book_id);
        }
    }

    /// Returns an already-open document or lazily opens it from `StorageEngine` + `LocalVault`.
    pub fn get_or_open(
        &self,
        storage: &StorageEngine,
        book_id: &str,
    ) -> HareadResult<Arc<dyn BookDocument>> {
        if let Some(existing) = self.get(book_id) {
            return Ok(existing);
        }

        let book = storage
            .get_book(book_id)?
            .ok_or_else(|| HareadError::NotFound(format!("Buku tidak ditemukan: {book_id}")))?;
        let local_path = book.local_path.as_deref().ok_or_else(|| {
            HareadError::NotFound("Berkas lokal buku tidak tersedia di vault".to_string())
        })?;
        let safe_path = storage.vault().validate_child_path(Path::new(local_path))?;
        let doc: Arc<dyn BookDocument> = Arc::from(open_book(&safe_path, Some(book.format))?);
        self.insert(book_id.to_string(), Arc::clone(&doc));
        Ok(doc)
    }
}

/// Imports a book file into `LocalVault`, computes MD5/partial-MD5 deduplication hashes,
/// parses metadata + cover via `haread-formats`, and persists it to SQLite FTS5.
pub fn import_book_into_vault(storage: &StorageEngine, source_path: &Path) -> HareadResult<Book> {
    if !source_path.is_file() {
        return Err(HareadError::NotFound(format!(
            "Berkas tidak ditemukan: {}",
            source_path.display()
        )));
    }

    let fingerprint = compute_file_fingerprint(source_path)?;

    // Deduplicate by MD5 if already present in library
    if let Some(existing) = storage.find_book_by_md5(&fingerprint.md5)? {
        return Ok(existing);
    }

    let doc = open_book(source_path, None)?;
    let format = doc.format();
    let meta = doc.metadata();

    let book_id = Uuid::now_v7().to_string();
    let imported_path = storage
        .vault()
        .import_book_file(&book_id, format.as_str(), source_path)?;

    let mut cover_hash: Option<String> = None;
    if let Ok(Some(cover)) = doc.extract_cover()
        && !cover.data.is_empty()
    {
        let ext = guess_image_extension(&cover.mime_type, &cover.data);
        if storage
            .vault()
            .save_cover_bytes(&book_id, ext, &cover.data)
            .is_ok()
        {
            cover_hash = Some(md5_bytes_hex(&cover.data));
        }
    }

    let now = Utc::now();
    let book = Book {
        id: book_id,
        user_id: None,
        title: meta.title.clone(),
        author: meta.author.clone(),
        description: meta.description.clone(),
        md5: fingerprint.md5,
        partial_md5: Some(fingerprint.partial_md5),
        format,
        publisher: meta.publisher.clone(),
        file_size: fingerprint.file_size,
        page_count: i32::try_from(meta.page_count).unwrap_or(0),
        local_path: Some(imported_path.to_string_lossy().to_string()),
        remote_object_key: None,
        cover_hash,
        cover_url: None,
        cover_public_id: None,
        charset: meta.charset.clone(),
        published_at: meta.published_at.clone(),
        identifier: meta.identifier.clone(),
        language: meta.language.clone(),
        subject: meta.subject.clone(),
        rights: meta.rights.clone(),
        isbn: meta.isbn.clone(),
        layout: doc.layout_mode(),
        is_favorite: false,
        is_pinned: false,
        added_at: now,
        last_opened_at: None,
        updated_at: now,
        deleted_at: None,
    };

    storage.upsert_book(&book)?;
    Ok(book)
}

/// Opens a book in the pool, updates `last_opened_at`, and returns full reader session state.
pub fn open_book_session(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    book_id: &str,
) -> HareadResult<OpenedBookSession> {
    let doc = pool.get_or_open(storage, book_id)?;
    storage.touch_book_opened(book_id)?;
    let book = storage
        .get_book(book_id)?
        .ok_or_else(|| HareadError::NotFound(format!("Buku tidak ditemukan: {book_id}")))?;
    let progress = storage.get_reading_progress(book_id)?;

    Ok(OpenedBookSession {
        book,
        metadata: doc.metadata().clone(),
        layout: doc.layout_mode(),
        toc: doc.toc().to_vec(),
        sections: doc.sections().to_vec(),
        progress,
    })
}

/// Loads a reflowable section and rewrites relative image/media `src` paths to `haread://` URLs.
pub fn load_rewritten_section(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    book_id: &str,
    section_index: usize,
    protocol_origin: &str,
) -> HareadResult<SectionPayload> {
    let doc = pool.get_or_open(storage, book_id)?;
    let mut payload = doc.load_section_html(section_index)?;
    let asset_prefix = format!(
        "{}/book/{}/asset",
        protocol_origin.trim_end_matches('/'),
        book_id
    );
    payload.html = rewrite_html_asset_urls(&payload.html, &payload.base_path, &asset_prefix);
    Ok(payload)
}

/// Resolves the canonical protocol origin used by WebView (`http://haread.localhost` on Windows WebView2).
#[must_use]
pub fn default_protocol_origin() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "http://haread.localhost"
    }
    #[cfg(not(target_os = "windows"))]
    {
        "haread://localhost"
    }
}

/// Resolves the validated local file path for a book inside the vault.
pub fn resolve_book_vault_path(storage: &StorageEngine, book_id: &str) -> HareadResult<PathBuf> {
    let book = storage
        .get_book(book_id)?
        .ok_or_else(|| HareadError::NotFound(format!("Buku tidak ditemukan: {book_id}")))?;
    let raw = book.local_path.as_deref().ok_or_else(|| {
        HareadError::NotFound("Berkas lokal buku tidak ditemukan di vault".to_string())
    })?;
    storage.vault().validate_child_path(Path::new(raw))
}
