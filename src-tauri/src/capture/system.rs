//! Platform dispatch for system audio loopback + session lifecycle.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::error::{AppError, AppResult};
use crate::permissions;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureStats {
    pub frames: u64,
    pub drops: u32,
    pub sample_rate: u32,
    pub peak: f32,
    pub rms: f32,
}

enum PlatformSession {
    #[cfg(target_os = "macos")]
    MacOs(crate::capture::platform::macos::MacOsCaptureSession),
    #[cfg(not(target_os = "macos"))]
    Unsupported,
}

struct ActiveCapture {
    session: PlatformSession,
    stats_thread: Option<JoinHandle<()>>,
    stop_stats: Arc<AtomicBool>,
    #[cfg(target_os = "macos")]
    meters: Arc<crate::capture::platform::macos::CaptureMeters>,
}

/// Process-wide capture slot (Tauri commands share this).
static CAPTURE: Mutex<Option<ActiveCapture>> = Mutex::new(None);

pub fn start(app: AppHandle) -> AppResult<()> {
    permissions::ensure_capture_ready()?;

    let mut slot = CAPTURE
        .lock()
        .map_err(|e| AppError::Message(e.to_string()))?;
    if slot.is_some() {
        return Err(AppError::Message("system capture already running".into()));
    }

    #[cfg(target_os = "macos")]
    {
        let session = crate::capture::platform::macos::start_session()?;
        let meters = session.meters();
        let stop_stats = Arc::new(AtomicBool::new(false));
        let stop_flag = stop_stats.clone();
        let meters_emit = meters.clone();
        let app_emit = app.clone();
        let stats_thread = thread::spawn(move || {
            while !stop_flag.load(Ordering::Acquire) {
                let stats = CaptureStats {
                    frames: meters_emit.frames.load(Ordering::Acquire),
                    drops: meters_emit.drops.load(Ordering::Acquire),
                    sample_rate: meters_emit.sample_rate.load(Ordering::Acquire),
                    peak: meters_emit.peak(),
                    rms: meters_emit.rms(),
                };
                let _ = app_emit.emit("capture://stats", &stats);
                thread::sleep(Duration::from_millis(100));
            }
        });

        *slot = Some(ActiveCapture {
            session: PlatformSession::MacOs(session),
            stats_thread: Some(stats_thread),
            stop_stats,
            meters,
        });
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        let _ = app;
        crate::capture::platform::windows::start()
    }

    #[cfg(target_os = "linux")]
    {
        let _ = app;
        crate::capture::platform::linux::start()
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        let _ = app;
        Err(AppError::NotSupported(
            "system audio capture is not available on this OS",
        ))
    }
}

pub fn stop() -> AppResult<()> {
    let mut slot = CAPTURE
        .lock()
        .map_err(|e| AppError::Message(e.to_string()))?;
    let Some(mut active) = slot.take() else {
        return Ok(());
    };

    active.stop_stats.store(true, Ordering::Release);
    if let Some(handle) = active.stats_thread.take() {
        let _ = handle.join();
    }

    match active.session {
        #[cfg(target_os = "macos")]
        PlatformSession::MacOs(session) => session.stop(),
        #[cfg(not(target_os = "macos"))]
        PlatformSession::Unsupported => {}
    }

    Ok(())
}

pub fn stats() -> AppResult<CaptureStats> {
    let slot = CAPTURE
        .lock()
        .map_err(|e| AppError::Message(e.to_string()))?;
    let Some(active) = slot.as_ref() else {
        return Ok(CaptureStats {
            frames: 0,
            drops: 0,
            sample_rate: 0,
            peak: 0.0,
            rms: 0.0,
        });
    };

    #[cfg(target_os = "macos")]
    {
        let _ = active;
        return Ok(CaptureStats {
            frames: active.meters.frames.load(Ordering::Acquire),
            drops: active.meters.drops.load(Ordering::Acquire),
            sample_rate: active.meters.sample_rate.load(Ordering::Acquire),
            peak: active.meters.peak(),
            rms: active.meters.rms(),
        });
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = active;
        Ok(CaptureStats {
            frames: 0,
            drops: 0,
            sample_rate: 0,
            peak: 0.0,
            rms: 0.0,
        })
    }
}
