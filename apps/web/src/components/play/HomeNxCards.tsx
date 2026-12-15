"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { OverlapMeter } from "@/components/ui/OverlapMeter";
import { Sparkles, ArrowRight, X, MapPin } from "lucide-react";

const EXPLAINER_KEY = "oddly_explainer_dismissed";

export function HomeNxCards() {
  const [showExplainer, setShowExplainer] = useState(false);
  const [yesterday, setYesterday] = useState<{
    percentile: number;
    twinCity: string;
    tier: string;
  } | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(EXPLAINER_KEY) !== "true") {
        setShowExplainer(true);
      }
    } catch {
      // ignore
    }

    let active = true;
    api.history
      .get({ limit: 1 })
      .then((res) => {
        if (active && res?.ok && res.items?.length > 0) {
          const item = res.items[0];
          setYesterday({
            percentile: Math.round(item.sharerPercentile),
            twinCity: item.twinCity || "Matched Region",
            tier: item.sharerTier || "Common",
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const dismissExplainer = () => {
    setShowExplainer(false);
    try {
      localStorage.setItem(EXPLAINER_KEY, "true");
    } catch {
      // ignore
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* NX-02: Home Yesterday's Twin Teaser Card with OverlapMeter */}
      {yesterday && (
        <Link
          href="/recap"
          className="block p-5 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] hover:-translate-y-0.5 transition-transform text-left"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="text-[11px] font-display font-bold uppercase tracking-wider text-violet block">
                Yesterday&apos;s Twin
              </span>
              <OverlapMeter similarity={yesterday.percentile / 100} size="sm" />
              <p className="font-body text-xs text-muted flex items-center gap-1">
                <MapPin className="w-3 h-3 text-coral stroke-[2.5]" />
                <span>{yesterday.twinCity}</span>
              </p>
            </div>
            <span className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-1.5 rounded-pill bg-lavender text-ink font-display text-xs font-bold shrink-0">
              <span>Recap</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </span>
          </div>
        </Link>
      )}

      {/* NX-03: First-Run 3-Step Explainer */}
      {showExplainer && (
        <section
          aria-label="How Oddly works"
          className="p-5 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-left space-y-3 relative"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-violet stroke-[2.5]" />
              <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink">
                How Today&apos;s Drop Works
              </h2>
            </div>
            <button
              type="button"
              onClick={dismissExplainer}
              aria-label="Dismiss how it works"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-pill hover:bg-lavender text-ink cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-2 text-xs font-body text-ink">
            <li className="p-3 rounded-[16px] bg-cream border border-ink/10">
              <strong className="font-display block text-violet">1. Pick 5</strong>
              Answer 5 quick everyday instincts.
            </li>
            <li className="p-3 rounded-[16px] bg-cream border border-ink/10">
              <strong className="font-display block text-coral">2. Match</strong>
              See your provisional stranger twin.
            </li>
            <li className="p-3 rounded-[16px] bg-cream border border-ink/10">
              <strong className="font-display block text-ink">3. 07:00 IST</strong>
              Final twin locks &amp; unlocks Keep.
            </li>
          </ol>
        </section>
      )}
    </div>
  );
}

