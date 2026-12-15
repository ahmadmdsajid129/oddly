"use client";

import React from "react";
import { Sparkles, X } from "lucide-react";
import { formatCountBucket } from "@oddly/shared";

export function DropOpensCeremony({
  open,
  hereNow = 0,
  onClose,
}: {
  open: boolean;
  hereNow?: number;
  onClose: () => void;
}) {
  if (!open) return null;
  const bucket = formatCountBucket(hereNow);

  return (
    <div
      role="status"
      data-testid="drop-opens-ceremony"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md rounded-[24px] bg-paper/95 backdrop-blur-md border-[1.5px] border-violet/35 shadow-[0_24px_48px_-20px_rgba(108,76,241,0.35)] p-4 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-pill bg-violet/15 flex items-center justify-center text-violet shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div>
          <div className="font-display text-sm font-extrabold text-ink">
            Today&apos;s Drop is open
          </div>
          <div className="font-body text-xs text-muted tabular-nums">
            {bucket ? `${bucket} here now` : "Be among the first today"}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss drop ceremony"
        className="min-w-[44px] min-h-[44px] rounded-pill flex items-center justify-center text-muted hover:text-ink"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

