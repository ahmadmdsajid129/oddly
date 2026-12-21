"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  FileCode,
  Flag,
  ShieldAlert,
  Upload,
} from "lucide-react";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  KpiCard,
  LaneGlyph,
  LastUpdated,
  Skeleton,
  StatusChip,
} from "@/components/kit";
import { DropClockHero } from "@/components/today/DropClockHero";
import type { AdminOverviewData } from "@/lib/admin-contract";

function CoincidenceInventoryAlert(){
  const [inventory,setInventory]=useState<{available:number;english:number;low:number;critical:number;projected:number}|null>(null);
  useEffect(()=>{
    let active=true;
    const refresh=()=>void fetch("/v1/admin/coincidence/inventory",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(active)setInventory(data);}).catch(()=>{});
    refresh();
    const timer=setInterval(refresh,300000);
    return()=>{active=false;clearInterval(timer);};
  },[]);
  if(!inventory||(inventory.english>=50&&!inventory.low&&!inventory.projected))return null;
  return <Card><div role="alert" className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold text-tx">Final Coincidence inventory needs attention</p><p className="text-xs text-tx2">{inventory.available} ready · {inventory.critical} accounts critically low · {inventory.projected} projected shortages</p></div><Link className="min-h-11 flex items-center rounded-m border border-line px-3" href="/coincidence">Replenish questions <ArrowRight className="w-4 ml-2"/></Link></div></Card>;
}

const DEMO_OVERVIEW: AdminOverviewData = {
  kpis: {
    players_today: {
      value: 1284,
      delta: "+9.4% vs yday",
      sparkline: [410, 460, 520, 610, 740, 890, 1040, 1180, 1284],
      not_built: false,
    },
    submissions_today: {
      value: 1105,
      delta: "86% conv",
      sparkline: [320, 390, 440, 540, 650, 780, 910, 1020, 1105],
      not_built: false,
    },
    provisional_twins: {
      value: 1088,
      delta: "98.5% paired",
      sparkline: [300, 370, 420, 520, 630, 760, 890, 1000, 1088],
      not_built: false,
    },
    open_reports: {
      value: 2,
      delta: "0 SLA breach",
      sparkline: [4, 3, 5, 3, 2, 2, 1, 2, 2],
      not_built: false,
    },
    held_text: { value: 0, delta: "Gate G4", sparkline: [], not_built: true },
    content_runway_days: {
      value: 14,
      delta: "Worst: memes",
      sparkline: [14, 14, 14, 14, 14, 14, 14, 14, 14],
      not_built: false,
    },
  },
  inbox: [
    {
      id: "runway-memes",
      severity: "warn",
      title: "Memes runway at 14d threshold — schedule next batch",
      age: "2h",
      href: "/drops",
    },
    {
      id: "reports-open",
      severity: "info",
      title: "2 player reports in review queue (within SLA)",
      age: "18m",
      href: "/reports",
    },
  ],
  lanes: [
    { slug: "everyday", status: "open", tomorrow_scheduled: true, runway_days: 18, players_today: 842 },
    { slug: "memes", status: "open", tomorrow_scheduled: true, runway_days: 14, players_today: 442 },
  ],
  queues: [
    { name: "daily-pipeline", waiting: 0, active: 1, failed: 0, not_built: false },
    { name: "cards", waiting: 3, active: 2, failed: 0, not_built: false },
  ],
  recent_audit: [
    { id: "aud-1", action: "lane.status.update", actor: "founder@oddly.app", at: "2026-12-16T06:40:00Z" },
    { id: "aud-2", action: "drops.import.commit", actor: "editor@oddly.app", at: "2026-12-16T05:12:00Z" },
  ],
};

export default function TodayMissionControlPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [totpInput, setTotpInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<{ message: string; requestId?: string } | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("—");
  const [runbookOpen, setRunbookOpen] = useState(false);

  const isDemoEnv =
    process.env.NEXT_PUBLIC_ADMIN_DEMO === "1" && process.env.NODE_ENV !== "production";

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    if (isDemoEnv) {
      const params = new URLSearchParams(window.location.search);
      const demoState = params.get("demo_state");
      if (demoState === "error") {
        setOverview(null);
        setErrorMsg({ message: "Simulated overview snapshot timeout (2000ms).", requestId: "req_demo_err" });
        setLoading(false);
        return;
      }
      if (demoState === "empty") {
        setOverview({
          ...DEMO_OVERVIEW,
          inbox: [],
          lanes: [],
          recent_audit: [],
          kpis: {
            ...DEMO_OVERVIEW.kpis,
            players_today: { value: 0, delta: "Today", sparkline: [], not_built: false },
            submissions_today: { value: 0, delta: "Today", sparkline: [], not_built: false },
            provisional_twins: { value: 0, delta: "Today", sparkline: [], not_built: false },
            open_reports: { value: 0, delta: "Pending", sparkline: [], not_built: false },
            content_runway_days: { value: 0, delta: "No lanes", sparkline: [], not_built: false },
          },
        });
        setLastUpdated("updated just now (DEMO)");
        setLoading(false);
        return;
      }
      setOverview(DEMO_OVERVIEW);
      setLastUpdated("updated just now (DEMO)");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/v1/admin/overview", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg({
          message: json?.error?.message || json?.message || `HTTP ${res.status}`,
          requestId: json?.meta?.request_id || json?.error?.request_id,
        });
        return;
      }
      setOverview(json.data ?? json);
      setLastUpdated(`updated ${new Date().toLocaleTimeString()}`);
    } catch (err) {
      setErrorMsg({
        message: err instanceof Error ? err.message : "Network error loading overview",
      });
    } finally {
      setLoading(false);
    }
  }, [isDemoEnv]);

  useEffect(() => {
    if (isDemoEnv) {
      setAuthenticated(true);
      setAuthLoading(false);
      void loadOverview();
      return;
    }

    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated) {
          setAuthenticated(true);
          void loadOverview();
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, [isDemoEnv, loadOverview]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: emailInput.trim(),
        totp_code: totpInput.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAuthError(data.message || "Sign-in denied");
      return;
    }
    setAuthenticated(true);
    void loadOverview();
  };

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32" />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto mt-12">
        <Card className="space-y-4">
          <div>
            <h1 className="font-display text-xl font-bold text-tx">
              Sign in to Mission Control
            </h1>
            <p className="text-xs text-tx2 mt-1">
              Allowlisted operator email required. All actions are audited.
            </p>
          </div>
          {authError && (
            <div className="rounded-control bg-coral/15 border border-coral/40 p-3 text-xs text-danger-tx">
              {authError}
            </div>
          )}
          <form onSubmit={handleSignIn} className="space-y-3">
            <label className="block space-y-1 text-xs text-tx2">
              <span>Operator Email</span>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="founder@oddly.app"
                className="w-full min-h-[40px] px-3 rounded-control bg-bg border border-line text-sm text-tx"
              />
            </label>
            <label className="block space-y-1 text-xs text-tx2">
              <span>TOTP Code (if enabled)</span>
              <input
                type="text"
                inputMode="numeric"
                value={totpInput}
                onChange={(e) => setTotpInput(e.target.value)}
                placeholder="123456"
                className="w-full min-h-[40px] px-3 rounded-control bg-bg border border-line text-sm font-mono text-tx"
              />
            </label>
            <Button type="submit" variant="primary" size="md" className="w-full">
              Sign in
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Today</h1>
          <p className="text-xs text-tx2">
            Operator overview, 07:00 IST readiness, and active triage inbox
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={lastUpdated} />
          <Button variant="secondary" size="sm" onClick={() => setRunbookOpen(true)}>
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Runbook</span>
          </Button>
        </div>
      </div>

      {/* Row 1: Drop Clock Hero */}
      <CoincidenceInventoryAlert />
      <DropClockHero
        fillRatio={
          overview ? Math.min(1, (overview.kpis.players_today.value || 1) / 2000) : 0.25
        }
      />

      {loading && !overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : errorMsg ? (
        <ErrorState
          message={errorMsg.message}
          requestId={errorMsg.requestId}
          onRetry={() => void loadOverview()}
        />
      ) : overview ? (
        <>
          {/* Row 2: 6 KPI Tiles */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <KpiCard
              label="Players today"
              value={overview.kpis.players_today.value.toLocaleString()}
              delta={overview.kpis.players_today.delta}
              sparkline={overview.kpis.players_today.sparkline}
              notBuilt={overview.kpis.players_today.not_built}
            />
            <KpiCard
              label="Submissions today"
              value={overview.kpis.submissions_today.value.toLocaleString()}
              delta={overview.kpis.submissions_today.delta}
              sparkline={overview.kpis.submissions_today.sparkline}
              notBuilt={overview.kpis.submissions_today.not_built}
            />
            <KpiCard
              label="Provisional twins"
              value={overview.kpis.provisional_twins.value.toLocaleString()}
              delta={overview.kpis.provisional_twins.delta}
              sparkline={overview.kpis.provisional_twins.sparkline}
              notBuilt={overview.kpis.provisional_twins.not_built}
            />
            <KpiCard
              label="Open reports"
              value={overview.kpis.open_reports.value}
              delta={overview.kpis.open_reports.delta}
              sparkline={overview.kpis.open_reports.sparkline}
              notBuilt={overview.kpis.open_reports.not_built}
            />
            <KpiCard
              label="Held text"
              value={overview.kpis.held_text.value}
              delta={overview.kpis.held_text.delta}
              sparkline={overview.kpis.held_text.sparkline}
              notBuilt={overview.kpis.held_text.not_built}
            />
            <KpiCard
              label="Content runway"
              value={`${overview.kpis.content_runway_days.value}d`}
              delta={overview.kpis.content_runway_days.delta}
              sparkline={overview.kpis.content_runway_days.sparkline}
              notBuilt={overview.kpis.content_runway_days.not_built}
            />
          </div>

          {/* Quick Actions Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/questions">
              <Button variant="secondary" size="sm">
                <FileCode className="w-3.5 h-3.5" />
                <span>Create question</span>
              </Button>
            </Link>
            <Link href="/import">
              <Button variant="secondary" size="sm">
                <Upload className="w-3.5 h-3.5" />
                <span>Import batch</span>
              </Button>
            </Link>
            <Link href="/drops">
              <Button variant="secondary" size="sm">
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule a Drop</span>
              </Button>
            </Link>
            <Link href="/incidents">
              <Button variant="danger" size="sm">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Enable degradation</span>
              </Button>
            </Link>
            <Link href="/reports">
              <Button variant="secondary" size="sm">
                <Flag className="w-3.5 h-3.5" />
                <span>Open reports</span>
              </Button>
            </Link>
          </div>

          {/* Row 3: Needs You Inbox */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-tx">
                Needs you ({overview.inbox.length})
              </h2>
              <span className="text-xs text-tx3">Max 10 ranked items</span>
            </div>
            {overview.inbox.length === 0 ? (
              <EmptyState
                title="Nothing needs your attention"
                reason="Runway, reports, and schedules are within thresholds."
              />
            ) : (
              <ul className="divide-y divide-line">
                {overview.inbox.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <StatusChip
                        status={item.severity === "danger" ? "danger" : item.severity === "warn" ? "warn" : "info"}
                        label={item.severity.toUpperCase()}
                      />
                      <span className="font-medium text-tx">{item.title}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-tx3">{item.age}</span>
                      <Link href={item.href}>
                        <Button variant="ghost" size="sm">
                          <span>Inspect</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Row 4: Lane Health, Queues, Recent Audit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-6 space-y-3">
              <h2 className="font-display text-sm font-bold text-tx">Lane Health</h2>
              {overview.lanes.length === 0 ? (
                <EmptyState title="No open lanes" reason="Open a lane under Lanes & Taxonomy." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line text-tx2">
                      <tr>
                        <th className="py-2 pr-3">Lane</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Tomorrow</th>
                        <th className="py-2 pr-3 text-right">Runway</th>
                        <th className="py-2 text-right">Players</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {overview.lanes.map((lane) => (
                        <tr key={lane.slug} className="h-[var(--row-h)]">
                          <td className="pr-3">
                            <LaneGlyph slug={lane.slug} />
                          </td>
                          <td className="pr-3">
                            <StatusChip
                              status={lane.status === "open" ? "ok" : "warn"}
                              label={lane.status}
                            />
                          </td>
                          <td className="pr-3 font-mono text-tx2">
                            {lane.tomorrow_scheduled ? "Scheduled" : "Missing"}
                          </td>
                          <td className="pr-3 text-right font-mono tabular-nums text-tx">
                            {lane.runway_days}d
                          </td>
                          <td className="text-right font-mono tabular-nums text-tx">
                            {lane.players_today.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-3 space-y-3">
              <h2 className="font-display text-sm font-bold text-tx">BullMQ Queues</h2>
              <div className="space-y-2 text-xs">
                {overview.queues.map((q) => (
                  <div
                    key={q.name}
                    className="p-2.5 rounded-control bg-s2/60 border border-line flex items-center justify-between"
                  >
                    <span className="font-mono text-tx">{q.name}</span>
                    {q.not_built ? (
                      <span className="text-tx3">Not built</span>
                    ) : (
                      <span className="font-mono tabular-nums text-tx2">
                        {q.waiting}w · {q.active}a · {q.failed}f
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-3 space-y-3">
              <h2 className="font-display text-sm font-bold text-tx">Recent Audit</h2>
              {overview.recent_audit.length === 0 ? (
                <p className="text-xs text-tx3">No audit entries yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {overview.recent_audit.slice(0, 8).map((a) => (
                    <li key={a.id} className="border-b border-line/60 pb-1.5">
                      <div className="font-mono text-tx truncate">{a.action}</div>
                      <div className="text-[11px] text-tx3 truncate">{a.actor}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      ) : null}

      <Drawer
        open={runbookOpen}
        onClose={() => setRunbookOpen(false)}
        title="07:00 IST Transition Runbook"
        subtitle="Auto-evaluated readiness checks"
      >
        <div className="space-y-2 text-xs">
          <div className="p-3 rounded-control bg-s2 border border-line flex justify-between">
            <span>Open lanes scheduled for tomorrow</span>
            <StatusChip
              status={
                overview && overview.lanes.every((l) => l.tomorrow_scheduled) ? "ok" : "warn"
              }
              label={
                overview && overview.lanes.every((l) => l.tomorrow_scheduled) ? "Ready" : "Check"
              }
            />
          </div>
          <div className="p-3 rounded-control bg-s2 border border-line flex justify-between">
            <span>Snapshot cache &amp; DB reachable</span>
            <StatusChip status={errorMsg ? "danger" : "ok"} label={errorMsg ? "Error" : "OK"} />
          </div>
        </div>
      </Drawer>
    </div>
  );
}
