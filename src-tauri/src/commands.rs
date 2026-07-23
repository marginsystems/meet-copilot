//! Tauri commands exposed to the React overlay.

use crate::error::AppError;
use crate::state::{AppState, MeetingContext};
use tauri::State;

#[tauri::command]
pub fn set_context(state: State<'_, AppState>, context: MeetingContext) -> Result<(), String> {
    let mut guard = state
        .context
        .lock()
        .map_err(|e| e.to_string())?;
    *guard = context;
    Ok(())
}

#[tauri::command]
pub async fn start_capture(state: State<'_, AppState>) -> Result<(), String> {
    let _ = state;
    Err(AppError::NotImplemented("commands::start_capture — Day 2–3").to_string())
}

#[tauri::command]
pub async fn stop_capture(state: State<'_, AppState>) -> Result<(), String> {
    if let Ok(mut capturing) = state.capturing.lock() {
        *capturing = false;
    }
    Ok(())
}

#[tauri::command]
pub fn get_scaffold_status() -> String {
    "meet-copilot scaffold — capture/coach not wired".into()
}
