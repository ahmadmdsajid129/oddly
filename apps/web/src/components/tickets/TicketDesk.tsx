"use client";
import React, { useEffect, useRef, useState } from "react";
import { nearest, puzzle, ticketDay, type Point, type TicketState } from "@oddly/shared";
import { useAuth } from "../providers/AuthProvider";
import { getSyncedNowMs } from "@/lib/server-clock";
import { CardArt, PuzzleBoard, button, restore, save } from "./PuzzleBoard";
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
  const practice = owner === "practice";
  const modal = useRef<HTMLDialogElement>(null);
  const [state, set] = useState<TicketState>();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const lock = useRef(false);
  const [demo] = useState(() => puzzle(ticketDay(getSyncedNowMs()), [0, 4, 2, 6, 1, 1, 35, 9]));
  const [done, finish] = useState(false);
  const board = state?.puzzle ?? (practice ? demo : null);
  const page = state?.pages[0];
  const [stats, update] = useState<{ found: number; solved: number }>();
  useEffect(() => {
    if (done || page?.route != null) modal.current?.scrollTo(0, 0);
    if (!done) return;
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
    if (!state || (!state.seeking && !state.coop.some((o) => o.sent && !o.complete))) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void send({ action: "open" });
    }, 15000);
    return () => clearInterval(id);
  }, [state]);
  function play(points: Point[]) {
    if (practice) {
      if (nearest(demo, points[0]!, points[1]!).d <= 3) finish(true);
    } else void send({ action: "move", points });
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
      <div className="flex items-center justify-between sticky top-0 bg-cream z-10 py-2">
        <span className="font-display text-xs uppercase tracking-widest font-bold">
          Hidden Twin · {practice ? "Practice" : "Daily"}
        </span>
        <button className={button} onClick={close} aria-label="Close tickets">
          ×
        </button>
      </div>
      <div className="space-y-3">
        {error && (
          <div role="alert">
            {error}{" "}
            <button className={button} disabled={busy} onClick={() => send({ action: "open" })}>
              Reopen
            </button>
          </div>
        )}
        {!board && busy && <p role="status">Unfolding your tickets…</p>}
        {done ? (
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
            <p>Practice solved. Sign in to get your own arrangement, rarity and daily streak.</p>
            <button
              className={button + " !bg-mint"}
              onClick={() => {
                close();
                auth.openLoginModal();
              }}
            >
              Sign in
            </button>
            <button
              className={button + " ml-3"}
              onClick={() => {
                update(undefined);
                finish(false);
              }}
            >
              Play again
            </button>
          </div>
        ) : board && page?.route == null ? (
          <PuzzleBoard
            key={board.day}
            storage={"ot:play:" + owner + ":" + board.day}
            board={board}
            onPlay={play}
            busy={busy}
          />
        ) : null}
        {state && <Book state={state} busy={busy} send={send} />}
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
