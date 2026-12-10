use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum HighlightStyle {
    #[default]
    Background,
    Underline,
    Strikethrough,
    Wavy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum NoteContentFormat {
    #[default]
    Text,
    Markdown,
    Html,
    InkSvg,
}

/// Highlight, Note, Digest, or PDF Ink Annotation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub book_id: String,
    pub user_id: Option<String>,
    pub chapter_title: String,
    pub chapter_index: i32,
    pub quote_text: String,
    pub cfi: Option<String>,
    /// Serialized DOM range offsets or PDF normalized rectangle coordinates.
    pub range_json: String,
    pub note_content: String,
    pub content_format: NoteContentFormat,
    pub percentage: f64,
    pub highlight_style: HighlightStyle,
    pub color_hex: String,
    pub tags: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Bookmark {
    pub id: String,
    pub book_id: String,
    pub user_id: Option<String>,
    pub cfi: Option<String>,
    pub xpath: Option<String>,
    pub label: String,
    pub chapter_title: String,
    pub percentage: f64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VocabWord {
    pub id: String,
    pub book_id: String,
    pub user_id: Option<String>,
    pub word: String,
    pub sentence: Option<String>,
    pub definition: Option<String>,
    pub chapter_title: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}

/// Unified location & progress record (compatible with EPUB CFI, XPath, KOReader, PDF page).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReadingProgress {
    pub book_id: String,
    pub user_id: Option<String>,
    pub cfi: Option<String>,
    pub xpath: Option<String>,
    pub chapter_index: i32,
    pub chapter_href: Option<String>,
    pub chapter_title: Option<String>,
    pub percentage: f64,
    pub page: i32,
    pub snippet_text: Option<String>,
    pub device_id: Option<String>,
    pub updated_at: DateTime<Utc>,
}

/// Daily reading time ledger for statistics & streaks.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReadingSession {
    pub id: String,
    pub book_id: String,
    pub user_id: Option<String>,
    /// YYYY-MM-DD in local user timezone.
    pub date_ymd: String,
    pub duration_seconds: i64,
    pub device_id: Option<String>,
    pub updated_at: DateTime<Utc>,
}
