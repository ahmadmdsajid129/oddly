"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FlaskConical,
  Monitor,
  Smartphone,
  Play,
  Save,
  Rocket,
  Undo2,
  Redo2,
  Shuffle,
  Copy,
  ExternalLink,
} from "lucide-react";
import { ticketDay, ticketDate } from "@oddly/shared/tickets";
import {
  dailyLevelSchema,
  defaultLevel,
  validateDailyLevel,
  type DailyLevel,
} from "@oddly/shared/daily-games";
import { GhostEditor, PerceptionEditor, press, panel, field } from "./LevelEditors";
type Game = DailyLevel["game"];
type Revision = {
  id: string;
  level: DailyLevel;
  action: string;
  actor: string;
  created_at: string;
};
type Data = {
  today: number;
  day: number;
  game: Game;
  history: Revision[];
  published: { id: string; level: DailyLevel } | null;
  calendar: { day: number; game: Game; action: string }[];
  stats: { day: number; game: Game; players: number; average: number }[];
  level: DailyLevel;
};
type Report = { errors: string[]; checks: number };
const url = "/v1/admin/studio/daily";
export default function DailyStudio() {
  const [data, setData] = useState<Data>(),
    [level, setLevel] = useState<DailyLevel>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [report, setReport] = useState<Report | null>(null),
    [past, setPast] = useState<DailyLevel[]>([]),
    [future, setFuture] = useState<DailyLevel[]>([]),
    [preview, setPreview] = useState<DailyLevel | null>(null),
    [phone, setPhone] = useState(false);
  const sequence = useRef(0);
  const dirty = !!data && !!level && JSON.stringify(data.level) !== JSON.stringify(level);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function load(game: Game, day?: number, force = false) {
    if (!force && dirty && !confirm("Discard unsaved changes and switch levels?")) return;
    const seq = ++sequence.current;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(`${url}?game=${game}${day !== undefined ? `&day=${day}` : ""}`, {
        cache: "no-store",
      });
      const next = await r.json();
      if (!r.ok) throw Error(next.message ?? "The level could not be loaded.");
      if (seq !== sequence.current) return;
      setData(next);
      setLevel(next.level);
      setPast([]);
      setFuture([]);
      setPreview(null);
      setReport(null);
    } catch (e) {
      if (seq === sequence.current)
        setMessage(e instanceof Error ? e.message : "Unable to load the Studio.");
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load("ghost", ticketDay(Date.now()) + 1, true);
  }, []);
  function checkpoint() {
    if (!level) return;
    setPast((p) => [...p.slice(-39), level]);
    setFuture([]);
  }
  function change(value: DailyLevel, drag = false) {
    if (!drag) checkpoint();
    setLevel(value);
    setReport(null);
    setMessage("");
    setPreview(null);
  }
  function undo() {
    if (!level || !past.length) return;
    setFuture((f) => [level, ...f]);
    setLevel(past.at(-1));
    setPast((p) => p.slice(0, -1));
    setReport(null);
    setPreview(null);
  }
  function redo() {
    if (!level || !future.length) return;
    setPast((p) => [...p, level]);
    setLevel(future[0]);
    setFuture((f) => f.slice(1));
    setReport(null);
    setPreview(null);
  }
  async function action(
    action: "validate" | "draft" | "approve" | "publish" | "rollback",
    candidate = level
  ) {
    if (!data || !candidate || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: data.game,
          day: data.day,
          base: data.history[0]?.id ?? "",
          action,
          level: candidate,
        }),
      });
      const value = await r.json();
      if (!r.ok) {
        if (value.errors) setReport({ errors: value.errors, checks: 0 });
        throw Error(value.message ?? "Level action failed.");
      }
      if (action === "validate") {
        setReport(value);
        setMessage(value.errors.length ? "Validation found issues." : "Server validation passed.");
      } else {
        await load(data.game, data.day, true);
        setReport(value);
        setMessage(
          action === "publish"
            ? "Published for the selected 7 AM IST cycle."
            : action === "rollback"
              ? "Earlier publication restored."
              : action === "approve"
                ? "Approved. Publish this exact revision next."
                : "Draft saved."
        );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  if (!data || !level)
    return (
      <div className={panel}>
        <p role="status">{message || "Opening daily game editors…"}</p>
        {message && (
          <button className={press} onClick={() => void load("ghost", undefined, true)}>
            Retry
          </button>
        )}
        <Link href="/studio" className={press}>
          Hidden Twin Studio
        </Link>
      </div>
    );
  const locked = data.day <= data.today,
    last = data.history[0],
    validation = validateDailyLevel(level),
    valid = !validation.length,
    base = process.env.NEXT_PUBLIC_WEB_URL || "https://oddly-snowy.vercel.app",
    previewUrl = preview
      ? `${base}/playground-preview#${encodeURIComponent(JSON.stringify(preview))}`
      : "";
  const days = Array.from({ length: 7 }, (_, i) => data.day - 3 + i);
  return (
    <div className="text-tx space-y-4 min-w-0">
      <header className="flex flex-wrap gap-3 items-center">
        <Link href="/studio" className={press} aria-label="Back to Hidden Twin Studio">
          <ArrowLeft size={18} />
        </Link>
        <div className="mr-auto">
          <p className="text-xs font-mono text-mint">PLAYGROUND STUDIO / DAILY GAMES</p>
          <h1 className="font-display text-3xl font-bold">Level workshop</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={press}
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify({ level }, null, 2)], { type: "application/json" })
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = level.game + "-level.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export to Game Engine
          </button>
          <button
            className={press + (data.game === "ghost" ? " bg-s2 text-mint border-mint" : "")}
            aria-pressed={data.game === "ghost"}
            onClick={() => load("ghost", data.day)}
            disabled={busy}
          >
            Ghost Twin
          </button>
          <button
            className={press + (data.game === "perception" ? " bg-s2 text-mint border-mint" : "")}
            aria-pressed={data.game === "perception"}
            onClick={() => load("perception", data.day)}
            disabled={busy}
          >
            Twin Perception
          </button>
        </div>
      </header>
      <section className={panel}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className={press}
            aria-label="Previous day"
            disabled={busy}
            onClick={() => load(data.game, data.day - 1)}
          >
            <ArrowLeft size={16} />
          </button>
          <label className="text-sm font-bold">
            Edition date
            <input
              type="date"
              className={field + " ml-2 !w-auto"}
              value={ticketDate(data.day)}
              onChange={(e) => {
                const date = Date.parse(e.target.value);
                if (Number.isFinite(date)) void load(data.game, Math.floor(date / 86400000));
              }}
            />
          </label>
          <button
            className={press}
            aria-label="Next day"
            disabled={busy}
            onClick={() => load(data.game, data.day + 1)}
          >
            <ArrowRight size={16} />
          </button>
          <span className={`font-mono text-xs ml-auto ${locked ? "text-sun" : "text-mint"}`}>
            {locked
              ? "Locked · active or past"
              : dirty
                ? "Unsaved edits"
                : (last?.action ?? "Automatic")}
            {data.published ? ` · Live revision #${data.published.id}` : ""}
          </span>
        </div>
        <nav
          aria-label="Daily level calendar"
          className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2"
        >
          {days.map((day) => (
            <button
              key={day}
              className={
                press +
                " !justify-start !items-start flex-col " +
                (day === data.day ? " border-mint bg-s2" : "bg-bg")
              }
              onClick={() => load(data.game, day)}
              disabled={busy}
            >
              <span>{ticketDate(day).slice(5)}</span>
              <span className="font-mono text-xs text-tx2">
                {data.calendar.find((v) => v.day === day && v.game === data.game)?.action ??
                  "Automatic"}
              </span>
            </button>
          ))}
        </nav>
        <p className="text-xs text-tx2">
          Published editions become available at 7 AM IST. Current and previous days are read-only.
        </p>
      </section>
      <section className={panel}>
        <div className="flex flex-wrap gap-2 items-end">
          <label className="flex-1 min-w-[180px] text-sm font-bold">
            Level title
            <input
              className={field + " mt-1"}
              maxLength={70}
              value={level.title}
              disabled={locked}
              onChange={(e) => change({ ...level, title: e.target.value })}
            />
          </label>
          <button className={press} disabled={locked || !past.length} onClick={undo}>
            <Undo2 size={16} /> Undo
          </button>
          <button className={press} disabled={locked || !future.length} onClick={redo}>
            <Redo2 size={16} /> Redo
          </button>
          <button
            className={press}
            disabled={locked}
            onClick={() =>
              change(defaultLevel(data.game, crypto.getRandomValues(new Uint32Array(1))[0]!))
            }
          >
            <Shuffle size={16} /> New layout
          </button>
          {data.published && (
            <button
              className={press}
              disabled={locked}
              onClick={() => change(data.published!.level)}
            >
              <Copy size={16} /> Copy published
            </button>
          )}
        </div>
      </section>
      {level.game === "ghost" ? (
        <GhostEditor
          key={data.day + data.game}
          level={level}
          onChange={change}
          checkpoint={checkpoint}
          locked={locked}
        />
      ) : (
        <PerceptionEditor
          key={data.day + data.game}
          level={level}
          onChange={change}
          checkpoint={checkpoint}
          locked={locked}
        />
      )}
      <section className={panel}>
        <div className="flex flex-wrap gap-2 items-center">
          <h2 className="font-display text-xl font-bold mr-auto">Validate and publish</h2>
          <button className={press} disabled={busy} onClick={() => action("validate")}>
            <FlaskConical size={16} /> Run server check
          </button>
          <button
            className={press}
            disabled={locked || busy || !dailyLevelSchema.safeParse(level).success}
            onClick={() => action("draft")}
          >
            <Save size={16} /> Save draft
          </button>
          <button
            className={press}
            disabled={locked || busy || dirty || !valid || last?.action !== "draft"}
            onClick={() => action("approve")}
          >
            <Check size={16} /> Approve
          </button>
          <button
            className={press + " bg-s2 text-mint"}
            disabled={locked || busy || dirty || !valid || last?.action !== "approve"}
            onClick={() => action("publish")}
          >
            <Rocket size={16} /> Publish level
          </button>
        </div>
        <div role="status" className="border border-line bg-bg rounded-md p-3 space-y-2">
          <strong className={valid ? "text-mint" : "text-coral"}>
            {valid ? "Level geometry passes local validation" : "Level needs corrections"}
          </strong>
          {[...new Set([...validation, ...(report?.errors ?? [])])].map((error) => (
            <p key={error} className="text-sm text-coral">
              {error}
            </p>
          ))}
          {report && !report.errors.length && (
            <p className="text-sm text-mint">
              Server passed {report.checks}{" "}
              {level.game === "ghost" ? "physics ticks" : "puzzle checks"}.
            </p>
          )}
          {message && <p>{message}</p>}
        </div>
      </section>
      <section className={panel}>
        <header className="flex gap-2 items-center flex-wrap">
          <h2 className="font-display text-xl font-bold mr-auto">Playable preview</h2>
          <button className={press} onClick={() => setPhone((v) => !v)}>
            {phone ? <Monitor size={16} /> : <Smartphone size={16} />}{" "}
            {phone ? "Desktop" : "Mobile"}
          </button>
          <button
            className={press + " bg-s2 text-mint"}
            disabled={!valid}
            onClick={() => setPreview(level)}
          >
            <Play size={16} /> Play preview
          </button>
          {preview && (
            <a href={previewUrl} target="_blank" rel="noreferrer" className={press}>
              <ExternalLink size={16} /> Open tab
            </a>
          )}
        </header>
        {preview ? (
          <iframe
            title="Exact authored daily game preview"
            src={previewUrl}
            className={`block mx-auto w-full border-2 border-line rounded-md ${phone ? "max-w-[375px]" : "max-w-[700px]"}`}
            style={{ height: 680 }}
          />
        ) : (
          <p className="text-sm text-tx2">
            Test this level with the actual player components before approval. Preview results are
            unranked.
          </p>
        )}
      </section>
      <section className={panel}>
        <h2 className="font-display text-xl font-bold">Revision history</h2>
        {data.history.length ? (
          data.history.map((rev) => (
            <div
              key={rev.id}
              className="flex flex-wrap gap-2 items-center py-2 border-b border-line"
            >
              <div className="flex-1 min-w-0">
                <strong>
                  #{rev.id} · {rev.action} · {rev.level.title}
                </strong>
                <p className="text-xs text-tx2 break-all">
                  {rev.actor} · {new Date(rev.created_at).toLocaleString()}
                </p>
              </div>
              <button
                className={press}
                disabled={locked}
                onClick={() => change(dailyLevelSchema.parse(rev.level))}
              >
                Load revision
              </button>
              {rev.action === "publish" && (
                <button
                  className={press}
                  disabled={locked || busy}
                  onClick={() => {
                    if (confirm("Restore this earlier published level for the future date?"))
                      void action("rollback", rev.level);
                  }}
                >
                  Restore published
                </button>
              )}
            </div>
          ))
        ) : (
          <p className="text-sm text-tx2">
            No saved revisions yet. This is an editable starter layout; the existing automatic game
            runs until an authored level is published.
          </p>
        )}
        {data.stats
          .filter((v) => v.game === data.game)
          .map((v) => (
            <p key={v.day} className="text-sm">
              {ticketDate(v.day)} · {v.players} players · mean{" "}
              {data.game === "ghost" ? `${(v.average / 60).toFixed(1)}s` : `${v.average}%`}
            </p>
          ))}
      </section>
    </div>
  );
}
