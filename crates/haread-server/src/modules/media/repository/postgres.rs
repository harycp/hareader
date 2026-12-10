//! PostgreSQL adapter scaffold for updating Cloudinary cover URLs on `books`.

use uuid::Uuid;

use crate::{
    modules::media::ports::MediaStore,
    pkg::error::{AppError, AppResult, ErrorReason},
};

#[derive(Debug, Clone, Default)]
pub struct PostgresMediaRepository;

impl MediaStore for PostgresMediaRepository {
    async fn update_book_cover(
        &self,
        _user_id: Uuid,
        _book_id: Uuid,
        _cover_url: &str,
        _cover_public_id: &str,
    ) -> AppResult<()> {
        Err(AppError::service_unavailable(
            ErrorReason::ServiceUnavailable,
            "Koneksi PostgreSQL untuk metadata sampul akan diaktifkan pada Phase 3",
        ))
    }
}
