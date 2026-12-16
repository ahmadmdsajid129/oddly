/**
 * @file server-clock.ts
 * @package @oddly/admin
 *
 * Server-time synced Drop Clock helper for Control Room top bar & Today hero.
 */

let offsetMs = 0;
let synced = false;

export function getSyncedNowMs(localNowMs = Date.now()): number {
  return localNowMs + offsetMs;
}

export async function syncAdminServerClock(): Promise<number> {
  if (synced) return offsetMs;
  try {
    const t0 = Date.now();
    const res = await fetch("/v1/health", { cache: "no-store" });
    const t1 = Date.now();
    if (!res.ok) return offsetMs;
    const data = (await res.json()) as { time?: string };
    if (data?.time) {
      const serverMs = Date.parse(data.time);
      if (Number.isFinite(serverMs)) {
        offsetMs = Math.round(serverMs - (t0 + t1) / 2);
        synced = true;
      }
    }
  } catch {
    // Keep offset 0 if unreachable
  }
  return offsetMs;
}

export function getDropClockState(nowMs = getSyncedNowMs()) {
  // 07:00 IST = 01:30 UTC
  const now = new Date(nowMs);
  const nextLock = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 30, 0)
  );
  if (nextLock.getTime() <= nowMs) {
    nextLock.setUTCDate(nextLock.getUTCDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((nextLock.getTime() - nowMs) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");

  // Progress through the 24h cycle (0..1)
  const elapsedSec = 86400 - diffSec;
  const progress = Math.min(1, Math.max(0, elapsedSec / 86400));

  // Window phase
  const phase =
    diffSec <= 60 ? "Lock 07:00" : elapsedSec < 300 ? "Recap 07:05" : "Open";

  return {
    phase,
    countdown: `${h}:${m}:${s}`,
    progress,
    istLabel: `${nextLock.toISOString().slice(0, 10)} 07:00 IST`,
    localLabel: nextLock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

