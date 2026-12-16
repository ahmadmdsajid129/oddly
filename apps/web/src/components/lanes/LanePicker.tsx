"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePlayStore } from "@/lib/play-store";
import { useToast } from "@/components/ui/Toast";
import { getLaneIcon } from "./LaneChip";
import { OverlapHero } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { LiveStatsBadge } from "@/components/ui/LiveStatsBadge";
import { usePresence } from "@/lib/use-presence";
import { Bell, Check, Clock, Users, Sparkles, ArrowRight, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { LaneSummary } from "@oddly/shared";
import { LANE_DEFINITIONS } from "@oddly/shared";

function getLaneDisplayName(lane?: LaneSummary): string {
  if (!lane) return "";
  if (lane.name) return lane.name;
  const def = LANE_DEFINITIONS[lane.slug.toLowerCase()];
  if (def) return def.name;
  const raw = lane.name_key.replace(/^lane\./, "").replace(/\.name$/, "");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getLaneDisplayDescription(lane?: LaneSummary): string {
  if (!lane) return "";
  if (lane.description) return lane.description;
  const def = LANE_DEFINITIONS[lane.slug.toLowerCase()];
  if (def) return def.description;
  return lane.description_key;
}

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface LanePickerProps {
  selectedSlug?: string;
  lastPlayedLaneSlug?: string;
  playedLanesToday?: string[];
  onSelectLane: (lane: LaneSummary, mode?: "play" | "view_twin") => void;
  className?: string;
}

const ACCENT_BORDER_COLORS: Record<string, string> = {
  violet: "border-l-violet",
  sun: "border-l-sun",
  mint: "border-l-mint",
  coral: "border-l-coral",
  lavender: "border-l-lavender",
  lilac: "border-l-lilac",
};

/**
 * Responsive LanePicker Home UI (Stage B0 / Slice A1 / Decision D1)
 * Follows Sticker Pop guidelines: cream desk, paper stickers, ink outlines, hard shadows.
 */
export function LanePicker({
  selectedSlug,
  lastPlayedLaneSlug,
  playedLanesToday = [],
  onSelectLane,
  className,
}: LanePickerProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const completedResults = usePlayStore((state) => state.completedResults);
  const [interestedLanes, setInterestedLanes] = useState<Record<string, boolean>>({});
  const presence = usePresence(selectedSlug || "everyday");

  // Fetch all lanes
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["lanes-catalogue"],
    queryFn: async () => {
      const res = await api.lanes.list();
      return res.lanes;
    },
    staleTime: 60 * 1000,
  });

  const interestMutation = useMutation({
    mutationFn: async (laneId: string) => {
      return api.lanes.expressInterest(laneId, true);
    },
    onSuccess: (_, laneId) => {
      setInterestedLanes((prev) => ({ ...prev, [laneId]: true }));
      toast("Interest Noted! We'll let you know as soon as this lane opens.", "success");
      void queryClient.invalidateQueries({ queryKey: ["lanes-catalogue"] });
    },
    onError: () => {
      toast("Could not save preference. Please check your network and try again.", "error");
    },
  });

  if (isError && !data) {
    return <div role="alert" className="space-y-3 p-4 text-ink">
      <p>We couldn&apos;t load today&apos;s lanes. Please try again.</p>
      <Button onClick={() => void refetch()}>Retry loading lanes</Button>
    </div>;
  }
  if (isLoading || !data) {
    return (
      <div className={cn("w-full max-w-xl mx-auto space-y-4 px-4 py-2", className)}>
        <div className="h-6 w-32 bg-paper/60 rounded-pill animate-pulse border-[1.5px] border-ink" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  // Find last played lane if available
  const lastPlayedLane = lastPlayedLaneSlug
    ? data.find((l) => l.slug === lastPlayedLaneSlug)
    : undefined;

  // Sort lanes: open/preview first, then planned; prioritize selected or last played
  const sortedLanes = [...data].sort((a, b) => {
    if (a.slug === selectedSlug) return -1;
    if (b.slug === selectedSlug) return 1;
    if ((a.status === "open" || a.status === "preview") && b.status === "planned") return -1;
    if (a.status === "planned" && (b.status === "open" || b.status === "preview")) return 1;
    return a.sort_order - b.sort_order;
  });

  return (
    <section aria-label="Subject Lanes" className={cn("w-full space-y-6", className)}>
      {/* Overlap Hero: Continue in Last Lane (D1 / Stage DS1) */}
      {lastPlayedLane && (lastPlayedLane.status === "open" || lastPlayedLane.status === "preview") && (
        <OverlapHero>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-violet stroke-[2.5]" />
                <span>Welcome Back</span>
              </span>
              <h1 className="font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-extrabold text-ink leading-tight">
                {playedLanesToday.includes(lastPlayedLane.slug) ? "Your result in " : "Continue in "}{getLaneDisplayName(lastPlayedLane)}
              </h1>
              <p className="text-sm text-muted">
                {playedLanesToday.includes(lastPlayedLane.slug)
                  ? "Reopen your card, answer the sixth question or try a prediction."
                  : "Today's fresh 5 questions are waiting for you."}
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              onClick={() =>
                onSelectLane(
                  lastPlayedLane,
                  playedLanesToday.includes(lastPlayedLane.slug) ? "view_twin" : "play"
                )
              }
              rightIcon={<ArrowRight className="w-4 h-4 stroke-[2.5]" />}
            >
              {playedLanesToday.includes(lastPlayedLane.slug) ? "View Twin" : "Play Now"}
            </Button>
          </div>
        </OverlapHero>
      )}

      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet stroke-[2.5]" />
          <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-muted">
            Choose Your Lane
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <LiveStatsBadge
            playedToday={sortedLanes
              .filter((l) => l.status === "open" || l.status === "preview")
              .reduce((sum, l) => sum + (l.players_today ?? 0), 0)}
            hereNow={presence.total_here_now}
          />
          <span className="hidden sm:inline text-xs font-mono text-muted">07:00 IST – 06:59 IST Cycle</span>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
        {sortedLanes.map((lane) => {
          const Icon = getLaneIcon(lane.icon_key, lane.slug);
          const isSelected = lane.slug === selectedSlug;
          const isPlanned = lane.status === "planned";
          const isResting = lane.status === "resting";
          const isOpen = lane.status === "open";
          const isPreview = lane.status === "preview";
          const isEarlyLane = isOpen && (lane.players_today ?? 0) < 500;
          const isPlayedToday = playedLanesToday.includes(lane.slug);
          const isInterested = interestedLanes[lane.id];
          const borderAccent = ACCENT_BORDER_COLORS[lane.accent_token.toLowerCase()] || "border-l-lavender";

          // Coming Soon card for planned lanes
          if (isPlanned) {
            return (
              <div
                key={lane.id}
                data-testid={`lane-card-${lane.slug}`}
                className={cn(
                  "bg-paper/70 border-[1.5px] border-dashed border-ink/20 rounded-[28px] p-5 flex flex-col justify-between gap-3 opacity-90 transition-all",
                  "hover:opacity-100"
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className="w-5 h-5 text-muted stroke-[2]" />
                      <h3 className="font-display text-base font-extrabold text-ink capitalize">
                        {getLaneDisplayName(lane)}
                      </h3>
                    </div>
                    <span className="text-[11px] font-bold font-display px-2 py-0.5 rounded-pill bg-paper border border-ink text-muted">
                      Coming Soon
                    </span>
                  </div>
                  <p className="font-sans text-xs text-muted line-clamp-2">
                    {getLaneDisplayDescription(lane)}
                  </p>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isInterested || interestMutation.isPending}
                    onClick={() => interestMutation.mutate(lane.id)}
                    className={cn(
                      "w-full min-h-[44px] px-3 py-1.5 rounded-pill border-[2px] border-ink font-display text-xs font-bold transition-all flex items-center justify-center gap-1.5",
                      isInterested
                        ? "bg-mint text-ink cursor-default"
                        : "bg-paper text-ink hover:bg-cream sticker-press cursor-pointer shadow-sticker active:translate-x-1 active:translate-y-1 active:shadow-none"
                    )}
                  >
                    {isInterested ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Subscribed ✓</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-3.5 h-3.5 stroke-[2]" />
                        <span>Tell me when it opens</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          }

          // Active, Preview, or Resting lane card
          return (
            <div
              key={lane.id}
              data-testid={`lane-card-${lane.slug}`}
              className={cn(
                "w-full text-left bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-5 flex flex-col justify-between gap-3 relative transition-transform min-h-[140px]",
                "border-l-[5px]",
                borderAccent,
                isSelected && "ring-2 ring-violet ring-offset-2 ring-offset-cream",
                isResting
                  ? "opacity-60 cursor-not-allowed bg-cream/70"
                  : "motion-safe:hover:-translate-y-0.5"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <Icon className="w-5 h-5 text-ink stroke-[2.5]" />
                    <span className="font-display text-lg font-extrabold text-ink capitalize">
                      {getLaneDisplayName(lane)}
                    </span>
                  </div>

                  {/* Status chip */}
                  {isResting ? (
                    <span className="bg-cream text-muted border-[1.5px] border-muted rounded-pill px-2 py-0.5 text-[11px] font-bold">
                      Resting
                    </span>
                  ) : isPlayedToday ? (
                    <span className="bg-mint text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-extrabold shadow-sticker-flat flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 stroke-[2.5]" />
                      <span>Played today</span>
                    </span>
                  ) : isEarlyLane ? (
                    <span className="bg-sun text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-extrabold shadow-sticker-flat">
                      Early Lane
                    </span>
                  ) : isPreview ? (
                    <span className="bg-lavender text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-bold">
                      Preview
                    </span>
                  ) : (
                    <span className="bg-mint text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-extrabold shadow-sticker-flat">
                      Open
                    </span>
                  )}
                </div>

                <p className="font-sans text-xs text-muted line-clamp-2">
                  {getLaneDisplayDescription(lane)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-dashed border-ink text-[11px]">
                {isResting ? (
                  <span className="font-mono text-muted">Resumes next cycle</span>
                ) : (
                  <>
                    <LiveStatsBadge
                      playedToday={lane.players_today ?? 0}
                      hereNow={presence.lanes[lane.slug] ?? 0}
                      className="text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectLane(lane, isPlayedToday ? "view_twin" : "play")}
                      className={cn(
                        "min-h-[44px] px-4 py-1 rounded-pill border-[2.5px] border-ink font-display text-sm font-bold transition-transform shadow-sticker sticker-press",
                        isPlayedToday
                          ? "bg-lavender text-ink hover:bg-lilac"
                          : "bg-sun text-ink hover:bg-sun/90"
                      )}
                    >
                      {isPlayedToday ? "View Twin" : "Play now"}
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
