"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Eye, ChevronRight } from "lucide-react";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Skeleton,
  StatusChip,
  VirtualTable,
  useAdminToast,
} from "@/components/kit";

interface MaskedUserRow {
  id: string;
  id_masked: string;
  region: string;
  age_band: string;
  submissions_count: number;
  reports_count: number;
  created_at: string;
}

export default function UsersAdminPage() {
  const { pushToast } = useAdminToast();
  const [rows, setRows] = useState<MaskedUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [prefix, setPrefix] = useState("");
  const [region, setRegion] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<MaskedUserRow | null>(null);

  const [revealReason, setRevealReason] = useState("");
  const [revealed, setRevealed] = useState<{ region: string; age_band: string; alias: string } | null>(null);
  const [revealSecondsLeft, setRevealSecondsLeft] = useState(0);

  const loadUsers = useCallback(
    async (cursor?: string | null, append = false) => {
      if (!append) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (prefix.trim()) params.set("prefix", prefix.trim());
        if (region.trim()) params.set("region", region.trim());
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/v1/admin/users?${params.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError({
            message: json?.error?.message || `HTTP ${res.status}`,
            requestId: json?.meta?.request_id,
          });
          return;
        }
        const incoming: MaskedUserRow[] = json?.data ?? [];
        setRows((prev) => (append ? [...prev, ...incoming] : incoming));
        setNextCursor(json?.page?.next_cursor ?? null);
      } catch (err) {
        setError({ message: err instanceof Error ? err.message : "Failed to load users" });
      } finally {
        setLoading(false);
      }
    },
    [prefix, region]
  );

  useEffect(() => {
    const t = setTimeout(() => void loadUsers(null, false), 250);
    return () => clearTimeout(t);
  }, [loadUsers]);

  useEffect(() => {
    if (revealSecondsLeft <= 0) {
      setRevealed(null);
      return;
    }
    const t = setTimeout(() => setRevealSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [revealSecondsLeft]);

  const handleReveal = async () => {
    if (!selected) return;
    if (revealReason.trim().length < 10) {
      pushToast("Enter a reason (min 10 chars) to reveal personal fields.", "danger");
      return;
    }
    const res = await fetch(`/v1/admin/users/${encodeURIComponent(selected.id)}/reveal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: revealReason.trim(), fields: ["region", "age_band", "alias"] }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(json?.error?.message || `HTTP ${res.status}`, "danger");
      return;
    }
    setRevealed(json?.data?.revealed ?? null);
    setRevealSecondsLeft(60);
    pushToast("Revealed for 60s (field names audited)", "ok");
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold text-tx">Users</h1>
        <p className="text-xs text-tx2">
          Masked by default · Prefix/region search only (no unbounded ILIKE) · Raw answers never shown
        </p>
      </header>

      <Card className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <div className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-1.5 rounded-control bg-bg border border-line">
          <Search className="w-3.5 h-3.5 text-tx3" />
          <input
            type="text"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="Exact ID or UUID prefix..."
            className="flex-1 bg-transparent text-xs font-mono text-tx placeholder:text-tx3 outline-none"
          />
        </div>
        <input
          type="text"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          placeholder="Region (e.g. IN-MH)"
          className="min-h-[34px] px-3 rounded-control bg-bg border border-line text-xs text-tx placeholder:text-tx3"
        />
      </Card>

      {loading ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <ErrorState message={error.message} requestId={error.requestId} onRetry={() => void loadUsers(null, false)} />
      ) : rows.length === 0 ? (
        <EmptyState title="No players matched" reason="Try a different ID prefix or region filter." />
      ) : (
        <div className="space-y-3">
          <VirtualTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => {
              setSelected(r);
              setRevealed(null);
              setRevealReason("");
              setRevealSecondsLeft(0);
            }}
            columns={[
              {
                key: "id",
                header: "Masked ID",
                render: (r) => <span className="font-mono text-tx">{r.id_masked}</span>,
              },
              {
                key: "region",
                header: "Region",
                render: (r) => <span className="text-tx2">{r.region}</span>,
              },
              {
                key: "subs",
                header: "Submissions",
                align: "right",
                render: (r) => <span className="font-mono text-tx">{r.submissions_count}</span>,
              },
              {
                key: "reports",
                header: "Reports",
                align: "right",
                render: (r) => (
                  <StatusChip status={r.reports_count > 0 ? "warn" : "neutral"} label={String(r.reports_count)} />
                ),
              },
              {
                key: "created",
                header: "Joined",
                render: (r) => <span className="font-mono text-tx3">{r.created_at.slice(0, 10)}</span>,
              },
            ]}
          />
          {nextCursor && (
            <div className="flex justify-center">
              <Button variant="secondary" size="sm" onClick={() => void loadUsers(nextCursor, true)}>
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
        title={selected ? `Player ${selected.id_masked}` : "Player"}
        subtitle="Masked activity summary (raw answers never displayed)"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-control bg-s2 border border-line">
                <div className="text-tx3">Submissions</div>
                <div className="font-mono text-lg font-bold text-tx">{selected.submissions_count}</div>
              </div>
              <div className="p-3 rounded-control bg-s2 border border-line">
                <div className="text-tx3">Reports filed</div>
                <div className="font-mono text-lg font-bold text-tx">{selected.reports_count}</div>
              </div>
            </div>

            <div className="p-4 rounded-control bg-s2 border border-line space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-tx">Reveal Personal Fields (admin+)</span>
                {revealSecondsLeft > 0 && (
                  <StatusChip status="warn" label={`Expires in ${revealSecondsLeft}s`} />
                )}
              </div>
              {revealed ? (
                <div className="space-y-1 font-mono text-mint">
                  <div>Alias: {revealed.alias}</div>
                  <div>Region: {revealed.region}</div>
                  <div>Age band: {revealed.age_band}</div>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={revealReason}
                    onChange={(e) => setRevealReason(e.target.value)}
                    placeholder="Mandatory audit reason (min 10 chars)..."
                    className="w-full min-h-[36px] px-3 rounded-control bg-bg border border-line text-tx"
                  />
                  <Button variant="secondary" size="sm" onClick={() => void handleReveal()}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Reveal for 60s</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
