"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Drawer,
  EmptyState,
  ErrorState,
  LastUpdated,
  Skeleton,
  StatusChip,
} from "@/components/kit";

interface AuditEntry {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  actor: string;
  before_data: unknown;
  after_data: unknown;
  created_at: string;
  prev_hash: string;
  chain_hash: string;
}

export default function AuditLogPage() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [chainOk, setChainOk] = useState<boolean>(true);
  const [chainCount, setChainCount] = useState<number>(0);
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");
  const [selected, setSelected] = useState<AuditEntry | null>(null);

  const load = useCallback(
    async (cursor?: string | null) => {
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const params = new URLSearchParams({ limit: "30" });
        if (cursor) params.set("cursor", cursor);
        if (query.trim()) params.set("q", query.trim());
        if (actionFilter.trim()) params.set("action", actionFilter.trim());

        const res = await fetch(`/v1/admin/audit?${params.toString()}`);
        const json = await res.json();
        if (!res.ok || !json?.data) {
          throw new Error(json?.error?.message ?? "Failed to load audit log");
        }
        const newItems = Array.isArray(json.data.items) ? (json.data.items as AuditEntry[]) : [];
        setItems((prev) => (cursor ? [...prev, ...newItems] : newItems));
        setNextCursor(json.page?.next_cursor ?? null);
        setHasMore(Boolean(json.page?.has_more));
        setChainOk(Boolean(json.data.chain_verification?.ok ?? true));
        setChainCount(Number(json.data.chain_verification?.checked ?? newItems.length));
        setUpdatedAt(new Date().toLocaleTimeString());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load audit log");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [query, actionFilter]
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  const exportCsv = () => {
    const header = ["id", "created_at", "actor", "action", "target_type", "target_id", "chain_hash"];
    const lines = items.map((r) =>
      [r.id, r.created_at, r.actor, r.action, r.target_type ?? "", r.target_id ?? "", r.chain_hash]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oddly-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
    return <ErrorState title="Audit Log unavailable" message={error} onRetry={() => load(null)} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Audit Log</h1>
            <Chip className="font-mono text-[11px]">ref: P11.07</Chip>
            <StatusChip
              status={chainOk ? "ok" : "danger"}
              label={chainOk ? `SHA-256 Chain Verified (${chainCount})` : "Chain Mismatch"}
            />
          </div>
          <p className="mt-1 text-sm text-tx2">
            Immutable, keyset-paginated operator audit trail with SHA-256 hash chaining.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={items.length === 0}>
            Export CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={() => load(null)}>
            Refresh
          </Button>
        </div>
      </header>

      <Card className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, or target ID..."
            className="min-w-[220px] flex-1 rounded-control border border-line bg-s2 px-3 py-2 text-sm text-tx"
          />
          <input
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter action (e.g. config_update)..."
            className="min-w-[200px] rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
          />
        </div>

        {items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-tx3">
                <tr>
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Target</th>
                  <th className="py-2 pr-4">Chain Hash</th>
                  <th className="py-2">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-s2/60">
                    <td className="py-2.5 pr-4 font-mono text-xs text-tx2 tabular-nums">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-tx">{row.actor}</td>
                    <td className="py-2.5 pr-4">
                      <Chip className="font-mono text-[11px]">{row.action}</Chip>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-tx2">
                      {row.target_type ?? "—"}:{row.target_id ? row.target_id.slice(0, 14) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-mint">
                      {row.chain_hash.slice(0, 12)}…
                    </td>
                    <td className="py-2.5">
                      <Button variant="secondary" size="sm" onClick={() => setSelected(row)}>
                        Diff
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No audit entries found" reason="Operator mutations will appear here automatically." />
        )}

        {hasMore && nextCursor ? (
          <div className="flex justify-center pt-2">
            <Button variant="secondary" size="sm" disabled={loadingMore} onClick={() => load(nextCursor)}>
              {loadingMore ? "Loading..." : "Load More"}
            </Button>
          </div>
        ) : null}
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Audit Entry: ${selected.action}` : "Audit Entry"}
        subtitle={selected ? `${selected.actor} · ${new Date(selected.created_at).toLocaleString()}` : undefined}
      >
        {selected ? (
          <div className="space-y-4 font-mono text-xs">
            <div className="rounded-control border border-line bg-bg p-3 space-y-1">
              <div className="text-[11px] uppercase text-tx3">Hash Chain</div>
              <div className="text-tx2 break-all">prev: {selected.prev_hash}</div>
              <div className="text-mint break-all">curr: {selected.chain_hash}</div>
            </div>
            <div className="rounded-control border border-line bg-bg p-3 space-y-1">
              <div className="text-[11px] uppercase text-tx3">Before</div>
              <pre className="whitespace-pre-wrap text-danger-tx">
                {JSON.stringify(selected.before_data ?? null, null, 2)}
              </pre>
            </div>
            <div className="rounded-control border border-line bg-bg p-3 space-y-1">
              <div className="text-[11px] uppercase text-tx3">After</div>
              <pre className="whitespace-pre-wrap text-mint">
                {JSON.stringify(selected.after_data ?? null, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
