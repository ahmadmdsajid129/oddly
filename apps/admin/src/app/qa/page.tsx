"use client";
import { useEffect, useState, useRef } from "react";
import { Button, Card } from "@/components/kit";

type Question = { id: string; lane: string; prompt: string };
type Run = {
  id: string;
  lane: string;
  expires: number;
  day: number;
  locked: boolean;
  ticketSolves?: number;
  members: { label: string; joined: boolean; submitted: boolean }[];
  pairs: {
    a: number;
    b: number;
    score: number;
    reason: string;
    mutual: boolean;
    keeps: number;
    chat: string;
  }[];
  blocks: string[];
};
const field = "border border-line rounded-md p-3 text-tx bg-transparent w-full min-h-[44px]";
const saved = "oddly-private-run";
async function request(path: string, payload?: unknown) {
  const response = await fetch("/v1/admin/qa" + path, {
    cache: "no-store",
    ...(payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(Error(data.message ?? "Mission Control could not reach the QA service."), {
      status: response.status,
    });
  return data;
}
export default function Playground() {
  const [questions, setQuestions] = useState<Question[]>([]),
    [lane, setLane] = useState(""),
    [selected, setSelected] = useState<string[]>([]);
  const [emails, setEmails] = useState(""),
    [run, setRun] = useState<Run>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [edition,setEdition]=useState("")
  const [days, setDays] = useState(1),
    [pair, setPair] = useState("0-1"),
    [copied, setCopied] = useState(false);
  const version = useRef(0);
  function choose(qs: Question[], slug: string) {
    setLane(slug);
    setSelected(
      qs
        .filter((x) => x.lane === slug)
        .slice(0, 5)
        .map((x) => x.id)
    );
  }
  useEffect(() => {
    let stopped = false;
    request("")
      .then((data) => {
        if (!stopped) {
          setQuestions(data.questions);
          choose(data.questions, data.questions[0]?.lane ?? "");
        }
      })
      .catch((e) => setError(e.message));
    const id = localStorage.getItem(saved);
    if (id)
      request("/" + id)
        .then((r) => {
          if (!stopped) setRun(r);
        })
        .catch((e) => {
          if (!stopped && e.status === 404 && localStorage.getItem(saved) === id)
            localStorage.removeItem(saved);
        });
    return () => {
      stopped = true;
    };
  }, []);
  useEffect(() => {
    if (!run || busy) return;
    const id = run.id;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const v = ++version.current;
      try {
        const data = await request("/" + id);
        if (version.current === v) setRun(data);
      } catch (e) {
        if (version.current === v) setError(String(e));
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [run?.id, busy]);
  const allowed = emails.split(/[\s,;]+/).filter(Boolean);
  async function send(action: string) {
    if (busy) return;
    if (
      action === "reset" &&
      !window.confirm("Remove this private run and its test data? Public data stays unchanged.")
    )
      return;
    ++version.current;
    setBusy(true);
    setError("");
    try {
      const data = await request(
        run ? "/" + run.id : "",
        run
          ? {
              action,
              days,
              pair: pair.split("-").map(Number),
              email: action === "invite" ? allowed[0] : undefined,
            }
          : { emails: allowed, lane, questions: selected,edition:edition||undefined }
      );
      if (data.reset) {
        localStorage.removeItem(saved);
        setRun(undefined);
        setPair("0-1");
        setCopied(false);
      } else {
        localStorage.setItem(saved, data.id);
        setRun(data);
      }
      setEmails("");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const link = run ? "https://oddly-snowy.vercel.app/qa/" + run.id : "";
  const address = (
    <label className="block text-sm space-y-2">
      <span>{run ? "Add one Google account" : "Google accounts · up to 20, comma separated"}</span>
      <input
        value={emails}
        onChange={(e) => setEmails(e.target.value)}
        className={field}
        placeholder="tester@example.com"
      />
    </label>
  );
  return (
    <main className="space-y-5 max-w-5xl text-tx">
      <header>
        <p className="text-xs text-tx2">OPERATE / PRIVATE QA</p>
        <h1 className="font-display text-2xl font-bold">Test Playground</h1>
        <p className="text-sm text-tx2">
          Private answers, Hidden Twin tickets, matches and chat expire after 24 hours. Public Drops
          and notifications stay untouched.
        </p>
      </header>
      {error && (
        <p role="alert">
          {error}{" "}
          {error.includes("sign-in") && (
            <a className="inline-flex min-h-[44px] items-center underline" href="/">
              Sign in to Mission Control
            </a>
          )}
        </p>
      )}
      {!run ? (
        <div className="grid lg:grid-cols-2 gap-5">
          <Card>
            <div className="space-y-4">
              <label>
                Lane
                <select
                  className={field}
                  value={lane}
                  onChange={(e) => choose(questions, e.target.value)}
                >
                  {[...new Set(questions.map((q) => q.lane))].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              {address}
 <label className="block text-sm">Studio version ID (optional)
 <input className={field} inputMode="numeric" value={edition} onChange={e=>setEdition(e.target.value)} placeholder="Use today?s published ticket"/>
 Enter a version number from Playground Studio to start on its Monday page and advance through seven games.</label>
              <p className="text-xs text-tx2">
                Start with one account and invite more later. Two distinct accounts must submit to
                lock.
              </p>
              <Button
                disabled={busy || selected.length !== 5 || !allowed.length}
                onClick={() => send("create")}
              >
                Create private Drop
              </Button>
            </div>
          </Card>
          <Card>
            <h2>Published questions · {selected.length}/5</h2>
            <div className="divide-y divide-line max-h-[55vh] overflow-auto">
              {questions
                .filter((q) => q.lane === lane)
                .map((q) => (
                  <label key={q.id} className="flex min-h-[44px] items-center gap-3 text-sm py-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(q.id)}
                      disabled={selected.length === 5 && !selected.includes(q.id)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, q.id]
                            : selected.filter((v) => v !== q.id)
                        )
                      }
                    />
                    {q.prompt}
                  </label>
                ))}
            </div>
          </Card>
        </div>
      ) : (
        <>
          <Card>
            <div className="space-y-3">
              <h2 className="font-display text-xl">
                {run.lane} · Day {run.day} · {run.locked ? "Locked" : "Open"}
              </h2>
              <p className="text-sm">
                Expires {new Date(run.expires).toLocaleString()}. Share this same link with the
                invited testers.
              </p>
              <input
                aria-label="Private player link"
                readOnly
                className={field}
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <div className="flex flex-wrap gap-3 items-center">
                <Button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopied(true);
                    } catch {
                      setError("Select and copy the link above.");
                    }
                  }}
                >
                  {copied ? "Copied" : "Copy invite"}
                </Button>
                <a className="underline" href={link} target="_blank" rel="noreferrer">
                  Open player view ↗
                </a>
              </div>
              {address}
              <Button disabled={busy || allowed.length !== 1} onClick={() => send("invite")}>
                Allow account
              </Button>
            </div>
          </Card>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <h2>
                Check-in · {run.members.filter((m) => m.submitted).length}/{run.members.length}
              </h2>
              <p>
                Hidden Twin &middot; {run.ticketSolves ?? 0} solved. Two ticket solves let you
                advance an empty Drop.
              </p>
              {run.members.map((m) => (
                <div key={m.label} className="flex justify-between py-3 border-b border-line">
                  <span>{m.label}</span>
                  <strong>{m.submitted ? "Submitted" : m.joined ? "Playing" : "Invited"}</strong>
                </div>
              ))}
              {run.pairs.map((p) => (
                <p key={p.a} className="py-2 text-sm">
                  Player {p.a + 1} {p.mutual ? "↔" : "→"} Player {p.b + 1} ·{" "}
                  {Math.round(p.score * 100)}% · {p.reason} · {p.keeps}/2 Keeps · {p.chat}
                </p>
              ))}
            </Card>
            <Card>
              <div className="space-y-4">
                <h2>Run controls</h2>
                <Button
                  disabled={busy || run.locked || run.members.filter((m) => m.submitted).length < 2}
                  onClick={() => send("lock")}
                >
                  Lock submitted pairs now
                </Button>
                <label className="block">
                  Advance private clock
                  <select
                    className={field}
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                  >
                    {[1, 3, 7, 30].map((n) => (
                      <option key={n} value={n}>
                        {n} days
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  disabled={
                    busy ||
                    (!run.locked &&
                      ((run.ticketSolves ?? 0) < 2 || run.members.some((m) => m.submitted)))
                  }
                  onClick={() => send("advance")}
                >
                  Start next Drop
                </Button>
                <p className="text-xs text-tx2">
                  Uses the same questions. Skipped days earn no streak credit.
                </p>
                {run.members.length >= 2 && (
                  <>
                    <select
                      aria-label="Test block pair"
                      className={field}
                      value={pair}
                      onChange={(e) => setPair(e.target.value)}
                    >
                      {run.members.flatMap((a, i) =>
                        run.members.map((b, j) =>
                          i < j ? (
                            <option key={i + "-" + j} value={i + "-" + j}>
                              {a.label} / {b.label}
                            </option>
                          ) : null
                        )
                      )}
                    </select>
                    <Button
                      disabled={busy}
                      variant="secondary"
                      onClick={() => send(run.blocks.includes(pair) ? "unblock" : "block")}
                    >
                      {run.blocks.includes(pair) ? "Remove QA block" : "Simulate block"}
                    </Button>
                  </>
                )}
                <Button disabled={busy} variant="secondary" onClick={() => send("reset")}>
                  Reset private run
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}
    </main>
  );
}
