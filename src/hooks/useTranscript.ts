import { useState } from "react";
import type { ChatLine } from "../components/Chat";

/** Listens for vad-proxy transcript events via Tauri (Day 3). */
export function useTranscript() {
  const [lines] = useState<ChatLine[]>([]);
  return { lines };
}
