"use client";
import React, { useEffect, useState } from "react";
import {
  FLOW,SCENE,structuralError,
  graphError,
  puzzle,
  solve,
  themes,
  ticketDay,
  discovery,
  type Puzzle,
} from "@oddly/shared";
import { PuzzleBoard } from "@/components/tickets/Games";
import { button } from "@/components/tickets/PuzzleBoard";
export default function Preview() {
  const [p, set] = useState<Puzzle>(),
    [solved, finish] = useState(""),
    [mobile, size] = useState(false);
  const [embedded, embed] = useState(false);
  function reset(fresh = true) {
    try {
      const game = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (
        !Number.isInteger(game.kind) ||
        (game.kind===SCENE?!!structuralError(game.scene):game.kind === FLOW ? !!graphError(game.graph) : !themes[game.kind]) ||
        game.kind === 7 ||
        ![1, 2, 3].includes(game.level) ||
        ![0, 1, 2, 3, 4].includes(game.art) ||
        typeof game.title !== "string" ||
        typeof game.hint !== "string" ||
        !Number.isInteger(game.seed)
      )
        return;
      set((old) => ({
        ...(!fresh && old
          ? old
          : puzzle(ticketDay(Date.now()), crypto.getRandomValues(new Uint8Array(24)))),
        game,
      }));
      finish("");
    } catch {}
  }
  useEffect(() => {
    embed(window.parent !== window);
    reset();
    const sync = () => reset(false);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return (
    <main className="mx-auto p-2 text-center space-y-4">
      {!embedded && (
        <>
          <h1>Studio proof · Unranked · No results saved</h1>
          <button className={button} onClick={() => size(!mobile)}>
            {mobile ? "Desktop" : "Mobile"} preview
          </button>
        </>
      )}
      <section
        className={
          "mx-auto p-2 bg-cream border-[2.5px] border-ink rounded-l shadow-sticker " +
          (mobile ? "max-w-[320px]" : "max-w-[450px]")
        }
      >
        {!p
          ? "Select a page in Mission Control."
          : solved || (
              <PuzzleBoard
                key={JSON.stringify([
                  p.salt,
                  p.game?.kind,
                  p.game?.seed,
                  p.game?.level,
                  p.game?.art,
                  p.game?.graph,
                ])}
                board={p}
                busy={false}
                onPlay={(v) => {
                  const route = solve(p, v);
                  if (route != null) finish("Solved · " + discovery({ ...p, route }));
                }}
              />
            )}
      </section>
      <button className={button} onClick={() => reset()}>
        Shuffle again
      </button>
    </main>
  );
}
