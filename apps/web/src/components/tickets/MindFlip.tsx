import React, { useState } from "react";
import { button } from "./PuzzleBoard";
import { Flourish } from "./Sketch";
const labels = ["Circle", "Triangle", "Square"];
const paths = [
  "M50 6C110 4 106 97 48 94C-8 93 -10 9 50 6Z",
  "M49 6L95 89L6 92Z",
  "M9 9L94 6L91 92L6 94Z",
];
export function MindFlip() {
  const [round, set] = useState<{
    start: number;
    cards: number[][];
    score: number;
    index: number;
    time?: number;
  }>();
  function start() {
    const seed = crypto.getRandomValues(new Uint8Array(24));
    set({
      start: performance.now(),
      cards: Array.from({ length: 8 }, (_, i) => {
        const shape = seed[i]! % 3;
        return [
          shape,
          (shape + 1 + (seed[i + 8]! % 2)) % 3,
          (i + seed[16 + Math.floor(i / 2)]!) % 2,
        ];
      }),
      score: 0,
      index: 0,
    });
  }
  const card = round?.cards[round.index];
  return (
    <section className="space-y-4">
      <h2 className="font-display font-bold text-2xl -rotate-2">Mind flip</h2>
      <Flourish />
      {round && card ? (
        <>
          <p aria-live="polite">
            {round.index + 1} / 8 · <strong>{card[2] ? "Read the WORD" : "Name the SHAPE"}</strong>
          </p>
          <div className="relative mx-auto w-44 rotate-2">
            <svg viewBox="0 0 100 100" role="img" aria-label={labels[card[0]!]}>
              <path d={paths[card[0]!]} fill="none" stroke="currentColor" strokeWidth="3" />
            </svg>
            <b className="absolute inset-x-0 top-1/2 bg-paper -rotate-6 text-xl">
              {labels[card[1]!]}
            </b>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {labels.map((name, i) => (
              <button
                key={i}
                className={button}
                onClick={() =>
                  set({
                    ...round,
                    index: round.index + 1,
                    score: round.score + Number(i === card[card[2]!]),
                    time: (performance.now() - round.start) / 1000,
                  })
                }
              >
                {name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {round && (
            <p role="status" className="font-bold text-lg">
              {round.score}/8 correct in {round.time?.toFixed(1)} seconds
            </p>
          )}
          <p>
            Eight cards. The word and shape disagree. Follow the rule above each card, it can switch
            at any time.
          </p>
          <button className={button + " !bg-mint"} onClick={start}>
            {round ? "Try again" : "Start the clock"}
          </button>
          <p className="text-sm">Practice only · Time and accuracy stay on this device.</p>
        </>
      )}
    </section>
  );
}
