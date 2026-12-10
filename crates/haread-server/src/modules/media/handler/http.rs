//! Axum HTTP routes for `/api/v1/media/*`.

use axum::{Json, Router, extract::State, routing::post};

use crate::{
    AppState,
    domain::media::{SignCoverUploadInput, UploadSignatureResponse},
    modules::media::usecase::sign_upload,
    pkg::{
        error::AppResult,
        middleware::{auth_guard::AuthUserContext, correlation_id::CorrelationId},
        response::ApiResponse,
    },
};

pub fn routes() -> Router<AppState> {
    Router::new().route("/cloudinary-sign", post(sign_cover_upload_handler))
}

async fn sign_cover_upload_handler(
    State(state): State<AppState>,
    auth_user: AuthUserContext,
    correlation_id: CorrelationId,
    Json(input): Json<SignCoverUploadInput>,
) -> AppResult<ApiResponse<UploadSignatureResponse>> {
    let data = sign_upload::sign_cover_upload(&state.cloudinary, auth_user.user_id, input)?;
    Ok(ApiResponse::ok(
        data,
        "Tanda tangan unggah sampul Cloudinary berhasil dibuat",
        correlation_id.as_str(),
    ))
}
