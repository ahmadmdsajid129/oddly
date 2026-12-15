"use client";

import React from "react";
import { WifiOff } from "lucide-react";

export function ReconnectingChip({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <span
      role="status"
      data-testid="reconnecting-chip"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill bg-sun/45 border border-ink/15 text-ink font-display text-[11px] font-bold"
    >
      <WifiOff className="w-3 h-3 text-coral shrink-0" />
      <span>Reconnecting...</span>
    </span>
  );
}

