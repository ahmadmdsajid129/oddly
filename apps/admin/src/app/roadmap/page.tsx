"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Dialog,
  ErrorState,
  KpiCard,
  LastUpdated,
  Skeleton,
  StatusChip,
  useAdminToast,
} from "@/components/kit";
import { requestStepUpToken } from "@/lib/step-up-client";

interface P2SurfacesData {
  flags: Record<string, boolean>;
  meme_lab_queued: number;
  insights_suggestions: number;
  badge_definitions: number;
  featured_weeks: number;
  premium_plans: number;
  paywall_events: number;
  matching_isolation_ok: boolean;
}

const FLAG_LABELS: Array<{ key: string; title: string; gate: string }> = [
  { key: "feature.meme_lab", title: "Meme Lab", gate: "Gate P2" },
  { key: "feature.insights_engine", title: "Insights Engine", gate: "Gate P2" },
  { key: "feature.premium", title: "Premium Groundwork", gate: "Gate P3" },
];

export default function RoadmapFlagsPage() {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<P2SurfacesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");
  const [pendingToggle, setPendingToggle] = useState<{ key: string; nextVal: boolean } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/p2-surfaces");
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to load roadmap flags");
      setData({
        flags: json.flags ?? {},
        meme_lab_queued: Number(json.meme_lab?.queued ?? 0),
        insights_suggestions: Number(json.insights?.suggestions ?? 0),
        badge_definitions: Number(json.recognition?.badge_definitions ?? 0),
        featured_weeks: Number(json.recognition?.featured_weeks ?? 0),
        premium_plans: Number(json.premium?.plans ?? 0),
        paywall_events: Number(json.premium?.paywall_events ?? 0),
        matching_isolation_ok: json.premium?.matching_isolation_guardrail !== false,
      });
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load roadmap flags");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const applyToggle = async () => {
    if (!pendingToggle || reason.trim().length < 10) return;
    setBusy(true);
    try {
      const token = await requestStepUpToken("config.update", reason.trim());
      const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(pendingToggle.key)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-step-up": token,
        },
        body: JSON.stringify({ value: pendingToggle.nextVal, reason: reason.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Flag update failed");
      pushToast(`Roadmap flag updated: ${pendingToggle.key} = ${String(pendingToggle.nextVal)}`, "ok");
      setPendingToggle(null);
      setReason("");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Update failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Roadmap Flags unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Roadmap Flags</h1>
            <Chip className="font-mono text-[11px]">ref: P11.29-32</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Deferred P2/P3 surfaces, matching isolation guardrail verification, and step-up flag controls.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <KpiCard label="Meme Lab Queue" value={data?.meme_lab_queued ?? 0} />
        <KpiCard label="Insights Suggestions" value={data?.insights_suggestions ?? 0} />
        <KpiCard label="Premium Plans" value={data?.premium_plans ?? 0} />
        <KpiCard label="Matching Isolation" value={data?.matching_isolation_ok ? "PASS" : "CHECK"} />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Gated Feature Flags</h2>
          <p className="text-xs text-tx2">Boolean flags are strictly typed and require &gt;= 10 char step-up reason.</p>
        </div>
        <div className="divide-y divide-line">
          {FLAG_LABELS.map((item) => {
            const enabled = Boolean(data?.flags?.[item.key]);
            return (
              <div key={item.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-tx">{item.title}</span>
                    <Chip>{item.gate}</Chip>
                  </div>
                  <p className="font-mono text-xs text-tx3">{item.key}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusChip status={enabled ? "ok" : "neutral"} label={enabled ? "ON" : "OFF"} />
                  <Button
                    variant={enabled ? "secondary" : "primary"}
                    size="sm"
                    onClick={() => setPendingToggle({ key: item.key, nextVal: !enabled })}
                  >
                    {enabled ? "Turn OFF" : "Turn ON"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Dialog
        open={Boolean(pendingToggle)}
        onClose={() => setPendingToggle(null)}
        title={pendingToggle ? `Toggle ${pendingToggle.key}` : "Toggle Flag"}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="rounded-control border border-line bg-bg p-2.5">
              <div className="text-[11px] uppercase text-tx3">Before</div>
              <div className="text-danger-tx">{pendingToggle ? String(!pendingToggle.nextVal) : ""}</div>
            </div>
            <div className="rounded-control border border-line bg-bg p-2.5">
              <div className="text-[11px] uppercase text-tx3">After</div>
              <div className="text-mint">{pendingToggle ? String(pendingToggle.nextVal) : ""}</div>
            </div>
          </div>
          <label className="block text-xs font-medium text-tx2">
            Step-Up Audit Reason (min 10 characters)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-control border border-line bg-s2 p-2.5 text-sm text-tx"
              placeholder="Stage gate approval reference..."
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setPendingToggle(null)}>Cancel</Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy || reason.trim().length < 10}
              onClick={applyToggle}
            >
              {busy ? "Updating..." : "Confirm Step-Up Toggle"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
