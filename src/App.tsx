import { useMemo, useState } from "react";
import { Chat } from "./components/Chat";
import { ContextPanel, type MeetingContext } from "./components/ContextPanel";
import { TitleBar } from "./components/TitleBar";
import { useCapture } from "./hooks/useCapture";
import { useCoach } from "./hooks/useCoach";
import { useTranscript } from "./hooks/useTranscript";

const emptyContext: MeetingContext = {
  goal: "",
  avoid: "",
  talkingPoints: "",
};

export default function App() {
  const [context, setContext] = useState<MeetingContext>(emptyContext);
  const { capturing, error, start, stop } = useCapture();
  const { lines: transcriptLines } = useTranscript();
  const { nudges } = useCoach();

  const lines = useMemo(
    () => [...transcriptLines, ...nudges],
    [transcriptLines, nudges],
  );

  return (
    <div className="app">
      <TitleBar />
      <div className="main">
        <ContextPanel value={context} onChange={setContext} />
        <div className="controls">
          <button
            type="button"
            className="primary"
            disabled={capturing}
            onClick={() => void start()}
          >
            Start
          </button>
          <button type="button" disabled={!capturing} onClick={() => void stop()}>
            Stop
          </button>
        </div>
        {error ? (
          <p className="chat-empty" role="status">
            {error}
          </p>
        ) : null}
        <Chat lines={lines} />
      </div>
      <footer className="footer">
        Scaffold ·{" "}
        <a
          href="https://github.com/marginsystems/meet-copilot"
          target="_blank"
          rel="noreferrer"
        >
          marginsystems/meet-copilot
        </a>{" "}
        · plan in docs/MVP_PLAN.md
      </footer>
    </div>
  );
}
