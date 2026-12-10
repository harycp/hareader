use directories::ProjectDirs;
use haread_models::{Book, Shelf, UserSettings};
use haread_services::{AiProviderPreset, default_free_ai_presets};
use haread_storage::StorageEngine;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Manager, State, http};

pub struct AppState {
    pub storage: Arc<StorageEngine>,
    pub vault_dir: PathBuf,
}

#[derive(Debug, Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
    pub vault_path: String,
    pub engine: String,
}

#[tauri::command]
fn get_app_info(state: State<'_, AppState>) -> AppInfo {
    AppInfo {
        name: "haread".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        vault_path: state.vault_dir.to_string_lossy().to_string(),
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
fn search_books(state: State<'_, AppState>, query: String) -> Result<Vec<Book>, String> {
    state
        .storage
        .search_books_fts(&query)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_shelves(state: State<'_, AppState>) -> Result<Vec<Shelf>, String> {
    state.storage.list_shelves().map_err(|e| e.to_string())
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
    let storage = StorageEngine::open_in_vault(&vault_dir)
        .expect("Gagal menginisialisasi local vault & SQLite FTS5 haread");

    let app_state = AppState {
        storage: Arc::new(storage),
        vault_dir,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(app_state)
        .register_uri_scheme_protocol("haread", |_ctx, request| {
            // Phase 1 will stream EPUB/PDF/Comic chapters & assets zero-copy from Rust here.
            let uri = request.uri().to_string();
            let body = format!(
                "{{\"status\":\"ready\",\"protocol\":\"haread://\",\"uri\":\"{}\"}}",
                uri.replace('"', "")
            );
            http::Response::builder()
                .status(http::StatusCode::OK)
                .header(http::header::CONTENT_TYPE, "application/json")
                .body(body.into_bytes())
                .unwrap()
        })
        .setup(|app| {
            let _main = app.get_webview_window("main");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            list_books,
            search_books,
            list_shelves,
            get_settings,
            save_settings,
            list_free_ai_presets,
        ])
        .run(tauri::generate_context!())
        .expect("error while running haread desktop application");
}
