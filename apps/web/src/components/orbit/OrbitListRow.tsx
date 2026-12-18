"use client";
import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Lock, MapPin } from "lucide-react";
import { DeskSketch } from "../ui/DeskSketch";
import { ProceduralAvatar } from "./ProceduralAvatar";
import type { OrbitListItem } from "@oddly/api-client";

export function OrbitListRow({
  orbit,
  className = "",
}: {
  orbit: OrbitListItem;
  index?: number;
  className?: string;
}) {
  const lane =
    orbit.lane_slug === "memes"
      ? "Memes"
      : orbit.lane_slug === "everyday"
        ? "Everyday"
        : orbit.lane_slug;
  const date = new Date(orbit.started_on + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const ready = orbit.chat_state === "chat_ready";
  const state =
    orbit.status === "ended"
      ? "Connection ended"
      : ready
        ? "Chat ready"
        : orbit.chat_state === "pending_confirm"
          ? "Waiting for confirmation"
          : "Explore your Orbit";
  return (
    <Link
      href={"/orbit/" + orbit.orbit_id}
      className={
        "group sticker-press rounded-l border-[2.5px] border-ink bg-paper shadow-sticker overflow-hidden block min-w-0 " +
        className
      }
    >
      <div className="flex flex-wrap justify-between items-center gap-2 px-3 py-2 bg-cream border-b-2 border-dashed border-ink">
        <time dateTime={orbit.started_on} className="font-display text-xs font-extrabold">
          Since {date}
        </time>
        {lane && (
          <span className="flex items-center gap-1 font-bold text-xs">
            <DeskSketch
              kind={
                orbit.lane_slug === "memes"
                  ? "memes"
                  : orbit.lane_slug === "everyday"
                    ? "everyday"
                    : "orbit"
              }
              className="size-6"
            />
            {lane}
          </span>
        )}
      </div>
      <div className="p-4 space-y-4">
        <div className="flex items-center min-w-0 gap-3">
          <ProceduralAvatar seed={orbit.orbit_id} size={52} className="-rotate-6" />
          <div className="min-w-0 flex-1">
            <h3 className="font-display font-extrabold text-lg">Your Twin</h3>
            <p className="text-xs text-muted flex items-center gap-1 break-words">
              <MapPin size={14} className="shrink-0" />
              {orbit.partner.region || "Region unknown"}
              {orbit.partner.age_band && orbit.partner.age_band !== "Unknown"
                ? " · Age " + orbit.partner.age_band
                : ""}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="border-2 border-ink rounded-m bg-sun p-2 flex items-center gap-2">
            <DeskSketch kind="streak" className="size-8" />
            <div>
              <strong className="font-display font-extrabold text-xl block">
                {orbit.co_streak_current}d
              </strong>
              <span className="font-bold text-xs">Co-streak</span>
            </div>
          </div>
          <div className="border-2 border-ink rounded-m bg-lavender p-2">
            <strong className="font-display font-extrabold text-xl block">
              {orbit.co_streak_best}d
            </strong>
            <span className="font-bold text-xs">Best together</span>
          </div>
        </div>
        <div
          className={
            "flex items-center justify-between gap-2 border-2 border-ink rounded-m px-3 py-2 min-h-11 font-display font-bold text-sm " +
            (ready ? "bg-mint" : "bg-cream")
          }
        >
          <span className="flex items-center gap-1.5">
            {ready ? (
              <Check size={18} />
            ) : orbit.chat_state === "pending_confirm" ? (
              <Lock size={17} />
            ) : (
              <DeskSketch kind="orbit" className="size-6" />
            )}
            {state}
          </span>
          <ArrowRight size={19} className="shrink-0" />
        </div>
      </div>
    </Link>
  );
}
