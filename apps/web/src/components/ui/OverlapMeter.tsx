"use client";

import React, { useEffect, useId, useState } from "react";
import { clamp01, overlapDistance } from "@/lib/overlap-math";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface OverlapMeterProps {
  similarity: number;
  size?: "sm" | "md" | "lg";
  animate?: boolean;
  showLabel?: boolean;
  className?: string;
}

const RADIUS_BY_SIZE: Record<"sm" | "md" | "lg", number> = {
  sm: 14,
  md: 26,
  lg: 42,
};

export function OverlapMeter({
  similarity,
  size = "md",
  animate = false,
  showLabel = true,
  className,
}: OverlapMeterProps) {
  const clipId = useId();
  const target = clamp01(similarity);
  const [displaySim, setDisplaySim] = useState<number>(animate ? 0 : target);

  useEffect(() => {
    if (!animate) {
      setDisplaySim(target);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplaySim(target);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const duration = 900;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplaySim(eased * target);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, animate]);

  const r = RADIUS_BY_SIZE[size];
  const d = overlapDistance(displaySim, r);
  const pad = 4;
  const width = 4 * r + pad * 2;
  const height = 2 * r + pad * 2;
  const midX = width / 2;
  const cy = height / 2;
  const cxA = midX - d / 2;
  const cxB = midX + d / 2;
  const pct = Math.round(target * 100);

  return (
    <div
      role="img"
      aria-label={`${pct} percent overlap`}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx={cxA} cy={cy} r={r} />
          </clipPath>
        </defs>
        <circle
          cx={cxA}
          cy={cy}
          r={r}
          fill="var(--plate-a, #6C4CF1)"
          fillOpacity={0.78}
        />
        <circle
          cx={cxB}
          cy={cy}
          r={r}
          fill="var(--plate-b, #3DDBB0)"
          fillOpacity={0.78}
        />
        <circle
          cx={cxB}
          cy={cy}
          r={r}
          fill="var(--plate-ab, #1A41A6)"
          clipPath={`url(#${clipId})`}
        />
      </svg>
      {showLabel && (
        <span
          className={cn(
            "font-display font-extrabold tabular-nums text-ink",
            size === "sm" && "text-xs",
            size === "md" && "text-base",
            size === "lg" && "text-2xl"
          )}
        >
          {pct}%
        </span>
      )}
    </div>
  );
}

