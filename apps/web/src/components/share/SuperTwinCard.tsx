"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { LaneChip } from "@/components/lanes/LaneChip";

export interface SuperTwinCardProps {
  laneSlugs: string[];
  meanSimilarityPct: number;
}

/**
 * Super Twin Tactile Card (Stage L7 / P10R.03):
 * Dual-accent split border celebrating cross-lane twin alignment (>= 2 lanes, >= 80%).
 */
export function SuperTwinCard({ laneSlugs, meanSimilarityPct }: SuperTwinCardProps) {
  const first = laneSlugs[0] || "everyday";
  const second = laneSlugs[1] || "memes";

  return (
    <section
      data-testid="super-twin-card"
      className="w-full max-w-md mx-auto p-5 rounded-l bg-paper border-t-[4px] border-l-[4px] border-r-[4px] border-b-[4px] border-t-violet border-l-violet border-r-sun border-b-sun shadow-card space-y-3 text-left"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-pill bg-mint text-ink font-display text-xs font-extrabold border-[1.5px] border-ink">
          <Sparkles className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Super Twin</span>
        </span>
        <span className="font-mono text-xs font-bold text-violet">
          {meanSimilarityPct}% across {laneSlugs.length} lanes
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LaneChip name={first} slug={first} accent="violet" />
        <LaneChip name={second} slug={second} accent="sun" />
      </div>

      <p className="font-body text-body-s text-muted">
        Rare cross-lane alignment: you matched the same stranger in multiple lanes today.
      </p>
    </section>
  );
}

