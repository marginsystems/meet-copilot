//! DeepSeek coaching loop (debounced, rolling transcript + context).
//!
//! Keys must stay in Rust — never expose DEEPSEEK_API_KEY to the webview.
//! Status: scaffold stub — wire on Day 4.

use crate::error::{AppError, AppResult};
use crate::state::MeetingContext;

pub struct Coach;

impl Coach {
    pub async fn nudge(
        _context: &MeetingContext,
        _rolling_transcript: &str,
    ) -> AppResult<Vec<String>> {
        Err(AppError::NotImplemented(
            "coach::nudge — DeepSeek chat completions",
        ))
    }
}
