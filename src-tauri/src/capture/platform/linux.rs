//! Linux system audio via PulseAudio monitor sources.
//!
//! Inspiration: meetily frontend/src-tauri/src/audio/devices/platform/linux.rs

use crate::error::{AppError, AppResult};

pub fn start() -> AppResult<()> {
    Err(AppError::NotImplemented(
        "linux PulseAudio monitor — Day 6",
    ))
}
