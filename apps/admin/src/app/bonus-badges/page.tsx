"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Sparkles, AlertTriangle } from "lucide-react";

interface BonusQuestion {
  id: string;
  prompt: string;
  option_a: string;
  option_b: string;
  entropy_estimate: number;
  is_active: boolean;
}

interface BonusRoundRow {
  id: string;
  drop_date: string;
  status: string;
  tie_group_size: number;
  participants_count: number;
}

interface BadgeDef {
  id: string;
  slug: string;
  name_key: string;
  rarity_label: string;
  is_active: boolean;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "bonus_badges_ui",
};

export default function BonusAndBadgesPage() {
  const [pool, setPool] = useState<BonusQuestion[]>([]);
  const [runwayAlert, setRunwayAlert] = useState(false);
  const [rounds, setRounds] = useState<BonusRoundRow[]>([]);
  const [badges, setBadges] = useState<BadgeDef[]>([]);

  const [prompt, setPrompt] = useState("Midnight snack: sweet or salty?");
  const [optA, setOptA] = useState("Sweet");
  const [optB, setOptB] = useState("Salty");
  const [revokeId, setRevokeId] = useState("");
  const [revokeReason, setRevokeReason] = useState("Policy violation");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, rRes, bRes] = await Promise.all([
      fetch("/v1/admin/bonus/pool", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/bonus-monitoring", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/collector-badges/definitions", { headers: ADMIN_HEADERS }),
    ]);
    const pJson = await pRes.json();
    const rJson = await rRes.json();
    const bJson = await bRes.json();
    if (pJson?.ok) {
      setPool(pJson.questions || []);
      setRunwayAlert(Boolean(pJson.runway_alert));
    }
    if (rJson?.ok) setRounds(rJson.rounds || []);
    if (bJson?.ok) setBadges(bJson.definitions || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addBonusQuestion = async () => {
    const res = await fetch("/v1/admin/bonus/pool", {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ prompt, option_a: optA, option_b: optB, format: "pick1" }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Added evergreen bonus question '${json.question.id.slice(0, 8)}'`);
      await load();
    }
  };

  const revokeBadge = async () => {
    if (!revokeId.trim()) return;
    const res = await fetch(`/v1/admin/collector-badges/${encodeURIComponent(revokeId.trim())}/revoke`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ reason: revokeReason }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Revoked badge '${revokeId.trim()}' with AuditLog`);
      setRevokeId("");
    }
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
              <Award className="w-5 h-5 text-sun" />
              <span>Evergreen Bonus Pool &amp; Collector Badges</span>
            </h1>
          </div>
          {runwayAlert && (
            <span className="px-3 py-1 rounded-full bg-coral text-cream text-xs font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Pool Runway &lt; 40 Qs
            </span>
          )}
        </header>

        {msg && <div className="p-3 rounded-lg border border-mint bg-mint/10 text-xs font-bold">{msg}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Evergreen Bonus Pool Editor */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-mint flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>Evergreen Bonus Pool ({pool.length} questions)</span>
            </h2>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30"
              placeholder="Bonus prompt..."
            />
            <div className="grid grid-cols-2 gap-2">
              <input value={optA} onChange={(e) => setOptA(e.target.value)} className="min-h-[40px] px-3 rounded bg-ink border border-cream/30" />
              <input value={optB} onChange={(e) => setOptB(e.target.value)} className="min-h-[40px] px-3 rounded bg-ink border border-cream/30" />
            </div>
            <button type="button" onClick={addBonusQuestion} className="min-h-[44px] px-4 rounded-lg bg-violet font-bold text-cream">
              Add Evergreen Bonus Question
            </button>
          </section>

          {/* Bonus Round Monitoring & Badge Revoke */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-sun">
              Bonus Rounds ({rounds.length}) &amp; Collector Badges ({badges.length})
            </h2>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {rounds.map((r) => (
                <div key={r.id} className="p-2 rounded bg-ink border border-cream/15 flex justify-between">
                  <span>{r.drop_date} ({r.status})</span>
                  <span>Tie group: {r.tie_group_size} • Participants: {r.participants_count}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-cream/15 space-y-2">
              <div className="font-bold">Tamper-Evident Badge Revoke</div>
              <input
                value={revokeId}
                onChange={(e) => setRevokeId(e.target.value)}
                placeholder="Awarded collectorBadge ID..."
                className="w-full min-h-[38px] px-3 rounded bg-ink border border-cream/30"
              />
              <input
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Mandatory audit reason..."
                className="w-full min-h-[38px] px-3 rounded bg-ink border border-cream/30"
              />
              <button type="button" onClick={revokeBadge} className="min-h-[40px] px-4 rounded-lg bg-coral text-cream font-bold">
                Revoke Badge (Audited)
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

