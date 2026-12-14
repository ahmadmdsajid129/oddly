"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface SuperTwinStats {
  total_awards_sampled: number;
  mean_similarity: number;
  k_anonymity_min: number;
  cross_lane_distribution: Array<{
    lanes: string;
    count: number | null;
    below_k_threshold: boolean;
  }>;
}

interface HeldTextItem {
  id: string;
  lane_id: string | null;
  drop_date: string;
  archetype_key: string | null;
  confidence: number | null;
  masked_preview: string;
  revealed_text?: string;
}

interface TextSafetyState {
  gate_g4: {
    say_it_enabled: boolean;
    target_model_agreement: number;
    archetype_count: number;
  };
  archetypes: Array<{
    id: string;
    archetype_key: string;
    label: string;
    is_active: boolean;
  }>;
  safety: {
    active_7d_cooldowns: number;
    pending_raw_purges: number;
  };
}

interface NotificationsOpsState {
  max_per_day: number;
  hard_ceiling: number;
  lanes: Array<{ key: string; status: string }>;
  templates: Array<{ key: string; value: string }>;
}

export default function TextSafetyAndSuperTwinPage() {
  const [superTwin, setSuperTwin] = useState<SuperTwinStats | null>(null);
  const [heldTexts, setHeldTexts] = useState<HeldTextItem[]>([]);
  const [textSafety, setTextSafety] = useState<TextSafetyState | null>(null);
  const [notifOps, setNotifOps] = useState<NotificationsOpsState | null>(null);
  const [revealReason, setRevealReason] = useState("Moderator safety review");
  const [laneKey, setLaneKey] = useState("everyday");
  const [templateText, setTemplateText] = useState(
    "Your daily Drop in Everyday is open for today."
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

  const loadAll = useCallback(async () => {
    const headers = { "x-admin-role": "admin" };
    const [stRes, htRes, tsRes, noRes] = await Promise.all([
      fetch(`${apiBase}/v1/admin/ops/super-twin-stats`, { headers }),
      fetch(`${apiBase}/v1/admin/ops/held-texts`, { headers }),
      fetch(`${apiBase}/v1/admin/ops/text-safety`, { headers }),
      fetch(`${apiBase}/v1/admin/ops/notifications-ops`, { headers }),
    ]);
    if (stRes.ok) setSuperTwin(await stRes.json());
    if (htRes.ok) {
      const data = await htRes.json();
      setHeldTexts(data.items ?? []);
    }
    if (tsRes.ok) setTextSafety(await tsRes.json());
    if (noRes.ok) setNotifOps(await noRes.json());
  }, [apiBase]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function revealHeldText(id: string) {
    const res = await fetch(`${apiBase}/v1/admin/ops/held-texts/${id}/reveal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-role": "moderator",
      },
      body: JSON.stringify({ reason: revealReason }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      setHeldTexts((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, revealed_text: data.item.raw_text ?? "[purged]" }
            : item
        )
      );
      setStatusMsg(`Audited reveal logged (audit ${data.audit_id}).`);
    }
  }

  async function toggleSayItKillSwitch(enabled: boolean) {
    const res = await fetch(`${apiBase}/v1/admin/ops/text-safety/kill-switch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-role": "owner",
      },
      body: JSON.stringify({
        enabled,
        reason: "Admin safety console toggle",
      }),
    });
    if (res.ok) {
      setStatusMsg(`Gate G4 Say It set to ${enabled ? "ENABLED" : "DISABLED"}.`);
      await loadAll();
    }
  }

  async function saveNotificationTemplate() {
    const res = await fetch(`${apiBase}/v1/admin/ops/notifications-ops`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-role": "editor",
      },
      body: JSON.stringify({
        lane_key: laneKey,
        template_text: templateText,
        max_per_day: 2,
      }),
    });
    if (res.ok) {
      setStatusMsg(`Saved template for lane ${laneKey} (2-push/day cap enforced).`);
      await loadAll();
    }
  }

  return (
    <main className="min-h-screen bg-cream text-ink p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            P11.39 &ndash; P11.42 &amp; P11.44
          </p>
          <h1 className="text-2xl font-extrabold">
            Super Twin, Gate G4 Text Safety &amp; Notifications
          </h1>
        </div>
        <Link
          href="/"
          className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-lavender text-ink text-xs font-bold flex items-center"
        >
          &larr; Dashboard
        </Link>
      </div>

      {statusMsg && (
        <div className="rounded-lg border-2 border-ink bg-mint text-ink px-4 py-3 text-sm font-bold">
          {statusMsg}
        </div>
      )}

      <section className="rounded-xl border-2 border-ink bg-cream p-6 space-y-3">
        <h2 className="text-lg font-extrabold">P11.39 &middot; Super Twin Analytics</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Awards Sampled</p>
            <p className="text-xl font-extrabold">
              {superTwin?.total_awards_sampled ?? 0}
            </p>
          </div>
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Mean Similarity</p>
            <p className="text-xl font-extrabold">
              {superTwin?.mean_similarity ?? 0}
            </p>
          </div>
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">k-Anonymity Floor</p>
            <p className="text-xl font-extrabold">
              k &ge; {superTwin?.k_anonymity_min ?? 20}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border-2 border-ink bg-cream p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">
            P11.40 &ndash; P11.42 &middot; Gate G4 Archetypes &amp; Text Safety
          </h2>
          <button
            type="button"
            onClick={() =>
              toggleSayItKillSwitch(!(textSafety?.gate_g4.say_it_enabled ?? false))
            }
            className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-coral text-cream text-xs font-bold"
          >
            {textSafety?.gate_g4.say_it_enabled
              ? "Engage Say It Kill Switch (Disable)"
              : "Enable Say It (Gate G4)"}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Archetypes</p>
            <p className="text-lg font-extrabold">
              {textSafety?.gate_g4.archetype_count ?? 0}
            </p>
          </div>
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Agreement Target</p>
            <p className="text-lg font-extrabold">
              {textSafety?.gate_g4.target_model_agreement ?? 0.85}
            </p>
          </div>
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Active 7d Cooldowns</p>
            <p className="text-lg font-extrabold">
              {textSafety?.safety.active_7d_cooldowns ?? 0}
            </p>
          </div>
          <div className="rounded-lg border-2 border-ink bg-lavender p-3">
            <p className="text-xs text-muted font-bold">Pending Raw Purges</p>
            <p className="text-lg font-extrabold">
              {textSafety?.safety.pending_raw_purges ?? 0}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase text-muted">
            Mandatory Audit Reason for Held Text Reveal
          </label>
          <input
            type="text"
            value={revealReason}
            onChange={(e) => setRevealReason(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm"
          />
          {heldTexts.length === 0 ? (
            <p className="text-sm text-muted">No held free-text entries queued.</p>
          ) : (
            heldTexts.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-ink bg-lavender p-3 text-sm"
              >
                <div>
                  <p className="font-bold">
                    {item.drop_date} &middot; {item.archetype_key ?? "unclassified"}
                  </p>
                  <p className="text-xs text-muted">
                    {item.revealed_text ?? item.masked_preview}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revealHeldText(item.id)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border-2 border-ink bg-sun text-ink text-xs font-bold"
                >
                  Audited Reveal
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border-2 border-ink bg-cream p-6 space-y-4">
        <h2 className="text-lg font-extrabold">
          P11.44 &middot; Per-Lane Push Copy &amp; 2-Push Daily Cap
        </h2>
        <p className="text-xs text-muted">
          Configured daily cap: {notifOps?.max_per_day ?? 2} (hard ceiling:{" "}
          {notifOps?.hard_ceiling ?? 2} pushes/day, quiet hours 22:00&ndash;07:00 IST)
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={laneKey}
            onChange={(e) => setLaneKey(e.target.value)}
            placeholder="everyday"
            className="min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm"
          />
          <input
            type="text"
            value={templateText}
            onChange={(e) => setTemplateText(e.target.value)}
            className="min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm md:col-span-2"
          />
        </div>
        <button
          type="button"
          onClick={saveNotificationTemplate}
          className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-violet text-cream text-xs font-bold"
        >
          Save Lane Copy Template
        </button>
      </section>
    </main>
  );
}

