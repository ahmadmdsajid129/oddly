"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { getDropClockState } from "@/lib/server-clock";
import { StatusChip } from "@/components/kit";

export function DropClockHero({ fillRatio = 0.45 }: { fillRatio?: number }) {
  const [clock, setClock] = useState(() => getDropClockState());

  useEffect(() => {
    const id = setInterval(() => setClock(getDropClockState()), 1000);
    return () => clearInterval(id);
  }, []);

  const clampedFill = Math.min(1, Math.max(0.05, fillRatio));
  const plateOffsetPx = Math.round((1 - clampedFill) * 28);

  return (
    <section
      aria-label="Drop Clock"
      className="relative overflow-hidden rounded-card bg-s1 border border-line p-5 sm:p-6"
    >
      {/* Two soft overlapping plates behind the Drop Clock */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-16 -right-12 w-56 h-56 rounded-full opacity-15 transition-transform duration-500"
          style={{
            backgroundColor: "var(--violet)",
            transform: `translateX(${-plateOffsetPx}px)`,
          }}
        />
        <div
          className="absolute -bottom-20 right-16 w-52 h-52 rounded-full opacity-15 transition-transform duration-500"
          style={{
            backgroundColor: "var(--mint)",
            transform: `translateX(${plateOffsetPx}px)`,
          }}
        />
      </div>

      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-violet" />
            <div>
              <h2 className="font-display text-lg font-bold text-tx">
                Drop Clock · 07:00 IST Cycle
              </h2>
              <p className="text-xs text-tx2">
                Next lock at {clock.istLabel} (Local: {clock.localLabel})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusChip
              status={clock.phase === "Open" ? "ok" : "warn"}
              label={clock.phase}
            />
            <span className="font-mono text-2xl font-bold text-tx tabular-nums">
              {clock.countdown}
            </span>
          </div>
        </div>

        {/* Horizontal 24h Day-Bar */}
        <div className="space-y-1.5">
          <div className="relative h-3 rounded-full bg-s2 border border-line overflow-hidden flex">
            <div className="h-full bg-mint/35" style={{ width: "86%" }} title="Open window" />
            <div className="h-full bg-sun/35" style={{ width: "8%" }} title="Closing soon" />
            <div className="h-full bg-violet/50" style={{ width: "3%" }} title="Lock 07:00" />
            <div className="h-full bg-lilac/40" style={{ width: "3%" }} title="Recap 07:05" />
            {/* Moving "now" marker */}
            <div
              className="absolute top-0 bottom-0 w-1 bg-tx shadow"
              style={{ left: `${Math.round(clock.progress * 100)}%` }}
              aria-label="Current time marker"
            />
          </div>
          <div className="flex justify-between font-mono text-[10px] text-tx3">
            <span>07:00 Open</span>
            <span>06:59 Close</span>
            <span>07:00 Lock</span>
            <span>07:05 Recap</span>
          </div>
        </div>
      </div>
    </section>
  );
}

