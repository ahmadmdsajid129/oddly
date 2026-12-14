"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Compass, Target, ArrowRight } from "lucide-react";

interface PassportData {
  regions: Array<{ region: string; count: number }>;
  quests: Array<{
    id: string;
    title: string;
    progress: number;
    target: number;
    completed: boolean;
  }>;
}

export function MeNxSection() {
  const [passport, setPassport] = useState<PassportData | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/v1/me/passport", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.ok) {
          setPassport({ regions: d.regions || [], quests: d.quests || [] });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      {/* NX-12: Badge Preview Strip */}
      <div className="p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-pill bg-sun border-[2px] border-ink flex items-center justify-center">
            <Award className="w-5 h-5 text-ink stroke-[2.5]" />
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold text-ink">Collector Badges</h3>
            <p className="font-body text-xs text-muted">Earned from streaks &amp; rare drops</p>
          </div>
        </div>
        <Link
          href="/me/badges"
          className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-pill bg-lavender border-[1.5px] border-ink font-display text-xs font-bold text-ink"
        >
          <span>View</span>
          <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
        </Link>
      </div>

      {/* NX-10: Private Twin Passport (k >= 20 regions only) */}
      <section className="p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-violet stroke-[2.5]" />
            <h3 className="font-display text-sm font-extrabold text-ink">Twin Passport</h3>
          </div>
          <span className="text-[10px] font-display font-bold uppercase text-muted">
            Private • k &ge; 20 only
          </span>
        </div>
        {passport && passport.regions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {passport.regions.map((r) => (
              <span
                key={r.region}
                className="px-3 py-1 rounded-pill bg-mint/30 border-[1.5px] border-ink font-display text-xs font-bold text-ink"
              >
                {r.region} ({r.count})
              </span>
            ))}
          </div>
        ) : (
          <p className="font-body text-xs text-muted">
            Regions you twin with (meeting k &ge; 20 anonymity) appear here privately.
          </p>
        )}
      </section>

      {/* NX-11: Personal Quests (Zero Leaderboards) */}
      {passport && passport.quests.length > 0 && (
        <section className="p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-coral stroke-[2.5]" />
            <h3 className="font-display text-sm font-extrabold text-ink">Personal Quests</h3>
          </div>
          <div className="space-y-2.5">
            {passport.quests.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              return (
                <div key={q.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-display font-bold">
                    <span className="text-ink">{q.title}</span>
                    <span className={q.completed ? "text-mint" : "text-muted"}>
                      {q.progress}/{q.target}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-pill bg-cream border-[1.5px] border-ink overflow-hidden">
                    <div
                      className={`h-full ${q.completed ? "bg-mint" : "bg-violet"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

