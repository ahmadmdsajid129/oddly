"use client";

import React, { useEffect, useState } from "react";
import { Card, EmptyState, Skeleton, StatusChip } from "@/components/kit";

export default function TextSafetyQueuePage() {
  const [loading, setLoading] = useState(true);
  const [held, setHeld] = useState<Array<{ id: string; status: string; created_at: string }>>([]);
  const [g4Enabled, setG4Enabled] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/v1/admin/ops/held-texts").then((r) => (r.ok ? r.json() : null)),
      fetch("/v1/admin/ops/text-safety").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([h, t]) => {
        setHeld(h?.items ?? []);
        setG4Enabled(Boolean(t?.gate_g4_enabled));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Text Safety Queue</h1>
          <p className="text-xs text-tx2">Held Say It answers, purge backlog, and Gate G4 prerequisites</p>
        </div>
        <StatusChip status={g4Enabled ? "warn" : "neutral"} label={g4Enabled ? "Gate G4 ON" : "Gate G4 OFF"} />
      </header>

      {loading ? (
        <Skeleton className="h-48" />
      ) : held.length === 0 ? (
        <Card>
          <EmptyState
            title="No held free-text entries"
            reason="Gate G4 free-text moderation queue is currently empty."
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line text-xs">
            {held.map((item) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between">
                <span className="font-mono text-tx">{item.id.slice(0, 8)} (masked)</span>
                <StatusChip status="warn" label={item.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
