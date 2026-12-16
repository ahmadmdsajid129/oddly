"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  ErrorState,
  KpiCard,
  LastUpdated,
  Skeleton,
  StatusChip,
} from "@/components/kit";

interface HealthData {
  db: { status: string; latency_ms: number };
  redis: { status: string; latency_ms: number | null };
  degradation_level: number;
  latest_rollup_at: string | null;
  p95_latency_ms: string;
  error_rate_pct: string;
  jobs: Array<{ name: string; status: string; last_run: string | null }>;
}

export default function HealthPage() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/health");
      const json = await res.json();
      if (!res.ok || !json?.data) throw new Error(json?.error?.message ?? "Failed to load health");
      setData(json.data);
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load health");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="System Health unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-tx">System Health & Jobs</h1>
          <p className="mt-1 text-sm text-tx2">
            Live database &amp; Redis ping latency, rollup freshness, and honest telemetry status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="PostgreSQL"
          value={data?.db.status === "ok" ? `${data.db.latency_ms} ms` : "Error"}
        />
        <KpiCard
          label="Redis"
          value={data?.redis.status === "ok" ? `${data.redis.latency_ms ?? 0} ms` : data?.redis.status ?? "Unknown"}
        />
        <KpiCard label="p95 Latency" value={data?.p95_latency_ms ?? "Not built"} />
        <KpiCard label="Error Rate" value={data?.error_rate_pct ?? "Not built"} />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Background Jobs</h2>
          <p className="text-xs text-tx2">Latest rollup and scheduled worker state.</p>
        </div>
        <div className="divide-y divide-line">
          {(data?.jobs ?? []).map((job) => (
            <div key={job.name} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-mono text-sm text-tx">{job.name}</p>
                <p className="text-xs text-tx3">
                  Last run: {job.last_run ? new Date(job.last_run).toLocaleString() : "Not recorded"}
                </p>
              </div>
              <StatusChip status={job.status === "ok" ? "ok" : "neutral"} label={job.status} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
