"use client";
import React, { useState } from "react";
import type { IncomingKeepItem } from "@oddly/api-client";
import { DeskSketch, deskAction } from "../ui/DeskSketch";
import { feedback } from "@/lib/feedback";
import { Check, X } from "lucide-react";

export interface OrbitRequestCardProps {
  request: IncomingKeepItem;
  onAccept: (id: string) => Promise<boolean | void> | void;
  onDecline: (id: string) => Promise<boolean | void> | void;
  disabled?: boolean;
  full?: boolean;
  className?: string;
}
export function OrbitRequestCard({
  request,
  onAccept,
  onDecline,
  disabled = false,
  full = false,
  className = "",
}: OrbitRequestCardProps) {
  const [action, setAction] = useState<"accept" | "decline" | null>(null);
  const date = new Date(request.drop_date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const expiry = request.expires_at
    ? new Date(request.expires_at).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : null;
  const lane =
    request.lane_slug === "memes"
      ? "Memes"
      : request.lane_slug === "everyday"
        ? "Everyday"
        : request.lane_slug;
  async function respond(decision: "accept" | "decline") {
    if (action || disabled || (decision === "accept" && full)) return;
    setAction(decision);
    feedback.triggerHaptic("select");
    try {
      const ok = await (decision === "accept" ? onAccept(request.id) : onDecline(request.id));
      if (ok === true && decision === "accept") {
        feedback.triggerHaptic("reveal");
        feedback.playSound("celebrate");
      }
    } finally {
      setAction(null);
    }
  }
  return (
    <article
      className={
        "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker overflow-hidden " + className
      }
    >
      <header className="bg-sun border-b-2 border-dashed border-ink px-3 py-2 flex flex-wrap justify-between gap-2 font-display text-xs font-extrabold">
        <span>Keep from {date}</span>
        {lane && <span>{lane}</span>}
      </header>
      <div className="p-4 space-y-3">
        <div className="flex gap-3 items-center">
          <DeskSketch kind="match" className="size-12 -rotate-6" />
          <div className="flex-1 min-w-0">
            <h3 className="font-display text-lg font-extrabold">Your Twin wants to stay</h3>
            <p className="text-xs text-muted break-words">
              {request.region}
              {request.age_band && request.age_band !== "Unknown"
                ? " · Age " + request.age_band
                : ""}
            </p>
          </div>
          <div className="text-center rounded-m bg-mint border-2 border-ink p-2 -rotate-2">
            <strong className="block font-display text-xl font-extrabold">
              {Math.round(request.similarity_snapshot * 100)}%
            </strong>
            <span className="font-bold text-xs">agreement</span>
          </div>
        </div>
        {expiry && <p className="text-xs font-bold text-muted">Expires {expiry} IST</p>}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className={deskAction + " justify-center disabled:opacity-50"}
            disabled={disabled || !!action}
            onClick={() => void respond("decline")}
          >
            <X size={17} />
            {action === "decline" ? "Dismissing..." : "Not now"}
          </button>
          <button
            type="button"
            className={deskAction + " !bg-mint justify-center disabled:opacity-50"}
            disabled={disabled || !!action || full}
            onClick={() => void respond("accept")}
          >
            <Check size={17} />
            {action === "accept" ? "Connecting..." : "Keep Twin"}
          </button>
        </div>
      </div>
    </article>
  );
}
