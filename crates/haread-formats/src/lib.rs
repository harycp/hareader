//! Unified `BookDocument` trait, magic-byte detector, fingerprinting, HTML/CSS sanitization,
//! canonical EPUB CFI 1.1 engine, safe note preview renderer, streaming in-book search,
//! and native Rust Tier 1 format engines
//! (`EPUB`, `PDF`, `CBZ`, `CBT`, `CB7`, `TXT`, `MD`, `HTML`, `MHTML`, `FB2`).

pub mod cfi;
pub mod detector;
pub mod engines;
pub mod hash;
pub mod markdown_render;
pub mod sanitize;
pub mod search;

use haread_models::{BookFormat, BookMetadata, HareadResult, LayoutMode, SectionInfo, TocNode};
use serde::{Deserialize, Serialize};

/// A raw stylesheet extracted from an EPUB/HTML section together with its archive base directory
/// so relative `url(...)` references (fonts, backgrounds) can be rewritten to `haread://`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SectionStylesheet {
    pub base_path: String,
    pub css: String,
}

/// Normalized payload returned by a reflowable section for WebView rendering via `haread://`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SectionPayload {
    pub index: usize,
    pub href: String,
    pub html: String,
    pub base_path: String,
    /// Raw extracted stylesheets (rewritten & scoped into `scoped_css` when served to WebView).
    #[serde(default)]
    pub stylesheets: Vec<SectionStylesheet>,
    /// Sanitized, URL-rewritten, `.hr-book-scope`-isolated CSS ready to inject in the reader.
    #[serde(default)]
    pub scoped_css: Vec<String>,
}

/// Binary asset payload served over custom protocol `haread://book/<id>/asset/<path>`.
#[derive(Debug, Clone)]
pub struct AssetBytes {
    pub mime_type: String,
    pub data: Vec<u8>,
}

/// Fixed-layout rendered page payload (PDF, Comic, DJVU, XPS, OFD, PPTX).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderedPage {
    pub page_index: usize,
    pub width: u32,
    pub height: u32,
    pub mime_type: String,
    /// Raw image/SVG bytes served via `haread://`.
    pub image_bytes: Vec<u8>,
}

/// Unified trait implemented by every book format engine in `haread-formats`.
pub trait BookDocument: Send + Sync {
    fn format(&self) -> BookFormat;
    fn metadata(&self) -> &BookMetadata;
    fn layout_mode(&self) -> LayoutMode;
    fn toc(&self) -> &[TocNode];
    fn sections(&self) -> &[SectionInfo];
    fn load_section_html(&self, index: usize) -> HareadResult<SectionPayload>;
    fn load_asset(&self, path: &str) -> HareadResult<AssetBytes>;
    fn render_fixed_page(&self, page: usize, scale: f32) -> HareadResult<RenderedPage>;
    fn extract_cover(&self) -> HareadResult<Option<AssetBytes>>;
    fn extract_plain_text(&self, section: usize) -> HareadResult<String>;
}

pub use cfi::{CfiPath, CfiStep, EpubCfi, compare_cfi_strings};
pub use detector::detect_format;
pub use engines::open_book;
pub use hash::{FileFingerprint, compute_file_fingerprint, md5_bytes_hex};
pub use markdown_render::{render_note_content_safe, sanitize_note_html};
pub use sanitize::{
    guess_image_extension, guess_mime_type, rewrite_html_asset_urls, sanitize_and_scope_book_css,
};
pub use search::{BookSearchMatch, search_document};
