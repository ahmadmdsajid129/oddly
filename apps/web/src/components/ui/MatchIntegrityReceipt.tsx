"use client";

import React, { useState } from "react";
import { ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";

export interface MatchIntegrityReceiptProps {
  shortHash: string;
  dropDate?: string;
}

export function MatchIntegrityReceipt({
  shortHash,
  dropDate,
}: MatchIntegrityReceiptProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-[20px] bg-paper/90 border-[1.5px] border-ink/12 p-3.5 space-y-2 text-left">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 text-xs font-display font-bold text-ink cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-mint shrink-0" />
          <span>Match integrity ✓ #{shortHash}</span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted shrink-0" />
        )}
      </button>

      {open && (
        <p className="text-xs font-body text-muted leading-relaxed pt-1 border-t border-ink/10">
          This cryptographic Merkle receipt ({dropDate || "07:00 IST lock"}) proves that published pairings were not altered after 07:00 IST. It does not prove that the matching algorithm is fair.
        </p>
      )}
    </div>
  );
}

