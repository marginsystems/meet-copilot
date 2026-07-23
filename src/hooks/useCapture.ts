import { useCallback, useRef, useState } from "react";
import { silencePcm } from "../lib/pcm";
import {
  resolveVadProxyConfig,
  VadProxySession,
  type VadTranscriptEvent,
} from "../lib/vadProxy";

export type CaptureCallbacks = {
  onEvent: (event: VadTranscriptEvent) => void;
  onSystem?: (message: string) => void;
};

/** Day 1: Start/Stop = vad-proxy session (smoke silence append). Capture = Day 2+. */
export function useCapture(callbacks: CaptureCallbacks) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const sessionRef = useRef<VadProxySession | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [status, setStatus] = useState<string>("Idle");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    if (sessionRef.current) return;
    setError(null);
    setSessionId(null);
    const { url, apiKey } = resolveVadProxyConfig();
    setStatus(`Connecting ${url}…`);

    const session = new VadProxySession(url, apiKey, {
      onEvent: (ev) => {
        callbacksRef.current.onEvent(ev);
        if (ev.kind === "session_started" && ev.sessionId) {
          setSessionId(String(ev.sessionId));
        }
      },
      onError: (message) => {
        setError(message);
        setStatus("Error");
        callbacksRef.current.onSystem?.(message);
      },
      onStatus: (message) => {
        setStatus(message);
        callbacksRef.current.onSystem?.(message);
      },
    });

    sessionRef.current = session;
    setCapturing(true);
    session.start();

    try {
      await session.waitForSession();
      setSessionId(session.getSessionId());
      for (let i = 0; i < 3; i++) {
        await session.appendAudio(silencePcm(200));
      }
      callbacksRef.current.onSystem?.(
        "Smoke: sent 3 silence PCM chunks via appendAudio",
      );
      // Day 1: tear down after smoke so Start can run again. Day 3 keeps the session open.
      await session.stop();
      sessionRef.current = null;
      setCapturing(false);
      setSessionId(null);
      setStatus("Smoke OK — disconnected (ready to Start again)");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      setStatus("Failed");
      setCapturing(false);
      await session.stop().catch(() => undefined);
      sessionRef.current = null;
    }
  }, []);

  const stop = useCallback(async () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    setCapturing(false);
    setSessionId(null);
    if (!session) {
      setStatus("Idle");
      return;
    }
    setStatus("Stopping…");
    try {
      await session.stop();
      setStatus("Idle");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("Idle");
    }
  }, []);

  return { capturing, status, sessionId, error, start, stop };
}
