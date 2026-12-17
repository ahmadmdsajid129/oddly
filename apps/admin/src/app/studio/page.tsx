"use client";
import React, { useEffect, useState } from "react";
import {
  week,
  type Game,
  themes,
  skills,
  ticketDate,
  recipe,
  animals,
} from "@oddly/shared/tickets";
type Version = { id: string; games: Game[]; actor: string; action: string; created: string };
type Data = {
  start: number;
  today: number;
  history: Version[];
  live: Game[];
  previous: number[];
  stats: {
    day: number;
    starts: number;
    paired: number;
    solved: number;
    seconds: number | null;
    hints: number;
  }[];
};
const field = "min-h-[44px] p-2 rounded-md border border-line text-tx w-full bg-transparent";
const press =
  "min-h-[44px] min-w-[44px] rounded-md border border-line px-3 font-bold text-sm hover:underline disabled:opacity-50";
const card = "p-4 rounded-md border border-line space-y-4";
const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const url = "/v1/admin/studio";
export default function Studio() {
  const [data, set] = useState<Data>(),
    [games, deck] = useState<Game[]>([]),
    [index, select] = useState(0),
    [busy, wait] = useState(false),
    [message, note] = useState("");
  async function load(start?: number) {
    wait(true);
    try {
      const r = await fetch(url + (start ? "?week=" + start : ""), { cache: "no-store" });
      if (!r.ok) throw Error("Check your admin sign-in and private API connection.");
      const next: Data = await r.json();
      set(next);
      deck(next.history[0]?.games ?? next.live);
      select(0);
      note("");
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function action(action: string, rows = games) {
    if (!data || busy) return;
    wait(true);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          monday: data.start,
          games: rows,
          base: data.history[0]?.id ?? "",
        }),
      });
      const json = await r.json();
      if (!r.ok) throw Error(json.message || "Could not save");
      if (action !== "simulate") await load(data.start);
      note(
        action +
          " · " +
          json.tests.reduce((a: number, b: number) => a + b, 0) +
          " solver checks passed across seven pages."
      );
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const g = games[index];
  if (!data || !g)
    return (
      <main>
        <p role="status">{message || "Opening Playground Studio…"}</p>
        <button className={press} onClick={() => load()}>
          Reload
        </button>
      </main>
    );
  const locked = data.start <= data.today;
  const update = (patch: Partial<Game>) => {
    deck(games.map((v, i) => (i === index ? { ...v, ...patch } : v)));
    note("Unsaved changes");
  };
  const base = process.env.NEXT_PUBLIC_WEB_URL || "https://oddly-snowy.vercel.app";
  const preview = base + "/playground-preview#" + encodeURIComponent(JSON.stringify(g));
  const last = data.history[0];
  return (
    <main className="space-y-5 text-tx max-w-6xl">
      <header>
        <p className="text-xs text-tx2">Content / Weekly editions</p>
        <h1 className="font-display text-3xl font-bold">Playground Studio</h1>
        <p>Seven puzzles per week. Pages turn at 7 AM IST. Published weeks lock on Monday.</p>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <button className={press} disabled={busy} onClick={() => load(data.start - 7)}>
          ← Earlier
        </button>
        <strong>
          {ticketDate(data.start)} — {ticketDate(data.start + 6)}
        </strong>
        <button className={press} disabled={busy} onClick={() => load(data.start + 7)}>
          Next week →
        </button>
        {!locked && (
          <button
            className={press}
            disabled={busy}
            onClick={() => {
              deck(week(data.start, crypto.getRandomValues(new Uint16Array(1))[0]!, data.previous));
              note("Generated a local draft excluding last week’s games. Review before saving.");
            }}
          >
            Generate week
          </button>
        )}
      </div>
      {locked && <p>This week is read-only. Choose next week to edit.</p>}
      <p role="status" aria-live="polite">
        {message}
      </p>
      <div className="grid md:grid-cols-[1fr_2fr] gap-4">
        <div className={card}>
          <h2 className="font-bold">Weekly calendar · {last?.action ?? "Automatic"}</h2>
          {games.map((v, i) => (
            <button
              key={i}
              aria-pressed={i === index}
              className={press + " w-full text-left " + (i === index ? "underline" : "")}
              onClick={() => select(i)}
            >
              {names[i]} · {v.title}
              {i === index ? " ←" : ""}
            </button>
          ))}
        </div>
        <section className={card}>
          <div className="flex flex-wrap justify-between items-center">
            <h2 className="font-bold">
              {names[index]} · {skills[g.kind]}
            </h2>
            <a
              className={press + " inline-flex items-center"}
              href={preview}
              target="_blank"
              rel="noreferrer"
            >
              Play preview ↗
            </a>
          </div>
          <fieldset disabled={locked || busy} className="grid sm:grid-cols-2 gap-4 text-sm">
            <label>
              Mechanic library
              <select
                className={field}
                value={g.kind}
                onChange={(e) => update(recipe(Number(e.target.value), g.seed, g.level))}
              >
                {themes.map((t, i) =>
                  i === 7 ? null : (
                    <option
                      key={i}
                      value={i}
                      disabled={games.some((x, j) => j !== index && x.kind === i)}
                    >
                      {t}
                    </option>
                  )
                )}
              </select>
            </label>
            <label>
              Page title
              <input
                className={field}
                maxLength={45}
                value={g.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            <label>
              Difficulty
              <select
                className={field}
                value={g.level}
                onChange={(e) => update({ level: +e.target.value })}
              >
                {[1, 2, 3].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <label>
              Artwork
              <select
                className={field}
                value={g.art}
                onChange={(e) => update({ art: +e.target.value })}
              >
                {animals.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target seconds
              <input
                className={field}
                type="number"
                min="15"
                max="45"
                value={g.goal}
                onChange={(e) => update({ goal: +e.target.value })}
              />
            </label>
            <label>
              Shuffle seed
              <input
                className={field}
                type="number"
                min="0"
                max="65535"
                value={g.seed}
                onChange={(e) => update({ seed: +e.target.value })}
              />
            </label>
            <label className="sm:col-span-2">
              Hint · leave blank for the built-in clue
              <input
                className={field}
                maxLength={120}
                value={g.hint}
                onChange={(e) => update({ hint: e.target.value })}
              />
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            {["simulate", "draft", "approve", "publish"].map((a, i) => (
              <button
                key={a}
                className={press}
                disabled={
                  busy ||
                  (i > 0 && locked) ||
                  (i === 2 && last?.action !== "draft") ||
                  (i === 3 && last?.action !== "approve")
                }
                onClick={() => action(a)}
              >
                {["Test 700 solutions", "Save draft", "Approve", "Publish week"][i]}
              </button>
            ))}
          </div>
          <p className="text-sm">
            The simulator checks five routes across twenty boards per day. Use real completion times
            below to tune difficulty.
          </p>
        </section>
      </div>
      <section className={card}>
        <h2 className="font-bold">Scheduled edition and results</h2>
        {data.live.map((v, i) => {
          const stat = data.stats.find((t) => t.day === data.start + i);
          return (
            <p key={i}>
              {names[i]} · {v.title} · target {v.goal}s{" "}
              {stat && (
                <>
                  {" "}
                  / {stat.starts} opened / {stat.solved} solved / {stat.seconds ?? "—"}s average /{" "}
                  {stat.hints} used hints / {stat.paired} paired players
                </>
              )}
            </p>
          );
        })}
      </section>
      <section className={card}>
        <h2 className="font-bold">Version history</h2>
        <p>
          Use the version number in{" "}
          <a href="/qa" className="underline">
            Test Playground
          </a>{" "}
          for a private run with invited players.
        </p>
        {data.history.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center gap-2">
            <span>
              #{row.id} {row.action} · {row.actor} · {new Date(row.created).toLocaleString()}
            </span>
            <button className={press} onClick={() => deck(row.games)}>
              Inspect
            </button>
            {!locked && row.action === "publish" && (
              <button
                className={press}
                disabled={busy}
                onClick={() => action("rollback", row.games)}
              >
                Restore published week
              </button>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
