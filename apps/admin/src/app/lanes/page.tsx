"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Layers, Tags, BarChart3 } from "lucide-react";

interface LaneOpsRow {
  id: string;
  slug: string;
  accent_token: string;
  status: string;
  queued_drops: number;
  gate_la_ready: boolean;
  matches_today: number;
  mutual_rate_today: number;
}

interface TagRow {
  id: string;
  key: string;
  status: string;
}

interface TemplateRow {
  id: string;
  key: string;
  license_note: string;
  status: string;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "lanes_manager_ui",
};

export default function LanesAndTaxonomyPage() {
  const [lanes, setLanes] = useState<LaneOpsRow[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [signalsEnabled, setSignalsEnabled] = useState(true);
  const [matchConfigs, setMatchConfigs] = useState<Array<{ key: string; value: unknown }>>([]);

  const load = useCallback(async () => {
    const [lRes, tRes, sRes] = await Promise.all([
      fetch("/v1/admin/ops/lanes-ops", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/taxonomy-templates", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/insights-signals", { headers: ADMIN_HEADERS }),
    ]);
    const lJson = await lRes.json();
    const tJson = await tRes.json();
    const sJson = await sRes.json();
    if (lJson?.ok) {
      setLanes(lJson.lanes || []);
      setMatchConfigs(lJson.matching_configs || []);
    }
    if (tJson?.ok) {
      setTags(tJson.tags || []);
      setTemplates(tJson.templates || []);
    }
    if (sJson?.ok) {
      setSignalsEnabled(Boolean(sJson.signals_enabled));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const retireTag = async (id: string) => {
    await fetch(`/v1/admin/ops/tags/${encodeURIComponent(id)}/retire`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ reason: "Retired from taxonomy manager" }),
    });
    await load();
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Layers className="w-5 h-5 text-mint" />
              <span>Lanes Manager, Scorecard, Taxonomy &amp; Signals</span>
            </h1>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${signalsEnabled ? "bg-mint text-ink" : "bg-coral text-cream"}`}>
            Signals: {signalsEnabled ? "ON" : "OFF"}
          </span>
        </header>

        {/* Lanes Manager & Scorecard */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm text-sun flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            <span>Lanes Manager &amp; Health Scorecard ({lanes.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {lanes.map((l) => (
              <div key={l.id} className="p-3 rounded-lg bg-ink border border-cream/20 space-y-1">
                <div className="flex justify-between font-bold text-sm">
                  <span>{l.slug}</span>
                  <span className="text-mint">{l.status}</span>
                </div>
                <div className="text-cream/70">
                  Accent: {l.accent_token} • Queued: {l.queued_drops} ({l.gate_la_ready ? "Gate L-A OK" : "< 3 Drops"})
                </div>
                <div className="text-cream/70">
                  Matches today: {l.matches_today} • Mutual: {Math.round(l.mutual_rate_today * 100)}%
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Taxonomy Tags */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-mint flex items-center gap-2">
              <Tags className="w-4 h-4" />
              <span>Taxonomy Tags ({tags.length}) &amp; Templates ({templates.length})</span>
            </h2>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {tags.map((t) => (
                <div key={t.id} className="p-2 rounded bg-ink border border-cream/15 flex justify-between items-center">
                  <span>
                    <strong>{t.key}</strong> ({t.status})
                  </span>
                  {t.status !== "retired" && (
                    <button
                      type="button"
                      onClick={() => retireTag(t.id)}
                      className="px-2.5 py-1 rounded bg-coral text-cream font-bold"
                    >
                      Retire
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Matching Parameters */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-sun">Lane &amp; Matching Parameters ({matchConfigs.length})</h2>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {matchConfigs.map((c) => (
                <div key={c.key} className="p-2 rounded bg-ink border border-cream/15 flex justify-between">
                  <code>{c.key}</code>
                  <span className="font-bold text-mint">{JSON.stringify(c.value)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

