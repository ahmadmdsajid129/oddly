"use client";

import React from "react";
import type { DominantStyleResult } from "@oddly/shared";
import { LaneChip } from "@/components/lanes/LaneChip";
import { Sparkles, Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface SituationsRevealCardProps {
  styleResult: DominantStyleResult;
  twinSummary?: string;
  onShare?: () => void;
}

/**
 * Situations Lane Result Reveal Card (Stage L5 / P10P.04 / Rule L7):
 * Displays only the kind, non-evaluative archetype style label and description.
 * Never displays percentages, numerical scores, or ranking tiers.
 */
export function SituationsRevealCard({
  styleResult,
  twinSummary,
  onShare,
}: SituationsRevealCardProps) {
  return (
    <section
      data-testid="situations-reveal-card"
      className="w-full max-w-md mx-auto p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-card space-y-4 text-left"
    >
      <div className="flex items-center justify-between gap-2">
        <LaneChip name="Situations" slug="situations" accent="lavender" />
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-pill bg-lavender text-ink font-display text-xs font-bold border-[1.5px] border-ink">
          <Sparkles className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Reaction Style</span>
        </span>
      </div>

      <div className="space-y-2">
        <h2
          data-testid="situations-archetype-label"
          className="font-display text-display-l font-extrabold text-ink"
        >
          {styleResult.label}
        </h2>
        <p className="font-body text-body-m text-ink">{styleResult.description}</p>
      </div>

      <div className="p-3 rounded-m bg-cream border-[1.5px] border-ink text-xs font-body italic text-muted">
        &ldquo;{styleResult.example_phrase}&rdquo;
      </div>

      {twinSummary && (
        <div
          data-testid="situations-twin-summary"
          className="p-3 rounded-m bg-mint/30 border-[1.5px] border-ink font-display text-xs font-bold text-ink"
        >
          {twinSummary}
        </div>
      )}

      {onShare && (
        <Button
          variant="secondary"
          size="md"
          onClick={onShare}
          className="w-full flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4 stroke-[2.5]" />
          <span>Share Style Card</span>
        </Button>
      )}
    </section>
  );
}

