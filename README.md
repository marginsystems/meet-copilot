# meet-copilot

Live meeting coach: **system / Meet audio → [vad-proxy](https://github.com/marginsystems/vad-proxy) transcripts → DeepSeek nudges** in a small always-on-top side chat.

**Status:** Day 1 — TypeScript `graphql-ws` client talks to vad-proxy (`listen` + `appendAudio`). Desktop capture and DeepSeek coaching are still TODO — see [MVP plan](docs/MVP_PLAN.md) and [#1](https://github.com/marginsystems/meet-copilot/issues/1).

## Idea

1. Capture desktop / Chrome / Google Meet system audio (optional mic) — Day 2+.
2. Stream 16 kHz mono PCM to `vad-proxy` over GraphQL WebSocket (`listen` + `appendAudio`) — **Day 1 done** (TS client).
3. Paste meeting context (goals, avoid topics, talking points).
4. Every ~6–10s, send a rolling transcript + context to DeepSeek — Day 4.

## Architecture (target)

```
System audio (+ mic) → Capture helper → vad-proxy WS → Transcript buffer → DeepSeek → Side chat
```

Day 1 wires the middle hop from the Vite UI. Silence PCM is used to smoke-test `appendAudio` until capture lands.

We borrow **capture ideas** from [Meetily](https://github.com/Zackriya-Solutions/meetily). We do **not** ship local Whisper — transcription is `vad-proxy`.

## Point at local or production vad-proxy

| Target | `VITE_VAD_PROXY_URL` | Key |
|--------|----------------------|-----|
| Local Docker | `ws://127.0.0.1:8080/graphql` | unset if server has no key |
| Production | `wss://voice.biosystems.dev/graphql` | set `VITE_VAD_PROXY_VOICE_API_KEY` to match server |

HTTP `GET`/`POST` `/graphql` returns **405** (WebSocket only).

```bash
cp .env.example .env
# edit VITE_VAD_PROXY_* then:
npm install
npm run dev
```

Open http://localhost:1420 → **Start** (connect + listen + 3 silence chunks) → **Stop**.

Headless smoke (same env vars):

```bash
npm run smoke:vad
```

```bash
npm run build   # typecheck + production Vite build
```

### API key in the browser (temporary)

Day 1 uses Vite `VITE_*` env vars so the key is visible to the webview. That is fine for local/dev demos. When the Tauri shell builds on macOS, move the client into `src-tauri/src/vad_proxy.rs` so secrets stay in Rust.

## Repo layout

| Path | Role |
|------|------|
| `src/lib/vadProxy.ts` | Day 1 GraphQL WS client |
| `src/` | React + Vite overlay UI |
| `src-tauri/` | Tauri / Rust stubs (capture + future native client) |
| `scripts/smoke-vad.mjs` | Headless connect/append/stop |
| `docs/MVP_PLAN.md` | Full MVP plan |

## License

MIT — see [LICENSE](LICENSE).
