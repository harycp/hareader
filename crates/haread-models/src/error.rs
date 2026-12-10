use thiserror::Error;

/// Unified domain error type shared across haread crates.
#[derive(Debug, Error)]
pub enum HareadError {
    #[error("Format buku tidak didukung: {0}")]
    UnsupportedFormat(String),

    #[error("Gagal mem-parsing buku: {0}")]
    ParseError(String),

    #[error("Buku terkunci password atau DRM: {0}")]
    EncryptedBook(String),

    #[error("Entitas tidak ditemukan: {0}")]
    NotFound(String),

    #[error("Kesalahan database lokal: {0}")]
    StorageError(String),

    #[error("Kesalahan I/O file: {0}")]
    IoError(String),

    #[error("Kesalahan sinkronisasi: {0}")]
    SyncError(String),

    #[error("Kesalahan layanan eksternal/jaringan: {0}")]
    ServiceError(String),

    #[error("Akses tidak terotorisasi: {0}")]
    Unauthorized(String),

    #[error("Input tidak valid: {0}")]
    ValidationError(String),
}

impl From<std::io::Error> for HareadError {
    fn from(err: std::io::Error) -> Self {
        Self::IoError(err.to_string())
    }
}

impl From<serde_json::Error> for HareadError {
    fn from(err: serde_json::Error) -> Self {
        Self::ParseError(err.to_string())
    }
}

pub type HareadResult<T> = Result<T, HareadError>;
