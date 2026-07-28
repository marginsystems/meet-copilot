import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { silencePcm } from "../lib/pcm";
import { isTauri } from "../lib/tauriEnv";
import {
  resolveVadProxyConfig,
  VadProxySession,
  type VadTranscriptEvent,
} from "../lib/vadProxy";

export type CaptureCallbacks = {
  onEvent: (event: VadTranscriptEvent) => void;
  onSystem?: (message: string) => void;
};

export type CaptureLevel = {
  frames: number;
  drops: number;
  sampleRate: number;
  peak: number;
  rms: number;
};

type CaptureStatsPayload = {
  frames: number;
  drops: number;
  sampleRate: number;
  peak: number;
  rms: number;
};

/**
 * Start/Stop:
 * - Browser: Day 1 vad-proxy silence smoke (then disconnect).
 * - Tauri: vad-proxy listen, then macOS system capture; Stop tears both down.
 */
export function useCapture(callbacks: CaptureCallbacks) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const sessionRef = useRef<VadProxySession | null>(null);
  const unlistenStatsRef = useRef<UnlistenFn | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [status, setStatus] = useState<string>("Idle");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<CaptureLevel | null>(null);
  const [tauri] = useState(() => isTauri());

  useEffect(() => {
    return () => {
      void unlistenStatsRef.current?.();
      unlistenStatsRef.current = null;
    };
  }, []);

  const start = useCallback(async () => {
    if (sessionRef.current) return;
    setError(null);
    setSessionId(null);
    setLevel(null);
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

      if (tauri) {
        unlistenStatsRef.current = await listen<CaptureStatsPayload>(
          "capture://stats",
          (event) => {
            setLevel({
              frames: event.payload.frames,
              drops: event.payload.drops,
              sampleRate: event.payload.sampleRate,
              peak: event.payload.peak,
              rms: event.payload.rms,
            });
          },
        );
        await invoke("start_system_capture");
        setStatus("Capturing system audio");
        callbacksRef.current.onSystem?.(
          "System capture started (Core Audio tap)",
        );
        return;
      }

      for (let i = 0; i < 3; i++) {
        await session.appendAudio(silencePcm(200));
      }
      callbacksRef.current.onSystem?.(
        "Smoke: sent 3 silence PCM chunks via appendAudio",
      );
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
      if (tauri) {
        await invoke("stop_system_capture").catch(() => undefined);
      }
      await unlistenStatsRef.current?.();
      unlistenStatsRef.current = null;
      await session.stop().catch(() => undefined);
      sessionRef.current = null;
      setLevel(null);
    }
  }, [tauri]);

  const stop = useCallback(async () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    setCapturing(false);
    setSessionId(null);
    setLevel(null);

    if (tauri) {
      try {
        await invoke("stop_system_capture");
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
    await unlistenStatsRef.current?.();
    unlistenStatsRef.current = null;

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
  }, [tauri]);

  return { capturing, status, sessionId, error, level, tauri, start, stop };
}
