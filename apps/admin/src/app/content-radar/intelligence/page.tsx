"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Mode = "shadow" | "paused" | "curated" | "model";
type Slot = {
  kind: "sprint" | "perception";
  day: string;
  status: string;
  title: string | null;
  reason: string;
  model_fingerprint: string | null;
  policy_version: number;
};
type Insight = {
  surface: string;
  family: string;
  people: number;
  exposed: number;
  demand: number;
  start: number;
  completion: number;
  confidence: [number, number];
  solve: number | null;
  solveConfidence: [number, number] | null;
  difficulty: string | null;
  time: { samples: number; p50: number; p90: number } | null;
  incomplete: number | null;
  rating: number | null;
  ratings: number | null;
  replay: number | null;
  missing: number | null;
  shadowStart: number | null;
  shadowComplete: number | null;
  next: string;
};
type Metrics = {
  n: number;
  brier: number;
  baseline: number;
  logLoss: number;
  calibrationGap: number;
};
type Run = {
  day: string;
  fingerprint: string;
  version: string;
  generated_at: string;
  metrics: Record<
    string,
    { healthy: boolean; temporal: Metrics | null; unseen: Metrics | null; drift: number | null }
  >;
  report: null | {
    from: string;
    through: string;
    examples: number;
    recommendations: Insight[];
    items: {
      day: string;
      kind: string;
      item: string;
      reached: number;
      answered: number | null;
      solve: number | null;
      interval: [number, number] | null;
    }[];
    time: {
      healthy: boolean;
      temporal: { n: number; pinball: number; baseline: number } | null;
      unseen: { n: number; pinball: number; baseline: number } | null;
      estimates: Record<string, { p50: number; p90: number; samples: number }>;
    };
    notices: {
      capacity: { forecast: number; peak: number; days: number } | null;
      timing: { hour: number; sample: number; rate: number }[];
      moderation: number | null;
    };
  };
};
type Data = {
  today: string;
  policy: { mode: Mode; revision: number };
  registry: Run[];
  slots: Slot[];
  alerts: { code: string; message: string; opened_at: string }[];
  inventory: {
    approved: number;
    draft: number;
    reserve: number;
    scheduled: number;
    runway_days: number | null;
  };
  candidateUsable: boolean;
  evaluatedModel: string | null;
};

const endpoint = "/v1/admin/content-engagement/intelligence";
const control = "min-h-11 rounded-m border border-line px-3 py-2 text-tx disabled:opacity-50";
const sheet = "rounded-m border border-line p-4 sm:p-5 space-y-3";
const headings = [
  "Overview",
  "What to build",
  "Difficulty lab",
  "Publish queue",
  "Model registry",
] as const;
const modeName: Record<Mode, string> = {
  shadow: "Shadow only",
  paused: "Paused",
  curated: "Approved inventory only",
  model: "Evaluated model with curated fallback",
};
const names: Record<string, string> = {
  sprint: "Mind Sprint",
  perception: "Twin Perception",
  coincidence: "Final Coincidence",
  ghost: "Ghost Twin",
  hidden: "Hidden Twin",
  duo: "Duo Challenges",
  engine: "Studio",
  drop: "Daily Drop",
  friend: "Friend Compare",
  navigation: "Me navigation",
};
const percent = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);
const band = (value: number) => `${2 ** value}–${2 ** (value + 1)} s`;
const title = (key: string) => names[key] ?? key;
const confidence = (range: [number, number]) => range.map(percent).join("–");

export default function IntelligencePage() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<(typeof headings)[number]>("Overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [policy, setPolicy] = useState<Mode>("shadow");
  const [reason, setReason] = useState("");
  const [slotKind, setSlotKind] = useState<Slot["kind"]>("sprint");
  const [slotDay, setSlotDay] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch(endpoint, { cache: "no-store", signal });
    if (!res.ok) throw Error("Open Content Radar from a signed-in Mission Control session.");
    const value: Data = await res.json();
    setData(value);
    setPolicy(value.policy.mode);
  }, []);
  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal).catch((e: Error) => {
      if (!stop.signal.aborted) setError(e.message);
    });
    return () => stop.abort();
  }, [load]);
  async function change(command: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...command, reason }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.message ?? "This change could not be saved.");
      setReason("");
      setNotice("Saved and added to the audit log.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const current = data?.registry[0],
    report = current?.report;
  const rows = report?.recommendations ?? [];
  return (
    <main className="max-w-6xl space-y-5 pb-8">
      <header>
        <Link href="/content-radar" className={control + " inline-flex items-center"}>
          Daily measurements
        </Link>
        <h1 className="mt-4 font-display text-3xl font-bold text-tx">Content Intelligence</h1>
        <p className="text-tx2">
          Plan new puzzles, inspect the evidence and schedule approved editions.
        </p>
      </header>
      <nav aria-label="Content Intelligence views" className="flex flex-wrap gap-2">
        {headings.map((name) => (
          <button
            key={name}
            className={control + (name === tab ? " font-bold underline" : "")}
            aria-pressed={name === tab}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {error && (
        <p role="alert" className={sheet}>
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading Content Radar…</p>}
      {data && (
        <>
          <p className="text-sm text-tx2">
            {current
              ? `Last snapshot ${new Date(current.generated_at).toLocaleString()} · ${report?.from ?? current.day} to ${report?.through ?? current.day}`
              : "Waiting for a privacy-eligible snapshot."}
          </p>
          {tab === "Overview" && (
            <>
              <section className={sheet}>
                <h2 className="font-display text-xl font-bold">Inventory and runway</h2>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <dt>Approved prompts</dt>
                    <dd className="text-xl font-bold">{data.inventory.approved}</dd>
                  </div>
                  <div>
                    <dt>In reserve</dt>
                    <dd className="text-xl font-bold">{data.inventory.reserve}</dd>
                  </div>
                  <div>
                    <dt>Draft prompts</dt>
                    <dd className="text-xl font-bold">{data.inventory.draft}</dd>
                  </div>
                  <div>
                    <dt>Upcoming game editions</dt>
                    <dd className="text-xl font-bold">{data.inventory.scheduled}</dd>
                  </div>
                </dl>
                <p>
                  Unseen prompt runway{" "}
                  {data.inventory.runway_days === null
                    ? "needs more account churn data"
                    : `is about ${data.inventory.runway_days} days for the lower tenth of repeat players`}
                  .
                </p>
                {data.alerts.map((alert) => (
                  <p key={alert.code} role="status">
                    {alert.message}
                  </p>
                ))}
              </section>
              <section className={sheet}>
                <h2 className="font-display text-xl font-bold">Operations and discovery</h2>
                <p>
                  {report?.notices.capacity
                    ? `Capacity baseline: ${report.notices.capacity.forecast} valid submissions per day. Recent peak ${report.notices.capacity.peak}.`
                    : "More settled days are needed for a capacity forecast."}
                </p>
                {report?.notices.timing.length ? (
                  <ul className="space-y-2">
                    {report.notices.timing.map((row) => (
                      <li key={row.hour}>
                        {String(row.hour).padStart(2, "0")}:00 IST · {percent(row.rate)} seen within
                        a day · {row.sample} consenting recipients
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No eligible notification timing recommendation yet.</p>
                )}
                <p>
                  Timing estimates describe observed reads. Delivery settings stay under operator
                  control.
                </p>
                {rows[0] && (
                  <p>
                    Optional game discovery and creator suggestions use observed aggregate demand.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link href="/coincidence" className={control + " inline-flex items-center"}>
                    Review prompt overlap
                  </Link>
                  <Link href="/text-safety" className={control + " inline-flex items-center"}>
                    Open restricted safety review
                  </Link>
                </div>
              </section>
            </>
          )}
          {tab === "What to build" && (
            <section className={sheet}>
              <h2 className="font-display text-xl font-bold">Authoring suggestions</h2>
              {!rows.length && (
                <p>More consented activity is needed before recommending new content.</p>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                {rows.map((row) => (
                  <article key={row.surface + ":" + row.family} className={sheet}>
                    <h3 className="font-bold">
                      {title(row.surface)} · {row.family}
                    </h3>
                    <p>{row.next}</p>
                    <p>
                      Demand index {percent(row.demand)} · {row.exposed} consenting exposures
                    </p>
                    <p>
                      Start estimate {percent(row.start)} ({confidence(row.confidence)} interval) ·
                      Completion {percent(row.completion)}
                    </p>
                    {row.replay !== null && <p>Voluntary replay {percent(row.replay)}</p>}
                    {row.ratings !== null && (
                      <p>
                        Enjoyment {row.rating?.toFixed(1)}/5 · {row.ratings} ratings
                      </p>
                    )}
                    {row.shadowStart !== null && (
                      <p>Shadow forecast for starts {percent(row.shadowStart)}</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
          {tab === "Difficulty lab" && (
            <section className={sheet}>
              <h2 className="font-display text-xl font-bold">Difficulty and attempt outcomes</h2>
              <p className="text-sm text-tx2">
                An edition solve means at least 80% accuracy. Item solves use each verified puzzle
                answer.
              </p>
              {!rows.length && (
                <p>More verified completions are needed for a difficulty estimate.</p>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                {rows.map((row) => (
                  <article key={row.surface + ":" + row.family} className={sheet}>
                    <h3 className="font-bold">
                      {title(row.surface)} · {row.family}
                    </h3>
                    <p>
                      {row.solve === null
                        ? "No supported solve estimate for this content."
                        : `Solve estimate ${percent(row.solve)} · ${row.difficulty} (${confidence(row.solveConfidence!)})`}
                    </p>
                    {row.time && (
                      <p>
                        Completed runs · median {band(row.time.p50)} · 90th percentile{" "}
                        {band(row.time.p90)} · {row.time.samples} measured
                      </p>
                    )}
                    {Object.entries(report?.time?.estimates ?? {})
                      .filter(([key]) => key.startsWith(`${row.surface}:${row.family}:`))
                      .map(([key, value]) => (
                        <p key={key}>
                          Forecast for completed {key.split(":").at(-1)} runs · median{" "}
                          {band(value.p50)} · 90th percentile {band(value.p90)}
                        </p>
                      ))}
                    {row.incomplete !== null && (
                      <p>{row.incomplete} started without a recorded completion</p>
                    )}
                    {row.missing !== null && (
                      <p>{row.missing} completed without verified accuracy</p>
                    )}
                  </article>
                ))}
              </div>
              {!!report?.items?.length && (
                <div className="space-y-2">
                  <h3 className="font-bold">Ranked puzzle rounds</h3>
                  {report.items.map((row, index) => (
                    <p key={`${row.day}:${row.kind}:${index}`}>
                      {row.day} · {title(row.kind)} · {row.item} · reached by {row.reached}
                      {row.answered === null ? "" : ` · ${row.answered} answered`}
                      {row.solve === null
                        ? ""
                        : ` · ${percent(row.solve)} solved (${confidence(row.interval!)})`}
                    </p>
                  ))}
                </div>
              )}
            </section>
          )}
          {tab === "Publish queue" && (
            <>
              <section className={sheet}>
                <h2 className="font-display text-xl font-bold">Scheduling policy</h2>
                <p>
                  Current mode · {modeName[data.policy.mode]}. Once an edition is pinned, players
                  keep that revision.
                </p>
                <label className="grid gap-1">
                  Reason for change
                  <input
                    className={control}
                    value={reason}
                    maxLength={160}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <label className="grid gap-1">
                    New policy
                    <select
                      className={control}
                      value={policy}
                      onChange={(e) => setPolicy(e.target.value as Mode)}
                    >
                      {Object.entries(modeName).map(([value, label]) => (
                        <option
                          key={value}
                          value={value}
                          disabled={
                            value === "model" &&
                            !data.candidateUsable &&
                            data.policy.mode !== "model"
                          }
                        >
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className={control + " self-end"}
                    disabled={busy || policy === data.policy.mode || reason.trim().length < 5}
                    onClick={() =>
                      void change({
                        action: "policy",
                        mode: policy,
                        revision: data.policy.revision,
                      })
                    }
                  >
                    Save policy
                  </button>
                </div>
                {!data.candidateUsable && (
                  <p className="text-sm text-tx2">
                    Prediction-based scheduling needs stronger shadow results.
                  </p>
                )}
              </section>
              <section className={sheet}>
                <h2 className="font-display text-xl font-bold">Upcoming editions</h2>
                <p>
                  Hold a day for a manual Studio release or roll back an upcoming Radar publication.
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="grid gap-1">
                    Game
                    <select
                      className={control}
                      value={slotKind}
                      onChange={(e) => setSlotKind(e.target.value as Slot["kind"])}
                    >
                      <option value="sprint">Mind Sprint</option>
                      <option value="perception">Twin Perception</option>
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Slot date
                    <input
                      type="date"
                      className={control}
                      value={slotDay}
                      onChange={(e) => setSlotDay(e.target.value)}
                    />
                  </label>
                  <button
                    className={control + " self-end"}
                    disabled={busy || slotDay <= data.today || reason.trim().length < 5}
                    onClick={() => void change({ action: "hold", kind: slotKind, day: slotDay })}
                  >
                    Hold for Studio
                  </button>
                  <Link href="/studio/engine" className={control + " self-end"}>
                    Open Studio
                  </Link>
                </div>
                {!data.slots.length && <p>No candidate slots yet.</p>}
                {data.slots.map((slot) => (
                  <article key={slot.kind + slot.day} className={sheet}>
                    <h3 className="font-bold">
                      {slot.day} · {title(slot.kind)} · {slot.status.replaceAll("_", " ")}
                    </h3>
                    <p>{slot.title ?? slot.reason}</p>
                    {slot.title && <p>{slot.reason}</p>}
                    <p className="text-sm text-tx2">
                      Policy {slot.policy_version}
                      {slot.model_fingerprint
                        ? ` · Model ${slot.model_fingerprint.slice(0, 10)}`
                        : ""}
                    </p>
                    {slot.day > data.today &&
                      ["published", "override", "rolled_back"].includes(slot.status) && (
                        <button
                          className={control}
                          disabled={busy || reason.trim().length < 5}
                          onClick={() =>
                            void change({
                              action: slot.status === "published" ? "rollback" : "release",
                              kind: slot.kind,
                              day: slot.day,
                            })
                          }
                        >
                          {slot.status === "published"
                            ? "Roll back publication"
                            : "Return slot to scheduling"}
                        </button>
                      )}
                  </article>
                ))}
              </section>
            </>
          )}
          {tab === "Model registry" && (
            <section className={sheet}>
              <h2 className="font-display text-xl font-bold">CPU-trained model registry</h2>
              <p>
                Calibration is evaluated on later dates and separately on unseen content revisions.
              </p>
              {!data.registry.length && <p>No current consent-filtered training runs.</p>}
              {data.registry.map((run) => (
                <details key={run.day} className={sheet} open={run === current || undefined}>
                  <summary className="min-h-11 cursor-pointer font-bold">
                    {run.day} · {run.version} · {run.fingerprint.slice(0, 12)}
                  </summary>
                  {run.report && <p>{run.report.examples} settled content cohorts</p>}
                  {run.report?.time && (
                    <div className="mt-3 space-y-1 border-t border-line pt-2">
                      <h3 className="font-bold">
                        Completion time ·{" "}
                        {run.report.time.healthy
                          ? "passed shadow gates"
                          : "insufficient or below baseline"}
                      </h3>
                      {(
                        [
                          [run.report.time.temporal, "Later dates"],
                          [run.report.time.unseen, "Unseen content"],
                        ] as const
                      ).map(([m, label]) => (
                        <p key={label}>
                          {label} ·{" "}
                          {m
                            ? `${m.n} measured completions · quantile loss ${m.pinball.toFixed(3)} vs ${m.baseline.toFixed(3)}`
                            : "insufficient evidence"}
                        </p>
                      ))}
                    </div>
                  )}
                  {Object.entries(run.metrics).map(([target, metric]) => (
                    <div key={target} className="mt-3 space-y-1 border-t border-line pt-2">
                      <h3 className="font-bold capitalize">
                        {target} ·{" "}
                        {metric.healthy ? "passed shadow gates" : "insufficient or below baseline"}
                      </h3>
                      {metric.drift !== null && (
                        <p>Held-out traffic mix shift {percent(metric.drift)}</p>
                      )}
                      {(
                        [
                          [metric.temporal, "Later dates"],
                          [metric.unseen, "Unseen content"],
                        ] as const
                      ).map(([m, label]) => (
                        <p key={label}>
                          {label} ·{" "}
                          {m
                            ? `${m.n} observations · Brier ${m.brier.toFixed(3)} vs ${m.baseline.toFixed(3)} · log loss ${m.logLoss.toFixed(3)} · calibration gap ${percent(m.calibrationGap)}`
                            : "insufficient evidence"}
                        </p>
                      ))}
                    </div>
                  ))}
                </details>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
