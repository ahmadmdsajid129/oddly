"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button, Card, EmptyState, ErrorState, Skeleton, StatusChip, useAdminToast } from "@/components/kit";
import { canTransitionDpdpState, type DpdpState } from "@/lib/dpdp-state";

interface ReportItem {
  id: string;
  reason?: string;
  status: string;
  created_at: string;
}

interface DpdpItem {
  id: string;
  request_type: string;
  state: DpdpState;
  due_at: string;
}

export default function ReportsAndDpdpPage() {
  const { pushToast } = useAdminToast();
  const [tab, setTab] = useState<"reports" | "dpdp">("reports");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [dpdp, setDpdp] = useState<DpdpItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rRes, dRes] = await Promise.all([
        fetch("/v1/admin/ops/reports-sla", { cache: "no-store" }),
        fetch("/v1/admin/ops/dpdp", { cache: "no-store" }),
      ]);
      const rJson = await rRes.json().catch(() => ({}));
      const dJson = await dRes.json().catch(() => ({}));
      if (!rRes.ok && !dRes.ok) {
        setError(rJson?.message || `HTTP ${rRes.status}`);
        return;
      }
      setReports(rJson?.reports ?? rJson?.items ?? []);
      setDpdp(dJson?.requests ?? dJson?.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load safety queues");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (id: string, decision: "dismiss" | "flag_submission") => {
    const res = await fetch(`/v1/admin/ops/reports/${encodeURIComponent(id)}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note: `Reviewed via Control Room (${decision})` }),
    });
    if (res.ok) {
      pushToast(`Report marked ${decision}`, "ok");
      void load();
    } else {
      pushToast(`Action failed (HTTP ${res.status})`, "danger");
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Reports &amp; DPDP</h1>
          <p className="text-xs text-tx2">SLA triage queue and DPDP data rights workflow</p>
        </div>
        <div className="flex gap-2">
          <Button variant={tab === "reports" ? "primary" : "secondary"} size="sm" onClick={() => setTab("reports")}>
            Reports ({reports.length})
          </Button>
          <Button variant={tab === "dpdp" ? "primary" : "secondary"} size="sm" onClick={() => setTab("dpdp")}>
            DPDP ({dpdp.length})
          </Button>
        </div>
      </header>

      {loading ? (
        <Skeleton className="h-56" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : tab === "reports" ? (
        reports.length === 0 ? (
          <EmptyState title="No open reports" reason="All player reports have been triaged." />
        ) : (
          <Card>
            <ul className="divide-y divide-line text-xs">
              {reports.map((rep) => (
                <li key={rep.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-mono text-tx">{rep.id.slice(0, 8)} · {rep.reason || "Report"}</div>
                    <div className="text-tx3">{rep.created_at?.slice(0, 10)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip status={rep.status === "pending" ? "warn" : "ok"} label={rep.status} />
                    <Button variant="secondary" size="sm" onClick={() => void handleReview(rep.id, "dismiss")}>
                      Dismiss
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => void handleReview(rep.id, "flag_submission")}>
                      Flag
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : dpdp.length === 0 ? (
        <EmptyState title="No pending DPDP requests" reason="All export and erasure requests are settled." />
      ) : (
        <Card>
          <ul className="divide-y divide-line text-xs">
            {dpdp.map((reqItem) => (
              <li key={reqItem.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-tx">{reqItem.id.slice(0, 8)} · {reqItem.request_type}</div>
                  <div className="text-tx3">Due {reqItem.due_at?.slice(0, 10)}</div>
                </div>
                <StatusChip
                  status={canTransitionDpdpState(reqItem.state, "completed") ? "warn" : "info"}
                  label={reqItem.state}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
