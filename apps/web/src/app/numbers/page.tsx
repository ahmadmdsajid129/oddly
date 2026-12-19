"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { InfoHeader } from "@/components/ui/InfoHeader";
import { ArrowLeft, Globe, Sparkles, Users } from "lucide-react";
import { Page } from "@/components/ui/AppShell";
import { formatCountBucket } from "@oddly/shared";
import { StatusDotLink } from "@/components/ui/StatusDotLink";

interface PublicNumbersData {
  twins_formed_total: number;
  unique_players_7d: number;
  active_regions_k20: Array<{ region: string; count: number }>;
  degradation_level: string;
}

export default function PublicNumbersPage() {
  const [data, setData] = useState<PublicNumbersData | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/v1/stats/numbers")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.ok) setData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen flex flex-col">
      <Page variant="fluid" className="flex-1 space-y-6">
        <InfoHeader title="OmeTwin by the Numbers" kind="globe" />
        <StatusDotLink />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Sparkles className="w-4 h-4 text-violet" />
              <span>Twins Formed</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? formatCountBucket(data.twins_formed_total) || "Early pool" : "—"}
            </div>
          </div>

          <div className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Users className="w-4 h-4 text-mint" />
              <span>Players this week</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? formatCountBucket(data.unique_players_7d) || "Early pool" : "—"}
            </div>
          </div>

          <div className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Globe className="w-4 h-4 text-coral" />
              <span>Active regions</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? data.active_regions_k20.length : "—"}
            </div>
          </div>
        </div>

        <section className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-3">
          <h2 className="font-display text-base font-extrabold text-ink">Active regions</h2>
          {!data || data.active_regions_k20.length === 0 ? (
            <p className="font-body text-xs text-muted">
              {data
                ? "Regional activity is currently too small to display privately."
                : "Numbers are unavailable right now."}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {data.active_regions_k20.map((r) => (
                <div
                  key={r.region}
                  className="p-3 rounded-m bg-cream border-2 border-ink flex items-center justify-between text-xs font-display font-bold"
                >
                  <span className="text-ink">{r.region}</span>
                  <span className="text-violet tabular-nums">{formatCountBucket(r.count)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </Page>
    </main>
  );
}
