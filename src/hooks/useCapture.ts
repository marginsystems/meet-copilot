import { useCallback, useState } from "react";

/** Capture start/stop — wired to Tauri commands in Day 2–3. */
export function useCapture() {
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(
    "Capture not wired yet (scaffold)",
  );

  const start = useCallback(async () => {
    setError("Capture not wired yet — see src-tauri/src/capture/");
    setCapturing(false);
  }, []);

  const stop = useCallback(async () => {
    setCapturing(false);
  }, []);

  return { capturing, error, start, stop };
}
