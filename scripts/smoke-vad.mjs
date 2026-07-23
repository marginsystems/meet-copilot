#!/usr/bin/env node
/**
 * Headless Day 1 smoke: connect → listen → append silence → stop.
 *
 *   VITE_VAD_PROXY_URL / VAD_PROXY_URL
 *   VITE_VAD_PROXY_VOICE_API_KEY / VAD_PROXY_VOICE_API_KEY
 *
 *   node scripts/smoke-vad.mjs
 */

import { createClient } from "graphql-ws";
import WebSocket from "ws";

const url =
  process.env.VITE_VAD_PROXY_URL ||
  process.env.VAD_PROXY_URL ||
  "ws://127.0.0.1:8080/graphql";
const apiKey =
  process.env.VITE_VAD_PROXY_VOICE_API_KEY ||
  process.env.VAD_PROXY_VOICE_API_KEY ||
  "";

const LISTEN = `subscription { listen(sampleRate: 16000) { kind sessionId text interim message fatal } }`;
const APPEND = `mutation($sessionId: ID!, $audio: String!) {
  appendAudio(sessionId: $sessionId, audioBase64: $audio)
}`;
const STOP = `mutation($sessionId: ID!) { stopSession(sessionId: $sessionId) }`;

function silenceB64(ms = 200) {
  const n = Math.round((16000 * ms) / 1000) * 2;
  return Buffer.alloc(n).toString("base64");
}

const client = createClient({
  url,
  webSocketImpl: WebSocket,
  connectionParams: apiKey ? { apiKey } : undefined,
});

let sessionId = null;

try {
  console.log("connecting", url, apiKey ? "(with apiKey)" : "(no apiKey)");

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout waiting for session")), 15000);
    client.subscribe(
      { query: LISTEN },
      {
        next: (msg) => {
          const ev = msg.data?.listen;
          if (!ev) return;
          console.log("event", ev.kind, ev.sessionId || "", ev.message || "");
          if (ev.kind === "session_started" && ev.sessionId) {
            sessionId = ev.sessionId;
            clearTimeout(t);
            resolve();
          }
        },
        error: (err) => {
          clearTimeout(t);
          reject(err);
        },
        complete: () => {},
      },
    );
  });

  console.log("session", sessionId);
  for (let i = 0; i < 3; i++) {
    for await (const _ of client.iterate({
      query: APPEND,
      variables: { sessionId, audio: silenceB64() },
    })) {
      /* one shot */
    }
    console.log("appendAudio ok", i + 1);
  }
  for await (const _ of client.iterate({
    query: STOP,
    variables: { sessionId },
  })) {
    /* one shot */
  }
  console.log("stopSession ok");
  client.dispose();
  console.log("SMOKE_OK");
  process.exit(0);
} catch (err) {
  console.error("SMOKE_FAIL", err);
  try {
    client.dispose();
  } catch {
    /* ignore */
  }
  process.exit(1);
}
