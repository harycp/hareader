//! Client-side HTTP adapters for `haread-server` Gateway API and free-tier BYO AI presets.

use haread_models::{
    AuthTokens, CloudinaryUploadSignature, HareadError, HareadResult, LoginPayload,
    RegisterPayload, SendOtpPayload, VerifyOtpPayload,
};
use reqwest::Client;
use serde::{Deserialize, Serialize};

/// Unified JSON response envelope matching `haread-server`'s `pkg::response::ApiResponse<T>`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiEnvelope<T> {
    pub success: bool,
    pub code: u16,
    pub status: serde_json::Value,
    pub message: String,
    pub correlation_id: String,
    pub data: Option<T>,
}

/// Client configuration pointing strictly to the haread Gateway API.
/// Database credentials, JWT secrets, Gmail SMTP, Upstash Redis, Cloudinary API secret,
/// and Cloudflare R2 secrets live exclusively server-side in `haread-server`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiGatewayConfig {
    pub api_base_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataLookupRequest {
    pub isbn: Option<String>,
    pub title: Option<String>,
    pub author: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataLookupResponse {
    pub source: String,
    pub cached: bool,
    pub title: Option<String>,
    pub author: Option<String>,
    pub publisher: Option<String>,
    pub description: Option<String>,
    pub isbn: Option<String>,
    pub cover_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SendToKindleRequest {
    pub kindle_email: String,
    pub filename: String,
    pub mime_type: String,
    pub content_base64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct R2PresignResponse {
    pub url: String,
    pub object_key: String,
    pub expires_in_seconds: u64,
}

/// Unified client for haread Gateway API:
/// - Manual JWT/OTP Auth (backed by PostgreSQL + Gmail SMTP + Upstash Redis)
/// - Cloudinary signed cover uploads
/// - Cloudflare R2 presigned book binary sync
/// - Cached metadata lookup & Send-to-Kindle
pub struct HareadApiClient {
    http: Client,
    config: ApiGatewayConfig,
}

impl HareadApiClient {
    #[must_use]
    pub fn new(config: ApiGatewayConfig) -> Self {
        Self {
            http: Client::new(),
            config,
        }
    }

    fn endpoint(&self, path: &str) -> String {
        format!(
            "{}/{}",
            self.config.api_base_url.trim_end_matches('/'),
            path.trim_start_matches('/')
        )
    }

    pub async fn register(&self, payload: &RegisterPayload) -> HareadResult<AuthTokens> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/auth/register"))
            .json(payload)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "auth/register").await
    }

    pub async fn login(&self, payload: &LoginPayload) -> HareadResult<AuthTokens> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/auth/login"))
            .json(payload)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "auth/login").await
    }

    pub async fn send_otp(&self, payload: &SendOtpPayload) -> HareadResult<serde_json::Value> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/auth/send-otp"))
            .json(payload)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "auth/send-otp").await
    }

    pub async fn verify_otp(&self, payload: &VerifyOtpPayload) -> HareadResult<serde_json::Value> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/auth/verify-otp"))
            .json(payload)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "auth/verify-otp").await
    }

    pub async fn request_cover_upload_signature(
        &self,
        access_token: &str,
        book_id: &str,
    ) -> HareadResult<CloudinaryUploadSignature> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/media/cloudinary-sign"))
            .bearer_auth(access_token)
            .json(&serde_json::json!({ "bookId": book_id }))
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "media/cloudinary-sign").await
    }

    pub async fn request_r2_presign_upload(
        &self,
        access_token: &str,
        book_id: &str,
        extension: &str,
    ) -> HareadResult<R2PresignResponse> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/storage/r2-presign-upload"))
            .bearer_auth(access_token)
            .json(&serde_json::json!({ "bookId": book_id, "extension": extension }))
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "storage/r2-presign-upload").await
    }

    pub async fn lookup_book_metadata(
        &self,
        access_token: &str,
        req: &MetadataLookupRequest,
    ) -> HareadResult<MetadataLookupResponse> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/books/metadata-lookup"))
            .bearer_auth(access_token)
            .json(req)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "books/metadata-lookup").await
    }

    pub async fn send_to_kindle(
        &self,
        access_token: &str,
        req: &SendToKindleRequest,
    ) -> HareadResult<serde_json::Value> {
        let resp = self
            .http
            .post(self.endpoint("/api/v1/mail/send-to-kindle"))
            .bearer_auth(access_token)
            .json(req)
            .send()
            .await
            .map_err(|e| HareadError::ServiceError(e.to_string()))?;
        unwrap_envelope(resp, "mail/send-to-kindle").await
    }
}

async fn unwrap_envelope<T: serde::de::DeserializeOwned>(
    resp: reqwest::Response,
    label: &str,
) -> HareadResult<T> {
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();

    if let Ok(envelope) = serde_json::from_str::<ApiEnvelope<T>>(&body) {
        if envelope.success {
            if let Some(data) = envelope.data {
                return Ok(data);
            }
        }
        return Err(HareadError::ServiceError(format!(
            "{label} failed ({} / {} [cid={}]): {}",
            envelope.code, envelope.status, envelope.correlation_id, envelope.message
        )));
    }

    if !status.is_success() {
        return Err(HareadError::ServiceError(format!(
            "{label} gateway error ({status}): {body}"
        )));
    }

    serde_json::from_str::<T>(&body).map_err(|e| HareadError::ServiceError(e.to_string()))
}

/// Built-in free-tier BYO AI provider presets (OpenAI-compatible SSE).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProviderPreset {
    pub id: &'static str,
    pub display_name: &'static str,
    pub base_url: &'static str,
    pub default_model: &'static str,
    pub free_tier_note: &'static str,
}

#[must_use]
pub fn default_free_ai_presets() -> Vec<AiProviderPreset> {
    vec![
        AiProviderPreset {
            id: "gemini",
            display_name: "Google Gemini (OpenAI Compat)",
            base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
            default_model: "gemini-2.5-flash",
            free_tier_note: "Free tier via Google AI Studio API Key",
        },
        AiProviderPreset {
            id: "groq",
            display_name: "Groq Cloud",
            base_url: "https://api.groq.com/openai/v1",
            default_model: "llama-3.3-70b-versatile",
            free_tier_note: "Free tier ultra-cepat dengan limit harian",
        },
        AiProviderPreset {
            id: "openrouter",
            display_name: "OpenRouter",
            base_url: "https://openrouter.ai/api/v1",
            default_model: "meta-llama/llama-3.3-70b-instruct:free",
            free_tier_note: "Banyak model berlabel :free",
        },
        AiProviderPreset {
            id: "ollama",
            display_name: "Ollama (Local Offline)",
            base_url: "http://127.0.0.1:11434/v1",
            default_model: "qwen2.5:7b",
            free_tier_note: "100% lokal, gratis & privat",
        },
    ]
}
