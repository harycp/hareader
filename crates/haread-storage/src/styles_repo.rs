//! Per-book style overrides, anti-drift text rules, and local custom font registry.

use std::path::Path;

use chrono::Utc;
use haread_models::{BookStyleOverride, CustomFont, HareadError, HareadResult, TextRule};
use rusqlite::{OptionalExtension, params};
use uuid::Uuid;

use crate::{StorageEngine, parse_dt};

impl StorageEngine {
    // -------------------------------------------------------------------------
    // Per-Book Style Overrides (Sparse Diff Overlay)
    // -------------------------------------------------------------------------

    pub fn get_book_style_override(
        &self,
        book_id: &str,
    ) -> HareadResult<Option<BookStyleOverride>> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT book_id, enabled, style_json, custom_css, updated_at \
             FROM book_style_overrides WHERE book_id = ?1",
            params![book_id],
            |row| {
                let raw_json: String = row.get(2)?;
                let updated_str: String = row.get(4)?;
                Ok(BookStyleOverride {
                    book_id: row.get(0)?,
                    enabled: row.get::<_, i32>(1)? != 0,
                    style_patch: serde_json::from_str(&raw_json)
                        .unwrap_or_else(|_| serde_json::json!({})),
                    custom_css: row.get(3)?,
                    updated_at: parse_dt(updated_str),
                })
            },
        )
        .optional()
        .map_err(|e| HareadError::StorageError(e.to_string()))
    }

    pub fn save_book_style_override(
        &self,
        override_cfg: &BookStyleOverride,
    ) -> HareadResult<BookStyleOverride> {
        let conn = self.lock_conn()?;
        let mut saved = override_cfg.clone();
        saved.updated_at = Utc::now();
        let style_json = serde_json::to_string(&saved.style_patch)?;

        conn.execute(
            r#"
            INSERT INTO book_style_overrides (book_id, enabled, style_json, custom_css, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5)
            ON CONFLICT(book_id) DO UPDATE SET
                enabled = excluded.enabled,
                style_json = excluded.style_json,
                custom_css = excluded.custom_css,
                updated_at = excluded.updated_at
            "#,
            params![
                saved.book_id,
                i32::from(saved.enabled),
                style_json,
                saved.custom_css,
                saved.updated_at.to_rfc3339(),
            ],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;

        Ok(saved)
    }

    pub fn delete_book_style_override(&self, book_id: &str) -> HareadResult<()> {
        let conn = self.lock_conn()?;
        conn.execute(
            "DELETE FROM book_style_overrides WHERE book_id = ?1",
            params![book_id],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Anti-Drift Text Rules (Global & Per-Book)
    // -------------------------------------------------------------------------

    /// Lists active text rules. When `book_id` is `Some`, returns both global rules (`book_id IS NULL`)
    /// and rules scoped specifically to that book; when `None`, returns all active rules.
    pub fn list_text_rules(&self, book_id: Option<&str>) -> HareadResult<Vec<TextRule>> {
        let conn = self.lock_conn()?;
        let mut out = Vec::new();
        if let Some(bid) = book_id {
            let mut stmt = conn
                .prepare(
                    "SELECT * FROM text_rules \
                     WHERE deleted_at IS NULL AND (book_id IS NULL OR book_id = ?1) \
                     ORDER BY sort_order ASC, created_at ASC",
                )
                .map_err(|e| HareadError::StorageError(e.to_string()))?;
            let rows = stmt
                .query_map(params![bid], map_text_rule_row)
                .map_err(|e| HareadError::StorageError(e.to_string()))?;
            for row in rows {
                out.push(row.map_err(|e| HareadError::StorageError(e.to_string()))?);
            }
        } else {
            let mut stmt = conn
                .prepare(
                    "SELECT * FROM text_rules \
                     WHERE deleted_at IS NULL \
                     ORDER BY sort_order ASC, created_at ASC",
                )
                .map_err(|e| HareadError::StorageError(e.to_string()))?;
            let rows = stmt
                .query_map([], map_text_rule_row)
                .map_err(|e| HareadError::StorageError(e.to_string()))?;
            for row in rows {
                out.push(row.map_err(|e| HareadError::StorageError(e.to_string()))?);
            }
        }
        Ok(out)
    }

    pub fn upsert_text_rule(&self, input: &TextRule) -> HareadResult<TextRule> {
        if input.pattern.is_empty() {
            return Err(HareadError::ParseError(
                "Pola aturan teks tidak boleh kosong".to_string(),
            ));
        }
        let conn = self.lock_conn()?;
        let now = Utc::now();
        let mut rule = input.clone();
        if rule.id.trim().is_empty() {
            rule.id = Uuid::new_v4().to_string();
            rule.created_at = now;
        }
        rule.updated_at = now;
        rule.deleted_at = None;
        if rule.action != "replace" && rule.action != "delete" && rule.action != "highlight" {
            rule.action = "replace".to_string();
        }

        conn.execute(
            r#"
            INSERT INTO text_rules (
                id, book_id, name, pattern, replacement, action,
                is_regex, case_sensitive, highlight_color, enabled,
                sort_order, created_at, updated_at, deleted_at
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, NULL
            )
            ON CONFLICT(id) DO UPDATE SET
                book_id = excluded.book_id,
                name = excluded.name,
                pattern = excluded.pattern,
                replacement = excluded.replacement,
                action = excluded.action,
                is_regex = excluded.is_regex,
                case_sensitive = excluded.case_sensitive,
                highlight_color = excluded.highlight_color,
                enabled = excluded.enabled,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at,
                deleted_at = NULL
            "#,
            params![
                rule.id,
                rule.book_id,
                rule.name,
                rule.pattern,
                rule.replacement,
                rule.action,
                i32::from(rule.is_regex),
                i32::from(rule.case_sensitive),
                rule.highlight_color,
                i32::from(rule.enabled),
                rule.sort_order,
                rule.created_at.to_rfc3339(),
                rule.updated_at.to_rfc3339(),
            ],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;

        Ok(rule)
    }

    pub fn delete_text_rule(&self, rule_id: &str) -> HareadResult<()> {
        let conn = self.lock_conn()?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE text_rules SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
            params![now, rule_id],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Local Custom Fonts (.ttf / .otf / .woff / .woff2)
    // -------------------------------------------------------------------------

    pub fn import_custom_font(&self, source_path: &Path) -> HareadResult<CustomFont> {
        let ext = source_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "ttf" | "otf" | "woff" | "woff2") {
            return Err(HareadError::UnsupportedFormat(format!(
                "Format font tidak didukung: .{ext}"
            )));
        }

        let raw_stem = source_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("CustomFont");
        let family_name = raw_stem
            .replace(['_', '-'], " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        let safe_stem: String = raw_stem
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect();
        let safe_stem = if safe_stem.is_empty() {
            "custom_font".to_string()
        } else {
            safe_stem
        };
        let file_name = format!("{safe_stem}.{ext}");

        let saved_path = self.vault().save_font_file(&file_name, source_path)?;
        let file_size = std::fs::metadata(&saved_path)
            .map(|m| i64::try_from(m.len()).unwrap_or(0))
            .unwrap_or(0);

        let font = CustomFont {
            id: Uuid::new_v4().to_string(),
            family_name: if family_name.is_empty() {
                safe_stem
            } else {
                family_name
            },
            file_name: file_name.clone(),
            format: ext,
            file_size,
            created_at: Utc::now(),
        };

        let conn = self.lock_conn()?;
        conn.execute(
            r#"
            INSERT INTO custom_fonts (id, family_name, file_name, format, file_size, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ON CONFLICT(file_name) DO UPDATE SET
                family_name = excluded.family_name,
                format = excluded.format,
                file_size = excluded.file_size
            "#,
            params![
                font.id,
                font.family_name,
                font.file_name,
                font.format,
                font.file_size,
                font.created_at.to_rfc3339(),
            ],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;

        Ok(font)
    }

    pub fn list_custom_fonts(&self) -> HareadResult<Vec<CustomFont>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare("SELECT id, family_name, file_name, format, file_size, created_at FROM custom_fonts ORDER BY family_name ASC")
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        let rows = stmt
            .query_map([], |row| {
                let created_str: String = row.get(5)?;
                Ok(CustomFont {
                    id: row.get(0)?,
                    family_name: row.get(1)?,
                    file_name: row.get(2)?,
                    format: row.get(3)?,
                    file_size: row.get(4)?,
                    created_at: parse_dt(created_str),
                })
            })
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| HareadError::StorageError(e.to_string()))?);
        }
        Ok(out)
    }

    pub fn delete_custom_font(&self, font_id: &str) -> HareadResult<()> {
        let conn = self.lock_conn()?;
        let file_name: Option<String> = conn
            .query_row(
                "SELECT file_name FROM custom_fonts WHERE id = ?1",
                params![font_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| HareadError::StorageError(e.to_string()))?;

        conn.execute("DELETE FROM custom_fonts WHERE id = ?1", params![font_id])
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        drop(conn);

        if let Some(fname) = file_name {
            self.vault().remove_font_file(&fname)?;
        }
        Ok(())
    }
}

fn map_text_rule_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TextRule> {
    let created_str: String = row.get("created_at")?;
    let updated_str: String = row.get("updated_at")?;
    let deleted_str: Option<String> = row.get("deleted_at")?;
    Ok(TextRule {
        id: row.get("id")?,
        book_id: row.get("book_id")?,
        name: row.get("name")?,
        pattern: row.get("pattern")?,
        replacement: row.get("replacement")?,
        action: row.get("action")?,
        is_regex: row.get::<_, i32>("is_regex")? != 0,
        case_sensitive: row.get::<_, i32>("case_sensitive")? != 0,
        highlight_color: row.get("highlight_color")?,
        enabled: row.get::<_, i32>("enabled")? != 0,
        sort_order: row.get("sort_order")?,
        created_at: parse_dt(created_str),
        updated_at: parse_dt(updated_str),
        deleted_at: deleted_str.map(parse_dt),
    })
}
