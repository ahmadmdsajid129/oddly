"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  LastUpdated,
  Skeleton,
  StatusChip,
  useAdminToast,
} from "@/components/kit";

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

export default function LanesTaxonomyPage() {
  const { pushToast } = useAdminToast();
  const [lanes, setLanes] = useState<LaneOpsRow[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [signalsEnabled, setSignalsEnabled] = useState(true);
  const [matchConfigs, setMatchConfigs] = useState<Array<{ key: string; value: unknown }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");

  const [paramTarget, setParamTarget] = useState<{ key: string; before: unknown; after: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lRes, tRes, sRes] = await Promise.all([
        fetch("/v1/admin/ops/lanes-ops"),
        fetch("/v1/admin/ops/taxonomy-templates"),
        fetch("/v1/admin/ops/insights-signals"),
      ]);
      const [lJson, tJson, sJson] = await Promise.all([lRes.json(), tRes.json(), sRes.json()]);
      if (!lRes.ok || !lJson?.ok) throw new Error(lJson?.error?.message ?? "Failed to load lanes");
      setLanes(lJson.lanes || []);
      setMatchConfigs(lJson.matching_configs || []);
      if (tJson?.ok) {
        setTags(tJson.tags || []);
        setTemplates(tJson.templates || []);
      }
      if (sJson?.ok) {
        setSignalsEnabled(Boolean(sJson.signals_enabled));
      }
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load lanes & taxonomy");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retireTag = async (id: string) => {
    try {
      const res = await fetch(`/v1/admin/ops/tags/${encodeURIComponent(id)}/retire`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Retired from taxonomy manager" }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Retire failed");
      pushToast(`Tag retired: ${id}`, "ok");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Retire failed", "danger");
    }
  };

  const saveParam = async () => {
    if (!paramTarget) return;
    const num = Number(paramTarget.after);
    if (!Number.isFinite(num) || num < 0 || num > 10000) {
      pushToast("Parameter must be a finite number between 0 and 10000.", "danger");
      return;
    }
    try {
      const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(paramTarget.key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: num, reason: "Updated matching parameter via /lanes" }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Save failed");
      pushToast(`Parameter updated: ${paramTarget.key}`, "ok");
      setParamTarget(null);
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Save failed", "danger");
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
    return <ErrorState title="Lanes & Taxonomy unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Lanes &amp; Taxonomy</h1>
            <Chip className="font-mono text-[11px]">ref: P11.25-28</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Lane isolation status, Gate LA readiness, taxonomy tags, and bounded matching parameters.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Lane Isolation &amp; Readiness</h2>
          <p className="text-xs text-tx2">Signals pipeline: {signalsEnabled ? "Enabled" : "Disabled"}</p>
        </div>
        {lanes.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-tx3">
                <tr>
                  <th className="py-2 pr-4">Lane</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Queued Drops</th>
                  <th className="py-2 pr-4">Gate LA</th>
                  <th className="py-2 pr-4">Matches Today</th>
                  <th className="py-2">Mutual Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lanes.map((lane) => (
                  <tr key={lane.id}>
                    <td className="py-2.5 pr-4 font-mono text-tx">{lane.slug}</td>
                    <td className="py-2.5 pr-4">
                      <StatusChip status={lane.status === "open" ? "ok" : "neutral"} label={lane.status} />
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{lane.queued_drops}</td>
                    <td className="py-2.5 pr-4">
                      <StatusChip status={lane.gate_la_ready ? "ok" : "warn"} label={lane.gate_la_ready ? "Ready" : "Blocked"} />
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{lane.matches_today}</td>
                    <td className="py-2.5 tabular-nums">{lane.mutual_rate_today}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No lanes found" reason="Seed lanes to view readiness." />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Matching Parameters (Bounded 0–10000)</h2>
            <p className="text-xs text-tx2">Changes show a before/after preview before saving.</p>
          </div>
          {matchConfigs.length > 0 ? (
            <div className="divide-y divide-line">
              {matchConfigs.map((cfg) => (
                <div key={cfg.key} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-mono text-xs text-tx">{cfg.key}</p>
                    <p className="font-mono text-xs text-tx2">{JSON.stringify(cfg.value)}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setParamTarget({ key: cfg.key, before: cfg.value, after: String(cfg.value ?? "") })}
                  >
                    Edit
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No matching parameters" reason="Matching config keys will appear here." />
          )}
        </Card>

        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Taxonomy Tags &amp; Templates</h2>
            <p className="text-xs text-tx2">{templates.length} templates · {tags.length} tags</p>
          </div>
          {tags.length > 0 ? (
            <div className="max-h-72 divide-y divide-line overflow-y-auto">
              {tags.map((tag) => (
                <div key={tag.id} className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-tx">{tag.key}</span>
                    <StatusChip status={tag.status === "active" ? "ok" : "neutral"} label={tag.status} />
                  </div>
                  {tag.status === "active" ? (
                    <Button variant="secondary" size="sm" onClick={() => retireTag(tag.id)}>Retire</Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No taxonomy tags" reason="Tags appear as questions are tagged." />
          )}
        </Card>
      </div>

      <Dialog
        open={Boolean(paramTarget)}
        onClose={() => setParamTarget(null)}
        title={paramTarget ? `Edit Parameter: ${paramTarget.key}` : "Edit Parameter"}
      >
        {paramTarget ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              <div className="rounded-control border border-line bg-bg p-2.5">
                <div className="text-[11px] uppercase text-tx3">Before</div>
                <div className="text-danger-tx">{JSON.stringify(paramTarget.before)}</div>
              </div>
              <div className="rounded-control border border-line bg-bg p-2.5">
                <div className="text-[11px] uppercase text-tx3">After</div>
                <div className="text-mint">{paramTarget.after}</div>
              </div>
            </div>
            <label className="block text-xs font-medium text-tx2">
              New Numeric Value (0–10000)
              <input
                value={paramTarget.after}
                onChange={(e) => setParamTarget({ ...paramTarget, after: e.target.value })}
                className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setParamTarget(null)}>Cancel</Button>
              <Button variant="primary" size="sm" onClick={saveParam}>Save Parameter</Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
