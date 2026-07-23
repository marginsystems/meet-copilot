//! Resample arbitrary capture rates → 16 kHz mono Int16 for vad-proxy.

use crate::error::{AppError, AppResult};

pub fn to_pcm16_16k(_input: &[f32], _input_rate: u32) -> AppResult<Vec<i16>> {
    Err(AppError::NotImplemented(
        "resampler::to_pcm16_16k — rubato / similar",
    ))
}
