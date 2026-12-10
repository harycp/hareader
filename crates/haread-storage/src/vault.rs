use haread_models::{HareadError, HareadResult};
use std::fs;
use std::path::{Path, PathBuf};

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

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn database_path(&self) -> PathBuf {
        self.root.join("haread.db")
    }

    pub fn books_dir(&self) -> PathBuf {
        self.root.join("books")
    }

    pub fn covers_dir(&self) -> PathBuf {
        self.root.join("covers")
    }

    pub fn fonts_dir(&self) -> PathBuf {
        self.root.join("fonts")
    }

    pub fn dicts_dir(&self) -> PathBuf {
        self.root.join("dicts")
    }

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
}
