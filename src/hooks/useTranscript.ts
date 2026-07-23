import { useCallback, useRef, useState } from "react";
import type { ChatLine } from "../components/Chat";
import type { VadTranscriptEvent } from "../lib/vadProxy";

function nowLabel(): string {
  return new Date().toLocaleTimeString();
}

/** Accumulates transcript events from VadProxySession. */
export function useTranscript() {
  const [lines, setLines] = useState<ChatLine[]>([]);
  const idCounter = useRef(0);

  const clear = useCallback(() => {
    setLines([]);
    idCounter.current = 0;
  }, []);

  const onEvent = useCallback((ev: VadTranscriptEvent) => {
    if (ev.kind === "transcript" && ev.text) {
      const interim = Boolean(ev.interim);
      setLines((prev) => [
        ...prev,
        {
          id: `line-${idCounter.current++}`,
          kind: "transcript",
          text: interim ? `(interim) ${ev.text}` : ev.text!,
          at: nowLabel(),
        },
      ]);
      return;
    }
    if (ev.kind === "error" && ev.message) {
      setLines((prev) => [
        ...prev,
        {
          id: `line-${idCounter.current++}`,
          kind: "system",
          text: ev.message!,
          at: nowLabel(),
        },
      ]);
    }
  }, []);

  const pushSystem = useCallback((text: string) => {
    setLines((prev) => [
      ...prev,
      {
        id: `line-${idCounter.current++}`,
        kind: "system",
        text,
        at: nowLabel(),
      },
    ]);
  }, []);

  return { lines, onEvent, clear, pushSystem };
}
