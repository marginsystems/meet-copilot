import { useState } from "react";
import type { ChatLine } from "../components/Chat";

/** DeepSeek coaching nudges (Day 4 stub — key stays in Rust when wired). */
export function useCoach() {
  const [nudges] = useState<ChatLine[]>([]);
  return { nudges };
}
