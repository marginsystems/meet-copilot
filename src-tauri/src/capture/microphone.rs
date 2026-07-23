//! Optional microphone capture (cpal) — Day 3.

use crate::error::{AppError, AppResult};

pub async fn start_mic_capture() -> AppResult<()> {
    Err(AppError::NotImplemented(
        "microphone::start_mic_capture — cpal input",
    ))
}
