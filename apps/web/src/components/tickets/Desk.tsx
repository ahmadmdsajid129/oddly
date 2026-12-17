"use client";
import React, { useEffect, useState, useRef } from "react";
import { automatic, deckPair, monday, ticketDay, type Point, type Game } from "@oddly/shared";
import { getSyncedNowMs } from "@/lib/server-clock";
import { profile, recognition, colors } from "@oddly/ui-tokens";
import { Drag } from "./Drag";
import { button, CardArt, save, restore } from "./PuzzleBoard";
import s from "./game.module.css";
export type Entry = { day: number; deck: number; pair: number[]; misses: number; games: Game[] };
const edges = [
  { x: 0, y: 244 },
  { x: 300, y: 26 },
  { x: 0, y: 52 },
  { x: 300, y: 218 },
  { x: 0, y: 145 },
  { x: 300, y: 114 },
  { x: 96, y: 295 },
  { x: 227, y: 0 },
];
export function Desk({
  owner,
  launch,
}: {
  owner: string;
  launch: (entry: Entry, reset: () => void) => void;
}) {
  const [data, set] = useState<{ day: number; games: Game[]; pairs: number[][] | null }>(),
    [count, size] = useState(5);
  const [points, place] = useState(edges),
    [picked, pick] = useState<number>(),
    [focus, show] = useState(false),
    [note, tell] = useState(""),
    [joining, join] = useState(false);
  const timer = useRef<number>(),
    wrong = useRef(0);
  const day = data?.day ?? ticketDay(getSyncedNowMs());
  const key = "ot:desk3:" + owner + ":" + day + ":" + count;
  const pair = data?.pairs?.[[5, 6, 8].indexOf(count)];
  useEffect(() => {
    const resize = () => size(innerWidth >= 1100 ? 8 : innerWidth >= 700 ? 6 : 5);
    resize();
    window.addEventListener("resize", resize);
    const ctrl = new AbortController();
    async function load() {
      const today = ticketDay(getSyncedNowMs());
      let d;
      try {
        const res = await fetch("/v1/tickets/desk", { cache: "no-store", signal: ctrl.signal });
        if (res.ok) d = await res.json();
      } catch {}
      if (ctrl.signal.aborted) return;
      if (owner === "practice") {
        const local = "ot:cutouts";
        let b = Array.from(crypto.getRandomValues(new Uint8Array(2)));
        try {
          const prev = JSON.parse(localStorage.getItem(local) || "null");
          if (prev?.day === (d?.day ?? today) && prev.b?.length === 2) b = prev.b;
          localStorage.setItem(local, JSON.stringify({ day: d?.day ?? today, b }));
        } catch {}
        set({
          day: d?.day ?? today,
          games: d?.games ?? automatic(monday(today)),
          pairs: [5, 6, 8].map((n) => deckPair(b, n)),
        });
      } else if (d?.pairs) set(d);
      else tell("Could not load today’s tickets. Refresh to retry.");
    }
    void load();
    let tick: number;
    function nextDay() {
      tick = window.setTimeout(
        () => {
          if (!ctrl.signal.aborted) {
            void load();
            nextDay();
          }
        },
        Math.max(1000, (ticketDay(getSyncedNowMs()) + 1) * 86400000 + 5401000 - getSyncedNowMs())
      );
    }
    nextDay();
    if (new URLSearchParams(location.search).has("tickets")) show(true);
    return () => {
      window.clearTimeout(tick);
      ctrl.abort();
      window.clearTimeout(timer.current);
      window.removeEventListener("resize", resize);
    };
  }, [owner]);
  useEffect(() => {
    place(restore(key, edges.slice(0, count), true));
    pick(undefined);
    wrong.current = 0;
    try {
      wrong.current = Number(sessionStorage.getItem(key)) || 0;
    } catch {}
  }, [key, count]);
  function position(next: Point[]) {
    place(next);
    save(key, next);
  }
  function reset() {
    position(edges.slice(0, count));
    pick(undefined);
    tell("");
  }
  function test(a: number, b: number) {
    if (joining || !data || !pair) return;
    pick(undefined);
    if (a === b || !pair.includes(a) || !pair.includes(b)) {
      wrong.current = Math.min(999, wrong.current + 1);
      try {
        sessionStorage.setItem(key, String(wrong.current));
      } catch {}
      tell("Different edges. Look for the tiny face cutouts.");
      show(true);
      return;
    }
    join(true);
    show(true);
    tell("Two halves. One ticket.");
    timer.current = window.setTimeout(
      () => {
        join(false);
        show(false);
        tell("");
        launch({ day, deck: count, pair: [a, b], misses: wrong.current, games: data.games }, reset);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1320
    );
  }
  return (
    <>
      <div
        data-ticket-desk=""
        className={s.desk + " " + (focus ? s.focus : "")}
        data-joining={joining}
      >
        {points.slice(0, count).map((p, i) => (
          <Drag
            key={i}
            point={p}
            desk
            disabled={joining}
            label={
              "Ticket " +
              (i + 1) +
              (pair?.includes(i)
                ? i === pair[0]
                  ? ", left profile cutout"
                  : ", right profile cutout"
                : ", plain edge") +
              (picked === i ? ", selected" : "")
            }
            onTap={() => {
              if (!pair) return;
              show(true);
              if (picked === undefined || picked === i) {
                pick(picked === i ? undefined : i);
                tell("Tap the other half or drag them together.");
              } else test(picked, i);
            }}
            onDrop={(pos) => {
              const next = points.slice();
              next[i] = pos;
              position(next);
              pick(undefined);
              const near = next
                .map((q, j) => ({
                  j,
                  d: Math.hypot((q.x - pos.x) * (innerWidth > 1000 ? 1.5 : 1), q.y - pos.y),
                }))
                .filter((r) => r.j !== i && r.d < 27)
                .sort((a, b) => a.d - b.d)[0];
              if (near) test(i, near.j);
            }}
          >
            <span className="block" data-half={pair?.indexOf(i)} data-picked={picked === i}>
              <CardArt index={i % 2} half={pair?.indexOf(i)} />
            </span>
          </Drag>
        ))}
        {joining && (
          <div className={s.medallion}>
            <svg viewBox="0 0 100 100" className="size-20 mx-auto" aria-hidden="true">
              <path d={profile} fill={colors.violet} />
              <path d={profile} transform="translate(100 0) scale(-1 1)" fill={colors.coral} />
              <path d={recognition} fill={colors.mint} />
            </svg>
            <div className={s.win + " flex gap-2 justify-center"}>
              {[0, 1, 2, 3, 4].map((i) => (
                <i
                  key={i}
                  className="size-3 border-2 border-ink bg-mint rounded-pill"
                  style={{ animationDelay: 520 + 95 * i + "ms" }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="Explore the paper tickets"
        onClick={() => show(!focus)}
        className="relative z-[3] text-violet font-bold min-h-[44px] min-w-[44px]"
      >
        ✧
      </button>
      {focus && (
        <aside
          className={
            s.tip +
            " bg-cream border-[2.5px] border-ink rounded-l shadow-sticker p-3 text-center text-sm"
          }
        >
          <p role="status" className="mb-2">
            {note || "Find the two punched faces. Tap both or slide them together."}
          </p>
          <div className="flex gap-3 justify-center">
            <button className={button} disabled={joining} onClick={reset}>
              Reset
            </button>
            <button
              className={button}
              disabled={joining}
              onClick={() => {
                show(false);
                pick(undefined);
                tell("");
              }}
            >
              Close
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
