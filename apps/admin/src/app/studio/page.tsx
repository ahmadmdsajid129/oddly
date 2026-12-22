"use client";
import {
  Blocks,
  Puzzle,
  Binary,
  Copy,
  Orbit,
  ScanEye,
  Trees,
  KeyRound,
  Waves,
  Brain,
  Scale,
  Search,
  Eye,
  Radio,
  Moon,
  PenTool,
  Focus,
  Monitor,
  Smartphone,
  RotateCcw,
  Undo2,
  Redo2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  SlidersHorizontal,
  Play,
  ExternalLink,
  Maximize,
  Minimize,
  Save,
  FlaskConical,
  Dices,
  Check,
  Rocket,
} from "lucide-react";
import { FlowEditor, blank, demo } from "./FlowEditor";
import { SceneEditor, blankScene, exampleScene, emptyWins, exampleWins } from "./SceneEditor";
import {
  FLOW,
  SCENE,
  sceneProject,
  sceneError,
  structuralError,
  projectFile,
  graphError,
  type Graph,
} from "@oddly/shared/tickets";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import {
  week,
  monday,
  ticketDay,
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
const icons = [
  Puzzle,
  Binary,
  Copy,
  Orbit,
  ScanEye,
  Trees,
  KeyRound,
  Blocks,
  Waves,
  Brain,
  Scale,
  Search,
  Eye,
  Radio,
  Moon,
  PenTool,
  Focus,
];
const inks = ["text-mint", "text-sun", "text-lilac", "text-coral"];
const stamp = (n: number) =>
  new Date(n * 86400000).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
const field = "min-h-[44px] p-2 rounded-md border border-line text-tx w-full bg-bg mt-1";
const press =
  "min-h-[44px] min-w-[44px] inline-flex justify-center items-center gap-2 rounded-chip border border-line-strong px-2 font-bold text-sm hover:border-mint disabled:opacity-40 disabled:cursor-not-allowed active:translate-y-0.5";
const card = "p-4 rounded-card bg-s1 border border-line space-y-3 text-sm";
const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const url = "/v1/admin/studio";
export default function Studio() {
  const [data, set] = useState<Data>(),
    [games, deck] = useState<Game[]>([]),
    [index, select] = useState(0),
    [busy, wait] = useState(false),
    [message, note] = useState("");

  const upload = React.useRef<HTMLInputElement>(null);
  const library = React.useRef<HTMLDialogElement>(null);
  const [past, back] = useState<Game[][]>([]),
    [future, ahead] = useState<Game[][]>([]),
    [phone, resize] = useState(false),
    [focus, expand] = useState(false),
    [run, restart] = useState(0),
    [checks, report] = useState<number[]>([]);
  const saved = data?.history[0]?.games ?? data?.live;
  const dirty = !!saved && JSON.stringify(saved) !== JSON.stringify(games);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(next: Game[]) {
    back([...past.slice(-49), games]);
    ahead([]);
    deck(next);
    report([]);
    note("");
  }
  async function load(start?: number, refresh = false) {
    if (!refresh && dirty && !confirm("Discard unsaved edits and switch weeks?")) return;
    wait(true);
    try {
      const r = await fetch(url + (start ? "?week=" + start : ""), { cache: "no-store" });
      if (!r.ok) throw Error("Check your admin sign-in and private API connection.");
      const next: Data = await r.json();
      set(next);
      deck(next.history[0]?.games ?? next.live);
      if (!refresh) select(0);
      back([]);
      ahead([]);
      report([]);
      note("");
    } catch (e) {
      if (refresh) throw Error("Saved. Reload Studio to see the latest version.");
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load(monday(ticketDay(Date.now())) + 7);
  }, []);
  async function action(action: string, rows = games) {
    if (!data || busy) return;
    if (
      ["publish", "rollback"].includes(action) &&
      !confirm("Schedule this edition for " + ticketDate(data.start) + "?")
    )
      return;
    wait(true);
    note(action === "simulate" ? "Testing five routes on 140 boards..." : "Saving edition...");
    report([]);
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
      if (action !== "simulate") await load(data.start, true);
      report(json.tests);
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
    change(games.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  };
  const base = process.env.NEXT_PUBLIC_WEB_URL || "https://oddly-snowy.vercel.app";
  const ActiveIcon = icons[g.kind] ?? Blocks;
  const preview = base + "/playground-preview#" + encodeURIComponent(JSON.stringify(g));
  const last = data.history[0];

  function createScene(demo: boolean) {
    change(
      games.map((v, j) =>
        j !== index
          ? v
          : {
              ...recipe(0, v.seed, v.level),
              kind: SCENE,
              title: (demo ? "Delayed mirror" : "Untitled scene") + " " + names[index],
              scene: demo ? exampleScene : blankScene,
              proofs: demo ? exampleWins : emptyWins(),
            }
      )
    );
  }
  function createGraph(graph: Graph) {
    change(
      games.map((v, j) =>
        j !== index
          ? v
          : {
              ...recipe(0, v.seed, v.level),
              kind: FLOW,
              title: (graph === blank ? "Untitled" : "Split signal") + " " + names[index],
              hint: "",
              graph,
            }
      )
    );
  }
  function download(game: Game) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(game, null, 2)], { type: "application/json" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "OmeTwin-" + ticketDate(data!.start + index) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const duplicate = games.some(
    (v, i) =>
      (v.graph || v.scene) &&
      games.some(
        (w, j) =>
          i !== j &&
          (w.graph || w.scene) &&
          w.title.trim().toLowerCase() === v.title.trim().toLowerCase()
      )
  );
  const issue = g.scene ? structuralError(g.scene) : g.graph ? graphError(g.graph) : "";
  const problem = (v: Game) => (v.scene ? sceneError(v) : v.graph ? graphError(v.graph) : "");
  const broken = games.findIndex((v) => problem(v));
  const bad = games.findIndex(
    (v) =>
      v.title.trim().length < 2 ||
      !Number.isInteger(v.goal) ||
      v.goal < 15 ||
      v.goal > 45 ||
      !Number.isInteger(v.seed) ||
      v.seed < 0 ||
      v.seed > 65535
  );
  const controls = [
    ["simulate", "Run 700 checks", FlaskConical],
    ["draft", "Save draft", Save],
    ["approve", "Approve", Check],
    ["publish", "Publish week", Rocket],
  ] as const;
  return (
    <div className="space-y-4 text-tx">
      <header className="flex flex-wrap gap-3 items-center">
        <div className="mr-auto">
          <div className="flex items-center gap-2 font-mono text-xs text-mint uppercase tracking-widest">
            <Blocks size={18} /> Hidden Twin / {dirty ? "Modified" : (last?.action ?? "Automatic")}{" "}
            {last && "#" + last.id}
          </div>
          <h1 className="font-display text-3xl font-bold">Playground Studio</h1>
          <Link href="/studio/engine" className={press+" mt-2 bg-s2 text-mint"}>Open no-code game engine</Link>
          <Link href="/studio/daily" className={press+" mt-2 bg-s2 text-mint"}>Ghost Twin &amp; Twin Perception level workshop</Link>
        </div>
        <div className="flex items-center gap-2">
          <button
            className={press}
            title="Previous week"
            disabled={busy}
            onClick={() => load(data.start - 7)}
          >
            <ChevronLeft />
          </button>
          <strong className="text-sm">
            {stamp(data.start)} &ndash; {stamp(data.start + 6)},{" "}
            {ticketDate(data.start + 6).slice(0, 4)}
          </strong>
          <button
            className={press}
            title="Next week"
            disabled={busy}
            onClick={() => load(data.start + 7)}
          >
            <ChevronRight />
          </button>
        </div>
        {!locked && (
          <button
            className={press + " bg-s2"}
            disabled={busy}
            onClick={() =>
              change(
                week(data.start, crypto.getRandomValues(new Uint16Array(1))[0]!, data.previous)
              )
            }
          >
            <Shuffle size={16} />
            Generate week
          </button>
        )}
      </header>
      <nav
        aria-label="Puzzle timeline"
        className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2"
      >
        {games.map((v, i) => {
          const Icon = icons[v.kind] ?? Blocks;
          return (
            <button
              key={i}
              aria-pressed={index === i}
              onClick={() => select(i)}
              className={
                "text-left p-3 rounded-control border transition-colors hover:border-mint min-w-0 " +
                (i === index ? "bg-s3 border-mint" : "bg-s1 border-line")
              }
            >
              <span className="flex items-center justify-between font-mono uppercase text-xs text-tx2">
                <span>
                  {names[i]} {ticketDate(data.start + i).slice(-2)}
                </span>
                <Icon size={22} className={inks[v.kind % 4]} />
              </span>
              <strong className="block truncate my-2 text-sm" title={v.title}>
                {v.title || "Untitled"}
              </strong>
              <span className="flex items-center gap-1 font-mono text-xs text-tx2">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={
                      "h-1 w-3 rounded-chip " + (n <= v.level ? "bg-violet" : "bg-line-strong")
                    }
                  />
                ))}
                <span className="ml-auto">
                  {checks[i] ? <span className="text-mint">{checks[i]}/100</span> : v.goal + "s"}
                </span>
              </span>
            </button>
          );
        })}
      </nav>
      <div className="flex flex-wrap gap-2 items-center">
        <strong className="mr-auto">Mechanics &middot; {names[index]}</strong>
        <button
          className={press + " text-mint"}
          disabled={busy || locked}
          onClick={() => createGraph(blank)}
        >
          <Blocks size={17} />
          New blank game
        </button>
        <button className={press} disabled={busy || locked} onClick={() => createGraph(demo)}>
          Load branching example
        </button>
        <button className={press} disabled={busy || locked} onClick={() => createScene(false)}>
          New scene
        </button>
        <button className={press} disabled={busy || locked} onClick={() => createScene(true)}>
          Delayed mirror
        </button>
        {g.scene && games.some((v, i) => i !== index && v.scene) && (
          <select
            aria-label="Reuse rules"
            disabled={locked || busy}
            className={press}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const source = games[Number(e.target.value)]?.scene;
              if (!source || !g.scene) return;
              const next = { ...g.scene, rules: [...g.scene.rules, ...source.rules] };
              const reason = structuralError(next);
              if (reason) {
                note("Cannot append rules. " + reason);
                return;
              }
              update({ scene: next });
            }}
          >
            <option value="">Append rules from...</option>
            {games.map((v, i) =>
              i !== index && v.scene ? (
                <option key={i} value={i}>
                  {names[i]} / {v.title}
                </option>
              ) : null
            )}
          </select>
        )}
        {(g.graph || g.scene) && (
          <button
            className={press}
            disabled={!sceneProject.or(projectFile).safeParse(g).success}
            onClick={() => download(g)}
          >
            Export game
          </button>
        )}
        <input
          type="file"
          hidden
          accept=".json"
          ref={upload}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file || locked || busy) return;
            wait(true);
            try {
              if (file.size > 32768) throw Error();
              const imported = sceneProject.or(projectFile).parse(JSON.parse(await file.text()));
              change(games.map((v, j) => (j === index ? imported : v)));
            } catch {
              alert("Choose an OmeTwin game file up to 32 KB with valid blocks and settings.");
            } finally {
              wait(false);
            }
          }}
        />
        <button className={press} disabled={locked || busy} onClick={() => upload.current?.click()}>
          Import game
        </button>
        <button
          className={press}
          disabled={busy || !past.length}
          onClick={() => {
            ahead([games, ...future]);
            deck(past[past.length - 1]!);
            back(past.slice(0, -1));
            report([]);
            note("");
          }}
        >
          <Undo2 size={16} />
          Undo
        </button>
        <button
          className={press}
          disabled={busy || !future.length}
          onClick={() => {
            back([...past, games]);
            deck(future[0]!);
            ahead(future.slice(1));
            report([]);
            note("");
          }}
        >
          <Redo2 size={16} />
          Redo
        </button>
      </div>
      {locked && <p className="text-sm text-sun">Select a future week to create games.</p>}
      {g.scene && (
        <SceneEditor
          key={index + "-" + data.start + "-" + g.seed}
          game={g}
          commit={update}
          locked={busy || locked}
        />
      )}
      {g.graph && (
        <FlowEditor
          key={index + "-" + data.start}
          graph={g.graph}
          locked={busy || locked}
          commit={(graph) => update({ graph })}
        />
      )}
      <div className={"grid gap-4 " + (focus ? "" : "lg:grid-cols-[minmax(0,1fr)_320px]")}>
        <section className="rounded-card overflow-hidden border border-line-strong bg-s1 flex flex-col">
          <div className="flex flex-wrap items-center gap-1 p-2 border-b border-line">
            <strong className="mr-auto flex gap-2 items-center text-sm px-2">
              <Play size={16} className="text-mint" />
              Playtest &middot; {names[index]}
            </strong>
            {[Monitor, Smartphone].map((Icon, i) => (
              <button
                key={i}
                className={press + (phone === !!i ? " bg-s3 text-mint" : "")}
                aria-pressed={phone === !!i}
                title={i ? "Phone width" : "Desktop width"}
                onClick={() => resize(!!i)}
              >
                <Icon size={18} />
              </button>
            ))}
            <button className={press} title="New board" onClick={() => restart(run + 1)}>
              <RotateCcw size={17} />
            </button>
            <button
              className={press}
              title={focus ? "Show inspector" : "Hide inspector"}
              onClick={() => expand(!focus)}
            >
              {focus ? <Minimize size={17} /> : <Maximize size={17} />}
            </button>
            <a
              className={press}
              title="Play in new tab"
              href={issue ? undefined : preview}
              aria-disabled={!!issue}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={17} />
            </a>
          </div>
          <div className="relative grid place-items-center bg-bg py-4 px-1 sm:px-4 flex-1">
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full text-line-strong pointer-events-none"
            >
              <defs>
                <pattern id="studiodots" width="20" height="20" patternUnits="userSpaceOnUse">
                  <circle cx="10" cy="10" r="1" fill="currentColor" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#studiodots)" />
            </svg>
            {issue ? (
              <p className="relative max-w-xs text-center text-sun">{issue}</p>
            ) : (
              <iframe
                key={index + "-" + run}
                title="Playable unranked puzzle"
                src={preview}
                className={
                  "relative border-2 border-lilac rounded-card w-full " +
                  (phone ? "max-w-[375px]" : "max-w-[540px]")
                }
                style={{ height: focus ? 720 : 550 }}
              />
            )}
          </div>
          <footer className="flex justify-between gap-2 px-4 py-3 text-xs text-tx2 font-mono">
            <span>UNRANKED / No saves</span>
            <span>
              {skills[g.kind] ?? "Custom"} &middot; {g.goal}s
            </span>
          </footer>
        </section>
        {!focus && (
          <section className={card}>
            <div className="flex items-center gap-1">
              <h2 className="flex mr-auto gap-2 items-center font-bold">
                <SlidersHorizontal size={17} className="text-lilac" />
                Inspector
              </h2>
            </div>
            <fieldset
              disabled={locked || busy}
              className="grid grid-cols-2 gap-3 text-xs text-tx2 disabled:opacity-70"
            >
              <div className="col-span-2">
                Mechanic library
                <button
                  className={press + " mt-1 w-full bg-s2 text-tx"}
                  onClick={() => library.current?.showModal()}
                >
                  <ActiveIcon size={20} className="text-mint" />
                  <span className="mr-auto">
                    {g.scene ? "Custom scene" : g.graph ? "Custom graph" : themes[g.kind]}
                  </span>
                  <Blocks size={16} />
                </button>
                <dialog
                  ref={library}
                  className="bg-bg text-tx border border-line-strong rounded-card p-4 w-full max-w-3xl m-auto backdrop:bg-bg"
                >
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h2 className="text-xl font-bold">Mechanic library</h2>
                      <p className="text-tx2">
                        Replace {names[index]} with a fresh puzzle or swap two scheduled days.
                      </p>
                    </div>
                    <button className={press} onClick={() => library.current?.close()}>
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {themes.map((title, i) => {
                      if (i === 7) return null;
                      const Icon = icons[i] ?? Blocks,
                        slot = games.findIndex((x) => x.kind === i);
                      return (
                        <button
                          key={i}
                          className={
                            "text-left p-3 border rounded-control hover:border-mint " +
                            (slot === index ? "bg-s3 border-mint" : "bg-s1 border-line")
                          }
                          aria-pressed={slot === index}
                          onClick={() => {
                            if (slot < 0)
                              change(
                                games.map((v, j) => (j === index ? recipe(i, g.seed, g.level) : v))
                              );
                            else if (slot !== index)
                              change(
                                games.map((v, j) =>
                                  j === index ? games[slot]! : j === slot ? g : v
                                )
                              );
                            library.current?.close();
                          }}
                        >
                          <span className="flex flex-wrap gap-1 items-center justify-between text-tx2">
                            <Icon className={inks[i % 4]} size={26} />
                            {skills[i]}
                          </span>
                          <strong className="block my-2 text-sm">{title}</strong>
                          <span className="font-mono text-mint">
                            {slot === index
                              ? "Selected"
                              : slot < 0
                                ? "Use puzzle"
                                : "Swap with " + names[slot]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </dialog>
              </div>
              <label className="col-span-2">
                Page title
                <input
                  className={field}
                  maxLength={45}
                  value={g.title}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <div role="group" aria-label="Difficulty">
                {g.graph || g.scene ? "Difficulty label" : "Difficulty"}
                <div className="flex mt-1">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      className={press + " flex-1 " + (g.level === n ? "bg-s3 text-mint" : "")}
                      aria-pressed={g.level === n}
                      onClick={() => update({ level: n })}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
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
                Seed
                <div className="flex items-end">
                  <input
                    className={field + " min-w-0"}
                    type="number"
                    min="0"
                    max="65535"
                    value={g.seed}
                    onChange={(e) => update({ seed: +e.target.value })}
                  />
                  <button
                    className={press}
                    title="Randomise seed"
                    onClick={() => update({ seed: crypto.getRandomValues(new Uint16Array(1))[0]! })}
                  >
                    <Dices size={17} />
                  </button>
                </div>
              </label>
              <label className="col-span-2">
                Hint · leave blank for the built-in clue
                <input
                  className={field}
                  placeholder="Use built-in clue"
                  maxLength={120}
                  value={g.hint}
                  onChange={(e) => update({ hint: e.target.value })}
                />
              </label>
            </fieldset>
            <p className="text-xs text-tx2">Target 15&ndash;45s &middot; Seed 0&ndash;65535</p>
          </section>
        )}
      </div>
      <section className={card}>
        <div className="flex flex-wrap gap-2 items-center">
          <div className="mr-auto">
            <h2 className="font-bold">Release console</h2>
            <p className="text-xs text-tx2">5 routes &times; 20 boards &times; 7 days</p>
          </div>
          {controls.map(([a, label, Icon], i) => (
            <button
              key={a}
              className={press + (i === 0 ? " bg-mint text-bg" : i === 1 ? " bg-s3" : "")}
              disabled={
                busy ||
                duplicate ||
                broken >= 0 ||
                bad >= 0 ||
                (i > 0 && locked) ||
                (i > 1 && dirty) ||
                (i === 2 && last?.action !== "draft") ||
                (i === 3 && last?.action !== "approve")
              }
              onClick={() => action(a)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm text-lilac">
          {duplicate
            ? "Give each custom game a different title."
            : broken >= 0
              ? names[broken] + " - " + problem(games[broken]!)
              : bad >= 0
                ? names[bad] +
                  " needs a title of at least two characters, a valid target and a whole-number seed."
                : message ||
                  (locked
                    ? "Read-only week. Select a future Monday to edit."
                    : "Save, approve, then publish before Monday at 7 AM IST.")}
        </p>
      </section>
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
            <button className={press} disabled={busy} onClick={() => change(row.games)}>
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
    </div>
  );
}
