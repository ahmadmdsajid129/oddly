/**
 * @file server-clock.ts
 * @package @oddly/web
 *
 * RT-07: Server-time clock synchronization so 07:00 IST countdowns
 * stay accurate (< 1s error) even when a player's device clock is skewed.
 */

let clockOffsetMs = 0;
let lastSyncAtMs = 0;
let inFlightSync: Promise<number> | null = null;

const RESYNC_INTERVAL_MS = 5 * 60 * 1000;

export function computeClockOffsetMs(
  serverIso: string,
  requestStartMs: number,
  responseEndMs: number
): number {
  const serverMs = Date.parse(serverIso);
  if (!Number.isFinite(serverMs)) return 0;
  const rttMidpointMs = (requestStartMs + responseEndMs) / 2;
  return Math.round(serverMs - rttMidpointMs);
}

export function applyServerClockSample(
  serverIso: string,
  requestStartMs: number,
  responseEndMs: number
): number {
  clockOffsetMs = computeClockOffsetMs(serverIso, requestStartMs, responseEndMs);
  lastSyncAtMs = responseEndMs;
  return clockOffsetMs;
}

export function getSyncedNowMs(localNowMs: number = Date.now()): number {
  return localNowMs + clockOffsetMs;
}

export function getClockOffsetMs(): number {
  return clockOffsetMs;
}

export function resetServerClockOffset(): void {
  clockOffsetMs = 0;
  lastSyncAtMs = 0;
  inFlightSync = null;
}

export async function syncServerClock(force = false): Promise<number> {
  const now = Date.now();
  if (!force && lastSyncAtMs > 0 && now - lastSyncAtMs < RESYNC_INTERVAL_MS) {
    return clockOffsetMs;
  }
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch("/v1/health", { cache: "no-store" });
      const t1 = Date.now();
      if (!res.ok) return clockOffsetMs;
      const data = (await res.json()) as { time?: string };
      if (data?.time) {
        return applyServerClockSample(data.time, t0, t1);
      }
    } catch {
      // Keep existing offset if offline
    } finally {
      inFlightSync = null;
    }
    return clockOffsetMs;
  })();

  return inFlightSync;
}

