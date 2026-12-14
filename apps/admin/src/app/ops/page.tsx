"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Activity, Megaphone, Globe, Scissors } from "lucide-react";

interface CommandCenterData {
  as_of: string;
  stale: boolean;
  tiles: {
    players_today: number;
    final_matches_today: number;
    mutual_rate: number;
    active_orbits: number;
    chat_ready_orbits: number;
    reports_open: number;
  };
  live_ops: {
    low_live_mode: boolean;
    coarse_regions: Array<{ region: string; count: number }>;
    funnel: {
      submissions: number;
      matched: number;
      kept: number;
      orbit_active: number;
      chat_ready: number;
    };
  };
}

interface MatchingOpsData {
  globe_replay_only: boolean;
  orbit_stats: { active: number; ended: number; chat_ready: number };
  telepathy_guesses_total: number;
  active_orbits: Array<{ id: string; chat_state: string; co_streak_current: number }>;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "command_center_ui",
};

export default function OpsCommandCenterPage() {
  const [cc, setCc] = useState<CommandCenterData | null>(null);
  const [matching, setMatching] = useState<MatchingOpsData | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [busyBanner, setBusyBanner] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [cRes, mRes, cmRes] = await Promise.all([
      fetch("/v1/admin/ops/command-center", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/matching", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/comms", { headers: ADMIN_HEADERS }),
    ]);
    const cJson = await cRes.json();
    const mJson = await mRes.json();
    const cmJson = await cmRes.json();
    if (cJson?.ok) setCc(cJson);
    if (mJson?.ok) setMatching(mJson);
    if (cmJson?.ok) {
      setAnnouncement(cmJson.announcement || "");
      setBusyBanner(Boolean(cmJson.busy_banner));
      setMaintenanceMode(Boolean(cmJson.maintenance_mode));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveComms = async () => {
    const res = await fetch("/v1/admin/ops/comms", {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        announcement,
        busy_banner: busyBanner,
        maintenance_mode: maintenanceMode,
        reason: "Updated comms via /ops",
      }),
    });
    const json = await res.json();
    if (json?.ok) setMsg(`Updated comms (Audit ${json.audit_id.slice(0, 8)})`);
  };

  const severOrbit = async (id: string) => {
    const res = await fetch(`/v1/admin/ops/orbits/${encodeURIComponent(id)}/sever`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ reason: "Admin sever via /ops" }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Severed Orbit ${id.slice(0, 8)} (Audit ${json.audit_id.slice(0, 8)})`);
      await load();
    }
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Activity className="w-5 h-5 text-mint" />
              <span>Command Center, Live Ops &amp; Matching</span>
            </h1>
          </div>
          {cc && (
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${cc.stale ? "bg-sun text-ink" : "bg-mint text-ink"}`}>
              As of {cc.as_of.slice(11, 19)} UTC
            </span>
          )}
        </header>

        {msg && <div className="p-3 rounded-lg border border-mint bg-mint/10 text-xs font-bold">{msg}</div>}

        {cc && (
          <>
            <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                ["Players Today", cc.tiles.players_today],
                ["Final Matches", cc.tiles.final_matches_today],
                ["Mutual Rate", `${Math.round(cc.tiles.mutual_rate * 100)}%`],
                ["Active Orbits", cc.tiles.active_orbits],
                ["Chat Ready", cc.tiles.chat_ready_orbits],
                ["Open Reports", cc.tiles.reports_open],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-cream/5 border border-cream/20 rounded-xl p-3">
                  <div className="text-[11px] text-cream/60">{label}</div>
                  <div className="text-xl font-extrabold text-mint">{val}</div>
                </div>
              ))}
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-2 text-xs">
                <h2 className="font-bold text-sm text-sun">Live Ops Funnel</h2>
                <div>Submissions: {cc.live_ops.funnel.submissions}</div>
                <div>Matched: {cc.live_ops.funnel.matched}</div>
                <div>Keeps: {cc.live_ops.funnel.kept}</div>
                <div>Orbits Active: {cc.live_ops.funnel.orbit_active}</div>
                <div>Chat Ready: {cc.live_ops.funnel.chat_ready}</div>
              </div>
              <div className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-2 text-xs">
                <h2 className="font-bold text-sm text-mint">Coarse Regions (k &gt;= 20)</h2>
                {cc.live_ops.coarse_regions.length === 0 ? (
                  <div className="text-cream/60">All regions below k=20 anonymity threshold.</div>
                ) : (
                  cc.live_ops.coarse_regions.map((r) => (
                    <div key={r.region} className="flex justify-between">
                      <span>{r.region}</span>
                      <strong>{r.count}</strong>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Announcements & Maintenance */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-3 text-xs">
            <h2 className="font-bold text-sm flex items-center gap-2 text-sun">
              <Megaphone className="w-4 h-4" />
              <span>Announcements &amp; Maintenance</span>
            </h2>
            <input
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              placeholder="Optional announcement banner..."
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30"
            />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={busyBanner} onChange={(e) => setBusyBanner(e.target.checked)} />
              <span>Show &ldquo;We&apos;re busy&rdquo; banner</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} />
              <span>Maintenance mode</span>
            </label>
            <button
              type="button"
              onClick={saveComms}
              className="min-h-[44px] px-4 rounded-lg bg-violet font-bold text-cream"
            >
              Save Comms Settings
            </button>
          </section>

          {/* Matching & Orbit Sever */}
          {matching && (
            <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-3 text-xs">
              <h2 className="font-bold text-sm flex items-center gap-2 text-mint">
                <Globe className="w-4 h-4" />
                <span>Matching, Globe &amp; Orbit Ops</span>
              </h2>
              <div>
                Globe Mode: <strong>{matching.globe_replay_only ? "Replay Only" : "Live Delayed"}</strong> • Telepathy Guesses:{" "}
                <strong>{matching.telepathy_guesses_total}</strong>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {matching.active_orbits.map((o) => (
                  <div key={o.id} className="p-2 rounded bg-ink border border-cream/20 flex justify-between items-center">
                    <span>
                      {o.id.slice(0, 8)} • {o.chat_state} • streak {o.co_streak_current}
                    </span>
                    <button
                      type="button"
                      onClick={() => severOrbit(o.id)}
                      className="px-2.5 py-1 rounded bg-coral text-cream font-bold flex items-center gap-1"
                    >
                      <Scissors className="w-3 h-3" /> Sever
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

