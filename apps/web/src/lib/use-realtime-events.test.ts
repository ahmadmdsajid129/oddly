import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  computeReconnectDelayMs,
  createRealtimeEventsController,
  FALLBACK_POLL_MS,
  type WebSocketLike,
} from "./use-realtime-events";

describe("RT-06 / RT-08 realtime UI events & jittered fallback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("dispatches live events in place and falls back to 15s polling + Reconnecting on socket drop", async () => {
    const events: string[] = [];
    const statuses: string[] = [];
    const pollFn = vi.fn();

    let latestSocket: WebSocketLike | null = null;

    const ctrl = createRealtimeEventsController({
      wsUrl: "wss://rt.oddly.app/ws",
      lane: "everyday",
      onEvent: (m) => events.push(m.topic),
      onFallbackPoll: pollFn,
      onStatusChange: (s) => statuses.push(s),
      createSocket: () => {
        latestSocket = {
          readyState: 1,
          close: vi.fn(),
          onopen: null,
          onmessage: null,
          onclose: null,
          onerror: null,
        };
        return latestSocket;
      },
    });

    ctrl.connect();
    latestSocket!.onopen?.();
    expect(statuses.at(-1)).toBe("connected");

    for (const topic of ["drop_open", "twin_arrived", "keep_request", "orbit_wave"]) {
      latestSocket!.onmessage?.({ data: JSON.stringify({ topic }) });
    }
    expect(events).toEqual(["drop_open", "twin_arrived", "keep_request", "orbit_wave"]);

    // Socket drops -> switches to reconnecting & starts 15s fallback polling
    latestSocket!.onclose?.();
    expect(statuses.at(-1)).toBe("reconnecting");
    expect(pollFn).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(FALLBACK_POLL_MS);
    expect(pollFn).toHaveBeenCalledTimes(2);

    ctrl.destroy();
  });

  it("applies bounded exponential backoff with jitter", () => {
    const d0 = computeReconnectDelayMs(0, 0);
    const d0Max = computeReconnectDelayMs(0, 1);
    expect(d0).toBe(500);
    expect(d0Max).toBe(1000);

    const d10 = computeReconnectDelayMs(10, 1);
    expect(d10).toBe(30_000);
  });
});

