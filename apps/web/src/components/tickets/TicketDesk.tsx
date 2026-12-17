"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  monday,
  discovery,
  solve,
  themes,
  puzzle,
  ticketDay,
  type Point,
  type TicketState,
} from "@oddly/shared";
import { useAuth } from "../providers/AuthProvider";
import { getSyncedNowMs } from "@/lib/server-clock";
import { CardArt, button, restore, save } from "./PuzzleBoard";
import { PuzzleBoard } from "./Games";
import { MindFlip } from "./MindFlip";
import { Picture, Binding } from "./Sketch";
import { Drag } from "./Drag";
import { Book, Seal } from "./Book";
import s from "./game.module.css";

const home = [
  { x: 0, y: 266 },
  { x: 300, y: 18 },
];
export function TicketDesk() {
  const auth = useAuth();
  const [points, set] = useState(home);
  const [active, open] = useState(false);
  const [hint, nudge] = useState(false);
  const owner = auth.account?.id ?? "practice";
  const key = "ot:desk:" + owner;
  useEffect(() => {
    set(restore(key, home, true));
  }, [key]);
  function position(next: Point[]) {
    save(key, next);
    set(next);
  }
  return (
    <>
      <div className={s.desk} data-ticket-desk="">
        {points.map((p, i) => (
          <Drag
            key={i}
            point={p}
            label={(i ? "Coral" : "Violet") + " paper ticket. Drag or tap"}
            desk
            onTap={() => open(true)}
            onDrop={(pos) => {
              const next = points.slice();
              next[i] = pos;
              position(next);
              nudge(true);
              if (Math.hypot(next[0]!.x - next[1]!.x, next[0]!.y - next[1]!.y) < 54) open(true);
            }}
          >
            <CardArt index={i} />
          </Drag>
        ))}
      </div>
      <button
        type="button"
        aria-label="Explore the paper tickets"
        title="Move the tickets"
        onClick={() => open(true)}
        className="relative z-[3] ml-2 text-violet font-bold min-h-[44px] min-w-[44px] text-base"
      >
        {hint ? "Pair ✧" : "✧"}
      </button>
      {active && (
        <Game
          key={owner}
          owner={owner}
          reset={() => {
            position(home);
            nudge(false);
          }}
          close={() => open(false)}
        />
      )}
    </>
  );
}
function Game({ owner, close, reset }: { owner: string; close: () => void; reset: () => void }) {
  const auth = useAuth();
  const guest = owner === "practice";
  const [extra, select] = useState<number | null>(null);
  const [shelf, list] = useState(false);
  const practice = guest || extra !== null;
  const modal = useRef<HTMLDialogElement>(null);
  const [state, set] = useState<TicketState>();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const lock = useRef(false);
  const [today] = useState(() => ticketDay(getSyncedNowMs()));
  const make = (mode: number | null) =>
    puzzle(
      mode === null ? today : monday(today) + mode,
      crypto.getRandomValues(new Uint8Array(24))
    );
  const [demo, deal] = useState(() => make(null));
  const [done, finish] = useState("");
  const start = useRef(Date.now());
  function openGame(mode: number | null) {
    select(mode);
    list(false);
    finish("");
    deal(make(mode));
    start.current = Date.now();
    update(undefined);
    modal.current?.scrollTo(0, 0);
  }
  const board = practice ? demo : state?.puzzle;
  const page = practice ? undefined : state?.pages[0];
  const [stats, update] = useState<{ found: number; solved: number }>();
  useEffect(() => {
    if (done || page?.route != null) modal.current?.scrollTo(0, 0);
    if (!done || demo.day !== today) return;
    const controller = new AbortController();
    fetch("/v1/tickets/today", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (r.ok) update(await r.json());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [done, page?.route]);
  async function send(payload: Record<string, unknown>) {
    if (lock.current || practice) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const response = await fetch("/v1/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload.action === "open" ? payload : { ...payload, day: board?.day }),
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 409) {
        set(undefined);
        fail("A fresh day has started. Open the new ticket.");
        return;
      }
      if (response.status === 401) {
        fail("Your sign-in needs refreshing.");
        void auth.refreshSession();
        return;
      }
      if (!response.ok) throw Error();
      const next: TicketState = await response.json();
      set(next);
      if (next.cooldown) fail("Pause a moment between moves.");
      if (
        payload.action === "half" &&
        payload.answer !== undefined &&
        !next.coop.find((o) => o.id === payload.orbit)?.answered
      )
        fail("Try the symbol your Twin sent.");
    } catch {
      fail("Could not sync. Reopen to check your ticket.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!practice) void send({ action: "open" });
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  useEffect(() => {
    if (practice || !state || (!state.seeking && !state.coop.some((o) => o.sent && !o.complete)))
      return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void send({ action: "open" });
    }, 15000);
    return () => clearInterval(id);
  }, [state, practice]);
  function play(proof: number[]) {
    if (practice) {
      const route = solve(demo, proof);
      if (route !== null)
        finish(
          discovery({ day: demo.day, route }) +
            " in " +
            ((Date.now() - start.current) / 1000).toFixed(1) +
            "s"
        );
    } else void send({ action: "move", proof });
  }
  return (
    <dialog
      aria-label="Hidden Twin"
      ref={modal}
      onCancel={close}
      className={
        s.modal +
        " text-center rounded-l bg-cream border-[2.5px] border-ink shadow-sticker px-3 sm:px-5 pb-5"
      }
    >
      <div className="flex items-center justify-between sticky top-0 bg-cream z-10 py-2 mb-4 border-b-2 border-dashed border-ink">
        <span className="font-display text-xs uppercase tracking-widest font-bold -rotate-2 px-2 py-1 bg-mint border-2 border-ink">
          Hidden Twin · {shelf ? "Sketchbook" : practice ? "Practice" : "Daily"}
        </span>
        <Binding />
        <button className={button} onClick={close} aria-label="Close tickets">
          ×
        </button>
      </div>
      <div className="space-y-3">
        {!practice && error && (
          <div role="alert">
            {error}{" "}
            <button className={button} disabled={busy} onClick={() => send({ action: "open" })}>
              Reopen
            </button>
          </div>
        )}
        {!board && busy && <p role="status">Unfolding your tickets…</p>}
        {shelf ? (
          <div className="grid grid-cols-2 gap-3">
            <p className="col-span-2 text-sm">Pick a practice page. No streaks or rankings here.</p>
            {themes.map((name, i) => (
              <button
                key={i}
                className={
                  button +
                  " flex flex-col items-center gap-1 " +
                  (i % 2 ? "rotate-1" : "-rotate-1") +
                  (i === 7 ? " !bg-mint" : "")
                }
                onClick={() => openGame(i)}
              >
                <Picture item={i % 5} className="w-12" />
                <small>{["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN", "BONUS"][i]}</small>
                {name}
              </button>
            ))}
          </div>
        ) : extra === 7 ? (
          <MindFlip />
        ) : done ? (
          <div className={s.win + " space-y-3"} role="status">
            <Seal />
            <div className="flex justify-center gap-3" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <i
                  key={i}
                  className={
                    "size-3 rounded-pill border-2 border-ink " +
                    (i === 2 ? "bg-mint" : i < 2 ? "bg-violet" : "bg-coral")
                  }
                  style={{ animationDelay: i * 110 + "ms" }}
                />
              ))}
            </div>
            {stats && (
              <p>
                {stats.found} discovered / {stats.solved} solved by signed-in players today
              </p>
            )}
            <h2 className="text-2xl font-bold">You found it!</h2>
            <p>{done}</p>
            {guest && (
              <>
                <p>Sign in for daily rarity, a streak and a Hidden Twin.</p>
                <button
                  className={button + " !bg-mint"}
                  onClick={() => {
                    close();
                    auth.openLoginModal();
                  }}
                >
                  Sign in
                </button>
              </>
            )}
            <button
              className={button + " ml-3"}
              onClick={() => {
                openGame(extra);
              }}
            >
              Play again
            </button>
          </div>
        ) : board && page?.route == null ? (
          <PuzzleBoard
            key={board.day + "-" + board.salt.join("-")}
            storage={"ot:play:" + owner + ":" + board.day}
            board={board}
            onPlay={play}
            busy={busy}
          />
        ) : null}
        {!practice && !shelf && state && <Book state={state} busy={busy} send={send} />}
        <div className="flex justify-center flex-wrap gap-3 border-t-2 border-dashed border-ink pt-3">
          {!shelf && (
            <button
              disabled={busy}
              className={button}
              onClick={() => {
                list(true);
                modal.current?.scrollTo(0, 0);
              }}
            >
              All 8 games
            </button>
          )}
          {(extra !== null || shelf) && (
            <button className={button} onClick={() => openGame(null)}>
              Today
            </button>
          )}
        </div>
        {!guest && page?.route == null && (
          <p className="text-xs">Daily time runs from first open, including breaks.</p>
        )}
        <button
          className="min-h-[44px] text-sm underline"
          onClick={() => {
            reset();
            close();
          }}
        >
          Return tickets to the edges
        </button>
      </div>
    </dialog>
  );
}
