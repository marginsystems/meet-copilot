/** 16 kHz mono signed Int16 helpers for Day 1 smoke appendAudio. */

const SAMPLE_RATE = 16_000;

/** ~200 ms of silence as Int16 PCM. */
export function silencePcm(durationMs = 200): Int16Array {
  const samples = Math.max(1, Math.round((SAMPLE_RATE * durationMs) / 1000));
  return new Int16Array(samples);
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
