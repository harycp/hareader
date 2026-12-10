//! Persistence port for manual authentication entities (`users`, `auth_sessions`, `auth_otps`).

use std::future::Future;

use uuid::Uuid;

use crate::{domain::auth::User, pkg::error::AppResult};

pub trait AuthStore: Send + Sync + Clone + 'static {
    fn find_user_by_email(
        &self,
        email: &str,
    ) -> impl Future<Output = AppResult<Option<(User, String)>>> + Send;

    fn create_user(
        &self,
        user_id: Uuid,
        email: &str,
        password_hash: &str,
        display_name: &str,
    ) -> impl Future<Output = AppResult<User>> + Send;
}
