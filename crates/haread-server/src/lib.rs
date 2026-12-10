//! `haread-server` — Clean Architecture Gateway API for haread (Desktop & Android).
//!
//! # Layer Boundaries (enforced by `tests/architecture_boundaries.rs`)
//! - `domain/` — Pure entities & DTOs (zero HTTP, DB, cache, or external driver imports).
//! - `modules/<feature>/usecase/` — Pure business orchestration depending only on ports.
//! - `modules/<feature>/handler/` — Thin Axum HTTP adapters calling `usecase/` (never `repository/`).
//! - `modules/<feature>/repository/` — Database adapters implementing `ports.rs` (zero HTTP imports).
//! - `pkg/` — Shared infrastructure primitives (`cache`, `error`, `mailer`, `middleware`, `response`, `security`, `storage`).

pub mod config;
pub mod domain;
pub mod modules;
pub mod pkg;

use axum::{Router, extract::DefaultBodyLimit, middleware};
use tower_http::{catch_panic::CatchPanicLayer, cors::CorsLayer, trace::TraceLayer};

use crate::{
    config::AppConfig,
    pkg::{
        cache::HybridCache, error::AppResult, mailer::AppMailer,
        middleware::correlation_id::correlation_id_middleware, storage::CloudinaryClient,
    },
};

const MAX_HTTP_BODY_BYTES: usize = 28 * 1024 * 1024;

#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub cache: HybridCache,
    pub mailer: AppMailer,
    pub cloudinary: CloudinaryClient,
}

impl AppState {
    pub fn from_config(config: AppConfig) -> AppResult<Self> {
        let cache = HybridCache::from_config(&config.redis)?;
        let mailer = AppMailer::from_config(&config.smtp);
        let cloudinary = CloudinaryClient::from_config(&config.cloudinary)?;
        Ok(Self {
            config,
            cache,
            mailer,
            cloudinary,
        })
    }
}

pub fn build_router(state: AppState) -> Router {
    let api_v1 = Router::new()
        .nest("/auth", modules::auth::handler::routes())
        .nest("/media", modules::media::handler::routes())
        .nest("/mail", modules::mail::handler::routes());

    Router::new()
        .merge(modules::system::handler::routes())
        .nest("/api/v1", api_v1)
        .layer(DefaultBodyLimit::max(MAX_HTTP_BODY_BYTES))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .layer(CatchPanicLayer::new())
        .layer(middleware::from_fn(correlation_id_middleware))
        .with_state(state)
}
