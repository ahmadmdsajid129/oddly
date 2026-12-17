"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Globe, Sparkles, Users } from "lucide-react";
import { TopBar, Page } from "@/components/ui/AppShell";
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
      <TopBar />
      <Page variant="fluid" className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-w-[44px] min-h-[44px] rounded-pill bg-paper border border-ink/12 flex items-center justify-center text-ink"
              aria-label="Back to home"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-display text-display-m font-extrabold text-ink">
                OmeTwin by the Numbers
              </h1>
              <p className="font-body text-xs text-muted">
                Real aggregated counts only (D10 · regions with k ≥ 20)
              </p>
            </div>
          </div>
          <StatusDotLink />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Sparkles className="w-4 h-4 text-violet" />
              <span>Twins Formed</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? formatCountBucket(data.twins_formed_total) || "Early pool" : "—"}
            </div>
          </div>

          <div className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Users className="w-4 h-4 text-mint" />
              <span>7-Day Unique (HLL)</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? formatCountBucket(data.unique_players_7d) || "Early pool" : "—"}
            </div>
          </div>

          <div className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-muted uppercase">
              <Globe className="w-4 h-4 text-coral" />
              <span>Regions (k ≥ 20)</span>
            </div>
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {data ? data.active_regions_k20.length : "—"}
            </div>
          </div>
        </div>

        <section className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-3">
          <h2 className="font-display text-base font-extrabold text-ink">
            Active Regions (k ≥ 20 Anonymity Enforced)
          </h2>
          {!data || data.active_regions_k20.length === 0 ? (
            <p className="font-body text-xs text-muted">
              No regions have reached the 20-player k-anonymity threshold yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {data.active_regions_k20.map((r) => (
                <div
                  key={r.region}
                  className="p-3 rounded-[16px] bg-cream border border-ink/12 flex items-center justify-between text-xs font-display font-bold"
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

