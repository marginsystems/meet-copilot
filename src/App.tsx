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

export default function App() {
  const [context, setContext] = useState<MeetingContext>(emptyContext);
  const { lines: transcriptLines, onEvent, clear, pushSystem } = useTranscript();
  const { nudges } = useCoach();
  const { capturing, status, sessionId, error, start, stop } = useCapture({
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
          </p>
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
        Day 1 · GraphQL WS ·{" "}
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
