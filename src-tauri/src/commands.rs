//! Tauri commands exposed to the React overlay.

use crate::capture::system::{self, CaptureStats};
use crate::state::{AppState, MeetingContext};
use tauri::{AppHandle, State};

#[tauri::command]
pub fn set_context(state: State<'_, AppState>, context: MeetingContext) -> Result<(), String> {
    let mut guard = state.context.lock().map_err(|e| e.to_string())?;
    *guard = context;
    Ok(())
}

/// Start macOS Core Audio system tap (Day 2). Emits `capture://stats` ~100ms.
#[tauri::command]
pub async fn start_system_capture(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    system::start(app).map_err(|e| e.to_string())?;
    if let Ok(mut capturing) = state.capturing.lock() {
        *capturing = true;
    }
    Ok(())
}

#[tauri::command]
pub async fn stop_system_capture(state: State<'_, AppState>) -> Result<(), String> {
    system::stop().map_err(|e| e.to_string())?;
    if let Ok(mut capturing) = state.capturing.lock() {
        *capturing = false;
    }
    Ok(())
}

#[tauri::command]
pub fn get_capture_stats() -> Result<CaptureStats, String> {
    system::stats().map_err(|e| e.to_string())
}

/// Legacy Day 0 stub — prefer `start_system_capture`.
#[tauri::command]
pub async fn start_capture(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    start_system_capture(app, state).await
}

#[tauri::command]
pub async fn stop_capture(state: State<'_, AppState>) -> Result<(), String> {
    stop_system_capture(state).await
}

#[tauri::command]
pub fn get_scaffold_status() -> String {
    "meet-copilot — Day 2 system capture commands registered".into()
}
