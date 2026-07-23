//! Shared rolling transcript + meeting context (in-memory only for MVP).

use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MeetingContext {
    pub goal: String,
    pub avoid: String,
    pub talking_points: String,
}

#[derive(Debug, Default)]
pub struct AppState {
    pub context: Mutex<MeetingContext>,
    pub rolling_transcript: Mutex<String>,
    pub capturing: Mutex<bool>,
}
