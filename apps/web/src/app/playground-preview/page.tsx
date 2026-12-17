"use client";
import React, { useEffect, useState } from "react";
import { puzzle, solve, themes, ticketDay, discovery, type Puzzle } from "@oddly/shared";
import { PuzzleBoard } from "@/components/tickets/Games";
import { button } from "@/components/tickets/PuzzleBoard";
export default function Preview() {
  const [p, set] = useState<Puzzle>(),
    [solved, finish] = useState(""),
    [mobile, size] = useState(false);
  function reset() {
    try {
      const game = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (
        !Number.isInteger(game.kind) ||
        !themes[game.kind] ||
        game.kind === 7 ||
        ![1, 2, 3].includes(game.level) ||
        ![0, 1, 2, 3, 4].includes(game.art) ||
        typeof game.title !== "string" ||
        typeof game.hint !== "string" ||
        !Number.isInteger(game.seed)
      )
        return;
      set({ ...puzzle(ticketDay(Date.now()), crypto.getRandomValues(new Uint8Array(24))), game });
      finish("");
    } catch {}
  }
  useEffect(() => {
    reset();
  }, []);
  return (
    <main className="mx-auto p-4 text-center space-y-4">
      <h1>Studio proof · Unranked · No results saved</h1>
      <button className={button} onClick={() => size(!mobile)}>
        {mobile ? "Desktop" : "Mobile"} preview
      </button>
      <section
        className={
          "mx-auto p-3 bg-cream border-[2.5px] border-ink rounded-l shadow-sticker " +
          (mobile ? "max-w-[320px]" : "max-w-[450px]")
        }
      >
        {!p
          ? "Select a page in Mission Control."
          : solved || (
              <PuzzleBoard
                key={p.salt.join()}
                board={p}
                busy={false}
                onPlay={(v) => {
                  const route = solve(p, v);
                  if (route != null) finish("Solved · " + discovery({ ...p, route }));
                }}
              />
            )}
      </section>
      <button className={button} onClick={reset}>
        Shuffle again
      </button>
    </main>
  );
}
