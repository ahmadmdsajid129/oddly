import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createPresenceController } from "./use-presence";

describe("RT-03 createPresenceController visibility gating", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not ping when tab is hidden", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, lanes: { everyday: 25 }, total_here_now: 25 }), {
        status: 200,
      })
    );
    const onCounts = vi.fn();

    const ctrl = createPresenceController({
      laneSlug: "everyday",
      isVisible: () => false,
      onCounts,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    ctrl.handleVisibilityChange();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mockFetch).not.toHaveBeenCalled();
    ctrl.destroy();
  });

  it("pings and polls while visible, and stops immediately when hidden", async () => {
    let visible = true;
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, lanes: { memes: 40 }, total_here_now: 40 }), {
        status: 200,
      })
    );
    const onCounts = vi.fn();

    const ctrl = createPresenceController({
      laneSlug: "memes",
      isVisible: () => visible,
      onCounts,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    ctrl.start();
    await vi.advanceTimersByTimeAsync(100);
    const callsWhileVisible = mockFetch.mock.calls.length;
    expect(callsWhileVisible).toBeGreaterThanOrEqual(2);
    expect(onCounts).toHaveBeenCalledWith({ lanes: { memes: 40 }, total_here_now: 40 });

    visible = false;
    ctrl.handleVisibilityChange();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mockFetch.mock.calls.length).toBe(callsWhileVisible);

    ctrl.destroy();
  });
});

