//! PostgreSQL adapter scaffold for manual authentication (`database/migrations/001_initial_schema.sql`).
//! Concrete SQL persistence queries are wired in Phase 3 (Cloud Auth & Sync).

use uuid::Uuid;

use crate::{
    domain::auth::User,
    modules::auth::ports::AuthStore,
    pkg::error::{AppError, AppResult, ErrorReason},
};

#[derive(Debug, Clone, Default)]
pub struct PostgresAuthRepository;

impl AuthStore for PostgresAuthRepository {
    async fn find_user_by_email(&self, _email: &str) -> AppResult<Option<(User, String)>> {
        Err(AppError::service_unavailable(
            ErrorReason::ServiceUnavailable,
            "Koneksi PostgreSQL untuk autentikasi manual akan diaktifkan pada Phase 3",
        ))
    }

    async fn create_user(
        &self,
        _user_id: Uuid,
        _email: &str,
        _password_hash: &str,
        _display_name: &str,
    ) -> AppResult<User> {
        Err(AppError::service_unavailable(
            ErrorReason::ServiceUnavailable,
            "Koneksi PostgreSQL untuk registrasi pengguna akan diaktifkan pada Phase 3",
        ))
    }
}
