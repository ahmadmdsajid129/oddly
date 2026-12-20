"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { KeepButton } from "@/components/orbit/KeepButton";
import { TwinHello } from "@/components/orbit/TwinHello";
import { ArrowRight, Check, Sprout, Ticket, Globe2 } from "lucide-react";

type Round = {
  kind: string;
  title: string;
  prompt: string;
  options: string[];
  choice?: number;
  result?: string;
  preview?: string;
};
type Board = {
  games: Round[];
  locked?: boolean;
  small?: boolean;
  reunion?: number;
  flowers?: number;
  sync?: number | null;
  subjects?: { name: string; percent: number }[];
  capsules?: { opens: string; message: string }[];
  stamps?: string[];
  wrapped?: { days: number; questions: number; pairs: number; perfect: number }[];
};

function Garden({ flowers }: { flowers: number }) {
  return (
    <svg
      viewBox="0 0 300 84"
      className="w-full text-ink"
      role="img"
      aria-label={flowers + " flowers grown together"}
    >
      <path d="M5 78 Q150 68 295 78" stroke="currentColor" fill="none" strokeWidth="2" />
      {Array.from({ length: Math.min(9, flowers) }, (_, i) => {
        const x = 22 + i * 32,
          y = 22 + ((i * 17) % 30);
        return (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <path d={"M0 0V" + (74 - y)} stroke="currentColor" strokeWidth="2" />
            <ellipse
              cx="-6"
              cy="17"
              rx="8"
              ry="4"
              transform="rotate(25 -6 17)"
              className="fill-mint"
            />
            <circle cx="-5" r="9" className="fill-violet" />
            <circle cx="5" r="9" className="fill-coral" opacity=".8" />
            <circle r="4" className="fill-sun" />
          </g>
        );
      })}
    </svg>
  );
}
export function Discovery({ id, orbit = false, onRefresh, passportOnly=false }: {passportOnly?:boolean; id: string; orbit?: boolean; onRefresh?: () => void }) {
  const url = "/v1/discovery/" + (orbit ? "orbit/" : "drop/") + encodeURIComponent(id);
  const [board, setBoard] = useState<Board>();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setBoard(undefined);
    setIndex(0);
    fetch(url, { cache: "no-store", signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<Board>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setBoard(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [url, refresh]);
  const game = board?.games[index] ?? board?.games[0];
  const [remember, setRemember] = useState(false);
  useEffect(() => {
    setRemember(false);
    if (!game?.preview) return;
    const timer = window.setTimeout(() => setRemember(true), 3500);
    return () => window.clearTimeout(timer);
  }, [game?.preview]);
  const play = async (choice: number) => {
    if (!game || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: game.kind, choice }),
      });
      if (!r.ok) throw Error();
      setBoard(await r.json());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  if (failed)
    return (
      <Button variant="secondary" onClick={() => reload((x) => x + 1)}>
        Reload activities
      </Button>
    );
  if (!board || !game)
    return (
      <p role="status" className="text-sm text-muted">
        Checking for activities...
      </p>
    );
  const next = board.games.findIndex((g) => g.choice === undefined);
  return (
    <section
      aria-label={orbit ? "Orbit activities" : "After the Drop"}
      className="space-y-4 text-left text-ink w-full"
      onClick={(e) => e.stopPropagation()}
    >
      {!passportOnly&&<>
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold">
          {orbit ? "Our garden" : "More to discover"}
        </h2>
        <Button variant="ghost" size="sm" onClick={() => { onRefresh?.(); reload((x) => x + 1); }} disabled={busy}>
          Refresh
        </Button>
      </header>
      {!orbit&&<Link href="/games" className="flex items-center justify-between gap-3 min-h-11 p-3 font-bold border-2 border-ink rounded-m bg-sun/40 shadow-sticker sticker-press"><span>Ghost Twin & Twin Perception</span><ArrowRight size={18}/></Link>}
      {orbit ? (
        <div className="bg-mint/20 rounded-l p-4">
          <Garden flowers={board.flowers ?? 0} />
          <p className="flex gap-2 items-center text-sm">
            <Sprout aria-hidden size={18} />
            {board.flowers} shared rounds. Each completed round grows a flower.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3 items-center justify-between text-sm">
          <span>
            {board.reunion
              ? "Together again! Previous meetings in 90 days: " + board.reunion
              : board.locked
                ? "Final pair"
                : "Daily pairing at 7 AM IST"}
          </span>
          {board.locked && <><KeepButton dropId={id} className="min-h-[44px]" /><TwinHello dropId={id} /></>}
        </div>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Activities">
        {board.games.map((g, i) => (
          <Button
            key={g.kind}
            variant={i === index ? "primary" : "secondary"}
            size="sm"
            aria-pressed={i === index}
            disabled={busy}
            onClick={() => setIndex(i)}
          >
            {g.choice !== undefined && <Check aria-label="Completed" size={16} />}
            {g.title}
          </Button>
        ))}
      </div>
      <div className="relative isolate overflow-hidden rounded-l bg-lavender p-5 space-y-4">
        <svg
          className="absolute right-0 top-0 -z-10 w-28 opacity-20"
          viewBox="0 0 120 110"
          aria-hidden
        >
          <circle cx="55" cy="32" r="48" className="fill-violet" />
          <circle cx="95" cy="32" r="48" className="fill-mint" />
          <path d="M75 -11 A48 48 0 0 1 75 75 A48 48 0 0 1 75 -11" className="fill-ink" />
        </svg>
        <p className="font-display font-bold text-xs tracking-wide uppercase">{game.title}</p>
        <h3 className="font-display text-xl font-bold leading-tight">{game.prompt}</h3>
        {game.preview && !remember ? (
          <p className="text-lg font-bold" role="status">
            {game.preview}
          </p>
        ) : game.choice === undefined ? (
          <div
            className={
              "grid gap-3 " +
              (game.kind === "crowd" ? "grid-cols-3 sm:grid-cols-5" : "sm:grid-cols-2")
            }
          >
            {game.options.map((option, i) => (
              <Button
                key={i}
                variant="secondary"
                disabled={busy}
                onClick={() => play(i)}
                className="whitespace-normal h-auto min-h-[44px]"
              >
                {game.kind === "colour" && (
                  <span
                    className={
                      "inline-block size-5 rounded-pill " +
                      ["bg-violet", "bg-coral", "bg-sun", "bg-mint"][i]
                    }
                  />
                )}
                {option}
              </Button>
            ))}
          </div>
        ) : (
          <div aria-live="polite" className="space-y-3">
            <p className="font-semibold">You chose {game.options[game.choice]}</p>
            <p>{game.result}</p>
            {next >= 0 && (
              <Button onClick={() => setIndex(next)}>
                Next activity <ArrowRight size={18} />
              </Button>
            )}
          </div>
        )}
      </div>
      {board.capsules?.map((c) => (
        <div key={c.opens} className="flex justify-between gap-3 text-sm">
          <span>Capsule &middot; {new Date(c.opens).toLocaleDateString()}</span>
          <strong>{c.message}</strong>
        </div>
      ))}
      {orbit && (
        <div className="space-y-2">
          <h3 className="font-display font-bold">Parallel lives</h3>
          {board.subjects?.length ? (
            board.subjects.map((s) => (
              <div className="flex justify-between" key={s.name}>
                <span>{s.name}</span>
                <strong>{s.percent}% alike</strong>
              </div>
            ))
          ) : (
            <p className="text-sm">Compare a subject after five shared questions.</p>
          )}
          {board.sync != null && <p>Telepathy score adjusted for chance &middot; {board.sync}%</p>}
        </div>
      )}
      </>}
      {passportOnly&&!board.wrapped&&<p>Passport unavailable for this Drop.</p>}
      {board.wrapped && (
        <details open={passportOnly||undefined} className="rounded-l border-[2.5px] border-ink bg-paper p-4">
          <summary className="cursor-pointer min-h-[44px] font-display font-bold">
            Your passport &amp; OmeTwin Wrapped
          </summary>
          <div className="flex gap-2 flex-wrap">
            {board.stamps?.map((stamp) => (
              <span
                key={stamp}
                className="inline-flex gap-2 items-center bg-sun text-ink rounded-pill px-3 py-2 text-xs font-bold"
              >
                <Ticket size={16} />
                {stamp}
              </span>
            ))}
          </div>
          <p className="text-xs py-2">Private stamps from the last 90 days through this Drop</p>
          {board.wrapped.map((w) => (
            <div key={w.days}>
              <div key={w.days} className="border-t border-ink/20 py-3">
                <strong>{w.days} days</strong>
                <p>
                  {w.questions} questions &middot; {w.pairs} mutual pairs &middot; {w.perfect}{" "}
                  perfect matches
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const text =
                    "My last " +
                    w.days +
                    " days on OmeTwin: " +
                    w.questions +
                    " questions, " +
                    w.pairs +
                    " mutual matches and " +
                    w.perfect +
                    " perfect matches.";
                  try {
                    if (navigator.share) await navigator.share({ text });
                    else await navigator.clipboard.writeText(text);
                  } catch {
                    /* Cancelled */
                  }
                }}
              >
                Share my {w.days} days
              </Button>
            </div>
          ))}
        </details>
      )}
      {!passportOnly&&!orbit && (
        <nav className="flex gap-5 flex-wrap font-bold text-sm">
          <Link className="min-h-[44px] inline-flex items-center gap-2" href="/globe">
            <Globe2 size={18} />
            Twin Globe
          </Link>
          <Link className="min-h-[44px] inline-flex items-center" href="/history">
            Revisit a Drop
          </Link>
          <Link className="min-h-[44px] inline-flex items-center" href="/orbit">
            My Orbits
          </Link>
        </nav>
      )}
    </section>
  );
}
