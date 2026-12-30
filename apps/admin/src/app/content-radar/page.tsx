"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Row = {
  day: string;
  surface: string;
  content_key: string;
  mode: string;
  participants: number;
  exposed: number | null;
  started: number | null;
  completed: number | null;
  shared: number | null;
  replayed: number | null;
  returned: number | null;
  ratings: number | null;
  mean_rating: number | null;
  duration_band_p50: number | null;
  accuracy_band_p50: number | null;
  updated_at: string;
};
const labels: Record<string, string> = {
  drop: "Daily Drop",
  coincidence: "Final Coincidence",
  ghost: "Ghost Twin",
  perception: "Twin Perception",
  hidden: "Hidden Twin",
  duo: "Duo Challenges",
  friend: "Friend Compare",
  navigation: "Me navigation",
  engine: "Studio games",
  sprint: "Mind Sprint",
};
const fields = [
  ["exposed", "Presented"],
  ["started", "Started"],
  ["completed", "Completed"],
  ["shared", "Shared reveal"],
  ["replayed", "Replayed"],
  ["returned", "Next-day return"],
  ["ratings", "Ratings"],
] as const;
const control = "min-h-11 rounded-m border border-line px-3 py-2 text-tx";
export default function ContentRadar() {
  const [data, setData] = useState<{
    rows: Row[];
    hasMore: boolean;
    latest?: { day: string; finished_at: string } | null;
  } | null>(null);
  const [detail, setDetail] = useState(false),
    [day, setDay] = useState(""),
    [page, setPage] = useState(0),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setData(null);
    const query = new URLSearchParams({ detail: detail ? "yes" : "no", page: String(page) });
    if (day) query.set("day", day);
    fetch("/v1/admin/content-engagement?" + query, { cache: "no-store", signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [detail, day, page, attempt]);
  return (
    <main className="max-w-6xl space-y-5">
      <header>
        <h1 className="font-display text-3xl font-bold text-tx">Content Radar</h1>
        <p className="text-tx2">
          Settled, consented engagement. New daily summaries arrive after 7:15 AM IST.
        </p>
        <Link href="/content-radar/intelligence" className={control+" mt-3 inline-flex items-center"}>
          Forecasts and publishing
        </Link>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          Drop date
          <input
            type="date"
            value={day}
            className={control}
            onChange={(e) => {
              setDay(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <button
          className={control}
          aria-pressed={detail}
          onClick={() => {
            setDetail(!detail);
            setPage(0);
          }}
        >
          {detail ? "Show surface overview" : "Show content revisions"}
        </button>
        <button className={control} onClick={() => setAttempt((n) => n + 1)}>
          Refresh
        </button>
      </div>
      {data && (
        <p className="text-xs text-tx2">
          {data.latest
            ? `Last settled job ${new Date(data.latest.finished_at).toLocaleString()} (Drop ${data.latest.day})`
            : "No completed rollup recorded yet."}
        </p>
      )}
      <p className="text-tx2 text-sm">
        A dash indicates insufficient consenting participants for that measurement. Ratings and
        scores use only verified game records and voluntary feedback.
      </p>
      {error ? (
        <p role="alert">Unable to load the content dashboard. Check your session and retry.</p>
      ) : !data ? (
        <p role="status">Loading settled measurements…</p>
      ) : !data.rows.length ? (
        <section className="border border-line rounded-m p-6">
          <h2 className="font-bold text-lg">Waiting for sufficient activity</h2>
          <p className="text-tx2">
            Daily content summaries will appear when enough consenting players have participated.
          </p>
        </section>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.rows.map((row) => (
            <article
              key={`${row.day}-${row.surface}-${row.content_key}-${row.mode}`}
              className="border border-line rounded-m p-4 space-y-3"
            >
              <header>
                <h2 className="font-bold text-lg">{labels[row.surface] ?? row.surface}</h2>
                <p className="text-sm text-tx2 break-all">
                  {row.day}
                  {detail ? ` · ${row.mode} · ${row.content_key}` : ""}
                </p>
              </header>
              <p className="text-2xl font-bold">
                {row.participants} <span className="text-sm font-normal">participants</span>
              </p>
              <dl className="grid grid-cols-2 gap-2">
                {fields.map(([key, label]) => (
                  <div key={key} className="border border-line p-2 rounded-m">
                    <dt className="text-xs text-tx2">{label}</dt>
                    <dd className="font-bold">{row[key] ?? "—"}</dd>
                  </div>
                ))}
                <div className="p-2">
                  <dt className="text-xs text-tx2">Enjoyment</dt>
                  <dd>{row.mean_rating == null ? "—" : `${row.mean_rating.toFixed(1)}/5`}</dd>
                </div>
                <div className="p-2">
                  <dt className="text-xs text-tx2">Median time band</dt>
                  <dd>
                    {row.duration_band_p50 == null
                      ? "—"
                      : `${2 ** row.duration_band_p50}–${2 ** (row.duration_band_p50 + 1)}s`}
                  </dd>
                </div>
                <div className="p-2">
                  <dt className="text-xs text-tx2">Median accuracy band</dt>
                  <dd>
                    {row.accuracy_band_p50 == null
                      ? "—"
                      : `${row.accuracy_band_p50 * 10}–${Math.min(100, row.accuracy_band_p50 * 10 + 9)}%`}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-tx2">
                Refreshed {new Date(row.updated_at).toLocaleString()}
              </p>
            </article>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button className={control} disabled={page === 0} onClick={() => setPage((n) => n - 1)}>
          Previous
        </button>
        <button className={control} disabled={!data?.hasMore} onClick={() => setPage((n) => n + 1)}>
          Next
        </button>
      </div>
    </main>
  );
}
