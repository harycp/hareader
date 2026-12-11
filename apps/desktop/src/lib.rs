//! Tauri v2 desktop host registering the `haread://` streaming protocol and Phase 1 / 1.5 / 2 IPC commands.

mod protocol;
mod session;

use std::{fs, path::PathBuf, sync::Arc};

use base64::Engine as _;
use chrono::Utc;
use directories::ProjectDirs;
use haread_formats::{BookSearchMatch, SectionPayload, render_note_content_safe};
use haread_models::{
    Book, BookStyleOverride, Bookmark, CustomFont, HdzInspectReport, ImportReport, Note,
    NoteContentFormat, NoteFilter, PdfInkPage, ReadingProgress, ReadingStatsSummary, Shelf,
    SnapshotInfo, TextRule, UserSettings,
};
use haread_services::{AiProviderPreset, default_free_ai_presets};
use haread_storage::{HdzConflictPolicy, StorageEngine};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::session::{
    BookSessionPool, OpenedBookSession, default_protocol_origin, import_book_into_vault,
    load_rewritten_section, open_book_session, resolve_book_vault_path,
    save_book_cover_from_data_url, search_open_book,
};

pub struct AppState {
    pub storage: Arc<StorageEngine>,
    pub pool: Arc<BookSessionPool>,
    pub vault_dir: PathBuf,
}

#[derive(Debug, Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
    pub vault_path: String,
    pub protocol_origin: String,
    pub engine: String,
}

#[tauri::command]
fn get_app_info(state: State<'_, AppState>) -> AppInfo {
    AppInfo {
        name: "haread".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        vault_path: state.vault_dir.to_string_lossy().to_string(),
        protocol_origin: default_protocol_origin().to_string(),
        engine: "Rust + Tauri v2 + SQLite FTS5".to_string(),
    }
}

#[tauri::command]
fn list_books(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> Result<Vec<Book>, String> {
    state
        .storage
        .list_books(include_deleted.unwrap_or(false))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_deleted_books(state: State<'_, AppState>) -> Result<Vec<Book>, String> {
    state
        .storage
        .list_deleted_books()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn search_books(state: State<'_, AppState>, query: String) -> Result<Vec<Book>, String> {
    state
        .storage
        .search_books_fts(&query)
        .map_err(|e| e.to_string())
}

fn import_path_or_hdz(
    storage: &StorageEngine,
    path: &std::path::Path,
) -> haread_models::HareadResult<Book> {
    if path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("hdz"))
    {
        let report = storage.import_book_hdz(path)?;
        if let Some(book_id) = report.book_id
            && let Some(book) = storage.get_book(&book_id)?
        {
            return Ok(book);
        }
        return Err(haread_models::HareadError::StorageError(
            "Gagal memuat buku hasil impor .hdz".to_string(),
        ));
    }
    import_book_into_vault(storage, path)
}

#[tauri::command]
fn import_book_paths(state: State<'_, AppState>, paths: Vec<String>) -> Result<Vec<Book>, String> {
    let mut imported = Vec::new();
    let mut errors = Vec::new();
    for raw in paths {
        let p = PathBuf::from(&raw);
        match import_path_or_hdz(&state.storage, &p) {
            Ok(book) => imported.push(book),
            Err(err) => errors.push(format!("{}: {err}", p.display())),
        }
    }
    if imported.is_empty() && !errors.is_empty() {
        return Err(errors.join(" | "));
    }
    Ok(imported)
}

#[tauri::command]
async fn pick_and_import_books(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Book>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Import Buku ke haread")
        .add_filter(
            "E-Books & Comics",
            &[
                "epub", "pdf", "cbz", "cbt", "cb7", "txt", "md", "markdown", "html", "htm",
                "xhtml", "mhtml", "mht", "fb2", "hdz",
            ],
        )
        .blocking_pick_files();

    let Some(file_paths) = picked else {
        return Ok(Vec::new());
    };

    let mut imported = Vec::new();
    let mut errors = Vec::new();
    for fp in file_paths {
        if let Some(path) = fp.as_path() {
            match import_path_or_hdz(&state.storage, path) {
                Ok(book) => imported.push(book),
                Err(err) => errors.push(format!("{}: {err}", path.display())),
            }
        }
    }
    if imported.is_empty() && !errors.is_empty() {
        return Err(errors.join(" | "));
    }
    Ok(imported)
}

#[tauri::command]
fn open_book(state: State<'_, AppState>, book_id: String) -> Result<OpenedBookSession, String> {
    open_book_session(&state.storage, &state.pool, &book_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn close_book(state: State<'_, AppState>, book_id: String) {
    state.pool.remove(&book_id);
}

#[tauri::command]
async fn read_book_raw_bytes(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<tauri::ipc::Response, String> {
    let storage = Arc::clone(&state.storage);
    let bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
        let path = resolve_book_vault_path(&storage, &book_id).map_err(|e| e.to_string())?;
        fs::read(&path).map_err(|e| format!("Gagal membaca berkas buku: {e}"))
    })
    .await
    .map_err(|e| format!("Task baca berkas gagal: {e}"))??;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn get_book_section(
    state: State<'_, AppState>,
    book_id: String,
    section_index: usize,
) -> Result<SectionPayload, String> {
    load_rewritten_section(
        &state.storage,
        &state.pool,
        &book_id,
        section_index,
        default_protocol_origin(),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn search_in_book(
    state: State<'_, AppState>,
    book_id: String,
    query: String,
    max_results: Option<usize>,
) -> Result<Vec<BookSearchMatch>, String> {
    let storage = Arc::clone(&state.storage);
    let pool = Arc::clone(&state.pool);
    let limit = max_results.unwrap_or(80);
    tauri::async_runtime::spawn_blocking(move || {
        search_open_book(&storage, &pool, &book_id, &query, limit)
    })
    .await
    .map_err(|e| format!("Task pencarian gagal: {e}"))?
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_book_cover(
    state: State<'_, AppState>,
    book_id: String,
    data_url: String,
) -> Result<String, String> {
    save_book_cover_from_data_url(&state.storage, &book_id, &data_url).map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_book_favorite(
    state: State<'_, AppState>,
    book_id: String,
    is_favorite: bool,
) -> Result<Book, String> {
    state
        .storage
        .update_book_flags(&book_id, Some(is_favorite), None)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_book_pinned(
    state: State<'_, AppState>,
    book_id: String,
    is_pinned: bool,
) -> Result<Book, String> {
    state
        .storage
        .update_book_flags(&book_id, None, Some(is_pinned))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_book(
    state: State<'_, AppState>,
    book_id: String,
    permanent: Option<bool>,
) -> Result<(), String> {
    state.pool.remove(&book_id);
    if permanent.unwrap_or(false) {
        state
            .storage
            .purge_book(&book_id)
            .map_err(|e| e.to_string())
    } else {
        state
            .storage
            .soft_delete_book(&book_id)
            .map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn restore_book(state: State<'_, AppState>, book_id: String) -> Result<(), String> {
    state
        .storage
        .restore_book(&book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_shelves(state: State<'_, AppState>) -> Result<Vec<Shelf>, String> {
    state.storage.list_shelves().map_err(|e| e.to_string())
}

#[tauri::command]
fn create_shelf(state: State<'_, AppState>, name: String) -> Result<Shelf, String> {
    state.storage.create_shelf(&name).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_shelf(state: State<'_, AppState>, shelf_id: String) -> Result<(), String> {
    state
        .storage
        .delete_shelf(&shelf_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn assign_book_to_shelf(
    state: State<'_, AppState>,
    shelf_id: String,
    book_id: String,
) -> Result<(), String> {
    state
        .storage
        .assign_book_to_shelf(&shelf_id, &book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_book_from_shelf(
    state: State<'_, AppState>,
    shelf_id: String,
    book_id: String,
) -> Result<(), String> {
    state
        .storage
        .remove_book_from_shelf(&shelf_id, &book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_shelf_books(state: State<'_, AppState>, shelf_id: String) -> Result<Vec<Book>, String> {
    state
        .storage
        .list_shelf_books(&shelf_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_reading_progress(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<Option<ReadingProgress>, String> {
    state
        .storage
        .get_reading_progress(&book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_all_progress(state: State<'_, AppState>) -> Result<Vec<ReadingProgress>, String> {
    state.storage.list_all_progress().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_reading_progress(
    state: State<'_, AppState>,
    progress: ReadingProgress,
) -> Result<(), String> {
    state
        .storage
        .save_reading_progress(&progress)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<UserSettings, String> {
    state.storage.get_settings().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, settings: UserSettings) -> Result<(), String> {
    state
        .storage
        .save_settings(&settings)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_free_ai_presets() -> Vec<AiProviderPreset> {
    default_free_ai_presets()
}

// =============================================================================
// Phase 2 IPC Commands: Notes, Highlights, Bookmarks, PDF Ink, Styles, Rules,
// Custom Fonts, Reading Stats, Multi-Format Export/Import, .hdz & Snapshots
// =============================================================================

#[tauri::command]
fn list_notes(state: State<'_, AppState>, filter: Option<NoteFilter>) -> Result<Vec<Note>, String> {
    state
        .storage
        .list_notes(&filter.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn upsert_note(state: State<'_, AppState>, note: Note) -> Result<Note, String> {
    state.storage.upsert_note(&note).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_note(state: State<'_, AppState>, note_id: String) -> Result<(), String> {
    state
        .storage
        .delete_note(&note_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_note_tags(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    state.storage.list_note_tags().map_err(|e| e.to_string())
}

#[tauri::command]
fn render_note_preview(content: String, format: NoteContentFormat) -> String {
    render_note_content_safe(&content, format)
}

#[tauri::command]
fn list_bookmarks(
    state: State<'_, AppState>,
    book_id: Option<String>,
) -> Result<Vec<Bookmark>, String> {
    state
        .storage
        .list_bookmarks(book_id.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn create_bookmark(state: State<'_, AppState>, bookmark: Bookmark) -> Result<Bookmark, String> {
    state
        .storage
        .create_bookmark(&bookmark)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_bookmark(state: State<'_, AppState>, bookmark_id: String) -> Result<(), String> {
    state
        .storage
        .delete_bookmark(&bookmark_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_pdf_ink_page(
    state: State<'_, AppState>,
    book_id: String,
    page_index: u32,
) -> Result<PdfInkPage, String> {
    state
        .storage
        .get_pdf_ink_page(&book_id, page_index)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_pdf_ink_page(state: State<'_, AppState>, page: PdfInkPage) -> Result<PdfInkPage, String> {
    state
        .storage
        .save_pdf_ink_page(&page)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn clear_pdf_ink_page(
    state: State<'_, AppState>,
    book_id: String,
    page_index: u32,
) -> Result<(), String> {
    state
        .storage
        .clear_pdf_ink_page(&book_id, page_index)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_book_style_override(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<Option<BookStyleOverride>, String> {
    state
        .storage
        .get_book_style_override(&book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_book_style_override(
    state: State<'_, AppState>,
    override_cfg: BookStyleOverride,
) -> Result<BookStyleOverride, String> {
    state
        .storage
        .save_book_style_override(&override_cfg)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_book_style_override(state: State<'_, AppState>, book_id: String) -> Result<(), String> {
    state
        .storage
        .delete_book_style_override(&book_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_text_rules(
    state: State<'_, AppState>,
    book_id: Option<String>,
) -> Result<Vec<TextRule>, String> {
    state
        .storage
        .list_text_rules(book_id.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn upsert_text_rule(state: State<'_, AppState>, rule: TextRule) -> Result<TextRule, String> {
    state
        .storage
        .upsert_text_rule(&rule)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_text_rule(state: State<'_, AppState>, rule_id: String) -> Result<(), String> {
    state
        .storage
        .delete_text_rule(&rule_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_custom_fonts(state: State<'_, AppState>) -> Result<Vec<CustomFont>, String> {
    state.storage.list_custom_fonts().map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_and_import_font(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<CustomFont>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Import Font Kustom (.ttf, .otf, .woff, .woff2)")
        .add_filter("Font Files", &["ttf", "otf", "woff", "woff2"])
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    state
        .storage
        .import_custom_font(path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_custom_font(state: State<'_, AppState>, font_id: String) -> Result<(), String> {
    state
        .storage
        .delete_custom_font(&font_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn record_reading_heartbeat(
    state: State<'_, AppState>,
    book_id: String,
    date_ymd: String,
    delta_seconds: i64,
    device_id: Option<String>,
) -> Result<i64, String> {
    state
        .storage
        .record_reading_heartbeat(&book_id, &date_ymd, delta_seconds, device_id.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_reading_stats(
    state: State<'_, AppState>,
    today_ymd: String,
    range_days: Option<u32>,
    book_id: Option<String>,
    custom_start_ymd: Option<String>,
    custom_end_ymd: Option<String>,
) -> Result<ReadingStatsSummary, String> {
    state
        .storage
        .get_reading_stats_with_range(
            &today_ymd,
            range_days.unwrap_or(30),
            custom_start_ymd.as_deref(),
            custom_end_ymd.as_deref(),
            book_id.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn mark_book_status(
    state: State<'_, AppState>,
    book_id: String,
    status: String,
) -> Result<(), String> {
    state
        .storage
        .mark_book_status(&book_id, &status)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_annotations(
    app: AppHandle,
    state: State<'_, AppState>,
    book_id: Option<String>,
    format: String,
    bundle_zip: Option<bool>,
) -> Result<Option<usize>, String> {
    let fmt = format.trim().to_ascii_lowercase();
    let ext = if bundle_zip.unwrap_or(false) {
        "zip".to_string()
    } else {
        fmt.clone()
    };
    let stamp = Utc::now().format("%Y%m%d");
    let default_name = format!("haread-notes-{stamp}.{ext}");

    let dest = app
        .dialog()
        .file()
        .set_title("Ekspor Catatan & Sorotan")
        .set_file_name(&default_name)
        .add_filter("Export File", &[ext.as_str()])
        .blocking_save_file();

    let Some(fp) = dest else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    state
        .storage
        .export_annotations(book_id.as_deref(), &fmt, path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_and_import_annotations(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ImportReport>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Impor Catatan & Sorotan (.json / .csv)")
        .add_filter("Annotations", &["json", "csv"])
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    state
        .storage
        .import_annotations_from_file(path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_binary_export(
    app: AppHandle,
    default_name: String,
    extension: String,
    data_base64: String,
) -> Result<bool, String> {
    let dest = app
        .dialog()
        .file()
        .set_title("Simpan Kartu Kutipan")
        .set_file_name(&default_name)
        .add_filter("Image", &[extension.as_str()])
        .blocking_save_file();

    let Some(fp) = dest else {
        return Ok(false);
    };
    let Some(path) = fp.as_path() else {
        return Ok(false);
    };

    let raw_b64 = data_base64
        .split_once(',')
        .map(|(_, b)| b)
        .unwrap_or(&data_base64);
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(raw_b64.trim())
        .map_err(|e| format!("Gagal decode gambar: {e}"))?;
    fs::write(path, bytes).map_err(|e| format!("Gagal menyimpan berkas: {e}"))?;
    Ok(true)
}

#[tauri::command]
async fn export_book_hdz(
    app: AppHandle,
    state: State<'_, AppState>,
    book_id: String,
) -> Result<bool, String> {
    let book_title = state
        .storage
        .get_book(&book_id)
        .ok()
        .flatten()
        .map(|b| b.title)
        .unwrap_or_else(|| "book".to_string());
    let safe_name: String = book_title
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, ' ' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .take(56)
        .collect();
    let default_name = format!("{}.hdz", safe_name.trim());

    let dest = app
        .dialog()
        .file()
        .set_title("Ekspor Paket Portabel .hdz")
        .set_file_name(&default_name)
        .add_filter("haread Book Archive", &["hdz"])
        .blocking_save_file();

    let Some(fp) = dest else {
        return Ok(false);
    };
    let Some(path) = fp.as_path() else {
        return Ok(false);
    };

    state
        .storage
        .export_book_hdz(&book_id, path)
        .map(|()| true)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_and_inspect_hdz(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<HdzInspectReport>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Impor Paket Portabel .hdz")
        .add_filter("haread Book Archive", &["hdz"])
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    state
        .storage
        .inspect_book_hdz(path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn inspect_book_hdz_path(
    state: State<'_, AppState>,
    source_path: String,
) -> Result<HdzInspectReport, String> {
    state
        .storage
        .inspect_book_hdz(std::path::Path::new(&source_path))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn import_book_hdz_path(
    state: State<'_, AppState>,
    source_path: String,
    conflict_policy: Option<String>,
) -> Result<ImportReport, String> {
    let policy = conflict_policy
        .as_deref()
        .map(HdzConflictPolicy::parse)
        .unwrap_or_default();
    state
        .storage
        .import_book_hdz_with_policy(std::path::Path::new(&source_path), policy)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_and_import_hdz(
    app: AppHandle,
    state: State<'_, AppState>,
    conflict_policy: Option<String>,
) -> Result<Option<ImportReport>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Impor Paket Portabel .hdz")
        .add_filter("haread Book Archive", &["hdz"])
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    let policy = conflict_policy
        .as_deref()
        .map(HdzConflictPolicy::parse)
        .unwrap_or_default();
    state
        .storage
        .import_book_hdz_with_policy(path, policy)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_snapshots(state: State<'_, AppState>) -> Result<Vec<SnapshotInfo>, String> {
    state.storage.list_snapshots().map_err(|e| e.to_string())
}

#[tauri::command]
fn create_snapshot(state: State<'_, AppState>) -> Result<SnapshotInfo, String> {
    let limit = state
        .storage
        .get_settings()
        .map(|s| s.auto_snapshot_limit)
        .unwrap_or(30);
    state
        .storage
        .create_snapshot(limit)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn restore_snapshot(state: State<'_, AppState>, file_name: String) -> Result<(), String> {
    state
        .storage
        .restore_snapshot(&file_name)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_snapshot(state: State<'_, AppState>, file_name: String) -> Result<(), String> {
    state
        .storage
        .delete_snapshot(&file_name)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_full_backup(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<u64>, String> {
    let stamp = Utc::now().format("%Y%m%d");
    let dest = app
        .dialog()
        .file()
        .set_title("Ekspor Backup Lengkap Vault haread")
        .set_file_name(format!("haread-backup-{stamp}.zip"))
        .add_filter("Backup Archive", &["zip"])
        .blocking_save_file();

    let Some(fp) = dest else {
        return Ok(None);
    };
    let Some(path) = fp.as_path() else {
        return Ok(None);
    };

    state
        .storage
        .export_full_vault_backup(path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_and_restore_full_backup(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Pulihkan Backup Lengkap Vault haread")
        .add_filter("Backup Archive", &["zip"])
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(false);
    };
    let Some(path) = fp.as_path() else {
        return Ok(false);
    };

    state
        .storage
        .restore_full_vault_backup(path)
        .map(|()| true)
        .map_err(|e| e.to_string())
}

fn resolve_default_vault_dir() -> PathBuf {
    if let Some(proj_dirs) = ProjectDirs::from("app", "haread", "haread") {
        proj_dirs.data_local_dir().join("vault")
    } else {
        std::env::temp_dir().join("haread-vault")
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let vault_dir = resolve_default_vault_dir();
    let storage = Arc::new(
        StorageEngine::open_in_vault(&vault_dir)
            .expect("Gagal menginisialisasi local vault & SQLite FTS5 haread"),
    );

    // Automated startup WAL-safe snapshot (at most once per calendar day to keep startups fast)
    if let Ok(settings) = storage.get_settings()
        && settings.auto_snapshot_limit > 0
    {
        let today_prefix = format!("haread-snapshot-{}", Utc::now().format("%Y%m%d"));
        let has_today = storage
            .list_snapshots()
            .map(|list| list.iter().any(|s| s.file_name.starts_with(&today_prefix)))
            .unwrap_or(false);
        if !has_today {
            let _ = storage.create_snapshot(settings.auto_snapshot_limit);
        }
    }

    let pool = Arc::new(BookSessionPool::new());

    let protocol_storage = Arc::clone(&storage);
    let protocol_pool = Arc::clone(&pool);

    let app_state = AppState {
        storage,
        pool,
        vault_dir,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(app_state)
        .register_uri_scheme_protocol("haread", move |_ctx, request| {
            protocol::handle_haread_protocol(&protocol_storage, &protocol_pool, &request)
        })
        .setup(|app| {
            let _main = app.get_webview_window("main");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            list_books,
            list_deleted_books,
            search_books,
            import_book_paths,
            pick_and_import_books,
            open_book,
            close_book,
            read_book_raw_bytes,
            get_book_section,
            search_in_book,
            save_book_cover,
            toggle_book_favorite,
            toggle_book_pinned,
            delete_book,
            restore_book,
            list_shelves,
            create_shelf,
            delete_shelf,
            assign_book_to_shelf,
            remove_book_from_shelf,
            list_shelf_books,
            get_reading_progress,
            list_all_progress,
            save_reading_progress,
            get_settings,
            save_settings,
            list_free_ai_presets,
            // Phase 2 IPC Commands
            list_notes,
            upsert_note,
            delete_note,
            list_note_tags,
            render_note_preview,
            list_bookmarks,
            create_bookmark,
            delete_bookmark,
            get_pdf_ink_page,
            save_pdf_ink_page,
            clear_pdf_ink_page,
            get_book_style_override,
            save_book_style_override,
            delete_book_style_override,
            list_text_rules,
            upsert_text_rule,
            delete_text_rule,
            list_custom_fonts,
            pick_and_import_font,
            delete_custom_font,
            record_reading_heartbeat,
            get_reading_stats,
            mark_book_status,
            export_annotations,
            pick_and_import_annotations,
            save_binary_export,
            export_book_hdz,
            pick_and_inspect_hdz,
            inspect_book_hdz_path,
            import_book_hdz_path,
            pick_and_import_hdz,
            list_snapshots,
            create_snapshot,
            restore_snapshot,
            delete_snapshot,
            export_full_backup,
            pick_and_restore_full_backup,
        ])
        .run(tauri::generate_context!())
        .expect("error while running haread desktop application");
}
