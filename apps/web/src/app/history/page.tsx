"use client";
import {Discovery} from "@/components/play/Discovery";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { TierBadge } from "@/components/ui/Card";
import { OverlapMeter } from "@/components/ui/OverlapMeter";
import { TopBar, Page } from "@/components/ui/AppShell";
import { api } from "@/lib/api";
import type { HistoryResponse } from "@oddly/api-client";
import { ArrowLeft, Calendar, Trophy, Share2, Sparkles, Flame } from "lucide-react";

function cn(...inputs: (string | undefined | null | false)[]) {
  return inputs.filter(Boolean).join(" ");
}

export default function HistoryPage() {
  const router = useRouter();
  const [selectedCardUrl, setSelectedCardUrl] = useState<string | null>(null);
  const [selectedLane, setSelectedLane] = useState<"all" | "everyday" | "memes">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["player-history", selectedLane],
    queryFn: () =>
      api.history.get({
        limit: 30,
        lane: selectedLane === "all" ? undefined : selectedLane,
      }),
    staleTime: 60 * 1000,
  });

  const items: HistoryResponse["items"] = data?.items || [];
  const streak = data?.streak || {
    current: 0,
    longest: 0,
    total_played: 0,
    next_milestone: 7,
  };

  const statsRail = (
    <div className="space-y-4">
      <div className="grid grid-cols-3 xl:grid-cols-1 gap-3">
        <div className="p-4 rounded-[24px] bg-paper border-[1.5px] border-ink/12 shadow-[0_20px_40px_-24px_rgba(20,18,58,0.22)] flex items-center justify-between">
          <span className="text-xs font-display font-bold text-muted">Current Streak</span>
          <span className="font-display text-xl font-extrabold text-ink flex items-center gap-1 tabular-nums">
            <Flame className="w-4 h-4 text-coral stroke-[2.5]" />
            {streak.current}
          </span>
        </div>
        <div className="p-4 rounded-[24px] bg-paper border-[1.5px] border-ink/12 shadow-[0_20px_40px_-24px_rgba(20,18,58,0.22)] flex items-center justify-between">
          <span className="text-xs font-display font-bold text-muted">Best Streak</span>
          <span className="font-display text-xl font-extrabold text-ink flex items-center gap-1 tabular-nums">
            <Trophy className="w-4 h-4 text-sun stroke-[2.5]" />
            {streak.longest}
          </span>
        </div>
        <div className="p-4 rounded-[24px] bg-paper border-[1.5px] border-ink/12 shadow-[0_20px_40px_-24px_rgba(20,18,58,0.22)] flex items-center justify-between">
          <span className="text-xs font-display font-bold text-muted">Total Sealed</span>
          <span className="font-display text-xl font-extrabold text-ink flex items-center gap-1 tabular-nums">
            <Sparkles className="w-4 h-4 text-violet stroke-[2.5]" />
            {streak.total_played}
          </span>
        </div>
      </div>

      {/* NX-09: 7-Day Calendar Strip & Twin Trail Summary */}
      <div className="p-5 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_20px_40px_-24px_rgba(20,18,58,0.22)] space-y-2.5">
        <div className="flex items-center justify-between text-xs font-display font-extrabold text-ink">
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-violet stroke-[2.5]" />
            <span>Last 7 Days</span>
          </span>
          <span className="text-[11px] text-muted">
            {items.length} trail stop{items.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }).map((_, idx) => {
            const d = new Date(Date.now() - (6 - idx) * 86400_000);
            const iso = d.toISOString().slice(0, 10);
            const played = items.some((it) => it.dropDate.startsWith(iso));
            return (
              <div
                key={iso}
                className={`py-1.5 rounded-[12px] border border-ink/12 text-center text-[10px] font-display font-bold tabular-nums ${
                  played ? "bg-mint text-ink" : "bg-cream text-muted"
                }`}
                title={iso}
              >
                {iso.slice(8)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <main className="min-h-screen text-ink flex flex-col">
      <TopBar streak={streak.current} />
      <Page variant="fluid" rightRail={statsRail} className="flex-1">
        <div className="flex items-center justify-between mb-5">
          <h1 className="font-display text-display-m font-extrabold text-ink">
            Twin Archive
          </h1>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push("/")}
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
            <span>Home</span>
          </Button>
        </div>

      {/* Lane Filter Strip */}
      <div className="flex items-center gap-2 mb-4">
        {(["all", "everyday", "memes"] as const).map((lane) => (
          <button
            key={lane}
            type="button"
            onClick={() => setSelectedLane(lane)}
            className={cn(
              "min-h-[44px] px-4 py-2 rounded-pill text-xs font-display font-extrabold border-[1.5px] border-ink transition-all sticker-press shadow-sticker",
              selectedLane === lane
                ? "bg-ink text-cream"
                : "bg-paper text-ink hover:bg-lavender"
            )}
          >
            {lane === "all" ? "All Lanes" : lane === "everyday" ? "Everyday" : "Memes"}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 rounded-m bg-lavender border-[2px] border-ink animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker text-center space-y-4 mt-4">
            <div className="w-12 h-12 rounded-pill bg-cream border-[2px] border-ink mx-auto flex items-center justify-center text-ink">
              <Calendar className="w-6 h-6 stroke-[2]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-display-m font-extrabold text-ink">
                No past twins sealed yet
              </h3>
              <p className="font-body text-body-s text-muted max-w-xs mx-auto">
                Play today&apos;s 5 questions to meet your first stranger twin and start your streak.
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => router.push("/")}
              className="mx-auto"
            >
              Play Today&apos;s Five
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const isExpanded = expandedId === item.submissionId;
              return (
              <div
                key={item.submissionId}
                onClick={() => setExpandedId(isExpanded ? null : item.submissionId)}
                className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-caption font-display font-bold text-muted">
                      {item.dropDate}
                    </span>
                    <TierBadge tier={item.sharerTier} />
                    {item.laneSlug && (
                      <span
                        className={cn(
                          "text-[10px] font-display font-extrabold px-2 py-0.5 rounded-pill border-[1.5px] border-ink shadow-sticker-flat",
                          item.laneSlug === "memes"
                            ? "bg-sun text-ink"
                            : "bg-lavender text-ink"
                        )}
                      >
                        {item.laneSlug === "memes" ? "Memes" : "Everyday"}
                      </span>
                    )}
                  </div>

                  <div className="font-display text-base font-extrabold text-ink">
                    Stranger in {item.twinCity}
                  </div>

                  <div className="font-body text-caption text-muted">
                    Match score: {item.sharerScore}/5 picks aligned ({item.sharerPercentile}% odd)
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <OverlapMeter
                    similarity={Math.min(1, Math.max(0, item.sharerPercentile / 100))}
                    size="sm"
                    showLabel={false}
                  />
                  {item.shareCardUrl && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCardUrl(item.shareCardUrl);
                      }}
                      className="p-2 min-h-[44px] min-w-[44px]"
                      title="View card"
                    >
                      <Share2 className="w-4 h-4 stroke-[2.5]" />
                    </Button>
                  )}
                </div>
                </div>
                {isExpanded && (
                  <div className="mt-3 pt-2.5 border-t border-ink/20 text-xs font-body text-muted flex flex-wrap gap-3">
                    <Discovery id={item.dropId}/>
                    <span>Answers: <strong className="text-ink">{item.answersCount}</strong></span>
                    <span>Region: <strong className="text-ink">{item.twinCity}</strong></span>
                    <span>Tier: <strong className="text-ink">{item.sharerTier}</strong></span>
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Card Image Preview Modal if opened */}
      {selectedCardUrl && (
        <div
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setSelectedCardUrl(null)}
        >
          <div className="max-w-xs w-full rounded-[24px] overflow-hidden border-[1.5px] border-ink/15 shadow-[0_24px_48px_-20px_rgba(20,18,58,0.4)] bg-paper p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedCardUrl}
              alt="Past OmeTwin Card"
              className="w-full h-auto object-contain rounded-[18px]"
            />
          </div>
        </div>
      )}
      </Page>
    </main>
  );
}
