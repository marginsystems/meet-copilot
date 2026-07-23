# Meet Copilot — MVP Plan

**Product:** `meet-copilot` (marginsystems, public repo OK)  
**Goal:** A small, always-on-top side-chat app that captures desktop / Chrome / Meet system audio (plus optional mic), streams it to `vad-proxy` for live transcription, and feeds a rolling transcript + meeting context to DeepSeek for real-time coaching.  
**Time-box:** ~1 week MVP.  
**Constraint:** Do not clone Meetily wholesale. Borrow only the capture ideas; reuse `vad-proxy` as the transcription backend instead of Meetily's local Whisper/Parakeet.

---

## 1. Executive summary

Meet Copilot is a lightweight desktop assistant for people who run a lot of video calls. While Meetily is a full privacy-first meeting recorder with local STT, we intentionally narrow the scope to **live coaching**:

- Capture the call audio your computer is already playing (system audio) plus your own mic if you want.
- Send 16 kHz mono PCM to an existing `vad-proxy` endpoint (local Docker or `wss://voice.biosystems.dev/graphql`).
- Build a rolling transcript buffer from `vad-proxy` transcript events.
- Every few seconds, send the recent transcript plus user-supplied meeting context to DeepSeek.
- Render short coaching nudges (answers to say, questions to ask, direction to steer) in a compact, always-on-top side window.

The MVP is intentionally thin: a capture helper in the language best suited for cross-platform system audio, a tiny React/Vite overlay UI, and a single WebSocket GraphQL pipe to `vad-proxy`. No local model download, no full meeting database, no summarization engine, no post-meeting exports.

---

## 2. Problem / opportunity

### Problem

- Most meeting assistants record and summarize *after* the call, when it's too late to change the outcome.
- Browser extensions can read captions, but they don't work across all apps (Zoom desktop, native Meet, Teams) and cannot hear the full mix.
- Self-hosting local Whisper (Meetily's path) is heavy: model downloads, GPU tuning, and per-machine setup.

### Opportunity

- `vad-proxy` already solves live VAD + STT + a DeepSeek cleanup layer. We just need to push audio into it and consume transcripts.
- Real-time coaching is a different wedge than "record + summarize": it is lightweight, addictive during the call, and can be shipped with a much smaller binary.
- A thin overlay window fits beside the call and does not fight for screen real estate.

### Target demo

User drops a URL or selects a capture target, pastes context like:

```
Goal: close a $20k pilot by Friday
Avoid: promising a custom SLA, mentioning competitor X
Talking points: security whitepaper, shared customer reference
```

During the call the side chat updates every ~6–10 seconds with one-line coaching such as:

> "Prospect asked about SLA — redirect to standard Enterprise tier."
> "You haven't mentioned the security whitepaper yet; offer to share it."
> "They paused on price — ask what budget cycle they are in."

---

## 3. Borrow from Meetily vs discard (cite real paths)

### Borrow — capture architecture and OS-specific realities

Meetily has already solved the hard cross-platform audio capture problem. We reuse the **ideas**, not the surrounding pipeline.

| Idea | Where Meetily does it | What we copy |
|------|----------------------|--------------|
| macOS system audio via ScreenCaptureKit / Core Audio tap | `frontend/src-tauri/src/audio/capture/core_audio.rs` | The `CoreAudioCapture` pattern: aggregate device + process tap, ring-buffer samples to an async `Stream` (`process_audio_data` pushes to `HeapRb`, `CoreAudioStream::poll_next` wakes via waker). |
| macOS needs screen-recording permission + uses a mono global tap | `frontend/src-tauri/src/audio/capture/core_audio.rs:57–96` | Prompt for screen/audio capture permission early; tap the default output path. |
| Windows system audio via WASAPI loopback | `frontend/src-tauri/src/audio/devices/platform/windows.rs:8–93` and `frontend/src-tauri/src/audio/capture/system.rs:99–103` | Enumerate WASAPI output devices and open a loopback capture stream. |
| Linux system audio via PulseAudio monitor sources | `frontend/src-tauri/src/audio/devices/platform/linux.rs:7–32` | Enumerate input devices whose name contains `monitor`. |
| Resampling to a target rate before STT | `frontend/src-tauri/src/audio/pipeline.rs` uses `rubato` (`SincFixedIn`) | Resample any capture rate to 16 kHz mono Int16 PCM before base64 encoding. |
| Async sample streams + drop handling | `frontend/src-tauri/src/audio/capture/core_audio.rs:298–315` | Push captured frames through a channel/ring buffer; track consecutive drops; don't block the audio callback. |
| Permission gating | `frontend/src-tauri/src/audio/permissions.rs` (exists; see also `CLAUDE.md:328–329`) | Request mic + screen-recording permissions before capture starts. |

### Discard — everything that makes Meetily a heavy app

| Meetily component | Why we discard it |
|-------------------|-------------------|
| Local Whisper / Parakeet STT (`frontend/src-tauri/src/audio/transcription/whisper_provider.rs`, `parakeet_provider.rs`, `whisper_engine/`) | Replaced by `vad-proxy` cloud STT + DeepSeek cleanup layer. No model download, no GPU build matrix. |
| Full audio pipeline / VAD / mixing (`frontend/src-tauri/src/audio/pipeline.rs`) | We do not need professional RMS ducking, clipping prevention, recording saver, or continuous VAD. `vad-proxy` owns VAD and segmentation. |
| Meeting database (`frontend/src-tauri/src/database/`) | MVP stores no persistent history. Transcript buffer lives in memory only; user can copy the chat. |
| Next.js + full Tauri multi-page UI (`frontend/src/app/page.tsx`, `components/Sidebar/`) | Replaced by a single small React overlay window. |
| Multi-provider LLM abstraction (`CLAUDE.md:18`) | We use DeepSeek directly for coaching. |
| Post-meeting summaries and exports | Out of scope for the live-coaching MVP. |

---

## 4. Architecture

```mermaid
graph LR
    subgraph "Desktop OS"
        A[System Audio Loopback / Tap]
        B[Optional Microphone]
    end
    C[Capture Helper<br/>resample → 16 kHz mono Int16 PCM]
    D[VAD-Proxy GraphQL WS<br/>subscription listen + appendAudio]
    E[Transcript Buffer<br/>in-memory rolling window]
    F[DeepSeek Coach API<br/>rolling transcript + context]
    G[Always-on-top Side Chat UI]

    A --> C
    B --> C
    C -->|base64 PCM chunks| D
    D -->|transcript events| E
    E -->|prompt every 6-10 s| F
    F -->|coaching nudges| G
    G -->|context + controls| E
```

### Data flow

1. **Capture** — OS-specific system audio loopback (WASAPI on Windows, Core Audio tap on macOS, PulseAudio monitor on Linux). Optional mic mixed in at the helper layer.
2. **Resample & encode** — convert to vad-proxy's contract: **mono signed 16-bit little-endian PCM at 16 kHz**, base64-encoded.
3. **Stream** — open a `graphql-transport-ws` connection to `/graphql`, subscribe to `listen`, receive `sessionId`, then call `appendAudio(sessionId, audioBase64)` every ~100–250 ms.
4. **Buffer transcripts** — append each final `transcript` event (`interim: false`) to a rolling transcript text buffer, capped to the last N seconds or tokens.
5. **Coach loop** — on a debounced timer, send the rolling transcript + meeting context to DeepSeek (`deepseek-chat` via `https://api.deepseek.com/v1/chat/completions`) and render the response.
6. **UI** — small always-on-top window shows transcript + coaching cards. User can paste context, pause coaching, copy chat.

---

## 5. Recommended stack (ship-fast)

| Layer | Choice | Justification |
|-------|--------|---------------|
| **Desktop shell** | **Tauri 2.x (Rust)** | Gives us native system-audio capture permissions, a tiny binary, and an always-on-top transparent/overlay window. We already know Meetily uses Tauri successfully. |
| **Capture engine** | Rust (`cpal` + platform crates) | `cpal` abstracts mic input. For system audio we add thin platform code: `cidre`/`coreaudio-rs` for macOS tap, `cpal` WASAPI loopback for Windows, PulseAudio monitor for Linux. This mirrors Meetily's split in `frontend/src-tauri/src/audio/devices/platform/{macos,windows,linux}.rs`. |
| **Frontend UI** | **React 18 + Vite** inside the Tauri webview | Smaller and faster than Next.js for a single overlay window. Tauri events/commands shuttle transcript/coaching state. |
| **STT backend** | **Reuse `vad-proxy`** | Local Silero VAD + cloud STT + DeepSeek cleanup. We don't ship models. Local dev via Docker (`docker compose up -d --build`); prod via `wss://voice.biosystems.dev/graphql`. |
| **Coaching LLM** | **DeepSeek API** (`deepseek-chat`) | Cheap, fast, and the user explicitly named it. We call it directly from the Rust side or from the frontend via a Tauri command; keep the API key out of the web bundle. |
| **State** | In-memory only | No persistence in MVP. Simplifies privacy and shipping. |
| **Build/dev** | `cargo`, `pnpm`, `vite` | Standard Tauri toolchain; matches Meetily's `pnpm run tauri:dev` workflow. |

### Why Tauri over a pure browser/Electron approach

- **System audio capture is an OS-level problem.** Browsers cannot capture the desktop audio mix without extensions or `getDisplayMedia` + tab restrictions. Tauri lets us run native capture code with the right permissions.
- **Always-on-top overlay** is a native window manager concern.
- **Small binary.** No shipping Chromium.

---

## 6. MVP must / should / won't

### Must (demo blocker)

- [ ] Capture system audio on at least one primary platform (macOS first, then Windows).
- [ ] Optional mic capture + mix.
- [ ] Resample to 16 kHz mono Int16 PCM and base64 encode.
- [ ] Connect to `vad-proxy` via `graphql-transport-ws` (`/graphql`), auth via `connectionParams.apiKey`.
- [ ] Receive final transcripts and build a rolling buffer.
- [ ] Accept user-supplied meeting context (goals, avoid topics, talking points).
- [ ] Call DeepSeek every 6–10 seconds with transcript + context and render coaching output.
- [ ] Always-on-top side chat UI (compact, draggable/minimizable).
- [ ] Basic start/stop/pause controls.

### Should (nice to have within the week)

- [ ] Windows WASAPI loopback capture.
- [ ] Linux PulseAudio monitor capture.
- [ ] Show live interim transcript from `vad-proxy` (`interim: true`) in lighter text.
- [ ] Cost/usage estimate in the UI (DeepSeek tokens used, approximate $).
- [ ] Auto-pause coaching when no new transcript arrives.

### Won't (out of scope)

- Local Whisper/Parakeet models.
- Meeting recording or file saving.
- Persistent database / meeting history.
- Post-call summaries or export.
- Speaker diarization.
- Multi-provider LLM support.
- Mobile or browser-only version.
- Cloud user accounts.

---

## 7. Repo layout for meet-copilot

```
meet-copilot/
├── docs/
│   └── MVP_PLAN.md           # this file
├── src-tauri/                # Rust + Tauri native layer
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── src/
│   │   ├── lib.rs            # Tauri init, command registration
│   │   ├── commands.rs       # start_capture, stop_capture, set_context, etc.
│   │   ├── capture/
│   │   │   ├── mod.rs
│   │   │   ├── system.rs     # platform dispatch for system audio
│   │   │   ├── microphone.rs # mic capture
│   │   │   ├── mixer.rs      # optional mic mix + gain
│   │   │   ├── resampler.rs  # to 16 kHz mono Int16
│   │   │   └── platform/
│   │   │       ├── macos.rs  # Core Audio tap (inspired by Meetily core_audio.rs)
│   │   │       ├── windows.rs# WASAPI loopback
│   │   │       └── linux.rs  # PulseAudio monitor
│   │   ├── vad_proxy.rs      # graphql-ws client, session, appendAudio
│   │   ├── coach.rs          # DeepSeek prompt + debounced call
│   │   ├── state.rs          # Shared rolling transcript + context
│   │   └── error.rs
│   └── capabilities/*.json
├── src/                      # React + Vite overlay UI
│   ├── main.tsx
│   ├── App.tsx
│   ├── components/
│   │   ├── Chat.tsx          # transcript + coaching stream
│   │   ├── ContextPanel.tsx  # goals / avoid / talking points
│   │   └── TitleBar.tsx      # drag region, minimize, always-on-top toggle
│   ├── hooks/
│   │   ├── useTranscript.ts  # listen to Tauri events
│   │   ├── useCoach.ts       # coaching nudges
│   │   └── useCapture.ts     # start/stop invoke
│   └── styles.css
├── .env.example
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md
```

---

## 8. Phased tasks + day estimates (~1 week MVP)

### Day 1 — Project scaffold & plumbing
- `pnpm create tauri-app@latest` with React/Vite.
- Wire Tauri commands/events shell.
- Add `graphql-ws` + health-check client in Rust (or use a small HTTP/WebSocket crate like `tokio-tungstenite` with the `graphql-transport-ws` message shape).
- Verify connection to local `vad-proxy` Docker.

### Day 2 — System audio capture (macOS)
- Port the Core Audio tap pattern from Meetily (`frontend/src-tauri/src/audio/capture/core_audio.rs`) into `src-tauri/src/capture/platform/macos.rs`.
- Keep it minimal: aggregate device + global tap, ring buffer, async `Stream` of `f32` samples.
- Add permission prompt for screen/audio capture.

### Day 3 — Resample, mix, stream
- Resampler to 16 kHz mono Int16 PCM.
- Optional mic capture via `cpal` and mix with system audio.
- `appendAudio` loop: ~150 ms chunks, base64 encode, send over WS.
- Confirm transcripts appear in the UI.

### Day 4 — Coaching loop
- Rolling transcript buffer in Rust (or frontend state).
- DeepSeek API integration (`deepseek-chat`) with meeting context.
- Debounce: fire only when new transcript text arrives and at least 6 s have passed.
- Render coaching cards in the side chat.

### Day 5 — UI polish & always-on-top
- Compact overlay window, always-on-top, draggable.
- Context panel (goals / avoid / talking points).
- Start/stop/pause, cost indicator, copy chat.

### Day 6 — Windows (and optionally Linux)
- WASAPI loopback capture.
- Linux PulseAudio monitor capture if time allows.

### Day 7 — End-to-end demo & bug fixes
- Full flow: Meet/Chrome call → capture → transcript → coaching → side chat.
- Write README, `.env.example`, and tag MVP.

**Total: ~7 calendar days for a single developer.**

---

## 9. DeepSeek coaching loop

### Prompt design

System prompt:

```text
You are a concise meeting coach. You see the most recent transcript lines from an ongoing video call and the user's context.

Context:
- Goal: {goal}
- Topics to avoid: {avoid}
- Talking points to hit: {talking_points}

Rules:
1. Respond with 1-3 extremely short bullets (each ≤ 15 words).
2. Be actionable: say this, ask that, redirect, or note a missed talking point.
3. Do not summarize what was already said.
4. If no useful coaching is needed right now, reply with exactly: <no-op>
5. Never include confidential details beyond what is needed for the nudge.
```

User message each tick:

```text
Recent transcript:
{rolling_transcript_last_60s}

Coach:
```

### Cadence

- Trigger when (a) new final transcript text arrives AND (b) at least 6 seconds elapsed since the last coach call.
- Cap at one call every 10 seconds to avoid DeepSeek rate limits and cost.
- Skip if transcript length did not change or user paused coaching.

### Cost control

- Keep transcript window short: **last 60–90 seconds** or **~800 tokens**.
- Use DeepSeek context efficiently: system prompt ~150 tokens + transcript ~400 tokens + output ~80 tokens ≈ **~$0.0005–$0.0015 per nudge**.
- At one nudge every 10 s for a 30-minute call: ~180 nudges ≈ **$0.10–$0.30 per call**.
- Add an opt-out toggle and a per-session token counter in the UI.
- Consider a "whisper mode": only ask for coaching on demand (button) to cut cost during long calls.

### UI rendering

- Coach output parsed by bullet marker (`- ` or `• `).
- Each bullet rendered as a compact card with a subtle icon.
- `<no-op>` suppresses the card entirely.

---

## 10. Auth/config wiring to vad-proxy

### Connection

- Local dev: `ws://127.0.0.1:8080/graphql`
- Production: `wss://voice.biosystems.dev/graphql`

### Authentication

`vad-proxy` supports an optional shared secret (`VAD_PROXY_VOICE_API_KEY`). When the server key is set, every client must pass the same value in GraphQL `connectionParams`:

```js
// browser / JS client shape
import { createClient } from "graphql-ws";
const client = createClient({
  url: "wss://voice.biosystems.dev/graphql",
  connectionParams: { apiKey: process.env.VAD_PROXY_VOICE_API_KEY },
});
```

For `meet-copilot` we do the equivalent in Rust:

```rust
// src-tauri/src/vad_proxy.rs
let ws = connect_with_config(
    url,
    Some(WebSocketConfig {
        // graphql-transport-ws subprotocol
    }),
)
.await?;
// send connection_init with {"connectionParams":{"apiKey":"..."}}
```

### Config file

`.env.example`:

```bash
# vad-proxy endpoint
VAD_PROXY_URL=wss://voice.biosystems.dev/graphql
VAD_PROXY_VOICE_API_KEY=            # required if server enforces it

# DeepSeek
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1

# UI / behavior
COACH_MIN_INTERVAL_SECS=6
COACH_MAX_INTERVAL_SECS=10
ROLLING_TRANSCRIPT_WINDOW_SECS=90
```

### Origin considerations

- `vad-proxy` checks `Origin` against `VAD_PROXY_ALLOWED_ORIGINS`; localhost is always allowed.
- Tauri's webview does not send a browser `Origin`, so local dev works against localhost `vad-proxy`.
- For production `wss://voice.biosystems.dev/graphql`, the app needs an allowed origin or uses the API key path documented in `docs/INTEGRATION.md`.

---

## 11. Risks & open questions

| Risk | Impact | Mitigation |
|------|--------|------------|
| **macOS system audio capture complexity** | High | Reuse Meetily's Core Audio tap pattern exactly; test on macOS 13+; have BlackHole virtual audio as a fallback if tap fails. |
| **Windows WASAPI loopback not ready in week 1** | Medium | Ship macOS first; Windows as Day 6 stretch. Document known limitation. |
| **DeepSeek latency > 2 s** | Medium | Keep prompt tiny, transcript window short, and debounce. Add "whisper mode" on-demand coaching. |
| **vad-proxy cost in production** | Medium | Default to local Docker for the demo; prod endpoint only for convenience. |
| **Privacy / legal concerns recording calls** | High | Add obvious "Recording / Coaching Active" indicator. User must paste context and start capture manually. Mention in README that caller consent is the user's responsibility. |
| **Transcript quality from system audio** | Medium | System audio may be quieter than mic; apply light gain before send; let vad-proxy handle VAD. |
| **Tauri webview Origin against remote GraphQL** | Low | Test against `wss://voice.biosystems.dev/graphql` early; configure `VAD_PROXY_ALLOWED_ORIGINS` on server side if needed. |

### Open questions

1. Which platform is the **primary demo target**? (macOS strongly recommended for the Core Audio tap path.)
2. Should the app ship with a **default production vad-proxy endpoint**, or require users to run local Docker?
3. Do we need **speaker separation** (mic vs system) for coaching, or is a single mixed transcript acceptable for MVP?
4. Should DeepSeek calls happen from **Rust backend** (keeps key out of frontend) or from frontend via a Tauri command?  
   **Recommendation:** Rust backend only; API key never reaches the webview.
5. What is the **acceptable coaching latency** for the demo? (Target < 3 s end-to-end after transcript finalization.)

---

## 12. Definition of done for demo

A successful MVP demo means:

1. **Launch app** → small always-on-top overlay appears.
2. **Paste context** → goals, avoid topics, talking points are saved.
3. **Start capture** → app captures system audio from a live Meet/Zoom/Chrome call.
4. **Transcript flows** → within a few seconds, final transcript lines appear in the side chat from `vad-proxy`.
5. **Coaching flows** → DeepSeek returns short actionable bullets every 6–10 seconds based on the rolling transcript + context.
6. **Pause/resume** works without restarting the call.
7. **Stop capture** ends the vad-proxy session (`stopSession`) and clears the connection.
8. **Code is in the public repo** with a README explaining how to run local `vad-proxy`, set `VAD_PROXY_VOICE_API_KEY` / `DEEPSEEK_API_KEY`, and build the app.
9. **No reliance on Meetily's** Whisper/Parakeet/transcription pipeline; only capture ideas are borrowed.

---

## References (real paths read)

- Meetily architecture: `/root/references/meetily/docs/architecture.md`
- Meetily README: `/root/references/meetily/README.md`
- Meetily dev guide: `/root/references/meetily/CLAUDE.md`
- Meetily macOS Core Audio capture: `/root/references/meetily/frontend/src-tauri/src/audio/capture/core_audio.rs`
- Meetily platform dispatch: `/root/references/meetily/frontend/src-tauri/src/audio/capture/system.rs`
- Meetily Windows WASAPI devices: `/root/references/meetily/frontend/src-tauri/src/audio/devices/platform/windows.rs`
- Meetily Linux PulseAudio monitors: `/root/references/meetily/frontend/src-tauri/src/audio/devices/platform/linux.rs`
- vad-proxy integration: `/root/vad-proxy/docs/INTEGRATION.md`
- vad-proxy README: `/root/vad-proxy/README.md`
- vad-proxy config: `/root/vad-proxy/.env.example`
- vad-proxy browser demo: `/root/vad-proxy/examples/browser-voice/index.html`
- vad-proxy resampling helpers: `/root/vad-proxy/frontend/src/lib/resample.ts`
- vad-proxy package metadata: `/root/vad-proxy/pyproject.toml`
