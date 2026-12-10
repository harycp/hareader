//! Axum HTTP routes for `/api/v1/auth/*`.

use axum::{Json, Router, extract::State, routing::post};

use crate::{
    AppState,
    domain::auth::{OtpDispatchedResponse, SendOtpInput},
    modules::auth::usecase::otp_flow,
    pkg::{error::AppResult, middleware::correlation_id::CorrelationId, response::ApiResponse},
};

pub fn routes() -> Router<AppState> {
    Router::new().route("/send-otp", post(send_otp_handler))
}

async fn send_otp_handler(
    State(state): State<AppState>,
    correlation_id: CorrelationId,
    Json(input): Json<SendOtpInput>,
) -> AppResult<ApiResponse<OtpDispatchedResponse>> {
    let data = otp_flow::send_otp(&state.cache, &state.mailer, input).await?;
    Ok(ApiResponse::ok(
        data,
        "Kode verifikasi OTP telah dikirim ke email Anda",
        correlation_id.as_str(),
    ))
}
