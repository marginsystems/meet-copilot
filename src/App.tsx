import { useMemo, useState } from "react";
import { Chat } from "./components/Chat";
import { ContextPanel, type MeetingContext } from "./components/ContextPanel";
import { TitleBar } from "./components/TitleBar";
import { useCapture } from "./hooks/useCapture";
import { useCoach } from "./hooks/useCoach";
import { useTranscript } from "./hooks/useTranscript";
import { resolveVadProxyConfig } from "./lib/vadProxy";

const emptyContext: MeetingContext = {
  goal: "",
  avoid: "",
  talkingPoints: "",
};

function levelBarWidth(peak: number): string {
  const pct = Math.min(100, Math.round(peak * 100 * 4));
  return `${pct}%`;
}

export default function App() {
  const [context, setContext] = useState<MeetingContext>(emptyContext);
  const { lines: transcriptLines, onEvent, clear, pushSystem } = useTranscript();
  const { nudges } = useCoach();
  const { capturing, status, sessionId, error, level, tauri, start, stop } =
    useCapture({
      onEvent,
      onSystem: pushSystem,
    });

  const lines = useMemo(
    () => [...transcriptLines, ...nudges],
    [transcriptLines, nudges],
  );

  const { url } = resolveVadProxyConfig();

  const handleStart = () => {
    clear();
    void start();
  };

  return (
    <div className="app">
      <TitleBar />
      <div className="main">
        <ContextPanel value={context} onChange={setContext} />
        <section className="panel">
          <h2>vad-proxy</h2>
          <p className="chat-empty" style={{ margin: 0 }}>
            {url}
            {sessionId ? (
              <>
                <br />
                session: <code>{sessionId}</code>
              </>
            ) : null}
            <br />
            status: {status}
            <br />
            shell: {tauri ? "Tauri (system capture)" : "browser (silence smoke)"}
          </p>
          {tauri && level ? (
            <div className="capture-meter" aria-live="polite">
              <div className="capture-meter-label">
                capture · {level.sampleRate} Hz · frames {level.frames}
                {level.drops > 0 ? ` · drops ${level.drops}` : ""}
              </div>
              <div className="capture-meter-track">
                <div
                  className="capture-meter-fill"
                  style={{ width: levelBarWidth(level.peak) }}
                />
              </div>
              <div className="capture-meter-label">
                peak {level.peak.toFixed(3)} · rms {level.rms.toFixed(3)}
              </div>
            </div>
          ) : null}
        </section>
        <div className="controls">
          <button
            type="button"
            className="primary"
            disabled={capturing}
            onClick={handleStart}
          >
            Start
          </button>
          <button type="button" disabled={!capturing} onClick={() => void stop()}>
            Stop
          </button>
        </div>
        {error ? (
          <p className="chat-empty" role="alert">
            {error}
          </p>
        ) : null}
        <Chat lines={lines} />
      </div>
      <footer className="footer">
        Day 2 · {tauri ? "Core Audio tap" : "browser smoke"} ·{" "}
        <a
          href="https://github.com/marginsystems/meet-copilot"
          target="_blank"
          rel="noreferrer"
        >
          marginsystems/meet-copilot
        </a>
      </footer>
    </div>
  );
}
