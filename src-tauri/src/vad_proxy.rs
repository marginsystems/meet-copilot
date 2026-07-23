//! GraphQL WebSocket client for vad-proxy (`graphql-transport-ws`).
//!
//! Day 1 is implemented in TypeScript: `src/lib/vadProxy.ts` (Vite + graphql-ws),
//! because this repo ships without a Rust toolchain on the CI/dev host yet.
//! Migrate connect / appendAudio / stopSession here when building the Tauri
//! shell on macOS so API keys stay out of the webview.
//!
//! See marginsystems/vad-proxy docs/INTEGRATION.md.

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
