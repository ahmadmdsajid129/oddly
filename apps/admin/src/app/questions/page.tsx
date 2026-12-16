"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Search, ChevronRight } from "lucide-react";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  LaneGlyph,
  Skeleton,
  StatusChip,
  VirtualTable,
  useAdminToast,
} from "@/components/kit";

interface QuestionListRow {
  id: string;
  lane: string;
  format: string;
  prompt: string;
  options_count: number;
  tags: string[];
  status: string;
  updated_at: string;
}

export default function QuestionLibraryPage() {
  const { pushToast } = useAdminToast();
  const [rows, setRows] = useState<QuestionListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [laneFilter, setLaneFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [selected, setSelected] = useState<QuestionListRow | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadQuestions = useCallback(
    async (cursor?: string | null, append = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (!append) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (laneFilter) params.set("lane", laneFilter);
        if (statusFilter) params.set("status", statusFilter);
        if (searchInput.trim().length >= 2) params.set("search", searchInput.trim());
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/v1/admin/questions?${params.toString()}`, {
          signal: ctrl.signal,
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError({
            message: json?.error?.message || `HTTP ${res.status}`,
            requestId: json?.meta?.request_id,
          });
          return;
        }
        const incoming: QuestionListRow[] = json?.data ?? [];
        setRows((prev) => (append ? [...prev, ...incoming] : incoming));
        setNextCursor(json?.page?.next_cursor ?? null);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError({ message: err instanceof Error ? err.message : "Failed to load questions" });
      } finally {
        setLoading(false);
      }
    },
    [laneFilter, statusFilter, searchInput]
  );

  useEffect(() => {
    const t = setTimeout(() => void loadQuestions(null, false), 250);
    return () => clearTimeout(t);
  }, [loadQuestions]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">
            Question Library &amp; Editor
          </h1>
          <p className="text-xs text-tx2">
            Keyset-paged (50/page) · Click any row to open the editor drawer
          </p>
        </div>
      </header>

      <Card className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <div className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-1.5 rounded-control bg-bg border border-line">
          <Search className="w-3.5 h-3.5 text-tx3" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search prompt (min 2 chars)..."
            className="flex-1 bg-transparent text-xs text-tx placeholder:text-tx3 outline-none"
          />
        </div>
        <select
          aria-label="Filter by lane"
          value={laneFilter}
          onChange={(e) => setLaneFilter(e.target.value)}
          className="min-h-[34px] px-2.5 rounded-control bg-bg border border-line text-xs text-tx"
        >
          <option value="">All lanes</option>
          <option value="everyday">Everyday</option>
          <option value="memes">Memes</option>
          <option value="situations">Situations</option>
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[34px] px-2.5 rounded-control bg-bg border border-line text-xs text-tx"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="approved">Approved</option>
          <option value="scheduled">Scheduled</option>
          <option value="retired">Retired</option>
        </select>
      </Card>

      {loading ? (
        <Skeleton className="h-72" />
      ) : error ? (
        <ErrorState
          message={error.message}
          requestId={error.requestId}
          onRetry={() => void loadQuestions(null, false)}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No matching questions"
          reason="Adjust filters or import a new Drop batch."
        />
      ) : (
        <div className="space-y-3">
          <VirtualTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => setSelected(r)}
            columns={[
              {
                key: "id",
                header: "ID",
                render: (r) => <span className="font-mono text-tx3">{r.id.slice(0, 8)}</span>,
              },
              {
                key: "lane",
                header: "Lane",
                render: (r) => <LaneGlyph slug={r.lane} />,
              },
              {
                key: "format",
                header: "Format",
                render: (r) => <span className="font-mono text-tx2">{r.format}</span>,
              },
              {
                key: "prompt",
                header: "Prompt",
                render: (r) => (
                  <span className="text-tx truncate max-w-[320px] inline-block align-bottom">
                    {r.prompt}
                  </span>
                ),
              },
              {
                key: "options",
                header: "Opts",
                align: "right",
                render: (r) => <span className="font-mono text-tx2">{r.options_count}</span>,
              },
              {
                key: "status",
                header: "Status",
                render: (r) => (
                  <StatusChip
                    status={r.status === "approved" || r.status === "scheduled" ? "ok" : "neutral"}
                    label={r.status}
                  />
                ),
              },
            ]}
          />
          {nextCursor && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void loadQuestions(nextCursor, true)}
              >
                <span>Load next 50</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Question ${selected.id.slice(0, 8)}` : "Question"}
        subtitle={selected ? `${selected.lane} · ${selected.format}` : undefined}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-control bg-s2 border border-line space-y-1">
              <div className="text-tx3 uppercase font-mono text-[10px]">Prompt</div>
              <p className="text-sm text-tx">{selected.prompt}</p>
            </div>
            <div className="flex items-center justify-between p-3 rounded-control bg-s2 border border-line">
              <span className="text-tx2">Status</span>
              <StatusChip status="info" label={selected.status} />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  pushToast("Question inspection saved", "ok");
                  setSelected(null);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
