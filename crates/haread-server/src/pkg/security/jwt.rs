//! Manual HS256 JWT access token issuance and verification using `secrecy::SecretString`.

use chrono::{Duration, Utc};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::pkg::error::{AppError, AppResult, ErrorReason};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessClaims {
    pub sub: String,
    pub email: String,
    pub iat: usize,
    pub exp: usize,
}

pub fn issue_access_token(
    user_id: Uuid,
    email: &str,
    secret: &SecretString,
    ttl_seconds: i64,
) -> AppResult<String> {
    let now = Utc::now();
    let exp = now + Duration::seconds(ttl_seconds);
    let claims = AccessClaims {
        sub: user_id.to_string(),
        email: email.to_string(),
        iat: now.timestamp() as usize,
        exp: exp.timestamp() as usize,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.expose_secret().as_bytes()),
    )
    .map_err(|err| AppError::internal(format!("JWT encode failed: {err}")))
}

pub fn verify_access_token(token: &str, secret: &SecretString) -> AppResult<AccessClaims> {
    decode::<AccessClaims>(
        token,
        &DecodingKey::from_secret(secret.expose_secret().as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|err| {
        AppError::unauthorized(
            ErrorReason::Unauthorized,
            "Sesi token tidak valid atau kedaluwarsa",
        )
        .with_source(format!("JWT decode failed: {err}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn issues_and_verifies_hs256_jwt() {
        let secret = SecretString::from("test_secret_key_at_least_32_characters_long");
        let uid = Uuid::now_v7();
        let token = issue_access_token(uid, "reader@haread.app", &secret, 900).expect("issue");
        let claims = verify_access_token(&token, &secret).expect("verify");
        assert_eq!(claims.sub, uid.to_string());
        assert_eq!(claims.email, "reader@haread.app");
    }
}
