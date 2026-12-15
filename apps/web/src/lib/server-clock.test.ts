import { describe, it, expect, beforeEach } from "vitest";
import {
  applyServerClockSample,
  getSyncedNowMs,
  resetServerClockOffset,
} from "./server-clock";

describe("RT-07 server-clock skew compensation", () => {
  beforeEach(() => {
    resetServerClockOffset();
  });

  it("compensates for +5 minute client clock skew with < 1s error", () => {
    const trueServerMs = Date.parse("2026-12-15T01:20:00.000Z");
    const skewMs = 5 * 60 * 1000; // client is 5 min fast
    const rttMs = 80;

    const clientT0 = trueServerMs + skewMs - rttMs / 2;
    const clientT1 = trueServerMs + skewMs + rttMs / 2;

    applyServerClockSample("2026-12-15T01:20:00.000Z", clientT0, clientT1);

    const laterTrueServerMs = trueServerMs + 10_000;
    const laterSkewedClientMs = laterTrueServerMs + skewMs;
    const syncedNow = getSyncedNowMs(laterSkewedClientMs);

    expect(Math.abs(syncedNow - laterTrueServerMs)).toBeLessThan(1000);
    expect(Math.abs(syncedNow - laterTrueServerMs)).toBeLessThan(50);
  });

  it("compensates for -3 hour client clock skew with < 1s error", () => {
    const trueServerMs = Date.parse("2026-12-15T01:20:00.000Z");
    const skewMs = -3 * 60 * 60 * 1000; // client is 3 hours slow
    const rttMs = 120;

    const clientT0 = trueServerMs + skewMs - rttMs / 2;
    const clientT1 = trueServerMs + skewMs + rttMs / 2;

    applyServerClockSample("2026-12-15T01:20:00.000Z", clientT0, clientT1);

    const laterTrueServerMs = trueServerMs + 60_000;
    const laterSkewedClientMs = laterTrueServerMs + skewMs;
    const syncedNow = getSyncedNowMs(laterSkewedClientMs);

    expect(Math.abs(syncedNow - laterTrueServerMs)).toBeLessThan(1000);
  });
});

