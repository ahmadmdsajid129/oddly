"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, AlertOctagon, Activity, ShieldAlert } from "lucide-react";

interface FlagRow {
  key: string;
  value: unknown;
}
interface TimelineRow {
  id: string;
  action: string;
  target_id: string;
  actor: string;
  created_at: string;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "incident_commander_ui",
};

export default function ResiliencePage() {
  const [level, setLevel] = useState<number>(0);
  const [incidentActive, setIncidentActive] = useState(false);
  const [flags, setFlags] = useState<FlagRow[]>([]);
  const [dlqItems, setDlqItems] = useState<string[]>([]);
  const [timeline, setTimeline] = useState<TimelineRow[]>([]);
  const [confirmHold, setConfirmHold] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/v1/admin/ops/resilience", { headers: ADMIN_HEADERS });
    const json = await res.json();
    if (json?.ok) {
      setLevel(json.degradation_level);
      setIncidentActive(Boolean(json.incident_active));
      setFlags(json.flags || []);
      setDlqItems(json.dlq_items || []);
      setTimeline(json.timeline || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setDegradation = async (next: number | null) => {
    await fetch("/v1/admin/ops/degradation", {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ level: next, reason: `Manual L${next ?? "auto"} via /resilience` }),
    });
    await load();
  };

  const toggleIncident = async () => {
    if (!incidentActive && !confirmHold) {
      setConfirmHold(true);
      return;
    }
    setConfirmHold(false);
    await fetch("/v1/admin/ops/incident-mode", {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        active: !incidentActive,
        reason: !incidentActive ? "Incident Mode activated" : "Incident Mode resolved",
      }),
    });
    await load();
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-coral" />
              <span>Degradation Ladder, Kill Switches, DLQ &amp; Incident Mode</span>
            </h1>
          </div>
          <span className="px-3 py-1 rounded-full bg-sun text-ink text-xs font-extrabold">
            Current Level: L{level}
          </span>
        </header>

        {/* Incident Mode Big Red Button */}
        <section className="bg-coral/15 border-2 border-coral rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-extrabold text-base flex items-center gap-2 text-coral">
              <ShieldAlert className="w-5 h-5" />
              <span>Incident Mode: {incidentActive ? "ACTIVE (L3 Shedding)" : "Standby"}</span>
            </div>
            <p className="text-xs text-cream/80">
              Engaging Incident Mode locks the degradation ladder to L3 (read-only Orbits, Drop submit preserved).
            </p>
          </div>
          <button
            type="button"
            onClick={toggleIncident}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-coral text-cream font-extrabold text-sm"
          >
            {incidentActive
              ? "Resolve Incident Mode"
              : confirmHold
                ? "Click Again to Confirm Incident Mode"
                : "Activate Incident Mode"}
          </button>
        </section>

        {/* Degradation Controls */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-mint" />
            <span>Degradation Ladder Override</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDegradation(lvl)}
                className={`min-h-[44px] px-4 py-2 rounded-lg font-bold text-xs border ${
                  level === lvl ? "bg-violet border-cream text-cream" : "bg-ink border-cream/30"
                }`}
              >
                Force L{lvl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDegradation(null)}
              className="min-h-[44px] px-4 py-2 rounded-lg font-bold text-xs bg-mint text-ink"
            >
              Restore Auto
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Kill Switches */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
            <h2 className="font-bold text-sm text-sun">Feature Flags &amp; Kill Switches ({flags.length})</h2>
            <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
              {flags.map((f) => (
                <div key={f.key} className="p-2 rounded bg-ink border border-cream/15 flex justify-between">
                  <code>{f.key}</code>
                  <span className="font-bold text-mint">{JSON.stringify(f.value)}</span>
                </div>
              ))}
            </div>
          </section>

          {/* DLQ Viewer & Incident Timeline */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
            <h2 className="font-bold text-sm text-coral">DLQ ({dlqItems.length}) &amp; Timeline ({timeline.length})</h2>
            <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
              {dlqItems.length === 0 && (
                <div className="p-2 rounded bg-ink border border-cream/15 text-cream/60">DLQ is empty.</div>
              )}
              {timeline.map((t) => (
                <div key={t.id} className="p-2 rounded bg-ink border border-cream/15 flex justify-between">
                  <span>
                    <strong>{t.action}</strong> ({t.target_id}) by {t.actor}
                  </span>
                  <span className="text-cream/50">{t.created_at.slice(0, 19)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

