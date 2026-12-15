"use client";

import React, { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { formatLiveStatsLabel } from "@oddly/shared";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface LiveStatsBadgeProps {
  playedToday?: number | null;
  hereNow?: number | null;
  className?: string;
}

export function LiveStatsBadge({
  playedToday = 0,
  hereNow = 0,
  className,
}: LiveStatsBadgeProps) {
  const formatted = formatLiveStatsLabel({ playedToday, hereNow });
  const [pulse, setPulse] = useState(false);
  const prevText = useRef(formatted.text);

  useEffect(() => {
    if (prevText.current !== formatted.text) {
      prevText.current = formatted.text;
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 320);
      return () => clearTimeout(t);
    }
  }, [formatted.text]);

  return (
    <span
      data-testid="live-stats-badge"
      className={cn(
        "inline-flex items-center gap-1.5 font-display text-xs font-bold tabular-nums text-muted transition-all duration-300 motion-reduce:transition-none",
        pulse && "text-ink scale-[1.03] motion-reduce:scale-100",
        className
      )}
    >
      <Users className="w-3.5 h-3.5 text-violet shrink-0" />
      <span>{formatted.text}</span>
    </span>
  );
}

