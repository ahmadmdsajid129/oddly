"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, List, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  LaneGlyph,
  Skeleton,
  StatusChip,
} from "@/components/kit";

interface DropItem {
  id: string;
  drop_date: string;
  lane: string;
  status: string;
  questions_count: number;
  questions: Array<{ id: string; order_index: number; prompt: string; type: string; status: string }>;
}

export default function DropsCalendarPage() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [drops, setDrops] = useState<DropItem[]>([]);
  const [selectedDrop, setSelectedDrop] = useState<DropItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/drops", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({
          message: json?.error?.message || json?.message || `HTTP ${res.status}`,
          requestId: json?.meta?.request_id,
        });
        return;
      }
      setDrops(json?.data?.drops ?? []);
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : "Failed to load drops" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runwayDays = new Set(drops.map((d) => d.drop_date)).size;
  const runwayStatus = runwayDays < 7 ? "danger" : runwayDays < 14 ? "warn" : "ok";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">
            Drop Calendar &amp; Runway
          </h1>
          <p className="text-xs text-tx2">
            Visible month schedule only · Click any day to inspect or validate its 5 questions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <StatusChip status={runwayStatus} label={`Runway: ${runwayDays}d`} />
          <Button
            variant={view === "grid" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("grid")}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Grid</span>
          </Button>
          <Button
            variant={view === "list" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("list")}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </header>

      {loading ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <ErrorState message={error.message} requestId={error.requestId} onRetry={() => void load()} />
      ) : drops.length === 0 ? (
        <EmptyState
          title="No Drops scheduled in this month window"
          reason="Use the Bulk Importer to schedule upcoming 5-question Drops."
        />
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {drops.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedDrop(d)}
              className="text-left rounded-card bg-s1 border border-line hover:border-line-strong p-3 space-y-2 transition-colors"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-xs font-bold text-tx">{d.drop_date}</span>
                <StatusChip
                  status={d.questions_count === 5 ? "ok" : "warn"}
                  label={`${d.questions_count}/5`}
                />
              </div>
              <LaneGlyph slug={d.lane} />
              <div className="text-[11px] font-mono text-tx3 uppercase">{d.status}</div>
            </button>
          ))}
        </div>
      ) : (
        <Card>
          <ul className="divide-y divide-line text-xs">
            {drops.map((d) => (
              <li
                key={d.id}
                onClick={() => setSelectedDrop(d)}
                className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-s2/50 px-2 rounded"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-tx">{d.drop_date}</span>
                  <LaneGlyph slug={d.lane} />
                </div>
                <div className="flex items-center gap-2">
                  <StatusChip
                    status={d.questions_count === 5 ? "ok" : "warn"}
                    label={`${d.questions_count}/5 questions`}
                  />
                  <span className="font-mono text-tx3">{d.status}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Drawer
        open={Boolean(selectedDrop)}
        onClose={() => setSelectedDrop(null)}
        title={selectedDrop ? `${selectedDrop.drop_date} · ${selectedDrop.lane}` : "Drop"}
        subtitle={selectedDrop ? `Status: ${selectedDrop.status}` : undefined}
      >
        {selectedDrop && (
          <div className="space-y-3">
            {selectedDrop.questions.map((q) => (
              <div key={q.id} className="p-3 rounded-control bg-s2 border border-line space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-tx3">
                  <span>Q{q.order_index} · {q.type}</span>
                  <span>{q.status}</span>
                </div>
                <p className="text-xs text-tx">{q.prompt}</p>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  );
}
