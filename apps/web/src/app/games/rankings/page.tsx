"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

const games = { perception: "Twin Perception", sprint: "Mind Sprint", duo: "Daily Duo" } as const;
const periods = {
  daily: "Yesterday",
  weekly: "This week",
  season: "This season",
  previous: "Last season",
} as const;
const stampNames: Record<string, string> = {
  season_regular: "Season regular",
  personal_progress: "Personal progress",
  duo_regular: "Duo regular",
};
type Standings = {
  enabled: boolean;
  optedIn: boolean;
  available: boolean;
  population: number | null;
  own: { place: number | null; points: number; attempts: number } | null;
  entries: { alias: string; place: number; points: number; mine: boolean }[];
  stamps: { season: string; stamp: string }[];
  from: string;
  until: string;
  season: { from: string; ends: string };
};
const sheet = "rounded-l border-[2.5px] border-ink bg-paper p-4 shadow-sticker sm:p-6";
const date = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(iso));

export default function GameRankingsPage() {
  const auth = useAuth();
  const [game, setGame] = useState<keyof typeof games>("perception");
  const [period, setPeriod] = useState<keyof typeof periods>("weekly");
  const [response, setResponse] = useState<{ key: string; data: Standings } | null>(null);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const key = `${game}:${period}:${refresh}:${auth.isAuthenticated}`;
  const data = response?.data;
  const current = response?.key === key;

  useEffect(() => {
    const controller = new AbortController();
    setIssue("");
    setAuthNeeded(false);
    void fetch(`/v1/game-rankings?game=${game}&period=${period}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          setResponse(null);
          setAuthNeeded(true);
          return;
        }
        if (!response.ok) throw new Error("Couldn’t load the standings.");
        const next: Standings = await response.json();
        if (!controller.signal.aborted) setResponse({ key, data: next });
      })
      .catch(() => {
        if (!controller.signal.aborted) setIssue("Couldn’t load the standings.");
      });
    return () => controller.abort();
  }, [game, period, key]);

  async function changeConsent(enabled: boolean) {
    setBusy(true);
    setIssue("");
    try {
      const response = await fetch("/v1/game-rankings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok) throw new Error("Couldn’t save your preference.");
      setRefresh((value) => value + 1);
    } catch {
      setIssue("Couldn’t save your preference.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 p-4 pb-28 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/games" className={deskAction} aria-label="Back to Games">
          <ArrowLeft size={18} />
        </Link>
        <DeskSketch kind="passport" className="size-12 -rotate-6" />
        <h1 className="font-display text-3xl font-extrabold">Rankings & seasons</h1>
      </header>
      {issue && (
        <p role="alert">
          {issue}{" "}
          <button className={deskAction} onClick={() => setRefresh((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      {authNeeded && (
        <section className={sheet}>
          <p>Sign in with an age-confirmed account to view the standings.</p>
          {auth.isAuthenticated ? (
            <Link href="/" className={deskAction + " mt-3"}>
              Go to Today
            </Link>
          ) : (
            <button className={deskAction + " mt-3"} onClick={() => auth.openLoginModal()}>
              Sign in
            </button>
          )}
        </section>
      )}
      {!data && !authNeeded && !issue && <p role="status">Opening the standings…</p>}
      {data && (
        <>
          <section className={sheet + " space-y-3"}>
            <h2 className="font-display text-xl font-extrabold">Your season ticket</h2>
            <p>
              {date(data.season.from)} to {date(data.season.ends)} · Ends at 7 AM IST
            </p>
            <p>
              Join to use an anonymous name on boards for future verified daily scores. Duo entries
              require both players to join. Leave anytime to remove your entries.
            </p>
            <button
              className={deskAction + " !bg-sun"}
              disabled={busy || !current || (!data.enabled && !data.optedIn)}
              onClick={() => void changeConsent(!data.optedIn)}
            >
              {data.optedIn ? "Leave rankings" : "Join rankings"}
            </button>
          </section>
          <section className={sheet + " space-y-4"}>
            <h2 className="font-display text-xl font-extrabold">Standings</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 font-bold">
                Game
                <select
                  aria-label="Game"
                  className={deskAction + " w-full !bg-paper"}
                  value={game}
                  onChange={(event) => setGame(event.target.value as keyof typeof games)}
                >
                  {Object.entries(games).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 font-bold">
                Period
                <select
                  aria-label="Period"
                  className={deskAction + " w-full !bg-paper"}
                  value={period}
                  onChange={(event) => setPeriod(event.target.value as keyof typeof periods)}
                >
                  {Object.entries(periods).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              {game === "duo"
                ? "Best verified on-time Duo score in the period."
                : "Total accuracy points from first official daily attempts in the period."}{" "}
              Scores settle at the next Drop. Ties share a place.
            </p>
            {current && data.own && (
              <p className="rounded-m border-2 border-ink bg-mint p-3">
                Your result · {data.own.points} points
                {data.own.place !== null && ` · Place ${data.own.place}`}
              </p>
            )}
            {!current ? (
              <p role="status">Opening the standings…</p>
            ) : !data.enabled ? (
              <p>Rankings are paused.</p>
            ) : data.available ? (
              <>
                <p>
                  {data.population} eligible {game === "duo" ? "pairs" : "players"} · Up to 50
                  entries
                </p>
                <ol className="divide-y divide-dashed divide-ink/50">
                  {data.entries.map((entry) => (
                    <li
                      key={entry.alias}
                      className="flex min-h-11 flex-wrap items-center gap-x-3 py-2"
                    >
                      <span className="w-9 font-extrabold">#{entry.place}</span>
                      <span className="grow">
                        {entry.alias}
                        {entry.mine && " · You"}
                      </span>
                      <strong>{entry.points} pts</strong>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p>The board opens when enough eligible scores have settled.</p>
            )}
          </section>
          <section className={sheet + " space-y-3"}>
            <h2 className="font-display text-xl font-extrabold">Private season stamps</h2>
            {data.stamps.length ? (
              <ul className="flex flex-wrap gap-3">
                {data.stamps.map((stamp) => (
                  <li
                    key={stamp.season + stamp.stamp}
                    className="rounded-m border-2 border-ink bg-lavender px-3 py-2"
                  >
                    {stampNames[stamp.stamp]} · {date(stamp.season)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Earn stamps by playing on seven days, improving your average accuracy in the second
                half, or finishing on-time Duos on three days. Stamps arrive after the season ends.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
