//! macOS system audio via Core Audio process tap + private aggregate device.
//!
//! Pattern inspired by (reference only — not vendored):
//!   meetily frontend/src-tauri/src/audio/capture/core_audio.rs
//!
//! Creates a mono global process tap, wires it into a private aggregate device,
//! and pushes PCM f32 into a lock-free ring buffer. A drain thread updates meters
//! (frames / peak / rms) for UI proof of non-silence.

use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread::{self, JoinHandle};
use std::time::Duration;

use anyhow::{anyhow, Result};
use log::{info, warn};
use ringbuf::{
    traits::{Consumer, Producer, Split},
    HeapProd, HeapRb,
};

use cidre::{arc, av, cat, cf, core_audio as ca, os};

use crate::error::{AppError, AppResult};

/// Shared capture counters for `get_capture_stats` / `capture://stats`.
#[derive(Debug, Default)]
pub struct CaptureMeters {
    pub frames: AtomicU64,
    pub drops: AtomicU32,
    pub sample_rate: AtomicU32,
    pub peak_bits: AtomicU32,
    pub rms_bits: AtomicU32,
}

impl CaptureMeters {
    pub fn peak(&self) -> f32 {
        f32::from_bits(self.peak_bits.load(Ordering::Acquire))
    }

    pub fn rms(&self) -> f32 {
        f32::from_bits(self.rms_bits.load(Ordering::Acquire))
    }
}

struct AudioContext {
    format: arc::R<av::AudioFormat>,
    producer: HeapProd<f32>,
    current_sample_rate: Arc<AtomicU32>,
    consecutive_drops: Arc<AtomicU32>,
    should_terminate: Arc<AtomicBool>,
    meters: Arc<CaptureMeters>,
}

/// Running macOS capture session (device + drain thread + meters).
pub struct MacOsCaptureSession {
    _device: ca::hardware::StartedDevice<ca::AggregateDevice>,
    _ctx: Box<AudioContext>,
    _tap: ca::TapGuard,
    should_terminate: Arc<AtomicBool>,
    meters: Arc<CaptureMeters>,
    drain_thread: Option<JoinHandle<()>>,
}

impl MacOsCaptureSession {
    pub fn meters(&self) -> Arc<CaptureMeters> {
        self.meters.clone()
    }

    pub fn stop(mut self) {
        self.should_terminate.store(true, Ordering::Release);
        if let Some(handle) = self.drain_thread.take() {
            let _ = handle.join();
        }
        let _ = self._device.stop();
    }
}

/// Start Core Audio tap capture and a drain thread that updates `CaptureMeters`.
pub fn start_session() -> AppResult<MacOsCaptureSession> {
    start_session_inner().map_err(|e| AppError::Message(e.to_string()))
}

fn start_session_inner() -> Result<MacOsCaptureSession> {
    info!("meet-copilot: Core Audio capture init");

    // NSAudioCaptureUsageDescription prompt is typically triggered by create_process_tap.
    let output_device = ca::System::default_output_device()
        .map_err(|e| anyhow!("default output device: {:?}", e))?;
    let output_uid = output_device
        .uid()
        .map_err(|e| anyhow!("device uid: {:?}", e))?;

    let tap_desc =
        ca::TapDesc::with_mono_global_tap_excluding_processes(&cidre::ns::Array::new());
    let tap = tap_desc
        .create_process_tap()
        .map_err(|e| anyhow!("create process tap: {:?}", e))?;

    let sub_tap = cf::DictionaryOf::with_keys_values(
        &[ca::sub_device_keys::uid()],
        &[tap.uid().unwrap().as_type_ref()],
    );

    // Tap-only aggregate (no output sub-device) avoids duplicate/echo capture.
    // See meetily core_audio.rs aggregate_device_keys::tap_list notes.
    let agg_desc = cf::DictionaryOf::with_keys_values(
        &[
            ca::aggregate_device_keys::is_private(),
            ca::aggregate_device_keys::is_stacked(),
            ca::aggregate_device_keys::tap_auto_start(),
            ca::aggregate_device_keys::name(),
            ca::aggregate_device_keys::main_sub_device(),
            ca::aggregate_device_keys::uid(),
            ca::aggregate_device_keys::tap_list(),
        ],
        &[
            cf::Boolean::value_true().as_type_ref(),
            cf::Boolean::value_false(),
            cf::Boolean::value_true(),
            cf::str!(c"meet-copilot-audio-tap").as_type_ref(),
            &output_uid,
            &cf::Uuid::new().to_cf_string(),
            &cf::ArrayOf::from_slice(&[sub_tap.as_ref()]),
        ],
    );

    let asbd = tap.asbd().map_err(|e| anyhow!("tap asbd: {:?}", e))?;
    let format = av::AudioFormat::with_asbd(&asbd)
        .ok_or_else(|| anyhow!("AudioFormat from tap ASBD"))?;

    let rb = HeapRb::<f32>::new(1024 * 128);
    let (producer, mut consumer) = rb.split();

    let meters = Arc::new(CaptureMeters::default());
    meters
        .sample_rate
        .store(asbd.sample_rate as u32, Ordering::Release);

    let should_terminate = Arc::new(AtomicBool::new(false));
    let current_sample_rate = Arc::new(AtomicU32::new(asbd.sample_rate as u32));
    let consecutive_drops = Arc::new(AtomicU32::new(0));

    let mut ctx = Box::new(AudioContext {
        format,
        producer,
        current_sample_rate: current_sample_rate.clone(),
        consecutive_drops: consecutive_drops.clone(),
        should_terminate: should_terminate.clone(),
        meters: meters.clone(),
    });

    let device = start_device(&agg_desc, &mut ctx)?;

    let terminate_drain = should_terminate.clone();
    let meters_drain = meters.clone();
    let drain_thread = thread::spawn(move || {
        let mut scratch = [0f32; 4096];
        while !terminate_drain.load(Ordering::Acquire) {
            let n = consumer.pop_slice(&mut scratch);
            if n == 0 {
                thread::sleep(Duration::from_millis(5));
                continue;
            }
            let mut peak = 0f32;
            let mut sum_sq = 0f32;
            for &s in &scratch[..n] {
                let a = s.abs();
                if a > peak {
                    peak = a;
                }
                sum_sq += s * s;
            }
            let rms = (sum_sq / n as f32).sqrt();
            meters_drain.frames.fetch_add(n as u64, Ordering::AcqRel);
            meters_drain
                .peak_bits
                .store(peak.to_bits(), Ordering::Release);
            meters_drain
                .rms_bits
                .store(rms.to_bits(), Ordering::Release);
        }
        while consumer.pop_slice(&mut scratch) > 0 {}
    });

    Ok(MacOsCaptureSession {
        _device: device,
        _ctx: ctx,
        _tap: tap,
        should_terminate,
        meters,
        drain_thread: Some(drain_thread),
    })
}

fn start_device(
    agg_desc: &arc::Retained<cf::DictionaryOf<cf::String, cf::Type>>,
    ctx: &mut Box<AudioContext>,
) -> Result<ca::hardware::StartedDevice<ca::AggregateDevice>> {
    extern "C" fn audio_proc(
        device: ca::Device,
        _now: &cat::AudioTimeStamp,
        input_data: &cat::AudioBufList<1>,
        _input_time: &cat::AudioTimeStamp,
        _output_data: &mut cat::AudioBufList<1>,
        _output_time: &cat::AudioTimeStamp,
        ctx: Option<&mut AudioContext>,
    ) -> os::Status {
        let ctx = match ctx {
            Some(c) => c,
            None => return os::Status::NO_ERR,
        };

        let after = device
            .nominal_sample_rate()
            .unwrap_or(ctx.format.absd().sample_rate) as u32;
        let before = ctx.current_sample_rate.load(Ordering::Acquire);
        if before != after {
            ctx.current_sample_rate.store(after, Ordering::Release);
            ctx.meters.sample_rate.store(after, Ordering::Release);
        }

        if let Some(view) =
            av::AudioPcmBuf::with_buf_list_no_copy(&ctx.format, input_data, None)
        {
            if let Some(data) = view.data_f32_at(0) {
                process_audio_data(ctx, data);
            }
        } else if ctx.format.common_format() == av::audio::CommonFormat::PcmF32 {
            let first_buffer = &input_data.buffers[0];
            let float_count =
                first_buffer.data_bytes_size as usize / std::mem::size_of::<f32>();
            if float_count > 0 && !first_buffer.data.is_null()
                && (first_buffer.data as usize) % std::mem::align_of::<f32>() == 0
            {
                let data = unsafe {
                    std::slice::from_raw_parts(first_buffer.data as *const f32, float_count)
                };
                process_audio_data(ctx, data);
            }
        }

        os::Status::NO_ERR
    }

    let agg_device = ca::AggregateDevice::with_desc(agg_desc)
        .map_err(|e| anyhow!("aggregate device: {:?}", e))?;
    let proc_id = agg_device
        .create_io_proc_id(audio_proc, Some(ctx))
        .map_err(|e| anyhow!("io proc: {:?}", e))?;
    let started = ca::device_start(agg_device, Some(proc_id))
        .map_err(|e| anyhow!("device start: {:?}", e))?;
    info!("meet-copilot: Core Audio aggregate started");
    Ok(started)
}

fn process_audio_data(ctx: &mut AudioContext, data: &[f32]) {
    let buffer_size = data.len();
    let pushed = ctx.producer.push_slice(data);

    if pushed < buffer_size {
        let consecutive = ctx.consecutive_drops.fetch_add(1, Ordering::AcqRel) + 1;
        ctx.meters.drops.store(consecutive, Ordering::Release);
        if consecutive > 10 {
            warn!("meet-copilot: ring buffer pressure — terminating tap");
            ctx.should_terminate.store(true, Ordering::Release);
        }
    } else {
        ctx.consecutive_drops.store(0, Ordering::Release);
        ctx.meters.drops.store(0, Ordering::Release);
    }
}

/// Legacy stub entry (prefer `start_session` via `capture::system`).
pub fn start() -> AppResult<()> {
    Err(AppError::Message(
        "use capture::system::start — internal".into(),
    ))
}
