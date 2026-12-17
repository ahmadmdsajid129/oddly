"use client";

import { DeskSketch } from "../ui/DeskSketch";
import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { getLaneIcon } from "./LaneChip";
import { Button } from "@/components/ui/Button";
import { LiveStatsBadge } from "@/components/ui/LiveStatsBadge";
import { usePresence } from "@/lib/use-presence";
import { Bell, Check, ArrowRight, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { LaneSummary } from "@oddly/shared";
import { formatLiveStatsLabel, LANE_DEFINITIONS } from "@oddly/shared";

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
  draftCount?: number;
  playedLanesToday?: string[];
  onSelectLane: (lane: LaneSummary, mode?: "play" | "view_twin") => void;
  className?: string;
}

export function LanePicker({
  selectedSlug,
  draftCount = 0,
  playedLanesToday = [],
  onSelectLane,
  className,
}: LanePickerProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [interestedLanes, setInterestedLanes] = useState<Record<string, boolean>>({});
  const presence = usePresence(selectedSlug || "everyday");

  // Fetch all lanes
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["lanes-catalogue"],
    queryFn: () => api.lanes.list(),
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
    return (
      <div role="alert" className="space-y-3 p-4 text-ink">
        <p>We couldn&apos;t load today&apos;s lanes. Please try again.</p>
        <Button onClick={() => void refetch()}>Retry loading lanes</Button>
      </div>
    );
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

  // A previously selected lane can be resting at the next Drop.
  const rank = (lane: LaneSummary) => {
    if (lane.status === "planned") return 4;
    if (playedLanesToday.includes(lane.slug)) return 2;
    if (lane.status === "resting") return 3;
    return lane.slug === selectedSlug ? 0 : 1;
  };
  const sortedLanes = [...data.lanes].sort((a, b) => rank(a) - rank(b) || a.sort_order - b.sort_order);

  return (
    <section aria-label="Subject Lanes" className={cn("w-full space-y-4 sm:space-y-6", className)}>
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-extrabold tracking-tight">Choose your lane</h2>
          <svg
            aria-hidden="true"
            viewBox="0 0 54 24"
            className="w-12 text-violet"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 10C41 -4 27 23 19 13S43 3 49 20L40 16M49 20L51 10" />
          </svg>
        </div>
        {data.players_yesterday != null && data.players_yesterday > 0 ? (
          <p className="flex items-center gap-2 text-sm font-bold">
            <span className="relative inline-block font-display text-lg tabular-nums">
              {data.players_yesterday.toLocaleString("en-US")}
              <svg aria-hidden="true" viewBox="0 0 60 8" preserveAspectRatio="none" className="absolute left-0 top-full -mt-1 w-full h-2 text-coral">
                <path d="M1 6Q28 -1 59 3L55 5Q33 3 2 8Z" fill="currentColor"/>
              </svg>
            </span>
            {data.players_yesterday === 1 ? "person" : "people"} played yesterday
          </p>
        ) : sortedLanes.some((l) => l.status === "open") &&
          sortedLanes
            .filter((l) => l.status === "open" || l.status === "preview")
            .every(
              (l) =>
                l.players_today != null &&
                formatLiveStatsLabel({ playedToday: l.players_today }).isEarly
            ) && <LiveStatsBadge />}
      </div>

      <div className="grid gap-6 grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
        {sortedLanes.map((lane) => {
          const Icon = getLaneIcon(lane.icon_key, lane.slug);
          const isSelected = lane.slug === selectedSlug;
          const isPlanned = lane.status === "planned";
          const isResting = lane.status === "resting" && !playedLanesToday.includes(lane.slug);
          const isOpen = lane.status === "open";
          const isPreview = lane.status === "preview";
          const isNew =
            isOpen &&
            !!lane.opened_at &&
            Date.parse(lane.opened_at) <= Date.now() &&
            Date.now() - Date.parse(lane.opened_at) < 7 * 86400000;
          const isPlayedToday = playedLanesToday.includes(lane.slug);
          const isInterested = interestedLanes[lane.id];

          // Coming Soon card for planned lanes
          if (isPlanned) {
            return (
              <div
                key={lane.id}
                data-testid={`lane-card-${lane.slug}`}
                className={cn(
                  "bg-paper border-[2.5px] border-dashed border-ink rounded-l p-5 flex flex-col justify-between gap-3 opacity-90 transition-all",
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
                  <p className="font-body text-sm text-ink pt-3">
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
                "w-full text-left border-[2.5px] border-ink shadow-sticker rounded-l p-4 sm:p-5 flex flex-col justify-between gap-3 relative",
                isResting ? "bg-lavender" : "bg-paper"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -top-2 left-7 w-16 h-4 border-x border-dashed border-ink/40",
                  lane.slug === "memes" ? "bg-sun/70 -rotate-3" : "bg-mint/70 rotate-3"
                )}
              />
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                  <div className="flex items-center gap-2">
                    {lane.slug === "memes" || lane.slug === "everyday" ? (
                      <DeskSketch kind={lane.slug} className="size-12 lg:size-16" />
                    ) : (
                      <Icon className="size-10" />
                    )}
                    <h3 className="relative font-display text-xl lg:text-2xl font-extrabold tracking-tight capitalize">
                      {getLaneDisplayName(lane)}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 100 9"
                        preserveAspectRatio="none"
                        className={cn(
                          "absolute w-full h-2 -bottom-1",
                          lane.slug === "memes" ? "text-coral" : "text-violet"
                        )}
                      >
                        <path d="M1 7Q40 -3 99 4Q54 4 4 9Z" fill="currentColor" />
                      </svg>
                    </h3>
                  </div>
                  {/* Status chip */}
                  {isResting ? (
                    <span className="bg-cream text-muted border-[1.5px] border-muted rounded-pill px-2 py-0.5 text-[11px] font-bold">
                      Between Drops
                    </span>
                  ) : isPlayedToday ? (
                    <span className="bg-mint text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-extrabold shadow-sticker-flat flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 stroke-[2.5]" />
                      <span>Played today</span>
                    </span>
                  ) : isNew ? (
                    <span className="bg-sun text-ink border-[1.5px] border-ink rounded-pill px-2 py-0.5 text-[11px] font-extrabold shadow-sticker-flat">
                      New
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

                <p className="font-body text-sm text-ink">{getLaneDisplayDescription(lane)}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-dashed border-ink/50 text-[11px]">
                {isResting ? (
                  <span className="text-sm text-ink font-bold min-h-[44px] flex items-center">
                    Check back at the next Drop &middot; 7 AM IST
                  </span>
                ) : (
                  <>
                    {!isPlayedToday &&
                    !(isSelected && draftCount) &&
                    !formatLiveStatsLabel({ playedToday: lane.players_today }).isEarly ? (
                      <LiveStatsBadge
                        playedToday={lane.players_today}
                        hereNow={presence.lanes[lane.slug]}
                      />
                    ) : (
                      <span className="font-bold text-sm">
                        {isPlayedToday
                          ? "Explore your result"
                          : isSelected && draftCount
                            ? draftCount + " of 5 saved"
                            : "5 questions"}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectLane(lane, isPlayedToday ? "view_twin" : "play")}
                      className={cn(
                        "min-h-[44px] px-3 py-1 rounded-m border-[2.5px] border-ink font-display text-sm font-bold transition-transform shadow-sticker sticker-press",
                        isPlayedToday
                          ? "bg-lavender text-ink hover:bg-lilac"
                          : "bg-sun text-ink hover:bg-sun/90"
                      )}
                    >
                      {isPlayedToday
                        ? "View result"
                        : isSelected && draftCount
                          ? "Resume"
                          : "Answer today's five"}{" "}
                      <ArrowRight size={16} className="inline" />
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
