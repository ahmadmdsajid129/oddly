import React, { useState } from "react";
import { events, replay, type Game } from "@oddly/shared";
import { button } from "./PuzzleBoard";
export function SceneBoard({
  game,
  busy,
  onPlay,
}: {
  game: Game;
  busy: boolean;
  onPlay: (v: number[], tries: number, hinted: boolean) => void;
}) {
  const s = game.scene!;
  const [moves, record] = useState<number[]>([]),
    [tries, retry] = useState(1),
    [hint, help] = useState(false);
  const state = replay(s, game.seed, moves);
  function act(i: number) {
    const next = [...moves, i];
    if (replay(s, game.seed, next).outcome !== null) {
      onPlay(next, tries, hint);
      return;
    }
    record(next);
  }
  const inputs = events
    .slice(0, 5 + s.objects.length)
    .map((name, i) => ({ name, i }))
    .filter(({ name }) => s.rules.some((r) => r.event === name || r.event === "Every turn"));
  return (
    <section className="space-y-3 text-center">
      <h2 className="font-display font-extrabold text-xl">{game.title}</h2>
      <p className="text-sm">{s.instructions}</p>
      <div className="grid grid-cols-5 mx-auto max-w-[260px] bg-paper border-2 border-ink rounded-m overflow-hidden">
        {Array.from({ length: 25 }, (_, i) => (
          <div
            key={i}
            className="aspect-square flex flex-wrap items-center justify-center border border-dashed border-muted/30"
          >
            {s.objects.map((o, j) =>
              state.v[j * 2]! + 5 * state.v[j * 2 + 1]! !== i ? null : (
                <span key={j} title={o.name} className="font-bold text-xl">
                  {o.shape}
                </span>
              )
            )}
          </div>
        ))}
      </div>
      <p aria-live="polite" className="text-xs font-bold">
        {moves.length === 32 ? "Turn limit reached. Try again." : "Turn " + moves.length + " / 32"}
        {state.queue.length
          ? " · Next timer in " + Math.min(...state.queue.map((t) => t.at - moves.length))
          : ""}
      </p>
      <fieldset
        disabled={busy || moves.length >= 32}
        className="flex flex-wrap gap-2 justify-center"
      >
        {inputs.map(({ name, i }) => (
          <button key={name} className={button} onClick={() => act(i)}>
            {i < 5 ? name : s.objects[i - 5]!.shape + " " + s.objects[i - 5]!.name}
          </button>
        ))}
      </fieldset>
      {hint && <p>{game.hint}</p>}
      <div className="flex flex-wrap gap-2 justify-center">
        <button
          className={button}
          disabled={busy || !moves.length}
          onClick={() => {
            record([]);
            retry(tries + 1);
          }}
        >
          Restart
        </button>
        {game.hint && (
          <button disabled={hint} className={button} onClick={() => help(true)}>
            Hint
          </button>
        )}
      </div>
    </section>
  );
}
