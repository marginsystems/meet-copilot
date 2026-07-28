//! Shared error type for capture / vad-proxy / coach.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("not implemented: {0}")]
    NotImplemented(&'static str),
    #[error("not supported: {0}")]
    NotSupported(&'static str),
    #[error("{0}")]
    Message(String),
}

pub type AppResult<T> = Result<T, AppError>;
