"use client";
import React from "react";
import { Check } from "lucide-react";
import { DeskSketch } from "../ui/DeskSketch";
export const ORBIT_MILESTONES = [
  { day: 1, title: "First day", description: "One shared day" },
  { day: 3, title: "Three together", description: "Three-day co-streak" },
  { day: 7, title: "One week", description: "Seven-day co-streak" },
  { day: 14, title: "Two weeks", description: "Fourteen-day co-streak" },
  { day: 30, title: "One month", description: "Thirty-day co-streak" },
];
export interface StagedUnlocksProps {
  currentStreak: number;
  bestStreak?: number;
  className?: string;
}
export function StagedUnlocks({
  currentStreak,
  bestStreak = 0,
  className = "",
}: StagedUnlocksProps) {
  const reached = Math.max(currentStreak, bestStreak);
  const next = ORBIT_MILESTONES.find((m) => reached < m.day);
  return (
    <section
      className={
        "p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-4 " + className
      }
      aria-label="Shared streak milestones"
    >
      <h2 className="font-display text-lg font-extrabold flex gap-2 items-center">
        <DeskSketch kind="streak" className="size-9" /> Days together
      </h2>
      <div className="grid grid-cols-5 gap-1">
        {ORBIT_MILESTONES.map((m) => (
          <div
            key={m.day}
            aria-label={m.title + (reached >= m.day ? ", reached" : ", not reached")}
            className="min-w-0 text-center"
          >
            <div
              className={
                "size-9 mx-auto flex items-center justify-center rounded-pill border-2 border-ink " +
                (reached >= m.day ? "bg-mint" : next === m ? "bg-sun" : "bg-cream")
              }
            >
              {reached >= m.day ? (
                <Check size={19} />
              ) : (
                <strong className="font-display">{m.day}</strong>
              )}
            </div>
            <span className="text-[10px] font-bold block mt-1">{m.day}d</span>
          </div>
        ))}
      </div>
      <p className="p-3 rounded-m border-2 border-ink bg-cream text-sm">
        <strong className="block font-display">
          {next ? "Next milestone: " + next.title : "All five milestones reached"}
        </strong>
        {next
          ? "Best together: " + reached + "d. Keep playing and waving together."
          : "You have built a 30-day shared streak."}
      </p>
    </section>
  );
}
