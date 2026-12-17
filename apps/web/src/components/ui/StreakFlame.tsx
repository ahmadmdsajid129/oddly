"use client";
import { DeskSketch } from "./DeskSketch";

import React, { useState } from "react";

interface StreakFlameProps {
  streak: number;
  longestStreak?: number;
  nextMilestone?: number;
  onFlameClick?: () => void;
  className?: string;
}

export function StreakFlame({
  streak,
  nextMilestone = 7,
  onFlameClick,
  className = "",
}: StreakFlameProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const isActive = streak > 0;
  const daysRemaining = Math.max(0, nextMilestone - streak);

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={onFlameClick}
        onFocus={() => setShowTooltip(true)}
        onBlur={() => setShowTooltip(false)}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        className={`flex items-center justify-center gap-1 px-1 xl:px-3 py-1 rounded-m border-[2.5px] border-ink sticker-press shadow-sticker font-display font-bold text-sm min-h-[44px] min-w-[44px] ${isActive ? "bg-coral text-ink" : "bg-paper text-muted"}`}
        aria-label={`${streak} day streak`}
      >
        <DeskSketch kind="streak" className="size-7" />
        <span className="tabular-nums">
          {streak}
          <span className="hidden xl:inline"> day streak</span>
        </span>
      </button>

      {showTooltip && (
        <div
          role="tooltip"
          className="absolute top-full mt-2 right-0 md:top-auto md:bottom-full md:mb-2 md:left-0 md:right-auto w-36 z-50 px-3 py-1.5 rounded-m bg-paper border-[1.5px] border-ink shadow-sticker text-ink text-caption font-bold"
        >
          {isActive ? (
            <span>
              {streak} day streak • {daysRemaining} days to next milestone
            </span>
          ) : (
            <span>Start your streak today!</span>
          )}
        </div>
      )}
    </div>
  );
}
