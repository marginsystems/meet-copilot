//! Optional mic + system mix + light gain — Day 3.

use crate::error::{AppError, AppResult};

pub fn mix(_system: &[i16], _mic: &[i16]) -> AppResult<Vec<i16>> {
    Err(AppError::NotImplemented("mixer::mix"))
}
