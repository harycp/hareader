use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum AppTheme {
    #[default]
    ObsidianDark,
    PaperLight,
    WarmSepia,
    System,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ReaderViewMode {
    #[default]
    Single,
    Double,
    Scroll,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum WritingDirection {
    #[default]
    Ltr,
    Rtl,
    VerticalRl,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReaderTypography {
    pub font_family: String,
    pub font_size_px: f32,
    pub line_height: f32,
    pub letter_spacing_px: f32,
    pub paragraph_spacing_px: f32,
    pub margin_horizontal_px: f32,
    pub margin_vertical_px: f32,
    pub text_align: String,
    pub view_mode: ReaderViewMode,
    pub direction: WritingDirection,
    pub bionic_reading: bool,
    pub reading_ruler: bool,
}

impl Default for ReaderTypography {
    fn default() -> Self {
        Self {
            font_family: "Literata, Georgia, serif".to_string(),
            font_size_px: 18.0,
            line_height: 1.75,
            letter_spacing_px: 0.0,
            paragraph_spacing_px: 12.0,
            margin_horizontal_px: 48.0,
            margin_vertical_px: 32.0,
            text_align: "left".to_string(),
            view_mode: ReaderViewMode::Single,
            direction: WritingDirection::Ltr,
            bionic_reading: false,
            reading_ruler: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSettings {
    pub theme: AppTheme,
    pub locale: String,
    pub typography: ReaderTypography,
    pub auto_sync_enabled: bool,
    pub auto_snapshot_limit: u32,
    pub sidebar_collapsed: bool,
    pub updated_at: DateTime<Utc>,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            theme: AppTheme::ObsidianDark,
            locale: "id".to_string(),
            typography: ReaderTypography::default(),
            auto_sync_enabled: true,
            auto_snapshot_limit: 30,
            sidebar_collapsed: false,
            updated_at: Utc::now(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginType {
    Translation,
    Dictionary,
    Voice,
    Ocr,
    Assistant,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginRecord {
    pub id: String,
    pub user_id: Option<String>,
    pub plugin_type: PluginType,
    pub display_name: String,
    pub icon: Option<String>,
    pub version: String,
    pub config_json: String,
    pub script_sha256: String,
    pub script_body: String,
    pub enabled: bool,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}
