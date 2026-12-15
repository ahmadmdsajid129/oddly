/**
 * @file page.tsx
 * @package @oddly/web
 *
 * S9 Morning Recap Screen (P9.04 / U0.04).
 * Surfaces the player's latest sealed Stranger Twin & Oddness score from GET /v1/history,
 * or an honest empty state when no sealed Drop exists yet.
 */

"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TierBadge, OverlapHero } from "@/components/ui/Card";
import { OverlapMeter } from "@/components/ui/OverlapMeter";
import { Page, TopBar } from "@/components/ui/AppShell";
import { MatchIntegrityReceipt } from "@/components/ui/MatchIntegrityReceipt";
import { BrandMark } from "@/components/icons";
import { ShareSheet } from "@/components/share/ShareSheet";
import { KeepButton } from "@/components/orbit/KeepButton";
import { api } from "@/lib/api";
import type { HistoryResponse } from "@oddly/api-client";
import {
  Sparkles,
  Share2,
  ArrowRight,
  MapPin,
  ArrowLeft,
} from "lucide-react";

type HistoryItem = HistoryResponse["items"][number];

export default function MorningRecapPage() {
  const router = useRouter();
  const [item, setItem] = useState<HistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api.history
      .get({ limit: 1 })
      .then((res) => {
        if (active && res?.ok && Array.isArray(res.items) && res.items.length > 0) {
          setItem(res.items[0]);
        }
      })
      .catch(() => {
        // Unauthenticated or empty history -> render honest empty state
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tier = (
    item?.sharerTier === "Common" ||
    item?.sharerTier === "Uncommon" ||
    item?.sharerTier === "Rare" ||
    item?.sharerTier === "Mythic"
      ? item.sharerTier
      : "Common"
  ) as "Common" | "Uncommon" | "Rare" | "Mythic";

  return (
    <main className="min-h-screen text-ink flex flex-col">
      <TopBar />
      <Page variant="fluid" className="flex-1">
        <div className="flex items-center justify-between mb-6">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push("/")}
            className="min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
            <span>Home</span>
          </Button>
          <h1 className="font-display text-2xl font-extrabold text-ink">
            Morning Recap
          </h1>
          <div className="w-16" />
        </div>

        <div className="max-w-3xl mx-auto space-y-5">
        {loading ? (
          <div className="p-8 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-center">
            <p className="font-display text-sm font-bold text-muted">
              Loading your sealed recap...
            </p>
          </div>
        ) : !item ? (
          <div className="p-8 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-pill bg-lavender flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-violet stroke-[2.2]" />
            </div>
            <h2 className="font-display text-display-m font-extrabold text-ink">
              No sealed recap yet
            </h2>
            <p className="font-body text-sm text-muted max-w-md mx-auto">
              Play today&apos;s Drop and come back after 07:00 IST to see your sealed Stranger Twin and final Oddness score.
            </p>
            <Button
              variant="primary"
              size="lg"
              className="min-h-[44px]"
              onClick={() => router.push("/")}
            >
              <span>Play Today&apos;s Drop</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <OverlapHero>
              <div className="space-y-4 text-center">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-pill bg-lavender font-display text-xs font-extrabold text-ink">
                    {item.dropDate}
                  </span>
                  <TierBadge tier={tier} />
                </div>
                <div className="flex justify-center py-2">
                  <OverlapMeter
                    similarity={Math.min(1, Math.max(0, item.sharerPercentile / 100))}
                    size="lg"
                    animate
                  />
                </div>
                <p className="font-display text-3xl font-extrabold text-ink tabular-nums">
                  {Math.round(item.sharerPercentile)}% Odd
                </p>
                <p className="font-body text-xs text-muted flex items-center justify-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-coral stroke-[2.5]" />
                  <span>Matched Twin Region: {item.twinCity || "Hidden for privacy"}</span>
                </p>
              </div>
            </OverlapHero>

            <div className="p-6 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-5">
              {/* NX-07: Provisional vs Final Locked Twin comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-[18px] bg-cream border border-ink/10 text-left">
                  <span className="text-[10px] font-display font-bold uppercase text-muted block">
                    Provisional Twin
                  </span>
                  <span className="font-display text-xs font-extrabold text-ink">
                    Instant Match (Before 07:00 IST)
                  </span>
                </div>
                <div className="p-3.5 rounded-[18px] bg-mint/25 border border-ink/10 text-left">
                  <span className="text-[10px] font-display font-bold uppercase text-ink block">
                    Final Locked Twin
                  </span>
                  <span className="font-display text-xs font-extrabold text-ink">
                    {item.twinCity || "Sealed"} • {Math.round(item.sharerPercentile)}% Odd
                  </span>
                </div>
              </div>

              <MatchIntegrityReceipt
                shortHash={item.dropId.replace(/-/g, "").slice(0, 8)}
                dropDate={item.dropId}
              />

              <div className="flex flex-col sm:flex-row gap-3">
                <KeepButton dropId={item.dropId} className="flex-1 min-h-[44px]" />
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setShareOpen(true)}
                  className="min-h-[44px] flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4 stroke-[2.2]" />
                  <span>Share</span>
                </Button>
              </div>

              <Button
                variant="primary"
                size="lg"
                className="w-full min-h-[44px]"
                onClick={() => router.push("/")}
              >
                <span>Go to Today&apos;s Drop</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </Button>
            </div>
          </div>
        )}
        </div>
      </Page>

      {item && (
        <ShareSheet
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          dropId={item.dropId}
        />
      )}
    </main>
  );
}
