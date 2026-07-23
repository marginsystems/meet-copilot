/**
 * vad-proxy GraphQL WebSocket client (graphql-transport-ws).
 * Mirrors marginsystems/vad-proxy frontend/src/lib/graphql.ts for Day 1.
 * HTTP /graphql is 405 — WS only.
 */

import { createClient, type Client } from "graphql-ws";
import { int16ToBase64 } from "./pcm";

const LISTEN_SUB = `subscription Listen {
  listen(sampleRate: 16000) {
    kind sessionId text turnComplete endPhrase startSecs endSecs sttBackend interim message fatal
  }
}`;

const APPEND_MUTATION = `mutation Append($sessionId: ID!, $audio: String!) {
  appendAudio(sessionId: $sessionId, audioBase64: $audio)
}`;

const STOP_MUTATION = `mutation Stop($sessionId: ID!) {
  stopSession(sessionId: $sessionId)
}`;

export type VadTranscriptEvent = {
  kind: string;
  sessionId?: string | null;
  text?: string | null;
  interim?: boolean;
  message?: string | null;
  fatal?: boolean;
};

export type VadProxyCallbacks = {
  onEvent: (event: VadTranscriptEvent) => void;
  onError: (message: string) => void;
  onStatus: (message: string) => void;
};

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function resolveVadProxyConfig(): { url: string; apiKey?: string } {
  const url =
    (import.meta.env.VITE_VAD_PROXY_URL as string | undefined)?.trim() ||
    "ws://127.0.0.1:8080/graphql";
  const apiKey =
    (import.meta.env.VITE_VAD_PROXY_VOICE_API_KEY as string | undefined)?.trim() ||
    undefined;
  return { url, apiKey: apiKey || undefined };
}

export class VadProxySession {
  private client: Client | null = null;
  private disposeSub: (() => void) | null = null;
  private sessionId: string | null = null;
  private sessionReady!: Promise<void>;
  private resolveSessionReady!: () => void;
  private rejectSessionReady!: (err: Error) => void;
  private sessionSettled = false;
  private subscriptionClosed!: Promise<void>;
  private resolveSubscriptionClosed!: () => void;

  constructor(
    private readonly wsUrl: string,
    private readonly apiKey: string | undefined,
    private readonly callbacks: VadProxyCallbacks,
  ) {
    this.resetSessionReady();
    this.resetSubscriptionClosed();
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  private resetSessionReady(): void {
    this.sessionSettled = false;
    this.sessionReady = new Promise((resolve, reject) => {
      this.resolveSessionReady = () => {
        if (this.sessionSettled) return;
        this.sessionSettled = true;
        resolve();
      };
      this.rejectSessionReady = (err: Error) => {
        if (this.sessionSettled) return;
        this.sessionSettled = true;
        reject(err);
      };
    });
  }

  private resetSubscriptionClosed(): void {
    this.subscriptionClosed = new Promise((resolve) => {
      this.resolveSubscriptionClosed = resolve;
    });
  }

  private failSession(err: unknown): void {
    const message = formatError(err);
    this.callbacks.onError(message);
    this.rejectSessionReady(new Error(message));
    this.resolveSubscriptionClosed();
  }

  async waitForSession(timeoutMs = 15_000): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.sessionReady,
        new Promise<void>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error(
                  `Timed out connecting to ${this.wsUrl}. Is vad-proxy running?`,
                ),
              ),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  start(): void {
    this.resetSessionReady();
    this.resetSubscriptionClosed();
    this.sessionId = null;

    this.client = createClient({
      url: this.wsUrl,
      connectionParams: this.apiKey ? { apiKey: this.apiKey } : undefined,
      on: {
        connected: () => this.callbacks.onStatus("WebSocket connected"),
        closed: (event: unknown) => {
          const code =
            event && typeof event === "object" && "code" in event
              ? (event as { code?: number }).code
              : undefined;
          if (code === 4403) {
            this.failSession("Origin or API key not allowed by server (4403)");
            return;
          }
          // Avoid hanging waitForSession() if the socket dies before session_started
          // (including normal close 1000 — still a failure if we never got a session).
          if (!this.sessionSettled) {
            this.failSession(
              `WebSocket closed (${code ?? "unknown"}) before session started`,
            );
          }
        },
        error: (err) => {
          this.failSession(err);
        },
      },
    });

    this.disposeSub = this.client.subscribe(
      { query: LISTEN_SUB },
      {
        next: (msg) => {
          const ev = msg.data?.listen as VadTranscriptEvent | undefined;
          if (!ev) return;
          this.callbacks.onEvent(ev);
          if (ev.kind === "session_started" && ev.sessionId) {
            this.sessionId = String(ev.sessionId);
            this.resolveSessionReady();
            this.callbacks.onStatus(`Session started: ${this.sessionId}`);
          }
          if (ev.kind === "error" && ev.fatal) {
            this.callbacks.onError(ev.message ?? "Session error");
          }
        },
        error: (err) => {
          this.failSession(err);
        },
        complete: () => {
          this.callbacks.onStatus("Subscription complete");
          this.resolveSubscriptionClosed();
        },
      },
    );
  }

  async appendAudio(pcm: Int16Array): Promise<void> {
    if (!this.client || !this.sessionId) {
      throw new Error("Session not ready for appendAudio");
    }
    const audio = int16ToBase64(pcm);
    try {
      for await (const _ of this.client.iterate({
        query: APPEND_MUTATION,
        variables: { sessionId: this.sessionId, audio },
      })) {
        /* one-shot mutation */
      }
    } catch (err) {
      this.callbacks.onError(`appendAudio failed: ${formatError(err)}`);
      throw err;
    }
  }

  async stop(): Promise<void> {
    if (this.client && this.sessionId) {
      try {
        for await (const _ of this.client.iterate({
          query: STOP_MUTATION,
          variables: { sessionId: this.sessionId },
        })) {
          /* one-shot */
        }
      } catch {
        /* best-effort */
      }
    }

    await Promise.race([
      this.subscriptionClosed,
      new Promise((resolve) => setTimeout(resolve, 3_000)),
    ]);

    this.disposeSub?.();
    this.disposeSub = null;
    this.client?.dispose();
    this.client = null;
    this.sessionId = null;
    this.callbacks.onStatus("Disconnected");
  }
}
