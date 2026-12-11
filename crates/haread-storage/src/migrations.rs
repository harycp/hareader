use haread_models::{HareadError, HareadResult};
use rusqlite::Connection;

const INITIAL_SCHEMA_SQL: &str = r#"
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    description TEXT,
    md5 TEXT NOT NULL,
    partial_md5 TEXT,
    format TEXT NOT NULL,
    publisher TEXT,
    file_size INTEGER NOT NULL DEFAULT 0,
    page_count INTEGER NOT NULL DEFAULT 0,
    local_path TEXT,
    remote_object_key TEXT,
    cover_hash TEXT,
    cover_url TEXT,
    cover_public_id TEXT,
    charset TEXT,
    published_at TEXT,
    identifier TEXT,
    language TEXT,
    subject TEXT,
    rights TEXT,
    isbn TEXT,
    layout TEXT NOT NULL DEFAULT 'reflowable',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    last_opened_at TEXT,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_books_md5 ON books(md5);
CREATE INDEX IF NOT EXISTS idx_books_updated_at ON books(updated_at);
CREATE INDEX IF NOT EXISTS idx_books_deleted_at ON books(deleted_at);

CREATE TABLE IF NOT EXISTS shelves (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS shelf_books (
    shelf_id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    book_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (shelf_id, book_id),
    FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS collection_books (
    collection_id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (collection_id, book_id),
    FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_progress (
    book_id TEXT PRIMARY KEY,
    user_id TEXT,
    cfi TEXT,
    xpath TEXT,
    chapter_index INTEGER NOT NULL DEFAULT 0,
    chapter_href TEXT,
    chapter_title TEXT,
    percentage REAL NOT NULL DEFAULT 0.0,
    page INTEGER NOT NULL DEFAULT 0,
    snippet_text TEXT,
    device_id TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    user_id TEXT,
    chapter_title TEXT NOT NULL DEFAULT '',
    chapter_index INTEGER NOT NULL DEFAULT 0,
    quote_text TEXT NOT NULL DEFAULT '',
    cfi TEXT,
    range_json TEXT NOT NULL DEFAULT '{}',
    note_content TEXT NOT NULL DEFAULT '',
    content_format TEXT NOT NULL DEFAULT 'text',
    percentage REAL NOT NULL DEFAULT 0.0,
    highlight_style TEXT NOT NULL DEFAULT 'background',
    color_hex TEXT NOT NULL DEFAULT '#e5c07b',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notes_book_id ON notes(book_id);
CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at);

CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    user_id TEXT,
    cfi TEXT,
    xpath TEXT,
    label TEXT NOT NULL DEFAULT '',
    chapter_title TEXT NOT NULL DEFAULT '',
    percentage REAL NOT NULL DEFAULT 0.0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_book_id ON bookmarks(book_id);

CREATE TABLE IF NOT EXISTS vocab_words (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    user_id TEXT,
    word TEXT NOT NULL,
    sentence TEXT,
    definition TEXT,
    chapter_title TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_sessions (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    user_id TEXT,
    date_ymd TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    device_id TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reading_sessions_date ON reading_sessions(date_ymd);

CREATE TABLE IF NOT EXISTS plugins (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    plugin_type TEXT NOT NULL,
    display_name TEXT NOT NULL,
    icon TEXT,
    version TEXT NOT NULL,
    config_json TEXT NOT NULL DEFAULT '{}',
    script_sha256 TEXT NOT NULL,
    script_body TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS kv_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
    table_name TEXT PRIMARY KEY,
    last_pulled_at TEXT,
    last_pushed_at TEXT
);

-- Full-Text Search (FTS5) virtual tables for instant library & notes search
CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
    book_id UNINDEXED,
    title,
    author,
    description,
    publisher,
    isbn
);

CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
    note_id UNINDEXED,
    book_id UNINDEXED,
    quote_text,
    note_content,
    chapter_title
);
"#;

const MIGRATION_V2_TABLES_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS book_style_overrides (
    book_id TEXT PRIMARY KEY,
    user_id TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    style_json TEXT NOT NULL DEFAULT '{}',
    custom_css TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS text_rules (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    book_id TEXT,
    name TEXT NOT NULL DEFAULT '',
    pattern TEXT NOT NULL,
    replacement TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL DEFAULT 'replace',
    is_regex INTEGER NOT NULL DEFAULT 0,
    case_sensitive INTEGER NOT NULL DEFAULT 0,
    highlight_color TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_text_rules_book_id ON text_rules(book_id);
CREATE INDEX IF NOT EXISTS idx_text_rules_enabled ON text_rules(enabled);

CREATE TABLE IF NOT EXISTS custom_fonts (
    id TEXT PRIMARY KEY,
    family_name TEXT NOT NULL,
    file_name TEXT NOT NULL UNIQUE,
    format TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_book_chapter ON notes(book_id, chapter_index);
CREATE INDEX IF NOT EXISTS idx_notes_content_format ON notes(content_format);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reading_sessions_book_date
    ON reading_sessions(book_id, date_ymd);
"#;

pub fn run_migrations(conn: &Connection) -> HareadResult<()> {
    conn.execute_batch(INITIAL_SCHEMA_SQL)
        .map_err(|e| HareadError::StorageError(format!("Migration v1 failed: {e}")))?;

    if !is_migration_applied(conn, 1)? {
        conn.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'))",
            [],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    }

    if !is_migration_applied(conn, 2)? {
        ensure_column_exists(
            conn,
            "bookmarks",
            "chapter_index",
            "INTEGER NOT NULL DEFAULT 0",
        )?;
        ensure_column_exists(conn, "bookmarks", "page", "INTEGER NOT NULL DEFAULT 0")?;

        // Consolidate any duplicate (book_id, date_ymd) rows before adding the unique index.
        conn.execute_batch(
            r#"
            DELETE FROM reading_sessions
            WHERE rowid NOT IN (
                SELECT MIN(rowid) FROM reading_sessions GROUP BY book_id, date_ymd
            );
            "#,
        )
        .map_err(|e| HareadError::StorageError(format!("Migration v2 dedup failed: {e}")))?;

        conn.execute_batch(MIGRATION_V2_TABLES_SQL)
            .map_err(|e| HareadError::StorageError(format!("Migration v2 failed: {e}")))?;

        conn.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (2, datetime('now'))",
            [],
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    }

    Ok(())
}

fn is_migration_applied(conn: &Connection, version: i64) -> HareadResult<bool> {
    let applied: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM schema_migrations WHERE version = ?1",
            [version],
            |row| row.get(0),
        )
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    Ok(applied > 0)
}

fn ensure_column_exists(
    conn: &Connection,
    table: &str,
    column: &str,
    col_def: &str,
) -> HareadResult<()> {
    let pragma = format!("PRAGMA table_info({table})");
    let mut stmt = conn
        .prepare(&pragma)
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    let mut rows = stmt
        .query([])
        .map_err(|e| HareadError::StorageError(e.to_string()))?;
    while let Some(row) = rows
        .next()
        .map_err(|e| HareadError::StorageError(e.to_string()))?
    {
        let name: String = row
            .get(1)
            .map_err(|e| HareadError::StorageError(e.to_string()))?;
        if name.eq_ignore_ascii_case(column) {
            return Ok(());
        }
    }
    let alter = format!("ALTER TABLE {table} ADD COLUMN {column} {col_def}");
    conn.execute(&alter, [])
        .map_err(|e| HareadError::StorageError(format!("ALTER TABLE failed: {e}")))?;
    Ok(())
}
