"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  KpiCard,
  LastUpdated,
  Skeleton,
  StatusChip,
} from "@/components/kit";

interface BonusMonitorData {
  pool_size: number;
  active_badges: number;
  rarity_floor_min_players: number;
  badges: Array<{ slug: string; title: string; unlocked_count: number; meets_floor: boolean }>;
}

export default function BonusPoolPage() {
  const [data, setData] = useState<BonusMonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/bonus-monitoring");
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to load bonus pool");
      const badges = Array.isArray(json.badges)
        ? json.badges.map((b: { slug: string; title?: string; unlocked_count?: number }) => {
            const count = Number(b.unlocked_count ?? 0);
            return {
              slug: b.slug,
              title: b.title ?? b.slug,
              unlocked_count: count,
              meets_floor: count >= 500,
            };
          })
        : [];
      setData({
        pool_size: Number(json.pool_size ?? 0),
        active_badges: Number(json.active_badges ?? badges.length),
        rarity_floor_min_players: 500,
        badges,
      });
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load bonus pool");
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
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Bonus Pool & Badges unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Bonus Pool &amp; Badges</h1>
            <Chip className="font-mono text-[11px]">ref: P11.35</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Bonus question pool monitoring and badge rarity floor enforcement (requires &gt;= 500 active players).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Bonus Pool Questions" value={data?.pool_size ?? 0} />
        <KpiCard label="Badge Definitions" value={data?.active_badges ?? 0} />
        <KpiCard label="Rarity Floor" value=">= 500 players" />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Badge Rarity Floor Status</h2>
          <p className="text-xs text-tx2">Badges with fewer than 500 unlocks are suppressed from public rarity percentages.</p>
        </div>
        {data && data.badges.length > 0 ? (
          <div className="divide-y divide-line">
            {data.badges.map((b) => (
              <div key={b.slug} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-sm font-medium text-tx">{b.title}</p>
                  <p className="font-mono text-xs text-tx3">{b.slug} · {b.unlocked_count} unlocked</p>
                </div>
                <StatusChip
                  status={b.meets_floor ? "ok" : "warn"}
                  label={b.meets_floor ? "Meets >= 500 floor" : "Below 500 floor"}
                />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No badges recorded" reason="Badge definitions will appear once seeded." />
        )}
      </Card>
    </div>
  );
}
