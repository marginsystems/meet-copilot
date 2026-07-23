//! macOS system audio via Core Audio / ScreenCaptureKit tap.
//!
//! Inspiration (reference only, do not copy wholesale):
//!   meetily frontend/src-tauri/src/audio/capture/core_audio.rs

use crate::error::{AppError, AppResult};

pub fn start() -> AppResult<()> {
    Err(AppError::NotImplemented(
        "macos system audio tap — Day 2 (Core Audio / ScreenCaptureKit)",
    ))
}
