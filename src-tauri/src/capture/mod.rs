//! Audio capture: system loopback + optional mic → 16 kHz mono Int16.
//!
//! Inspiration (do not vendor): Zackriya-Solutions/meetily
//!   frontend/src-tauri/src/audio/capture/*

pub mod microphone;
pub mod mixer;
pub mod platform;
pub mod resampler;
pub mod system;
