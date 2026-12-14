"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, AlertTriangle } from "lucide-react";

interface SlaReport {
  id: string;
  submission_id: string;
  reason: string;
  note: string | null;
  age_hours: number;
  sla_breached: boolean;
  review: { decision: string; actor: string } | null;
}

interface ReportTemplate {
  key: string;
  decision: "dismiss" | "flag_submission";
  note: string;
}

interface RetentionPolicy {
  job: string;
  schedule: string;
  window: string;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "safety_dpdp_ui",
};

export default function SafetyDpdpPage() {
  const [reports, setReports] = useState<SlaReport[]>([]);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [deletedCount, setDeletedCount] = useState(0);

  const load = useCallback(async () => {
    const [rRes, dRes] = await Promise.all([
      fetch("/v1/admin/ops/reports-sla", { headers: ADMIN_HEADERS }),
      fetch("/v1/admin/ops/dpdp", { headers: ADMIN_HEADERS }),
    ]);
    const rJson = await rRes.json();
    const dJson = await dRes.json();
    if (rJson?.ok) {
      setReports(rJson.reports || []);
      setTemplates(rJson.templates || []);
    }
    if (dJson?.ok) {
      setPolicies(dJson.retention_policies || []);
      setDeletedCount((dJson.deleted_accounts || []).length);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const applyTemplate = async (reportId: string, tpl: ReportTemplate) => {
    await fetch(`/v1/admin/ops/reports/${encodeURIComponent(reportId)}/review`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ decision: tpl.decision, note: tpl.note }),
    });
    await load();
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-mint" />
              <span>Reports SLA Queue &amp; DPDP Retention</span>
            </h1>
          </div>
        </header>

        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm text-sun">Reports Queue with 24h SLA ({reports.length})</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            {reports.map((r) => (
              <div key={r.id} className="p-3 rounded-lg bg-ink border border-cream/20 flex flex-wrap justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold flex items-center gap-2">
                    <span>{r.reason} • {r.age_hours}h old</span>
                    {r.sla_breached && (
                      <span className="px-2 py-0.5 rounded bg-coral text-cream flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> SLA Breached
                      </span>
                    )}
                  </div>
                  {r.note && <div className="text-cream/70">{r.note}</div>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.review ? (
                    <span className="px-2.5 py-1 rounded bg-mint/20 text-mint font-bold">
                      {r.review.decision} ({r.review.actor})
                    </span>
                  ) : (
                    templates.map((tpl) => (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => applyTemplate(r.id, tpl)}
                        className="min-h-[36px] px-2.5 py-1 rounded bg-violet text-cream font-bold"
                      >
                        {tpl.key}
                      </button>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm text-mint">DPDP Retention &amp; Erasure ({deletedCount} erased accounts)</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {policies.map((p) => (
              <div key={p.job} className="p-3 rounded bg-ink border border-cream/15 space-y-1">
                <div className="font-bold">{p.job}</div>
                <div className="text-cream/60">Cron: {p.schedule}</div>
                <div className="text-mint">{p.window}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

