//! GraphQL WebSocket client for vad-proxy (`graphql-transport-ws`).
//!
//! Target: subscribe `listen`, then `appendAudio` with base64 16 kHz PCM.
//! See marginsystems/vad-proxy docs/INTEGRATION.md.
//!
//! Status: scaffold stub — wire on Day 1 / Day 3.

use crate::error::{AppError, AppResult};

pub struct VadProxyClient;

impl VadProxyClient {
    pub async fn connect(_url: &str, _api_key: Option<&str>) -> AppResult<Self> {
        Err(AppError::NotImplemented(
            "vad_proxy::connect — graphql-transport-ws client",
        ))
    }

    pub async fn append_audio(&self, _session_id: &str, _pcm_base64: &str) -> AppResult<()> {
        Err(AppError::NotImplemented("vad_proxy::append_audio"))
    }

    pub async fn stop_session(&self, _session_id: &str) -> AppResult<()> {
        Err(AppError::NotImplemented("vad_proxy::stop_session"))
    }
}
