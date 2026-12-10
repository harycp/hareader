//! Safe local filesystem vault for books, covers, fonts, dictionaries, and snapshots.
//! Enforces strict path containment via `LocalVault::validate_child_path`.

use std::{
    fs,
    path::{Path, PathBuf},
};

use haread_models::{HareadError, HareadResult};

const COVER_EXTENSIONS: [&str; 5] = ["webp", "jpg", "jpeg", "png", "gif"];

/// Manages the local filesystem vault for books, covers, fonts, dictionaries, and snapshots.
#[derive(Debug, Clone)]
pub struct LocalVault {
    root: PathBuf,
}

impl LocalVault {
    pub fn open(root: impl AsRef<Path>) -> HareadResult<Self> {
        let root = root.as_ref().to_path_buf();
        let subdirs = ["books", "covers", "fonts", "dicts", "snapshots", "cache"];
        fs::create_dir_all(&root)?;
        for sub in subdirs {
            fs::create_dir_all(root.join(sub))?;
        }
        Ok(Self { root })
    }

    #[must_use]
    pub fn root(&self) -> &Path {
        &self.root
    }

    #[must_use]
    pub fn database_path(&self) -> PathBuf {
        self.root.join("haread.db")
    }

    #[must_use]
    pub fn books_dir(&self) -> PathBuf {
        self.root.join("books")
    }

    #[must_use]
    pub fn covers_dir(&self) -> PathBuf {
        self.root.join("covers")
    }

    #[must_use]
    pub fn fonts_dir(&self) -> PathBuf {
        self.root.join("fonts")
    }

    #[must_use]
    pub fn dicts_dir(&self) -> PathBuf {
        self.root.join("dicts")
    }

    #[must_use]
    pub fn snapshots_dir(&self) -> PathBuf {
        self.root.join("snapshots")
    }

    pub fn validate_child_path(&self, candidate: &Path) -> HareadResult<PathBuf> {
        let canonical_root = self
            .root
            .canonicalize()
            .map_err(|e| HareadError::IoError(e.to_string()))?;
        let canonical_candidate = candidate
            .canonicalize()
            .map_err(|e| HareadError::IoError(e.to_string()))?;

        if !canonical_candidate.starts_with(&canonical_root) {
            return Err(HareadError::Unauthorized(
                "Akses path di luar direktori vault ditolak".to_string(),
            ));
        }
        Ok(canonical_candidate)
    }

    /// Copies a source book file into `vault/books/<book_id>.<ext>` and validates containment.
    pub fn import_book_file(
        &self,
        book_id: &str,
        ext: &str,
        source: &Path,
    ) -> HareadResult<PathBuf> {
        validate_safe_id(book_id)?;
        let clean_ext = sanitize_ext(ext);
        let target = self.books_dir().join(format!("{book_id}.{clean_ext}"));
        fs::copy(source, &target).map_err(|e| HareadError::IoError(e.to_string()))?;
        self.validate_child_path(&target)
    }

    /// Writes extracted cover image bytes into `vault/covers/<book_id>.<ext>`.
    pub fn save_cover_bytes(
        &self,
        book_id: &str,
        ext: &str,
        bytes: &[u8],
    ) -> HareadResult<PathBuf> {
        validate_safe_id(book_id)?;
        let clean_ext = sanitize_ext(ext);
        let target = self.covers_dir().join(format!("{book_id}.{clean_ext}"));
        fs::write(&target, bytes).map_err(|e| HareadError::IoError(e.to_string()))?;
        self.validate_child_path(&target)
    }

    /// Locates an existing local cover file for `book_id` inside `vault/covers/`.
    #[must_use]
    pub fn find_cover_file(&self, book_id: &str) -> Option<PathBuf> {
        if validate_safe_id(book_id).is_err() {
            return None;
        }
        for ext in COVER_EXTENSIONS {
            let candidate = self.covers_dir().join(format!("{book_id}.{ext}"));
            if candidate.is_file()
                && let Ok(safe) = self.validate_child_path(&candidate)
            {
                return Some(safe);
            }
        }
        None
    }

    /// Permanently deletes book file and local cover from the vault after containment checks.
    pub fn remove_book_files(&self, book_id: &str, local_path: Option<&str>) -> HareadResult<()> {
        if let Some(p) = local_path {
            let path = Path::new(p);
            if path.is_file()
                && let Ok(safe) = self.validate_child_path(path)
            {
                let _ = fs::remove_file(safe);
            }
        }
        if let Some(cover) = self.find_cover_file(book_id) {
            let _ = fs::remove_file(cover);
        }
        Ok(())
    }
}

fn validate_safe_id(id: &str) -> HareadResult<()> {
    let valid = !id.is_empty()
        && id.len() <= 128
        && id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_');
    if !valid {
        return Err(HareadError::Unauthorized(
            "ID buku mengandung karakter tidak valid".to_string(),
        ));
    }
    Ok(())
}

fn sanitize_ext(ext: &str) -> String {
    let cleaned: String = ext
        .trim()
        .trim_start_matches('.')
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect();
    if cleaned.is_empty() {
        "bin".to_string()
    } else {
        cleaned
    }
}
