//! Format engine registry & unified `open_book` factory for Tier 1 formats.

pub mod comic;
pub mod epub;
pub mod fb2;
pub mod html;
pub mod markdown;
pub mod pdf;
pub mod txt;

use std::{fs::File, io::Read, path::Path};

use haread_models::{BookFormat, HareadError, HareadResult};

use crate::{BookDocument, detector::detect_format};

/// Detects the format via magic bytes + extension and opens the corresponding native Rust engine.
pub fn open_book(
    path: &Path,
    format_hint: Option<BookFormat>,
) -> HareadResult<Box<dyn BookDocument>> {
    let mut header = [0u8; 512];
    let read_len = File::open(path)
        .and_then(|mut f| f.read(&mut header))
        .map_err(|e| HareadError::IoError(e.to_string()))?;

    let detected = detect_format(&header[..read_len], Some(path))
        .or(format_hint)
        .ok_or_else(|| {
            HareadError::UnsupportedFormat(format!(
                "Format berkas tidak dikenali: {}",
                path.display()
            ))
        })?;

    match detected {
        BookFormat::Epub => Ok(Box::new(epub::EpubDocument::open(path)?)),
        BookFormat::Pdf => Ok(Box::new(pdf::PdfDocument::open(path)?)),
        BookFormat::Txt => Ok(Box::new(txt::TxtDocument::open(path)?)),
        BookFormat::Md => Ok(Box::new(markdown::MarkdownDocument::open(path)?)),
        BookFormat::Html => Ok(Box::new(html::HtmlDocument::open(path, BookFormat::Html)?)),
        BookFormat::Mhtml => Ok(Box::new(html::HtmlDocument::open(path, BookFormat::Mhtml)?)),
        BookFormat::Fb2 => Ok(Box::new(fb2::Fb2Document::open(path)?)),
        BookFormat::Cbz => Ok(Box::new(comic::ComicDocument::open_cbz(path)?)),
        BookFormat::Cbt => Ok(Box::new(comic::ComicDocument::open_cbt(path)?)),
        BookFormat::Cb7 => Ok(Box::new(comic::ComicDocument::open_cb7(path)?)),
        other => Err(HareadError::UnsupportedFormat(format!(
            "Parser untuk format '{}' akan hadir pada Phase 4 (Tier 2/3)",
            other.as_str()
        ))),
    }
}
