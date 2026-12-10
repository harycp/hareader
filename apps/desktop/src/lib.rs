//! Tauri v2 desktop host registering the `haread://` streaming protocol and Phase 1 / 1.5 IPC commands.

mod protocol;
mod session;

use std::{path::PathBuf, sync::Arc};

use directories::ProjectDirs;
use haread_formats::{BookSearchMatch, SectionPayload};
use haread_models::{Book, ReadingProgress, Shelf, UserSettings};
use haread_services::{AiProviderPreset, default_free_ai_presets};
use haread_storage::StorageEngine;
use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::session::{
    BookSessionPool, OpenedBookSession, default_protocol_origin, import_book_into_vault,
    load_rewritten_section, open_book_session, save_book_cover_from_data_url, search_open_book,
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

#[tauri::command]
fn import_book_paths(state: State<'_, AppState>, paths: Vec<String>) -> Result<Vec<Book>, String> {
    let mut imported = Vec::new();
    let mut errors = Vec::new();
    for raw in paths {
        let p = PathBuf::from(&raw);
        match import_book_into_vault(&state.storage, &p) {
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
                "xhtml", "mhtml", "mht", "fb2",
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
            match import_book_into_vault(&state.storage, path) {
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running haread desktop application");
}
