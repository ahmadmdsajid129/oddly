"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

export function StatusDotLink({ className = "" }: { className?: string }) {
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/v1/game-health", { cache: "no-store" })
      .then((res) => {
        if (active) setOk(res.ok);
      })
      .catch(() => {
        if (active) setOk(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const dotClass =
    ok === null ? "bg-muted/50" : ok ? "bg-mint" : "bg-coral animate-pulse";
  const label =
    ok === null ? "Status" : ok ? "Daily Drop available" : "Daily Drop unavailable";

  return (
    <Link
      href="/status"
      data-testid="status-dot-link"
      className={`min-h-[44px] inline-flex items-center gap-2 px-3 py-1.5 rounded-m border-2 border-ink bg-paper hover:bg-cream shadow-sticker sticker-press text-xs font-display font-bold text-ink transition-colors ${className}`}
    >
      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

