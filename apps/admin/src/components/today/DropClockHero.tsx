"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { getDropClockState } from "@/lib/server-clock";
import { StatusChip } from "@/components/kit";

export function DropClockHero() {
  const [clock, setClock] = useState<ReturnType<typeof getDropClockState> | null>(null);

  useEffect(() => {
    const tick = () => setClock(getDropClockState());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section
      aria-label="Drop Clock"
      className="admin-sheet grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="min-w-0 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold">
            <Clock className="size-5 text-violet" aria-hidden="true" /> Drop clock
          </h2>
          {clock && (
            <StatusChip status={clock.phase === "Open" ? "ok" : "warn"} label={clock.phase} />
          )}
        </div>
        <div className="mt-5">
          <div
            className="relative h-2.5 rounded-pill bg-s3 border border-line-strong overflow-hidden"
            role="progressbar"
            aria-label="Daily cycle elapsed"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clock ? Math.floor(clock.progress * 100) : undefined}
          >
            <div
              className="h-full bg-violet"
              style={{ width: `${(clock?.progress ?? 0) * 100}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs font-mono text-tx2">
            <span>07:00 IST Open</span>
            <span>07:00 IST Next lock</span>
          </div>
        </div>
      </div>
      <div className="bg-s3 border-t border-dashed border-line-strong lg:border-t-0 lg:border-l p-5 sm:px-8 flex flex-col justify-center gap-1">
        <span className="text-xs font-semibold">Time until next lock</span>
        <span className="font-mono tabular-nums text-[clamp(1.8rem,7cqw,3rem)] font-bold tracking-tight leading-none">
          {clock?.countdown ?? "—"}
        </span>
        {clock && (
          <span className="text-xs text-tx">
            {clock.istLabel} · {clock.localLabel} local
          </span>
        )}
      </div>
    </section>
  );
}
