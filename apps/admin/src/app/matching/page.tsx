"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  KpiCard,
  LastUpdated,
  Skeleton,
  StatusChip,
  useAdminToast,
} from "@/components/kit";

interface MatchingHealthRow {
  lane_slug: string;
  submissions_today: number;
  matches_formed: number;
  mutual_rate_pct: number;
  unmatched_count: number;
}

interface MatchingSnapshot {
  twin_day: string;
  degradation_level: number;
  lanes: MatchingHealthRow[];
  recent_orbits: Array<{ id: string; lane_slug: string; status: string; created_at: string }>;
}

export default function MatchingOpsPage() {
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<MatchingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");
  const [severTarget, setSeverTarget] = useState<string | null>(null);
  const [severReason, setSeverReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/matching");
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message ?? "Failed to load matching ops");
      }
      setData({
        twin_day: json.twin_day ?? "today",
        degradation_level: Number(json.degradation_level ?? 0),
        lanes: Array.isArray(json.lanes) ? json.lanes : [],
        recent_orbits: Array.isArray(json.recent_orbits) ? json.recent_orbits : [],
      });
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load matching ops");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSever = async () => {
    if (!severTarget || severReason.trim().length < 10) return;
    setBusy(true);
    try {
      const res = await fetch(`/v1/admin/ops/orbits/${encodeURIComponent(severTarget)}/sever`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: severReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to sever orbit");
      pushToast(`Orbit severed: ${severTarget}`, "ok");
      setSeverTarget(null);
      setSeverReason("");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Sever failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Matching Ops unavailable" message={error} onRetry={load} />;
  }

  const totalSubmissions = (data?.lanes ?? []).reduce((acc, l) => acc + l.submissions_today, 0);
  const totalMatches = (data?.lanes ?? []).reduce((acc, l) => acc + l.matches_formed, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Matching Ops</h1>
            <Chip className="font-mono text-[11px]">ref: P11.16-18</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Daily matching telemetry, lane isolation health, and emergency orbit severing.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Twin Day" value={data?.twin_day ?? "—"} />
        <KpiCard label="Submissions Today" value={totalSubmissions} />
        <KpiCard label="Matches Formed" value={totalMatches} />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Lane Matching Breakdown</h2>
          <p className="text-xs text-tx2">One matching formula per lane; lanes never cross-match.</p>
        </div>
        {data && data.lanes.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-tx3">
                <tr>
                  <th className="py-2 pr-4">Lane</th>
                  <th className="py-2 pr-4">Submissions</th>
                  <th className="py-2 pr-4">Matches</th>
                  <th className="py-2 pr-4">Mutual Rate</th>
                  <th className="py-2">Unmatched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.lanes.map((row) => (
                  <tr key={row.lane_slug}>
                    <td className="py-2.5 pr-4 font-mono text-tx">{row.lane_slug}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.submissions_today}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.matches_formed}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.mutual_rate_pct}%</td>
                    <td className="py-2.5 tabular-nums">{row.unmatched_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No matching runs recorded yet" reason="Matches appear after the 07:00 IST Drop window." />
        )}
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Recent Active Orbits</h2>
          <p className="text-xs text-tx2">Emergency severing requires a &gt;= 10 character audit reason.</p>
        </div>
        {data && data.recent_orbits.length > 0 ? (
          <div className="divide-y divide-line">
            {data.recent_orbits.map((orbit) => (
              <div key={orbit.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-tx">{orbit.id.slice(0, 12)}</span>
                  <Chip>{orbit.lane_slug}</Chip>
                  <StatusChip status={orbit.status === "active" ? "ok" : "neutral"} label={orbit.status} />
                </div>
                <Button variant="danger" size="sm" onClick={() => setSeverTarget(orbit.id)}>
                  Sever Orbit
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No recent orbits" reason="Orbits appear when mutual twins accept Keep." />
        )}
      </Card>

      <Dialog open={Boolean(severTarget)} onClose={() => setSeverTarget(null)} title="Sever Orbit">
        <p className="text-xs text-tx2">
          This immediately ends the Keep orbit for both players and records an audit entry.
        </p>
        <label className="block text-xs font-medium text-tx2">
          Audit Reason (min 10 characters)
          <textarea
            value={severReason}
            onChange={(e) => setSeverReason(e.target.value)}
            rows={3}
            className="mt-1.5 w-full rounded-control border border-line bg-s2 p-2.5 text-sm text-tx"
            placeholder="Safety escalation or operator-verified block..."
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={() => setSeverTarget(null)}>Cancel</Button>
          <Button
            variant="danger"
            size="sm"
            disabled={busy || severReason.trim().length < 10}
            onClick={handleSever}
          >
            {busy ? "Severing..." : "Confirm Sever"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
