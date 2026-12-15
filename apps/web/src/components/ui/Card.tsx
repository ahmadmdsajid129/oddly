"use client";

import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export type CardVariant = "default" | "elevated" | "interactive" | "glass";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  interactive?: boolean;
}

export function Card({
  variant = "default",
  interactive = false,
  className,
  children,
  ...props
}: CardProps) {
  const isInteractive = interactive || variant === "interactive";

  return (
    <div
      className={cn(
        "rounded-[28px] p-5 sm:p-7 bg-paper text-ink border-[1.5px] border-ink/10 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)]",
        isInteractive &&
          "transition-transform duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Overlap Hero (Stage DS1 §3.4):
 * Two offset translucent plates (--plate-a & --plate-b) with mix-blend-mode: multiply
 * that slide together (offset 8px -> 0) in 140ms on press.
 */
export function OverlapHero({
  className,
  children,
  onClick,
}: {
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "relative isolate group",
        onClick && "cursor-pointer",
        className
      )}
    >
      {/* Plate A (top-left offset) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-[28px] opacity-[0.16] mix-blend-multiply -translate-x-2 -translate-y-2 transition-transform duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:translate-x-0 group-active:translate-y-0 pointer-events-none"
        style={{ backgroundColor: "var(--plate-a, #6C4CF1)" }}
      />
      {/* Plate B (bottom-right offset) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-[28px] opacity-[0.20] mix-blend-multiply translate-x-2 translate-y-2 transition-transform duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:translate-x-0 group-active:translate-y-0 pointer-events-none"
        style={{ backgroundColor: "var(--plate-b, #3DDBB0)" }}
      />
      {/* Content Plate */}
      <div className="relative rounded-[28px] p-6 sm:p-7 bg-paper/95 text-ink border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)]">
        {children}
      </div>
    </div>
  );
}

// Section 7: Chip: Display 700 12, padding 4 x 10, radius-pill, outline-thin, ink text on its fill.
export function Chip({
  selected = false,
  fill = "lavender",
  onClick,
  className,
  children,
}: {
  selected?: boolean;
  fill?: "lavender" | "coral" | "mint" | "sun" | "lilac" | "paper";
  onClick?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const fillStyles: Record<string, string> = {
    lavender: "bg-lavender text-ink",
    coral: "bg-coral text-ink",
    mint: "bg-mint text-ink",
    sun: "bg-sun text-ink",
    lilac: "bg-lilac text-ink",
    paper: "bg-paper text-ink",
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-pill font-display font-bold text-chip border-[1.5px] border-ink/15 transition-all duration-[140ms] select-none cursor-pointer min-h-[44px]",
          selected
            ? "bg-violet text-paper shadow-[3px_3px_0_var(--plate-b,#3DDBB0)]"
            : cn(fillStyles[fill], "shadow-[0_8px_18px_-12px_rgba(20,18,58,0.22)]"),
          className
        )}
      >
        {children}
      </button>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-pill font-display font-bold text-chip border-[1.5px] border-ink select-none",
        fillStyles[fill],
        className
      )}
    >
      {children}
    </span>
  );
}

// Section 2.3: Tier Badge (Common, Uncommon, Rare, Mythic)
export function TierBadge({
  tier,
  className,
}: {
  tier: "Common" | "Uncommon" | "Rare" | "Mythic" | string;
  className?: string;
}) {
  const normalized = tier.toLowerCase();

  if (normalized === "mythic") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1 rounded-pill font-display font-bold text-chip text-ink border-[1.5px] border-ink shadow-sm bg-gradient-to-r from-coral via-sun via-mint to-violet",
          className
        )}
      >
        <span>Mythic</span>
      </span>
    );
  }

  if (normalized === "rare") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1 rounded-pill font-display font-bold text-chip text-ink border-[1.5px] border-ink bg-sun",
          className
        )}
      >
        <span>Rare</span>
      </span>
    );
  }

  if (normalized === "uncommon") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1 rounded-pill font-display font-bold text-chip text-ink border-[1.5px] border-ink bg-lilac",
          className
        )}
      >
        <span>Uncommon</span>
      </span>
    );
  }

  // Common default
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-pill font-display font-bold text-chip text-ink border-[1.5px] border-ink bg-lavender",
        className
      )}
    >
      <span>Common</span>
    </span>
  );
}

export function Badge({
  variant = "default",
  className,
  children,
}: {
  variant?: "default" | "mint" | "violet" | "coral";
  className?: string;
  children: React.ReactNode;
}) {
  const variantStyles = {
    default: "bg-lavender text-ink border-[1.5px] border-ink",
    mint: "bg-mint text-ink border-[1.5px] border-ink",
    violet: "bg-violet text-paper border-[1.5px] border-ink",
    coral: "bg-coral text-ink border-[1.5px] border-ink",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-1 rounded-pill text-chip font-display font-bold border",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
