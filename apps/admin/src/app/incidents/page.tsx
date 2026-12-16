"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Dialog,
  ErrorState,
  KpiCard,
  LastUpdated,
  Skeleton,
  StatusChip,
  useAdminToast,
} from "@/components/kit";
import { requestStepUpToken } from "@/lib/step-up-client";

interface ResilienceState {
  degradation_level: number;
  manual_override: number | null;
  incident_active: boolean;
  recent_events: Array<{ id: string; action: string; actor: string; created_at: string }>;
}

const CONFIRM_PHRASE = "CONFIRM INCIDENT";

export default function IncidentsPage() {
  const { pushToast } = useAdminToast();
  const [state, setState] = useState<ResilienceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");
  const [pendingAction, setPendingAction] = useState<
    | { type: "incident"; active: boolean }
    | { type: "degradation"; level: number | null }
    | null
  >(null);
  const [phrase, setPhrase] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/resilience");
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to load resilience status");
      setState({
        degradation_level: Number(json.degradation_level ?? 0),
        manual_override: json.manual_override ?? null,
        incident_active: Boolean(json.incident_active),
        recent_events: Array.isArray(json.recent_events) ? json.recent_events : [],
      });
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load resilience status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const executeAction = async () => {
    if (!pendingAction || phrase.trim() !== CONFIRM_PHRASE || reason.trim().length < 10) return;
    setBusy(true);
    try {
      const actionKey = pendingAction.type === "incident" ? "incident.toggle" : "degradation.override";
      const token = await requestStepUpToken(actionKey, reason.trim());
      const url = pendingAction.type === "incident" ? "/v1/admin/ops/incident-mode" : "/v1/admin/ops/degradation";
      const body =
        pendingAction.type === "incident"
          ? { active: pendingAction.active, reason: reason.trim() }
          : { level: pendingAction.level, reason: reason.trim() };

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-step-up": token,
        },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Action failed");
      pushToast("Resilience state updated", "ok");
      setPendingAction(null);
      setPhrase("");
      setReason("");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Update failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Incidents & Degradation unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Incidents & Degradation</h1>
            <Chip className="font-mono text-[11px]">ref: P11.20</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Manual degradation ladder override (L0–L4) and Incident Mode kill-switch with step-up confirmation.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Effective Level" value={`L${state?.degradation_level ?? 0}`} />
        <KpiCard label="Manual Override" value={state?.manual_override === null ? "Auto" : `L${state?.manual_override}`} />
        <KpiCard label="Incident Mode" value={state?.incident_active ? "ACTIVE (L3)" : "Normal"} />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Incident Mode Control</h2>
          <p className="text-xs text-tx2">Activating Incident Mode forces L3 load shedding across player surfaces.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <StatusChip
            status={state?.incident_active ? "danger" : "ok"}
            label={state?.incident_active ? "Incident Mode Active" : "Normal Operations"}
          />
          <Button
            variant={state?.incident_active ? "secondary" : "danger"}
            onClick={() => setPendingAction({ type: "incident", active: !state?.incident_active })}
          >
            {state?.incident_active ? "Resolve Incident Mode" : "Activate Incident Mode"}
          </Button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Degradation Ladder Override</h2>
          <p className="text-xs text-tx2">Select a manual level or return to automatic detection.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[null, 0, 1, 2, 3, 4].map((lvl) => (
            <Button
              key={String(lvl)}
              variant={state?.manual_override === lvl ? "primary" : "secondary"}
              size="sm"
              onClick={() => setPendingAction({ type: "degradation", level: lvl })}
            >
              {lvl === null ? "Auto" : `Force L${lvl}`}
            </Button>
          ))}
        </div>
      </Card>

      <Dialog
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        title="Step-Up Confirmation Required"
      >
        <p className="text-xs text-tx2">
          Type &quot;{CONFIRM_PHRASE}&quot; and provide a &gt;= 10 character reason to mint a 120s single-use token.
        </p>
        <div className="space-y-3">
          <label className="block text-xs font-medium text-tx2">
            Confirmation Phrase ({CONFIRM_PHRASE})
            <input
              type="text"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
              placeholder={CONFIRM_PHRASE}
            />
          </label>
          <label className="block text-xs font-medium text-tx2">
            Audit Reason (min 10 characters)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-control border border-line bg-s2 p-2.5 text-sm text-tx"
              placeholder="Explain why degradation or incident mode is changing..."
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={() => setPendingAction(null)}>Cancel</Button>
          <Button
            variant="danger"
            size="sm"
            disabled={busy || phrase.trim() !== CONFIRM_PHRASE || reason.trim().length < 10}
            onClick={executeAction}
          >
            {busy ? "Applying..." : "Confirm & Apply"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
