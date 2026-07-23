//! Windows system audio via WASAPI loopback.
//!
//! Inspiration: meetily frontend/src-tauri/src/audio/devices/platform/windows.rs

use crate::error::{AppError, AppResult};

pub fn start() -> AppResult<()> {
    Err(AppError::NotImplemented(
        "windows WASAPI loopback — Day 6",
    ))
}
