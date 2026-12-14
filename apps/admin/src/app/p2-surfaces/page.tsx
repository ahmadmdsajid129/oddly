"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface P2SurfacesResponse {
  flags: Record<string, boolean>;
  meme_lab: {
    queued_count: number;
    items: Array<{
      id: string;
      caption_text: string;
      status: string;
      sla_age_hours: number;
    }>;
  };
  editorial_insights: {
    active_suggestions: Array<{
      id: string;
      target_drop_date: string;
      suggestion_type: string;
      severity: string;
      message: string;
    }>;
  };
  recognition: {
    badge_definitions: Array<{ id: string; key: string; status: string }>;
    featured_memes: Array<{
      id: string;
      submission_id: string;
      week_start_date: string;
    }>;
  };
  premium_guardrails: {
    plans: Array<{
      id: string;
      key: string;
      price_inr_cents: number;
      duration_days: number;
      status: string;
      entitlements_count: number;
      subscriptions_count: number;
    }>;
    paywall_events_total: number;
    matching_isolation_enforced: boolean;
  };
}

export default function P2SurfacesPage() {
  const [data, setData] = useState<P2SurfacesResponse | null>(null);
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

  useEffect(() => {
    fetch(`${apiBase}/v1/admin/ops/p2-surfaces`, {
      headers: { "x-admin-role": "admin" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) setData(json);
      })
      .catch(() => {});
  }, [apiBase]);

  return (
    <main className="min-h-screen bg-cream text-ink p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            P11.29 &ndash; P11.32 &middot; Deferred P2/P3 Admin Tooling
          </p>
          <h1 className="text-2xl font-extrabold">
            Meme Lab, Insights, Recognition &amp; Premium Guardrails
          </h1>
        </div>
        <Link
          href="/"
          className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-lavender text-ink text-xs font-bold flex items-center"
        >
          &larr; Dashboard
        </Link>
      </div>

      <section className="rounded-xl border-2 border-ink bg-sun text-ink p-4 text-xs font-bold">
        Player flags remain OFF by default until explicit stage gates:
        {" "}feature.meme_lab={String(data?.flags["feature.meme_lab"] ?? false)},
        {" "}feature.insights_engine={String(data?.flags["feature.insights_engine"] ?? false)},
        {" "}feature.premium={String(data?.flags["feature.premium"] ?? false)}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl border-2 border-ink bg-cream p-5 space-y-2">
          <h2 className="text-base font-extrabold">
            P11.29 &middot; Meme Lab Moderation Queue
          </h2>
          <p className="text-sm text-muted">
            Queued submissions: {data?.meme_lab.queued_count ?? 0}
          </p>
          {data?.meme_lab.items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-ink bg-lavender p-2 text-xs"
            >
              {item.caption_text} ({item.sla_age_hours}h SLA)
            </div>
          ))}
        </section>

        <section className="rounded-xl border-2 border-ink bg-cream p-5 space-y-2">
          <h2 className="text-base font-extrabold">
            P11.30 &middot; Category Insights &amp; Fatigue Lints
          </h2>
          <p className="text-sm text-muted">
            Active editor suggestions:{" "}
            {data?.editorial_insights.active_suggestions.length ?? 0}
          </p>
          {data?.editorial_insights.active_suggestions.map((s) => (
            <div
              key={s.id}
              className="rounded-lg border border-ink bg-lavender p-2 text-xs"
            >
              [{s.severity}] {s.message}
            </div>
          ))}
        </section>

        <section className="rounded-xl border-2 border-ink bg-cream p-5 space-y-2">
          <h2 className="text-base font-extrabold">
            P11.31 &middot; Recognition &amp; Featured Memes
          </h2>
          <p className="text-sm text-muted">
            Badge definitions: {data?.recognition.badge_definitions.length ?? 0}{" "}
            &middot; Featured weeks:{" "}
            {data?.recognition.featured_memes.length ?? 0}
          </p>
        </section>

        <section className="rounded-xl border-2 border-ink bg-cream p-5 space-y-2">
          <h2 className="text-base font-extrabold">
            P11.32 &middot; Premium Groundwork &amp; Guardrails
          </h2>
          <p className="text-sm text-muted">
            Plans: {data?.premium_guardrails.plans.length ?? 0} &middot; Paywall
            events: {data?.premium_guardrails.paywall_events_total ?? 0}
          </p>
          <p className="text-xs font-bold text-ink">
            Matching isolation guardrail:{" "}
            {data?.premium_guardrails.matching_isolation_enforced
              ? "ACTIVE (paid never changes matches)"
              : "CHECK"}
          </p>
        </section>
      </div>
    </main>
  );
}

