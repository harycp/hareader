//! Pure-Rust PDF metadata, page-count, text extraction, and zero-copy raw file streaming engine.

use std::{
    fs,
    path::{Path, PathBuf},
};

use haread_models::{
    BookFormat, BookMetadata, HareadError, HareadResult, LayoutMode, SectionInfo, TocNode,
};
use lopdf::{Document, Object};

use crate::{AssetBytes, BookDocument, RenderedPage, SectionPayload};

pub struct PdfDocument {
    source_path: PathBuf,
    metadata: BookMetadata,
    toc: Vec<TocNode>,
    sections: Vec<SectionInfo>,
}

impl PdfDocument {
    pub fn open(path: &Path) -> HareadResult<Self> {
        let doc = Document::load(path)
            .map_err(|e| HareadError::ParseError(format!("Gagal memuat PDF: {e}")))?;

        let pages = doc.get_pages();
        let page_count = pages.len();

        let fallback_title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled PDF")
            .to_string();

        let mut title = fallback_title;
        let mut author = String::new();
        let mut subject = None;
        let mut publisher = None;

        if let Ok(info_ref) = doc.trailer.get(b"Info")
            && let Ok(Object::Dictionary(info)) = doc.dereference(info_ref).map(|(_, obj)| obj)
        {
            if let Some(t) = read_pdf_info_str(info, b"Title") {
                title = t;
            }
            if let Some(a) = read_pdf_info_str(info, b"Author") {
                author = a;
            }
            subject = read_pdf_info_str(info, b"Subject");
            publisher = read_pdf_info_str(info, b"Producer")
                .or_else(|| read_pdf_info_str(info, b"Creator"));
        }

        let sections: Vec<SectionInfo> = (0..page_count)
            .map(|idx| SectionInfo {
                index: idx,
                id: format!("pdf-page-{}", idx + 1),
                href: format!("page-{}", idx + 1),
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
            author,
            subject,
            publisher,
            page_count: u32::try_from(page_count).unwrap_or(0),
            layout: LayoutMode::Fixed,
            ..BookMetadata::default()
        };

        Ok(Self {
            source_path: path.to_path_buf(),
            metadata,
            toc,
            sections,
        })
    }
}

impl BookDocument for PdfDocument {
    fn format(&self) -> BookFormat {
        BookFormat::Pdf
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
            "PDF fixed-layout menggunakan streaming raw via haread://book/<id>/raw".to_string(),
        ))
    }

    fn load_asset(&self, path: &str) -> HareadResult<AssetBytes> {
        if path == "__raw__.pdf" || path == "raw" {
            let data =
                fs::read(&self.source_path).map_err(|e| HareadError::IoError(e.to_string()))?;
            return Ok(AssetBytes {
                mime_type: "application/pdf".to_string(),
                data,
            });
        }
        Err(HareadError::NotFound(format!(
            "Aset PDF tidak ditemukan: {path}"
        )))
    }

    fn render_fixed_page(&self, _page: usize, _scale: f32) -> HareadResult<RenderedPage> {
        Err(HareadError::UnsupportedFormat(
            "PDF dirender di canvas vector melalui haread://book/<id>/raw".to_string(),
        ))
    }

    fn extract_cover(&self) -> HareadResult<Option<AssetBytes>> {
        Ok(None)
    }

    fn extract_plain_text(&self, section: usize) -> HareadResult<String> {
        let doc = Document::load(&self.source_path)
            .map_err(|e| HareadError::ParseError(format!("Gagal memuat PDF: {e}")))?;
        let page_num = u32::try_from(section + 1).unwrap_or(1);
        Ok(doc.extract_text(&[page_num]).unwrap_or_default())
    }
}

fn read_pdf_info_str(dict: &lopdf::Dictionary, key: &[u8]) -> Option<String> {
    let obj = dict.get(key).ok()?;
    let bytes = match obj {
        Object::String(b, _) => b.as_slice(),
        _ => return None,
    };
    let text = if bytes.starts_with(&[0xFE, 0xFF]) {
        // UTF-16BE with BOM
        let units: Vec<u16> = bytes[2..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| u16::from_be_bytes(*c))
            .collect();
        String::from_utf16_lossy(&units)
    } else {
        String::from_utf8_lossy(bytes).to_string()
    };
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}
