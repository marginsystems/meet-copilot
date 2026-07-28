//! Meet Copilot Tauri library.
//!
//! Wire capture → vad-proxy → coach per docs/MVP_PLAN.md.

mod capture;
mod coach;
mod commands;
mod error;
mod permissions;
mod state;
mod vad_proxy;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::set_context,
            commands::start_system_capture,
            commands::stop_system_capture,
            commands::get_capture_stats,
            commands::start_capture,
            commands::stop_capture,
            commands::get_scaffold_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running meet-copilot");
}
