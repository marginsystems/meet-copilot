import { useState } from "react";
import type { ChatLine } from "../components/Chat";

/** DeepSeek coaching nudges (Day 4) — key stays in Rust. */
export function useCoach() {
  const [nudges] = useState<ChatLine[]>([]);
  return { nudges };
}
