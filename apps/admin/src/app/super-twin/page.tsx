"use client";

import React, { useEffect, useState } from "react";
import { Card, EmptyState, Skeleton, StatusChip } from "@/components/kit";

export default function SuperTwinAndPushPage() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{ count_today?: number; k_floor_met?: boolean } | null>(null);

  useEffect(() => {
    fetch("/v1/admin/ops/super-twin-stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStats(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Super Twin &amp; Push</h1>
          <p className="text-xs text-tx2">
            k ≥ 20 privacy floor · Hard cap: max 2 pushes/day · Quiet hours: 22:00–07:00 IST
          </p>
        </div>
        <StatusChip status="info" label="Cap: 2/day · Quiet 22:00–07:00" />
      </header>

      {loading ? (
        <Skeleton className="h-44" />
      ) : !stats || !stats.k_floor_met ? (
        <Card>
          <EmptyState
            title="Below k ≥ 20 floor"
            reason="Super Twin analytics remain hidden until at least 20 cross-lane twins form."
          />
        </Card>
      ) : (
        <Card className="text-sm font-mono text-tx">
          Cross-lane Super Twins today: {stats.count_today ?? 0}
        </Card>
      )}
    </div>
  );
}
