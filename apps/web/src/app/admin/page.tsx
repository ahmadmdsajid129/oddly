"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles, ArrowLeft, RefreshCw } from "lucide-react";

interface AdminLane {
  id: string;
  slug: string;
  name_key: string;
  status: "planned" | "preview" | "open" | "resting" | "retired";
  sort_order: number;
  queued_drops_14d: number;
  runway_low: boolean;
}

interface AdminDrop {
  id: string;
  lane_slug: string;
  drop_date: string;
  status: string;
  question_count: number;
}

interface AdminQuestion {
  id: string;
  lane_slug: string;
  drop_date: string;
  position: number;
  format: string;
  render_variant: string;
  prompt: string;
}

interface AdminReport {
  id: string;
  reporter_id: string;
  drop_id: string;
  submission_id: string;
  reason: string;
  note: string | null;
  created_at: string;
  review: { decision: string; actor: string; reviewed_at: string } | null;
}

interface AdminOverview {
  ok: boolean;
  today: string;
  lanes: AdminLane[];
  drops_next_14d: AdminDrop[];
  questions_library: AdminQuestion[];
  reports: AdminReport[];
}

const ADMIN_SECRET_STORAGE_KEY = "oddly_admin_ops_secret";

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [adminSecret, setAdminSecret] = useState<string>("");
  const [secretInput, setSecretInput] = useState<string>("");
  const [needsAuth, setNeedsAuth] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>("");

  const buildHeaders = useCallback(
    (secretOverride?: string): Record<string, string> => {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const token = (secretOverride ?? adminSecret).trim();
      if (token) {
        headers["x-admin-secret"] = token;
      }
      return headers;
    },
    [adminSecret]
  );

  const loadOverview = useCallback(
    async (secretOverride?: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/v1/admin/ops/overview", {
          headers: buildHeaders(secretOverride),
        });
        const json = await res.json();
        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          setData(null);
          setError(json.message || "Admin authorization required");
        } else if (!res.ok || !json.ok) {
          setError(json.message || "Failed to load admin overview");
        } else {
          setNeedsAuth(false);
          setData(json);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Network error");
      } finally {
        setLoading(false);
      }
    },
    [buildHeaders]
  );

  useEffect(() => {
    const saved = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_SECRET_STORAGE_KEY) || "" : "";
    if (saved) {
      setAdminSecret(saved);
      setSecretInput(saved);
      loadOverview(saved);
    } else {
      loadOverview("");
    }
  }, [loadOverview]);

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = secretInput.trim();
    if (!trimmed) return;
    setAdminSecret(trimmed);
    if (typeof window !== "undefined") {
      sessionStorage.setItem(ADMIN_SECRET_STORAGE_KEY, trimmed);
    }
    loadOverview(trimmed);
  };

  const handleToggleLaneStatus = async (lane: AdminLane) => {
    const nextStatus = lane.status === "open" ? "resting" : "open";
    setBusyKey(`status:${lane.slug}`);
    setActionMsg(null);
    try {
      const res = await fetch(`/v1/admin/ops/lanes/${encodeURIComponent(lane.slug)}/status`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ status: nextStatus, reason: "Mission Control toggle" }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setActionMsg(`Lane '${lane.slug}' set to '${nextStatus}' (Audit ${json.audit_id.slice(0, 8)})`);
        await loadOverview();
      } else {
        setError(json.message || "Failed to update lane status");
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleKillSwitch = async (lane: AdminLane) => {
    const killed = lane.status === "open";
    setBusyKey(`kill:${lane.slug}`);
    setActionMsg(null);
    try {
      const res = await fetch(`/v1/admin/ops/lanes/${encodeURIComponent(lane.slug)}/kill-switch`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ killed, reason: killed ? "Emergency kill-switch" : "Restore lane" }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setActionMsg(
          `Kill-switch ${killed ? "engaged" : "released"} for '${lane.slug}' (Audit ${json.audit_id.slice(0, 8)})`
        );
        await loadOverview();
      } else {
        setError(json.message || "Failed to toggle kill-switch");
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewReport = async (reportId: string, decision: "dismiss" | "flag_submission") => {
    setBusyKey(`report:${reportId}`);
    setActionMsg(null);
    try {
      const res = await fetch(`/v1/admin/ops/reports/${encodeURIComponent(reportId)}/review`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ decision, note: `Reviewed via /admin (${decision})` }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setActionMsg(`Report ${reportId.slice(0, 8)} marked '${decision}' (Audit ${json.audit_id.slice(0, 8)})`);
        await loadOverview();
      } else {
        setError(json.message || "Failed to review report");
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePullQuestion = async (questionId: string) => {
    setBusyKey(`pull:${questionId}`);
    setActionMsg(null);
    setError(null);
    try {
      const res = await fetch(`/v1/admin/ops/questions/${encodeURIComponent(questionId)}/pull`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ reason: "Pulled via Mission Control" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.message || "Failed to pull question");
      } else {
        setActionMsg("Question pulled.");
        await loadOverview();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleImportDrops = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setBusyKey("import");
    setActionMsg(null);
    setError(null);
    try {
      const parsed = JSON.parse(importText);
      const res = await fetch("/v1/admin/ops/drops/import", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.message || "Import failed");
      } else {
        setActionMsg("Drop batch imported.");
        setImportText("");
        await loadOverview();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON payload");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-ink p-4 md:p-8 pb-24">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] rounded-[28px] p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-h-[44px] min-w-[44px] px-3 py-2 bg-cream border-[1.5px] border-ink/12 rounded-pill hover:bg-lavender/50 transition-colors flex items-center gap-1.5 font-display text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2]" />
              <span>App</span>
            </Link>
            <div>
              <h1 className="font-display text-xl font-extrabold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-violet stroke-[2]" />
                <span>Mission Control (MVP)</span>
              </h1>
              <p className="text-xs text-muted">
                {data ? `Twin Day: ${data.today} • Real DB & AuditLog` : "Loading operations state..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadOverview()}
            disabled={loading}
            className="min-h-[44px] px-4 py-2 bg-sun/80 hover:bg-sun text-ink font-display text-xs font-bold rounded-pill border-[1.5px] border-ink/15 transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4 stroke-[2]" />
            <span>Refresh</span>
          </button>
        </header>

        {actionMsg && (
          <div className="bg-mint/25 border-[1.5px] border-mint/45 rounded-[20px] p-3 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 stroke-[2]" />
            <span>{actionMsg}</span>
          </div>
        )}

        {error && (
          <div className="bg-coral/15 border-[1.5px] border-coral/35 rounded-[20px] p-3 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-coral stroke-[2]" />
            <span>{error}</span>
          </div>
        )}

        {needsAuth && (
          <form
            onSubmit={handleAuthSubmit}
            className="bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] rounded-[28px] p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
          >
            <label className="flex-1 flex flex-col gap-1.5 text-xs font-display font-bold">
              <span>Admin Ops Secret</span>
              <input
                type="password"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Enter ADMIN_OPS_SECRET"
                className="min-h-[44px] px-3 py-2 bg-cream border-[1.5px] border-ink/12 rounded-[14px] font-body text-sm"
              />
            </label>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 bg-violet text-white font-display text-xs font-bold rounded-pill hover:opacity-95 transition-opacity"
            >
              Unlock Mission Control
            </button>
          </form>
        )}

        {loading && !data ? (
          <div className="bg-paper/90 border-[1.5px] border-ink/12 rounded-[28px] p-6 text-center text-sm text-muted">
            Loading Mission Control...
          </div>
        ) : data ? (
          <>
            {/* 1. Lanes & Kill-Switch */}
            <section className="bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] rounded-[28px] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Lanes &amp; Kill-Switches</h2>
                <span className="text-xs font-bold text-muted">{data.lanes.length} lanes</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.lanes.map((lane) => (
                  <div
                    key={lane.id}
                    className="bg-cream/80 border-[1.5px] border-ink/12 rounded-[20px] p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display font-extrabold text-sm">{lane.slug}</div>
                        <div className="text-xs text-muted">
                          14d queued: {lane.queued_drops_14d}
                          {lane.runway_low && (
                            <span className="ml-2 text-coral font-bold">Runway &lt; 7d</span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-pill border-[1.5px] border-ink text-[11px] font-display font-bold ${
                          lane.status === "open" ? "bg-mint text-ink" : "bg-lavender text-ink"
                        }`}
                      >
                        {lane.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyKey === `status:${lane.slug}`}
                        onClick={() => handleToggleLaneStatus(lane)}
                        className="min-h-[44px] px-3 py-1.5 bg-violet text-paper font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
                      >
                        {lane.status === "open" ? "Set Resting" : "Open Lane"}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `kill:${lane.slug}`}
                        onClick={() => handleKillSwitch(lane)}
                        className="min-h-[44px] px-3 py-1.5 bg-coral text-paper font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press flex items-center gap-1"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>{lane.status === "open" ? "Kill-Switch" : "Restore"}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Reports Review Queue */}
            <section className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Reports Queue</h2>
                <span className="text-xs font-bold text-muted">{data.reports.length} reports</span>
              </div>
              {data.reports.length === 0 ? (
                <p className="text-xs text-muted">No reports in queue.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.reports.map((r) => (
                    <div
                      key={r.id}
                      className="bg-cream border-[2px] border-ink rounded-m p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="font-display text-xs font-extrabold">
                          Reason: {r.reason} • Submission {r.submission_id.slice(0, 8)}
                        </div>
                        {r.note && <p className="text-xs text-muted">{r.note}</p>}
                        {r.review ? (
                          <span className="inline-block px-2 py-0.5 bg-mint/40 border border-ink rounded-pill text-[11px] font-bold">
                            Reviewed: {r.review.decision} ({r.review.actor})
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 bg-sun border border-ink rounded-pill text-[11px] font-bold">
                            Pending review
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `report:${r.id}`}
                          onClick={() => handleReviewReport(r.id, "dismiss")}
                          className="min-h-[44px] px-3 py-1.5 bg-paper text-ink font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `report:${r.id}`}
                          onClick={() => handleReviewReport(r.id, "flag_submission")}
                          className="min-h-[44px] px-3 py-1.5 bg-coral text-paper font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
                        >
                          Flag Submission
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. Next 14 Days of Drops */}
            <section className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Next 14 Days of Drops</h2>
                <span className="text-xs font-bold text-muted">{data.drops_next_14d.length} scheduled</span>
              </div>
              {data.drops_next_14d.length === 0 ? (
                <p className="text-xs text-muted">No Drops scheduled in the next 14 days.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b-2 border-ink">
                        <th className="py-2 pr-3 font-display font-extrabold">Date</th>
                        <th className="py-2 pr-3 font-display font-extrabold">Lane</th>
                        <th className="py-2 pr-3 font-display font-extrabold">Status</th>
                        <th className="py-2 font-display font-extrabold">Questions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.drops_next_14d.map((d) => (
                        <tr key={d.id} className="border-b border-ink/20">
                          <td className="py-2 pr-3 font-bold">{d.drop_date}</td>
                          <td className="py-2 pr-3">{d.lane_slug}</td>
                          <td className="py-2 pr-3">{d.status}</td>
                          <td className="py-2">{d.question_count} / 5</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 4. Question Library */}
            <section className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Question Library (Recent 50)</h2>
                <span className="text-xs font-bold text-muted">{data.questions_library.length} items</span>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {data.questions_library.map((q) => (
                  <div key={q.id} className="bg-cream border-[1.5px] border-ink rounded-m p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 font-bold text-muted">
                      <span>
                        {q.lane_slug} • {q.drop_date} • Q{q.position}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>
                          {q.format} ({q.render_variant})
                        </span>
                        <button
                          type="button"
                          disabled={busyKey === `pull:${q.id}`}
                          onClick={() => handlePullQuestion(q.id)}
                          className="min-h-[44px] px-2.5 py-1 bg-coral/20 text-ink border border-ink rounded-pill text-[10px] font-bold"
                        >
                          Pull
                        </button>
                      </div>
                    </div>
                    <div className="font-display font-bold text-ink mt-1">{q.prompt}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* 5. NX-20: Batch Drop Importer */}
            <section className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-5 space-y-3">
              <h2 className="font-display text-lg font-extrabold">Import Drop Batch (JSON)</h2>
              <form onSubmit={handleImportDrops} className="space-y-3">
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='{"drops": [...]}'
                  className="w-full p-3 bg-cream border-[2px] border-ink rounded-m font-mono text-xs"
                />
                <button
                  type="submit"
                  disabled={busyKey === "import"}
                  className="min-h-[44px] px-5 py-2 bg-violet text-paper font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
                >
                  {busyKey === "import" ? "Importing..." : "Import Drops"}
                </button>
              </form>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

