"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, Clock, Lock, ShieldAlert, FileText } from "lucide-react";

interface RunwayRow {
  lane_slug: string;
  status: string;
  queued_days: number;
  alert_level: "red" | "yellow" | "green";
}

interface ScheduleDropRow {
  id: string;
  lane_slug: string;
  drop_date: string;
  status: string;
  closes_at: string;
  question_count: number;
  d2_locked: boolean;
  approval: { approver: string; approved_at: string } | null;
}

interface AuditEntry {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  actor: string;
  created_at: string;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "schedule_approver_ui",
};

export default function SchedulePage() {
  const [runway, setRunway] = useState<RunwayRow[]>([]);
  const [missing24h, setMissing24h] = useState<string[]>([]);
  const [schedule, setSchedule] = useState<ScheduleDropRow[]>([]);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [sRes, aRes] = await Promise.all([
      fetch("/v1/admin/ops/schedule", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/audit-logs", { headers: ADMIN_HEADERS }),
    ]);
    const sJson = await sRes.json();
    const aJson = await aRes.json();
    if (sJson?.ok) {
      setRunway(sJson.runway || []);
      setMissing24h(sJson.missing_drop_24h || []);
      setSchedule(sJson.schedule || []);
    }
    if (aJson?.ok) {
      setLogs(aJson.logs || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleApprove = async (dropId: string) => {
    setMsg(null);
    setErr(null);
    const res = await fetch(`/v1/admin/ops/drops/${encodeURIComponent(dropId)}/approve`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ proposed_by: "batch_importer", reason: "Two-person schedule approval" }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.message || "Approval failed");
      return;
    }
    setMsg(`Drop ${dropId.slice(0, 8)} approved by ${json.approved_by} (Audit ${json.audit_id.slice(0, 8)})`);
    await loadAll();
  };

  const handleExtend = async (dropId: string) => {
    setMsg(null);
    setErr(null);
    const res = await fetch(`/v1/admin/ops/drops/${encodeURIComponent(dropId)}/extend`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ extend_minutes: 30, reason: "Extended +30m via Mission Control" }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.message || "Extend failed");
      return;
    }
    setMsg(`Drop ${dropId.slice(0, 8)} extended +30m (closes ${json.closes_at})`);
    await loadAll();
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Calendar className="w-5 h-5 text-mint" />
              <span>Drop Schedule, Runway Alerts &amp; Audit Log</span>
            </h1>
          </div>
        </header>

        {msg && (
          <div className="p-3 rounded-lg border border-mint bg-mint/10 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-mint" />
            <span>{msg}</span>
          </div>
        )}
        {err && (
          <div className="p-3 rounded-lg border border-coral bg-coral/10 text-xs font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-coral" />
            <span>{err}</span>
          </div>
        )}
        {missing24h.length > 0 && (
          <div className="p-3 rounded-lg border border-sun bg-sun/15 text-xs font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-sun" />
            <span>24h Missing-Drop Alert: Open lanes missing tomorrow&apos;s Drop: {missing24h.join(", ")}</span>
          </div>
        )}

        {/* Runway Buffer Dashboard (<14d yellow, <7d red) */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-sun">
            Content Runway Buffer (&lt;14d Yellow, &lt;7d Red)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {runway.map((r) => (
              <div key={r.lane_slug} className="p-3 rounded-lg bg-ink border border-cream/20 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{r.lane_slug}</div>
                  <div className="text-xs text-cream/60">{r.queued_days} days queued</div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                    r.alert_level === "red"
                      ? "bg-coral text-cream"
                      : r.alert_level === "yellow"
                        ? "bg-sun text-ink"
                        : "bg-mint text-ink"
                  }`}
                >
                  {r.alert_level}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 30-Day Schedule Calendar & Two-Person Approval */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-mint">
            30-Day Schedule ({schedule.length} Drops)
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {schedule.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-lg bg-ink border border-cream/20 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <span>
                      {d.drop_date} • {d.lane_slug}
                    </span>
                    {d.d2_locked && (
                      <span className="px-2 py-0.5 rounded bg-sun/20 text-sun flex items-center gap-1 text-[11px]">
                        <Lock className="w-3 h-3" /> D-2 Locked
                      </span>
                    )}
                  </div>
                  <div className="text-cream/60">
                    Status: {d.status} • {d.question_count}/5 Qs • Closes: {d.closes_at.slice(0, 16)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.approval ? (
                    <span className="px-3 py-1.5 rounded-lg bg-mint/20 text-mint font-bold">
                      Approved ({d.approval.approver})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApprove(d.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-violet text-cream font-bold"
                    >
                      Approve (2-Person)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExtend(d.id)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-cream/30 font-bold flex items-center gap-1"
                  >
                    <Clock className="w-3.5 h-3.5" /> +30m Window
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Immutable Audit Log */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
            <FileText className="w-4 h-4 text-mint" />
            <span>Immutable Audit Log ({logs.length})</span>
          </h2>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
            {logs.map((l) => (
              <div key={l.id} className="p-2.5 rounded bg-ink border border-cream/15 flex justify-between gap-2">
                <span>
                  <strong className="text-mint">{l.action}</strong> on {l.target_type}:{l.target_id.slice(0, 8)} by{" "}
                  <strong>{l.actor}</strong>
                </span>
                <span className="text-cream/50">{l.created_at.slice(0, 19)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

