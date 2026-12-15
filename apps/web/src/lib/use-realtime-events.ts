"use client";

import { useEffect, useState } from "react";

export type RealtimeEventType =
  | "stats"
  | "drop_open"
  | "twin_arrived"
  | "keep_request"
  | "orbit_wave";

export interface RealtimeEventMessage {
  topic: RealtimeEventType;
  lane?: string;
  [key: string]: unknown;
}

export const FALLBACK_POLL_MS = 15_000;

export function computeReconnectDelayMs(
  attempt: number,
  random: number = Math.random()
): number {
  const base = Math.min(30_000, 1000 * Math.pow(2, Math.max(0, attempt)));
  const jitterFactor = 0.5 + 0.5 * Math.min(1, Math.max(0, random));
  return Math.round(base * jitterFactor);
}

export interface WebSocketLike {
  readyState: number;
  close: () => void;
  onopen: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev?: unknown) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
}

export interface RealtimeControllerOptions {
  wsUrl?: string;
  lane?: string;
  onEvent: (msg: RealtimeEventMessage) => void;
  onFallbackPoll?: () => Promise<void> | void;
  onStatusChange?: (status: "connected" | "reconnecting" | "idle") => void;
  createSocket?: (url: string) => WebSocketLike;
}

export function createRealtimeEventsController({
  wsUrl,
  lane = "everyday",
  onEvent,
  onFallbackPoll,
  onStatusChange,
  createSocket,
}: RealtimeControllerOptions) {
  let destroyed = false;
  let attempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let socket: WebSocketLike | null = null;

  const startPollingFallback = () => {
    if (pollTimer || !onFallbackPoll) return;
    void onFallbackPoll();
    pollTimer = setInterval(() => void onFallbackPoll(), FALLBACK_POLL_MS);
  };

  const stopPollingFallback = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const connect = () => {
    if (destroyed || !wsUrl) {
      onStatusChange?.("idle");
      return;
    }

    const factory: ((u: string) => WebSocketLike) | null =
      createSocket ??
      (typeof WebSocket !== "undefined" ? (u: string) => new WebSocket(u) as unknown as WebSocketLike : null);
    if (!factory) {
      onStatusChange?.("idle");
      return;
    }

    const sep = wsUrl.includes("?") ? "&" : "?";
    const ws = factory(`${wsUrl}${sep}lane=${encodeURIComponent(lane)}`);
    socket = ws;

    ws.onopen = () => {
      if (destroyed) return;
      attempt = 0;
      stopPollingFallback();
      onStatusChange?.("connected");
    };

    ws.onmessage = (ev) => {
      if (destroyed) return;
      try {
        const parsed = JSON.parse(String(ev.data)) as RealtimeEventMessage;
        if (parsed?.topic) {
          onEvent(parsed);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    const handleDisconnect = () => {
      if (destroyed) return;
      onStatusChange?.("reconnecting");
      startPollingFallback();
      const delay = computeReconnectDelayMs(attempt++);
      reconnectTimer = setTimeout(connect, delay);
    };

    ws.onclose = handleDisconnect;
    ws.onerror = () => {
      // onclose handles reconnect
    };
  };

  const destroy = () => {
    destroyed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    stopPollingFallback();
    try {
      socket?.close();
    } catch {}
  };

  return { connect, destroy };
}

export function useRealtimeEvents(
  lane: string = "everyday",
  onEvent?: (msg: RealtimeEventMessage) => void
) {
  const [status, setStatus] = useState<"connected" | "reconnecting" | "idle">("idle");

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_REALTIME_WS_URL;
    if (!wsUrl) return;

    const ctrl = createRealtimeEventsController({
      wsUrl,
      lane,
      onEvent: (msg) => onEvent?.(msg),
      onStatusChange: setStatus,
    });
    ctrl.connect();
    return () => ctrl.destroy();
  }, [lane, onEvent]);

  return { status, isReconnecting: status === "reconnecting" };
}
