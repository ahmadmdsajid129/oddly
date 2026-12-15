"use client";

import { useEffect, useState } from "react";

export interface PresenceSnapshot {
  lanes: Record<string, number>;
  total_here_now: number;
}

export const PING_INTERVAL_MS = 25_000;
export const POLL_INTERVAL_MS = 15_000;

export interface PresenceControllerOptions {
  laneSlug: string;
  isVisible: () => boolean;
  onCounts: (snapshot: PresenceSnapshot) => void;
  fetchImpl?: typeof fetch;
}

export function createPresenceController({
  laneSlug,
  isVisible,
  onCounts,
  fetchImpl = fetch,
}: PresenceControllerOptions) {
  let active = true;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  const sendPing = async () => {
    if (!active || !isVisible()) return;
    try {
      await fetchImpl("/v1/presence/ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ lane: laneSlug }),
      });
    } catch {
      // Silent failure: presence is best-effort
    }
  };

  const fetchCounts = async () => {
    if (!active || !isVisible()) return;
    try {
      const res = await fetchImpl("/v1/presence", { credentials: "include" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        lanes?: Record<string, number>;
        total_here_now?: number;
      };
      if (active && data?.ok && data.lanes) {
        onCounts({
          lanes: data.lanes,
          total_here_now: data.total_here_now ?? 0,
        });
      }
    } catch {
      // Silent fallback
    }
  };

  const start = () => {
    if (pingTimer || pollTimer) return;
    void sendPing();
    void fetchCounts();
    pingTimer = setInterval(() => void sendPing(), PING_INTERVAL_MS);
    pollTimer = setInterval(() => void fetchCounts(), POLL_INTERVAL_MS);
  };

  const stop = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const handleVisibilityChange = () => {
    if (isVisible()) {
      start();
    } else {
      stop();
    }
  };

  const destroy = () => {
    active = false;
    stop();
  };

  return { start, stop, handleVisibilityChange, destroy };
}

export function usePresence(laneSlug: string = "everyday") {
  const [presence, setPresence] = useState<PresenceSnapshot>({
    lanes: {},
    total_here_now: 0,
  });

  useEffect(() => {
    const isVisible = () =>
      typeof document === "undefined" || document.visibilityState === "visible";

    const ctrl = createPresenceController({
      laneSlug,
      isVisible,
      onCounts: setPresence,
    });

    if (isVisible()) {
      ctrl.start();
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", ctrl.handleVisibilityChange);
    }

    return () => {
      ctrl.destroy();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", ctrl.handleVisibilityChange);
      }
    };
  }, [laneSlug]);

  return presence;
}
