# meet-copilot

Live meeting coach: **system / Meet audio → [vad-proxy](https://github.com/marginsystems/vad-proxy) transcripts → DeepSeek nudges** in a small always-on-top side chat.

If meet-copilot is useful to you, please [star the repository](https://github.com/marginsystems/meet-copilot): it helps other developers find it.

**Status:** Day 1 GraphQL WS client is on `main`. Day 2 (macOS system audio via Tauri) is in progress — see [#3](https://github.com/marginsystems/meet-copilot/issues/3).

## Idea

1. Capture desktop / Chrome / Google Meet system audio (optional mic) — **Day 2 (macOS)**.
2. Stream 16 kHz mono PCM to `vad-proxy` over GraphQL WebSocket (`listen` + `appendAudio`) — **Day 1 done**.
3. Paste meeting context (goals, avoid topics, talking points).
4. Every ~6–10s, send a rolling transcript + context to DeepSeek — Day 4.

## Architecture (target)

```
System audio (+ mic) → Capture helper → vad-proxy WS → Transcript buffer → DeepSeek → Side chat
```

We borrow **capture ideas** from [Meetily](https://github.com/Zackriya-Solutions/meetily). We do **not** ship local Whisper — transcription is `vad-proxy`.

## Browser UI (Linux / any OS — Day 1)

```bash
cp .env.example .env
# edit VITE_VAD_PROXY_* then:
npm install
npm run dev
```

Open http://localhost:1420 → **Start** (connect + listen + silence smoke) → **Stop**.

```bash
npm run smoke:vad   # headless GraphQL WS smoke
npm run build       # typecheck + Vite production build
```

| Target | `VITE_VAD_PROXY_URL` | Key |
|--------|----------------------|-----|
| Local Docker | `ws://127.0.0.1:8080/graphql` | unset if server has no key |
| Production | `wss://voice.biosystems.dev/graphql` | set `VITE_VAD_PROXY_VOICE_API_KEY` |

HTTP `GET`/`POST` `/graphql` returns **405** (WebSocket only).

## Build Tauri on macOS (Day 2)

System audio capture requires a **Mac** (Core Audio). The VPS cannot exercise this path.

### Prerequisites

1. [Xcode Command Line Tools](https://developer.apple.com/xcode/) (`xcode-select --install`)
2. [Rust](https://rustup.rs/) (`curl https://sh.rustup.rs -sSf | sh`)
3. Node 20+ and npm
4. Tauri CLI: `cargo install tauri-cli --version "^2"` (or use `npm run tauri` after `npm i -D @tauri-apps/cli`)

### Run

```bash
npm install
npm run tauri:dev
```

### Permissions

1. **Screen Recording** — System Settings → Privacy & Security → Screen Recording → enable Meet Copilot (required for some system-audio paths).
2. **Audio capture** — macOS 14.4+ may prompt via `NSAudioCaptureUsageDescription` when the Core Audio tap starts (see `src-tauri/Info.plist`).
3. If the tap returns silence after deny, re-enable permissions and restart the app.

### Fallback

If the process tap fails on your OS build, use a virtual device such as [BlackHole](https://github.com/ExistentialAudio/BlackHole) and select it as the output (documented limitation until we add an explicit device picker).

### Day 2 acceptance (Mac)

- [ ] `npm run tauri:dev` launches the always-on-top window
- [ ] Start begins system-audio capture (non-zero level / stats with Meet or YouTube playing)
- [ ] Stop ends the tap cleanly
- [ ] Denied permission → clear error (not a hang)

vad-proxy can stay remote (`wss://voice.biosystems.dev/graphql`); only capture runs on the Mac.

## Repo layout

| Path | Role |
|------|------|
| `src/lib/vadProxy.ts` | Day 1 GraphQL WS client |
| `src/` | React + Vite overlay UI |
| `src-tauri/` | Tauri shell + macOS capture (Day 2) |
| `scripts/smoke-vad.mjs` | Headless connect/append/stop |
| `docs/MVP_PLAN.md` | Full MVP plan |

## License

MIT — see [LICENSE](LICENSE).
