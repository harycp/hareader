//! Zero-copy `haread://` custom URI protocol handler for covers, fonts, sections, assets, comic pages, and raw PDFs.

use std::fs;

use haread_formats::guess_mime_type;
use haread_storage::StorageEngine;
use tauri::http::{self, HeaderValue, Request, Response, StatusCode};

use crate::session::{
    BookSessionPool, default_protocol_origin, load_rewritten_section, resolve_book_vault_path,
};

/// Handles all requests routed to the `haread://` custom protocol:
/// - `/cover/<book_id>`
/// - `/font/<file_name>`
/// - `/book/<book_id>/section/<index>`
/// - `/book/<book_id>/asset/<relative_path>`
/// - `/book/<book_id>/page/<index>`
/// - `/book/<book_id>/raw`
pub fn handle_haread_protocol(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    request: &Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    let raw_path = percent_decode(request.uri().path());
    let segments: Vec<&str> = raw_path
        .trim_start_matches('/')
        .split('/')
        .filter(|s| !s.is_empty())
        .collect();

    match segments.as_slice() {
        ["cover", book_id] => serve_cover(storage, book_id),
        ["font", file_name] => serve_font(storage, file_name),
        ["book", book_id, "section", idx_str] => serve_section(storage, pool, book_id, idx_str),
        ["book", book_id, "page", idx_str] => serve_fixed_page(storage, pool, book_id, idx_str),
        ["book", book_id, "raw"] => serve_raw_book(storage, book_id),
        ["book", book_id, "asset", rest @ ..] if !rest.is_empty() => {
            let asset_path = rest.join("/");
            serve_asset(storage, pool, book_id, &asset_path)
        }
        _ => error_response(
            StatusCode::NOT_FOUND,
            &format!("Route haread:// tidak dikenal: {raw_path}"),
        ),
    }
}

fn serve_cover(storage: &StorageEngine, book_id: &str) -> Response<Vec<u8>> {
    let Some(cover_path) = storage.vault().find_cover_file(book_id) else {
        return error_response(StatusCode::NOT_FOUND, "Cover tidak ditemukan");
    };
    match fs::read(&cover_path) {
        Ok(bytes) => {
            let mime = guess_mime_type(&cover_path.to_string_lossy());
            ok_response(bytes, mime, true)
        }
        Err(err) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            &format!("Gagal membaca cover: {err}"),
        ),
    }
}

fn serve_font(storage: &StorageEngine, file_name: &str) -> Response<Vec<u8>> {
    let Some(font_path) = storage.vault().find_font_file(file_name) else {
        return error_response(StatusCode::NOT_FOUND, "Berkas font tidak ditemukan");
    };
    match fs::read(&font_path) {
        Ok(bytes) => {
            let mime = guess_mime_type(&font_path.to_string_lossy());
            ok_response(bytes, mime, true)
        }
        Err(err) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            &format!("Gagal membaca font: {err}"),
        ),
    }
}

fn serve_section(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    book_id: &str,
    idx_str: &str,
) -> Response<Vec<u8>> {
    let Ok(index) = idx_str.parse::<usize>() else {
        return error_response(StatusCode::BAD_REQUEST, "Index section tidak valid");
    };
    match load_rewritten_section(storage, pool, book_id, index, default_protocol_origin()) {
        Ok(payload) => ok_response(payload.html.into_bytes(), "text/html; charset=utf-8", false),
        Err(err) => error_response(StatusCode::NOT_FOUND, &err.to_string()),
    }
}

fn serve_asset(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    book_id: &str,
    asset_path: &str,
) -> Response<Vec<u8>> {
    let doc = match pool.get_or_open(storage, book_id) {
        Ok(d) => d,
        Err(err) => return error_response(StatusCode::NOT_FOUND, &err.to_string()),
    };
    match doc.load_asset(asset_path) {
        Ok(asset) => ok_response(asset.data, &asset.mime_type, true),
        Err(err) => error_response(StatusCode::NOT_FOUND, &err.to_string()),
    }
}

fn serve_fixed_page(
    storage: &StorageEngine,
    pool: &BookSessionPool,
    book_id: &str,
    idx_str: &str,
) -> Response<Vec<u8>> {
    let Ok(page) = idx_str.parse::<usize>() else {
        return error_response(StatusCode::BAD_REQUEST, "Index halaman tidak valid");
    };
    let doc = match pool.get_or_open(storage, book_id) {
        Ok(d) => d,
        Err(err) => return error_response(StatusCode::NOT_FOUND, &err.to_string()),
    };
    match doc.render_fixed_page(page, 1.0) {
        Ok(rendered) => ok_response(rendered.image_bytes, &rendered.mime_type, true),
        Err(err) => error_response(StatusCode::NOT_FOUND, &err.to_string()),
    }
}

fn serve_raw_book(storage: &StorageEngine, book_id: &str) -> Response<Vec<u8>> {
    let path = match resolve_book_vault_path(storage, book_id) {
        Ok(p) => p,
        Err(err) => return error_response(StatusCode::NOT_FOUND, &err.to_string()),
    };
    match fs::read(&path) {
        Ok(bytes) => {
            let mime = guess_mime_type(&path.to_string_lossy());
            ok_response(bytes, mime, true)
        }
        Err(err) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            &format!("Gagal membaca berkas buku: {err}"),
        ),
    }
}

fn ok_response(body: Vec<u8>, content_type: &str, cacheable: bool) -> Response<Vec<u8>> {
    let mut builder = Response::builder()
        .status(StatusCode::OK)
        .header(http::header::CONTENT_TYPE, content_type)
        .header(
            http::header::ACCESS_CONTROL_ALLOW_ORIGIN,
            HeaderValue::from_static("*"),
        );
    if cacheable {
        builder = builder.header(
            http::header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=86400"),
        );
    }
    builder
        .body(body)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

fn error_response(status: StatusCode, message: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(http::header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .header(
            http::header::ACCESS_CONTROL_ALLOW_ORIGIN,
            HeaderValue::from_static("*"),
        )
        .body(message.as_bytes().to_vec())
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let Ok(hex_str) = std::str::from_utf8(&bytes[i + 1..i + 3])
            && let Ok(val) = u8::from_str_radix(hex_str, 16)
        {
            out.push(val);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}
