# meet-copilot

Live meeting coach: **system / Meet audio → [vad-proxy](https://github.com/marginsystems/vad-proxy) transcripts → DeepSeek nudges** in a small always-on-top side chat.

**Status:** Day 0 scaffold on `main`. Capture, GraphQL streaming, and coaching are stubbed — see the [MVP plan](docs/MVP_PLAN.md).

## Idea

1. Capture desktop / Chrome / Google Meet system audio (optional mic).
2. Stream 16 kHz mono PCM to `vad-proxy` over GraphQL WebSocket (`listen` + `appendAudio`).
3. Paste meeting context (goals, avoid topics, talking points).
4. Every ~6–10s, send a rolling transcript + context to DeepSeek and show short coaching bullets.

## Architecture (target)

```
System audio (+ mic) → Capture helper → vad-proxy WS → Transcript buffer → DeepSeek → Side chat
```

We borrow **capture ideas** from [Meetily](https://github.com/Zackriya-Solutions/meetily) (system loopback / Core Audio / WASAPI). We do **not** ship local Whisper — transcription is `vad-proxy`.

## Repo layout

| Path | Role |
|------|------|
| `src/` | React + Vite overlay UI (scaffold) |
| `src-tauri/` | Tauri / Rust capture + coach stubs (not wired yet) |
| `docs/MVP_PLAN.md` | Full MVP plan |

## Prerequisites (when wired)

- [vad-proxy](https://github.com/marginsystems/vad-proxy) running locally (`ws://127.0.0.1:8080/graphql`) or remote (`wss://voice.biosystems.dev/graphql`)
- `VAD_PROXY_VOICE_API_KEY` if the server requires it
- `DEEPSEEK_API_KEY` for coaching
- Rust + Tauri toolchain (for the native shell; UI can be previewed with Vite alone)

## Quick start (UI scaffold)

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:1420 — Start/Stop and coaching are placeholders until Day 1–4 work lands.

```bash
npm run build   # typecheck + production Vite build
```

## Config

See [`.env.example`](.env.example). Keys stay out of the webview in the final design (Rust-side coach / vad-proxy client).

## License

MIT — see [LICENSE](LICENSE).
