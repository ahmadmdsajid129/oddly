"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, ArrowRight } from "lucide-react";
import { Button, Card, ErrorState, LastUpdated, Skeleton, StatusChip } from "@/components/kit";

interface RunbookCheck {
  id: string;
  label: string;
  status: "ok" | "warn" | "danger";
  evidence: string;
  href: string;
}

export default function DailyRunbookPage() {
  const [checks, setChecks] = useState<RunbookCheck[]>([]);
  const [evaluatedAt, setEvaluatedAt] = useState<string>("—");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  const evaluate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/runbook", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({
          message: json?.error?.message || `HTTP ${res.status}`,
          requestId: json?.meta?.request_id,
        });
        return;
      }
      setChecks(json?.data?.checks ?? []);
      setEvaluatedAt(`evaluated ${new Date().toLocaleTimeString()}`);
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : "Failed to run checklist" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void evaluate();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void evaluate();
    }, 60_000);
    return () => clearInterval(id);
  }, [evaluate]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Daily Runbook</h1>
          <p className="text-xs text-tx2">
            Auto-evaluated 07:00 IST readiness checks (re-runs every 60s while visible)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={evaluatedAt} />
          <Button variant="secondary" size="sm" onClick={() => void evaluate()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-evaluate</span>
          </Button>
        </div>
      </header>

      {loading && checks.length === 0 ? (
        <Skeleton className="h-48" />
      ) : error ? (
        <ErrorState message={error.message} requestId={error.requestId} onRetry={() => void evaluate()} />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {checks.map((c) => (
              <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <StatusChip status={c.status} label={c.status.toUpperCase()} />
                  <span className="font-medium text-tx">{c.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-tx2">{c.evidence}</span>
                  <Link href={c.href}>
                    <Button variant="ghost" size="sm">
                      <span>Fix</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
