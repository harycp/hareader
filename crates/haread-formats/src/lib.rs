//! Unified `BookDocument` trait, magic-byte detector, fingerprinting, HTML sanitization,
//! and native Rust Tier 1 format engines (`EPUB`, `PDF`, `CBZ`, `CBT`, `TXT`, `MD`, `HTML`, `MHTML`, `FB2`).

pub mod detector;
pub mod engines;
pub mod hash;
pub mod sanitize;

use haread_models::{BookFormat, BookMetadata, HareadResult, LayoutMode, SectionInfo, TocNode};
use serde::{Deserialize, Serialize};

/// Normalized payload returned by a reflowable section for WebView rendering via `haread://`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SectionPayload {
    pub index: usize,
    pub href: String,
    pub html: String,
    pub base_path: String,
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

pub use detector::detect_format;
pub use engines::open_book;
pub use hash::{FileFingerprint, compute_file_fingerprint, md5_bytes_hex};
pub use sanitize::{guess_image_extension, guess_mime_type, rewrite_html_asset_urls};
