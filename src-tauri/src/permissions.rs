//! Capture permission helpers.
//!
//! On macOS, creating a Core Audio process tap typically triggers the
//! system audio-capture prompt (NSAudioCaptureUsageDescription in Info.plist).
//! Screen Recording must also be enabled in System Settings for some paths.
//!
//! Inspiration: meetily frontend/src-tauri/src/audio/permissions.rs (reference only).

use crate::error::{AppError, AppResult};

/// Returns Ok when the platform can attempt system-audio capture.
/// Does not itself show a dialog on all OS versions — the tap start may.
pub fn ensure_capture_ready() -> AppResult<()> {
    #[cfg(target_os = "macos")]
    {
        // Permission dialog is triggered when the Core Audio tap is created.
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err(AppError::NotSupported(
            "system audio capture is only implemented on macOS (Day 2); Windows/Linux are Day 6",
        ))
    }
}
