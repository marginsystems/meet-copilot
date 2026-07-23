//! Platform dispatch for system audio loopback.

use crate::error::{AppError, AppResult};

pub async fn start_system_capture() -> AppResult<()> {
    #[cfg(target_os = "macos")]
    {
        return crate::capture::platform::macos::start();
    }
    #[cfg(target_os = "windows")]
    {
        return crate::capture::platform::windows::start();
    }
    #[cfg(target_os = "linux")]
    {
        return crate::capture::platform::linux::start();
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        Err(AppError::NotImplemented("system capture on this OS"))
    }
}
