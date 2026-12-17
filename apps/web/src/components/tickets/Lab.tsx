import React, { useState, useRef, useEffect } from "react";
import { lab, marks, animals, solve, circleScore, type Puzzle } from "@oddly/shared";
import { button, glyphs } from "./PuzzleBoard";
import { Flourish, Picture } from "./Sketch";

const clues = [
  "Place a dot where you think a stranger will. Every corner counts.",
  "Study the stamps. One disappears. Tap the missing stamp.",
  "Balance the paper beam. Weight × distance must match on both sides.",
  "One strip breaks the pattern. Find it.",
  "Which line is longest? Ignore the arrowheads.",
  "✦   →   ?",
  "Draw a closed moon in one stroke. Make it as round as you can.",
  "Finish the squiggle, then choose what you drew.",
  "Mark the midpoint between the two ink ticks.",
];
const hints = [
  "Your point stays private. Only the gap is shared.",
  "Read the marks aloud from left to right before they vanish.",
  "Multiply the two numbers on the left. Divide by the weight on the right.",
  "Look at the gap between the first and last marks in each row.",
  "Compare the ink shafts from the left edge.",
  "Count forward by the same number of places each time. Wrap around after five.",
  "Start near the edge, draw slowly and return to the first dot.",
  "Add a few strokes. There’s no wrong interpretation.",
  "Move the pencil with the slider. The ticks stay still.",
];
type Props = {
  p: Puzzle;
  busy: boolean;
  submit: (v: number[]) => void;
  help: () => void;
  miss: () => void;
};
export function Lab({ p, busy, submit, help, miss }: Props) {
  const [a, set] = useState(0);
  return <Round key={a} {...{ p, busy, submit, help, miss, a, set }} />;
}
function Round({
  p,
  busy,
  submit,
  help,
  miss,
  a,
  set,
}: Props & { a: number; set: (v: number) => void }) {
  const game = p.game!,
    { k, answer, step, start, weights, lengths, level } = lab(p, a);
  const [v, draw] = useState<number[]>([]),
    [hint, h] = useState(false),
    [error, fail] = useState(false),
    [show, flash] = useState(0),
    [slider, move] = useState(5);
  const active = useRef(false);
  const item = p.left[a]!;
  const pad = k === 8 || k === 14 || k === 15;
  const { memory, hidden } = lab(p, a);
  useEffect(() => {
    if (show !== 1) return;
    const timer = setTimeout(() => flash(2), 4000 - level * 500);
    return () => clearTimeout(timer);
  }, [show, level]);
  function play(proof: number[]) {
    if (solve(p, proof) === null) {
      miss();
      fail(true);
      return;
    }
    submit(proof);
  }
  function trace(e: React.PointerEvent<SVGSVGElement>) {
    if (!active.current || busy) return;
    const box = e.currentTarget.getBoundingClientRect(),
      coord = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100)));
    const xy = [
      coord((e.clientX - box.left) / box.width),
      coord((e.clientY - box.top) / box.height),
    ];
    draw((old) =>
      k === 8
        ? xy
        : old.length >= 256 ||
            (old.length &&
              Math.hypot(old[old.length - 2]! - xy[0]!, old[old.length - 1]! - xy[1]!) < 2)
          ? old
          : [...old, ...xy]
    );
  }
  return (
    <fieldset disabled={busy} className="text-center space-y-3 min-w-0">
      <h2 className="font-display text-2xl font-bold -rotate-2">{game.title}</h2>
      <Flourish />
      <small>
        Level {game.level} &middot; Aim for {game.goal}s
      </small>
      <p className="text-sm font-bold">{clues[k - 8]}</p>
      {k !== 8 && k !== 15 && (
        <div className="flex items-center justify-center gap-4">
          <button className={button} aria-label="Previous page" onClick={() => set((a + 4) % 5)}>
            ←
          </button>
          <b>
            {glyphs[item]} {marks[item]} · {a + 1}/5
          </b>
          <button className={button} aria-label="Next page" onClick={() => set((a + 1) % 5)}>
            →
          </button>
        </div>
      )}
      {pad && (
        <>
          <svg
            aria-label="Drawing paper"
            viewBox="0 0 100 100"
            className="w-full max-w-[260px] touch-none mx-auto bg-paper border-[2.5px] rounded-m border-ink shadow-sticker"
            onPointerDown={(e) => {
              if (!e.isPrimary || busy) return;
              active.current = true;
              fail(false);
              if (k === 14) draw([]);
              e.currentTarget.setPointerCapture(e.pointerId);
              trace(e);
            }}
            onPointerMove={trace}
            onPointerCancel={() => (active.current = false)}
            onPointerUp={() => (active.current = false)}
          >
            {[20, 40, 60, 80].map((y) => (
              <path
                key={y}
                d={"M0 " + y + "h100"}
                stroke="currentColor"
                strokeWidth=".3"
                opacity=".18"
                strokeDasharray="1 2"
              />
            ))}
            {k === 15 && (
              <path
                transform={"rotate(" + (game.seed % 360) + " 50 50)"}
                d="M25 39 Q72 7 54 45T81 59"
                fill="none"
                className="text-coral"
                stroke="currentColor"
                strokeWidth="2"
              />
            )}
            {k === 8 && v.length > 0 ? (
              <circle cx={v[0]} cy={v[1]} r="2" className="text-violet" fill="currentColor" />
            ) : (
              <polyline
                points={v.join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
          </svg>
          {k === 8 ? (
            <details>
              <summary className="min-h-[44px] cursor-pointer">Place with sliders</summary>
              {["Across", "Down"].map((name, i) => (
                <label className="flex min-h-[44px] gap-2 justify-center" key={name}>
                  {name}
                  <input
                    type="range"
                    value={v[i] ?? 50}
                    onChange={(e) =>
                      draw(i ? [v[0] ?? 50, +e.target.value] : [+e.target.value, v[1] ?? 50])
                    }
                  />
                </label>
              ))}
            </details>
          ) : (
            <button
              className={button}
              onClick={() => {
                draw([]);
                fail(false);
              }}
            >
              Fresh sheet
            </button>
          )}
          {k === 15 ? (
            <div className="flex flex-wrap justify-center gap-3">
              {animals.map((name, i) => (
                <button
                  key={i}
                  disabled={v.length < 10}
                  className={button}
                  onClick={() => play([p.left.indexOf(i), ...v])}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : (
            <button
              disabled={!v.length}
              className={button + " !bg-mint ml-2"}
              onClick={() => play(k === 8 ? v : [a, ...v])}
            >
              {k === 8 ? "Seal dot" : "Check moon"}
            </button>
          )}
        </>
      )}
      {k === 9 && (
        <>
          {show === 0 ? (
            <button className={button} onClick={() => flash(1)}>
              Show stamps
            </button>
          ) : (
            <div className="flex gap-2 justify-center text-3xl py-5 bg-paper border-y-2 border-dashed border-ink">
              {memory
                .filter((x) => show === 1 || x !== hidden)
                .map((id) => (
                  <span key={id} aria-label={marks[id]}>
                    {glyphs[id]}
                  </span>
                ))}
            </div>
          )}
          {show === 2 && (
            <div className="flex flex-wrap gap-2 justify-center">
              {p.left.map((id) => (
                <button
                  className={button}
                  key={id}
                  onClick={() => {
                    if (id === hidden) play([a, id]);
                    else {
                      fail(true);
                      miss();
                      flash(0);
                    }
                  }}
                >
                  {marks[id]}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {k === 10 && (
        <>
          <p className="font-bold">
            {weights * (answer + 1)} × 1 = {weights} × ?
          </p>
          <svg
            className="w-full max-w-[288px] mx-auto"
            viewBox="0 0 240 100"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
          >
            <path d="M5 62L235 62M120 62L104 86H136Z" />
            <rect x="86" y="30" width="28" height="32" />
            <rect x={106 + slider * 20} y="30" width="28" height="32" />
            <g stroke="none" fill="currentColor" textAnchor="middle">
              <text x="100" y="51">
                {weights * (answer + 1)}
              </text>
              <text x={120 + slider * 20} y="51">
                {weights}
              </text>
            </g>
          </svg>
          <label className="flex justify-center items-center min-h-[44px] gap-2">
            Distance {slider}
            <input
              type="range"
              min="1"
              max="5"
              value={slider}
              onChange={(e) => move(+e.target.value)}
            />
          </label>
          <button className={button} onClick={() => play([a, slider - 1])}>
            Balance
          </button>
        </>
      )}
      {(k === 11 || k === 12) && (
        <div className="grid gap-2">
          {lengths.map((len, i) => (
            <button
              key={i}
              className={button + " flex items-center justify-around"}
              aria-label={"Row " + (i + 1)}
              onClick={() => play([a, i])}
            >
              {k === 11 ? (
                Array.from({ length: level + 2 }, (_, j) => (
                  <span key={j} className="text-xl">
                    {glyphs[(p.left[i]! + j * step + Number(i === answer && j === level + 1)) % 5]}
                  </span>
                ))
              ) : (
                <svg
                  viewBox="0 0 110 12"
                  className="w-full max-w-[240px] text-violet"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <path
                    d={
                      "M10 6h" +
                      len +
                      "M10 6l" +
                      (i % 2 ? 6 : -6) +
                      " -5M10 6l" +
                      (i % 2 ? 6 : -6) +
                      " 5M" +
                      (len + 10) +
                      " 6l" +
                      (i % 2 ? -6 : 6) +
                      " -5M" +
                      (len + 10) +
                      " 6l" +
                      (i % 2 ? -6 : 6) +
                      " 5"
                    }
                  />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
      {k === 13 && (
        <>
          <div className="font-display text-2xl bg-paper py-6">
            {Array.from({ length: 4 }, (_, i) => 1 + ((start + step * i) % 5)).join("  ·  ")} · ?
          </div>
          <div className="flex justify-center gap-2 flex-wrap">
            {p.left.map((_, i) => (
              <button key={i} className={button} onClick={() => play([a, i])}>
                {i + 1}
              </button>
            ))}
          </div>
        </>
      )}
      {k === 16 && (
        <>
          <svg
            className="mx-auto w-full"
            viewBox="0 0 110 28"
            stroke="currentColor"
            strokeWidth="1.4"
          >
            <path d={"M" + (15 + answer * 10) + " 3v19m40 -19v19"} />
            <path className="text-violet" d={"M" + (slider + 5) + " 3v20"} />
          </svg>
          <input
            className="w-full h-11"
            aria-label="Pencil"
            type="range"
            value={slider}
            onChange={(e) => move(+e.target.value)}
          />
          <button className={button} onClick={() => play([a, slider])}>
            Set pencil
          </button>
        </>
      )}
      {error && (
        <p role="status">
          {k === 14
            ? "Roundness " +
              circleScore(v) +
              "%. Close the loop and aim for " +
              (45 + 10 * level) +
              "%."
            : "Try a different answer."}
        </p>
      )}
      <div>
        <button
          className={button}
          onClick={() => {
            help();
            h(!hint);
          }}
        >
          Hint
        </button>
        {hint && <p className="mt-2 text-sm">{game.hint || hints[k - 8]}</p>}
      </div>
      <Picture item={game.art} className="w-10 mx-auto" />
    </fieldset>
  );
}
