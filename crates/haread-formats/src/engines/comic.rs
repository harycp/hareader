//! Native Rust Comic Archive (`CBZ` ZIP, `CBT` TAR, & `CB7` 7-Zip) Fixed-Layout document engine.

use std::{
    cmp::Ordering,
    fs::File,
    io::Read,
    path::{Path, PathBuf},
    sync::Mutex,
};

use haread_models::{
    BookFormat, BookMetadata, HareadError, HareadResult, LayoutMode, SectionInfo, TocNode,
};
use zip::ZipArchive;

use crate::{AssetBytes, BookDocument, RenderedPage, SectionPayload, sanitize::guess_mime_type};

enum ComicBacking {
    Zip(Mutex<ZipArchive<File>>),
    Tar(PathBuf),
    SevenZ(PathBuf),
}

pub struct ComicDocument {
    format: BookFormat,
    backing: ComicBacking,
    page_entries: Vec<String>,
    metadata: BookMetadata,
    toc: Vec<TocNode>,
    sections: Vec<SectionInfo>,
}

impl ComicDocument {
    pub fn open_cbz(path: &Path) -> HareadResult<Self> {
        let file = File::open(path).map_err(|e| HareadError::IoError(e.to_string()))?;
        let mut archive = ZipArchive::new(file)
            .map_err(|e| HareadError::ParseError(format!("CBZ archive invalid: {e}")))?;

        let mut pages = Vec::new();
        for i in 0..archive.len() {
            if let Ok(entry) = archive.by_index(i)
                && !entry.is_dir()
                && is_supported_comic_image(entry.name())
            {
                pages.push(entry.name().to_string());
            }
        }
        pages.sort_by(|a, b| natural_cmp(a, b));

        if pages.is_empty() {
            return Err(HareadError::ParseError(
                "Tidak ada halaman gambar ditemukan di dalam CBZ".to_string(),
            ));
        }

        Ok(Self::build(
            BookFormat::Cbz,
            ComicBacking::Zip(Mutex::new(archive)),
            pages,
            path,
        ))
    }

    pub fn open_cbt(path: &Path) -> HareadResult<Self> {
        let file = File::open(path).map_err(|e| HareadError::IoError(e.to_string()))?;
        let mut archive = tar::Archive::new(file);
        let mut pages = Vec::new();

        for entry in archive
            .entries()
            .map_err(|e| HareadError::ParseError(format!("CBT archive invalid: {e}")))?
        {
            let entry = entry.map_err(|e| HareadError::IoError(e.to_string()))?;
            if let Ok(p) = entry.path() {
                let name = p.to_string_lossy().to_string();
                if is_supported_comic_image(&name) {
                    pages.push(name);
                }
            }
        }
        pages.sort_by(|a, b| natural_cmp(a, b));

        if pages.is_empty() {
            return Err(HareadError::ParseError(
                "Tidak ada halaman gambar ditemukan di dalam CBT".to_string(),
            ));
        }

        Ok(Self::build(
            BookFormat::Cbt,
            ComicBacking::Tar(path.to_path_buf()),
            pages,
            path,
        ))
    }

    pub fn open_cb7(path: &Path) -> HareadResult<Self> {
        let file = File::open(path).map_err(|e| HareadError::IoError(e.to_string()))?;
        let len = file
            .metadata()
            .map_err(|e| HareadError::IoError(e.to_string()))?
            .len();
        let reader = sevenz_rust::SevenZReader::new(file, len, sevenz_rust::Password::empty())
            .map_err(|e| HareadError::ParseError(format!("CB7 archive invalid: {e}")))?;

        let mut pages: Vec<String> = reader
            .archive()
            .files
            .iter()
            .filter(|f| !f.is_directory() && is_supported_comic_image(f.name()))
            .map(|f| f.name().to_string())
            .collect();
        pages.sort_by(|a, b| natural_cmp(a, b));

        if pages.is_empty() {
            return Err(HareadError::ParseError(
                "Tidak ada halaman gambar ditemukan di dalam CB7".to_string(),
            ));
        }

        Ok(Self::build(
            BookFormat::Cb7,
            ComicBacking::SevenZ(path.to_path_buf()),
            pages,
            path,
        ))
    }

    fn build(
        format: BookFormat,
        backing: ComicBacking,
        page_entries: Vec<String>,
        path: &Path,
    ) -> Self {
        let title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled Comic")
            .to_string();

        let sections: Vec<SectionInfo> = page_entries
            .iter()
            .enumerate()
            .map(|(idx, name)| SectionInfo {
                index: idx,
                id: format!("page-{idx}"),
                href: name.clone(),
                title: Some(format!("Page {}", idx + 1)),
                byte_size: 0,
            })
            .collect();

        let toc: Vec<TocNode> = sections
            .iter()
            .map(|sec| TocNode {
                id: sec.id.clone(),
                label: sec
                    .title
                    .clone()
                    .unwrap_or_else(|| format!("Page {}", sec.index + 1)),
                href: sec.href.clone(),
                section_index: Some(sec.index),
                children: Vec::new(),
            })
            .collect();

        let metadata = BookMetadata {
            title,
            author: String::new(),
            page_count: u32::try_from(page_entries.len()).unwrap_or(0),
            layout: LayoutMode::Fixed,
            ..BookMetadata::default()
        };

        Self {
            format,
            backing,
            page_entries,
            metadata,
            toc,
            sections,
        }
    }

    fn read_page_bytes(&self, entry_name: &str) -> HareadResult<Vec<u8>> {
        match &self.backing {
            ComicBacking::Zip(archive) => {
                let mut guard = archive.lock().map_err(|_| {
                    HareadError::ParseError("Comic archive mutex poisoned".to_string())
                })?;
                let mut entry = guard
                    .by_name(entry_name)
                    .map_err(|e| HareadError::NotFound(e.to_string()))?;
                let mut buf = Vec::with_capacity(usize::try_from(entry.size()).unwrap_or(0));
                entry
                    .read_to_end(&mut buf)
                    .map_err(|e| HareadError::IoError(e.to_string()))?;
                Ok(buf)
            }
            ComicBacking::Tar(path) => {
                let file = File::open(path).map_err(|e| HareadError::IoError(e.to_string()))?;
                let mut archive = tar::Archive::new(file);
                for entry in archive
                    .entries()
                    .map_err(|e| HareadError::ParseError(e.to_string()))?
                {
                    let mut entry = entry.map_err(|e| HareadError::IoError(e.to_string()))?;
                    if entry
                        .path()
                        .map(|p| p.to_string_lossy() == entry_name)
                        .unwrap_or(false)
                    {
                        let mut buf = Vec::new();
                        entry
                            .read_to_end(&mut buf)
                            .map_err(|e| HareadError::IoError(e.to_string()))?;
                        return Ok(buf);
                    }
                }
                Err(HareadError::NotFound(format!(
                    "Halaman komik tidak ditemukan: {entry_name}"
                )))
            }
            ComicBacking::SevenZ(path) => {
                let file = File::open(path).map_err(|e| HareadError::IoError(e.to_string()))?;
                let len = file
                    .metadata()
                    .map_err(|e| HareadError::IoError(e.to_string()))?
                    .len();
                let mut reader =
                    sevenz_rust::SevenZReader::new(file, len, sevenz_rust::Password::empty())
                        .map_err(|e| HareadError::ParseError(e.to_string()))?;

                let mut found: Option<Vec<u8>> = None;
                reader
                    .for_each_entries(|entry, data_reader| {
                        if entry.name() == entry_name {
                            let mut buf =
                                Vec::with_capacity(usize::try_from(entry.size()).unwrap_or(0));
                            data_reader.read_to_end(&mut buf)?;
                            found = Some(buf);
                            return Ok(false);
                        }
                        Ok(true)
                    })
                    .map_err(|e| HareadError::ParseError(e.to_string()))?;

                found.ok_or_else(|| {
                    HareadError::NotFound(format!(
                        "Halaman komik CB7 tidak ditemukan: {entry_name}"
                    ))
                })
            }
        }
    }
}

impl BookDocument for ComicDocument {
    fn format(&self) -> BookFormat {
        self.format
    }

    fn metadata(&self) -> &BookMetadata {
        &self.metadata
    }

    fn layout_mode(&self) -> LayoutMode {
        LayoutMode::Fixed
    }

    fn toc(&self) -> &[TocNode] {
        &self.toc
    }

    fn sections(&self) -> &[SectionInfo] {
        &self.sections
    }

    fn load_section_html(&self, _index: usize) -> HareadResult<SectionPayload> {
        Err(HareadError::UnsupportedFormat(
            "Komik fixed-layout menggunakan render_fixed_page".to_string(),
        ))
    }

    fn load_asset(&self, path: &str) -> HareadResult<AssetBytes> {
        let data = self.read_page_bytes(path)?;
        Ok(AssetBytes {
            mime_type: guess_mime_type(path).to_string(),
            data,
        })
    }

    fn render_fixed_page(&self, page: usize, _scale: f32) -> HareadResult<RenderedPage> {
        let entry = self
            .page_entries
            .get(page)
            .ok_or_else(|| HareadError::NotFound(format!("Page {page} out of bounds")))?;
        let image_bytes = self.read_page_bytes(entry)?;
        Ok(RenderedPage {
            page_index: page,
            width: 0,
            height: 0,
            mime_type: guess_mime_type(entry).to_string(),
            image_bytes,
        })
    }

    fn extract_cover(&self) -> HareadResult<Option<AssetBytes>> {
        let Some(first) = self.page_entries.first() else {
            return Ok(None);
        };
        Ok(Some(self.load_asset(first)?))
    }

    fn extract_plain_text(&self, _section: usize) -> HareadResult<String> {
        Ok(String::new())
    }
}

fn is_supported_comic_image(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if lower.contains("__macosx") || lower.rsplit('/').next().unwrap_or("").starts_with('.') {
        return false;
    }
    lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".jfif")
        || lower.ends_with(".jpe")
        || lower.ends_with(".png")
        || lower.ends_with(".webp")
        || lower.ends_with(".avif")
        || lower.ends_with(".gif")
        || lower.ends_with(".bmp")
        || lower.ends_with(".tif")
        || lower.ends_with(".tiff")
}

/// Natural numeric sort so `page2.jpg` comes before `page10.jpg`.
fn natural_cmp(a: &str, b: &str) -> Ordering {
    let mut ai = a.chars().peekable();
    let mut bi = b.chars().peekable();

    loop {
        match (ai.peek(), bi.peek()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(&ac), Some(&bc)) if ac.is_ascii_digit() && bc.is_ascii_digit() => {
                let mut an = String::new();
                while let Some(&c) = ai.peek() {
                    if c.is_ascii_digit() {
                        an.push(c);
                        ai.next();
                    } else {
                        break;
                    }
                }
                let mut bn = String::new();
                while let Some(&c) = bi.peek() {
                    if c.is_ascii_digit() {
                        bn.push(c);
                        bi.next();
                    } else {
                        break;
                    }
                }
                let av = an.parse::<u128>().unwrap_or(0);
                let bv = bn.parse::<u128>().unwrap_or(0);
                let ord = av.cmp(&bv);
                if ord != Ordering::Equal {
                    return ord;
                }
            }
            (Some(_), Some(_)) => {
                let ac = ai.next().unwrap().to_ascii_lowercase();
                let bc = bi.next().unwrap().to_ascii_lowercase();
                let ord = ac.cmp(&bc);
                if ord != Ordering::Equal {
                    return ord;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use tempfile::NamedTempFile;
    use zip::{ZipWriter, write::SimpleFileOptions};

    use super::*;

    #[test]
    fn sorts_cbz_pages_naturally_and_extracts_cover() {
        let tmp = NamedTempFile::new().unwrap();
        {
            let mut zip = ZipWriter::new(tmp.reopen().unwrap());
            let opts = SimpleFileOptions::default();
            for name in ["page10.jpg", "page2.jpg", "page1.jpg"] {
                zip.start_file(name, opts).unwrap();
                zip.write_all(name.as_bytes()).unwrap();
            }
            zip.finish().unwrap();
        }

        let doc = ComicDocument::open_cbz(tmp.path()).expect("open cbz");
        assert_eq!(doc.layout_mode(), LayoutMode::Fixed);
        assert_eq!(doc.sections().len(), 3);
        assert_eq!(doc.sections()[0].href, "page1.jpg");
        assert_eq!(doc.sections()[1].href, "page2.jpg");
        assert_eq!(doc.sections()[2].href, "page10.jpg");

        let cover = doc.extract_cover().unwrap().unwrap();
        assert_eq!(cover.data, b"page1.jpg");
    }
}
