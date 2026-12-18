import {FlowBoard} from "./FlowBoard";
import {SceneBoard} from "./SceneBoard";
import {SCENE,FLOW} from "@oddly/shared";
import { Picture as Stamp } from "./Sketch";
import { Lab } from "./Lab";
import React, { useState } from "react";
import {
  animals,
  gameOf,
  ink,
  marks,
  mirror,
  riddles,
  shifts,
  solve,
  themes,
  tilt,
  type Puzzle,
} from "@oddly/shared";
import { triggerHaptic } from "@/lib/sound-haptics";
import { button, glyphs } from "./PuzzleBoard";
import { Plate, Flourish } from "./Sketch";

const clues = [
  "Turn the scraps until one picture fits together.",
  "Pick one word from each strip to answer the clue.",
  "Turn the violet print and slide it onto the ink drawing.",
  "Trace a five-point star in one stroke. Finish where you started.",
  "Find two identical prints in the same row. Watch for reflections.",
  "Five sketches escaped into the woods. Pick one and name it.",
  "Start on any stamp. Move clockwise twice, one hop per punch.",
];
const hints = [
  "Each tap turns a scrap a quarter turn clockwise. Look for broken lines.",
  "Read the sentence as a conversation between the two words.",
  "Try the three middle positions on each slider. Look for a face or stem.",
  "Skip one stamp each time. Keep going the same way.",
  "Check the corner ink dot as well as the drawing.",
  "Look between the branches and below the waterline.",
  "Count the dots on the first strip, then the second. Don’t count the stamp you’re on.",
];
const coords = Array.from({ length: 5 }, (_, i) => [
  50 + 37 * Math.sin(i * Math.PI * 0.4),
  50 - 37 * Math.cos(i * Math.PI * 0.4),
]);
const hide = [
  [18, 27],
  [52, 17],
  [82, 40],
  [35, 58],
  [65, 80],
];
const style = (on: boolean) => button + " " + (on ? "!bg-mint" : "");
export function PuzzleBoard({
  board: p,
  busy,
  onPlay,
}: {
  board: Puzzle;
  storage?: string;
  busy: boolean;
  onPlay: (proof: number[], tries?: number, hinted?: boolean) => void;
}) {
  const g = p.game?.kind ?? gameOf(p.day);
  const tries = React.useRef(1),
    used = React.useRef(false);
  const [a, choose] = useState(0),
    [v, set] = useState<number[]>([]),
    [hint, reveal] = useState(false),
    [miss, wrong] = useState(false);
  if(g===SCENE&&p.game?.scene)return <SceneBoard key={JSON.stringify(p.game)} game={p.game} busy={busy} onPlay={onPlay}/>;
  if(g===FLOW)return <FlowBoard board={p} busy={busy} onPlay={onPlay}/>;
  if (g >= 8)
    return (
      <Lab
        p={p}
        busy={busy}
        submit={(v) => onPlay(v, tries.current, used.current)}
        help={() => (used.current = true)}
        miss={() => tries.current++}
      />
    );
  const item = p.left[a]!,
    [x, y, r] = ink(p, item) as [number, number, number];
  function change(next: number[]) {
    set(next);
    wrong(false);
  }
  function update(i: number, n: number) {
    const next = v.slice();
    next[i] = n;
    change(next);
  }
  function check(proof: number[]) {
    if (solve(p, proof) === null) {
      tries.current++;
      wrong(true);
      if (g >= 3) set([]);
      return;
    }
    triggerHaptic(14);
    onPlay(proof, tries.current, used.current);
  }
  function pick(i: number) {
    if (g === 4 && v.length && Math.floor(v[0]! / 4) === Math.floor(i / 4) && v[0] !== i) {
      check([Math.floor(i / 4), v[0]! % 4, i % 4]);
      return;
    }
    if (g === 4 || g === 5) {
      change([i]);
      return;
    }
    const next = [...v, i];
    if (next.length === (g === 3 ? 6 : 3)) check(next);
    else change(next);
  }
  const turns = [0, 1, 2, 3].map((i) => v[i] ?? 0);
  return (
    <fieldset disabled={busy} className="min-w-0 text-center space-y-3">
      <div>
        <h2 className="font-display font-bold text-2xl -rotate-2">{p.game?.title ?? themes[g]}</h2>
        <Flourish />
        {p.game && (
          <small>
            <Stamp item={p.game.art} className="inline-block w-8" /> Level {p.game.level} &middot;
            Aim for {p.game.goal}s
          </small>
        )}
      </div>
      <p className="text-sm font-bold">{clues[g]}</p>
      {g <= 2 && (
        <div className="flex items-center justify-center gap-4">
          {[-1, 1].map((n) => (
            <React.Fragment key={n}>
              {n === 1 && (
                <span className="text-xs uppercase tracking-widest font-bold">
                  {g === 1 ? "Clue" : animals[item]} · {a + 1}/5
                </span>
              )}
              <button
                className={button}
                aria-label={n === 1 ? "Next sketch" : "Previous sketch"}
                onClick={() => {
                  choose((a + n + 5) % 5);
                  change([]);
                }}
              >
                {n === 1 ? "→" : "←"}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
      {g === 0 && (
        <div className="grid grid-cols-2 gap-2 mx-auto w-full max-w-[222px] -rotate-1">
          {turns.map((t, i) => (
            <button
              key={i}
              aria-label={"Turn scrap " + (i + 1)}
              className={button + " !p-0 overflow-hidden"}
              onClick={() => update(i, (t + 1) % 4)}
            >
              <svg
                className="motion-safe:transition-transform"
                style={{ transform: "rotate(" + 90 * (tilt(p, item, i) + t) + "deg)" }}
                viewBox={[(i % 2) * 60, Math.floor(i / 2) * 60, 60, 60].join(" ")}
              >
                <Plate item={item} />
              </svg>
            </button>
          ))}
        </div>
      )}
      {g === 1 && (
        <>
          <blockquote className="font-bold text-lg rotate-1 py-3 bg-paper border-y-2 border-dashed border-ink">
            “{riddles[item]![0]}”
          </blockquote>
          {[p.right, p.left].map((row, j) => (
            <div key={j} className="flex flex-wrap justify-center gap-2">
              {row.map((id, i) => (
                <button
                  key={i}
                  aria-pressed={v[j] === i}
                  className={style(v[j] === i)}
                  onClick={() => update(j, i)}
                >
                  {riddles[id]![j + 1]}
                </button>
              ))}
            </div>
          ))}
        </>
      )}
      {g === 2 && (
        <>
          <svg className="w-full max-w-[210px] mx-auto" viewBox="-42 -42 204 204">
            <Plate layer={0} item={item} />
            <g
              transform={
                "translate(" +
                (turns[0]! - x) * 12 +
                " " +
                (turns[1]! - y) * 12 +
                ") rotate(" +
                90 * (turns[2]! - r) +
                " 60 60)"
              }
            >
              <Plate layer={1} item={item} />
            </g>
          </svg>
          {["Across", "Down"].map((label, i) => (
            <label className="flex items-center justify-center gap-3 text-sm" key={i}>
              {label}
              <input
                className="h-11 w-1/2 accent-violet"
                type="range"
                min="0"
                max="4"
                value={turns[i]}
                onChange={(e) => update(i, +e.target.value)}
              />
            </label>
          ))}
        </>
      )}
      {g <= 2 && (
        <div className="flex gap-3 justify-center">
          {g === 2 && (
            <button className={button} onClick={() => update(2, (turns[2]! + 1) % 4)}>
              Turn ↻
            </button>
          )}
          <button
            disabled={g === 1 && (v[0] == null || v[1] == null)}
            className={style(true)}
            onClick={() => check([a, ...(g === 1 ? v : turns.slice(0, g === 0 ? 4 : 3))])}
          >
            Check my {g === 1 ? "pair" : "print"}
          </button>
        </div>
      )}
      {g === 6 && (
        <div className="flex justify-center gap-4 font-bold">
          {shifts(p).map((d, i) => (
            <span key={i} className="bg-paper border-dashed border-2 border-ink px-2 py-1">
              {i + 1} ↻ {"● ".repeat(d)}
            </span>
          ))}
        </div>
      )}
      {(g === 3 || g === 6) && (
        <>
          <div className="relative mx-auto w-full max-w-[258px] aspect-square">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="currentColor"
                strokeDasharray="1 3"
              />
              <polyline
                points={v.map((i) => coords[i]!.join(",")).join(" ")}
                stroke="currentColor"
                fill="none"
                strokeWidth="1.5"
              />
            </svg>
            {p.left.map((id, i) => (
              <div
                key={i}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: coords[i]![0] + "%", top: coords[i]![1] + "%" }}
              >
                <button
                  className={style(v.includes(i)) + " !text-lg"}
                  aria-label={marks[id]}
                  onClick={() => pick(i)}
                >
                  {glyphs[id]}
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-center items-center gap-4">
            <span aria-live="polite">
              {v.map((i) => glyphs[p.left[i]!]).join(" ")} {v.length}/{g === 3 ? 6 : 3}
            </span>
            <button className={button} disabled={!v.length} onClick={() => change(v.slice(0, -1))}>
              Undo
            </button>
          </div>
        </>
      )}
      {g === 4 && (
        <div className="grid grid-cols-4 mx-auto gap-2 max-w-[256px]">
          {Array.from({ length: 20 }, (_, i) => {
            const row = Math.floor(i / 4),
              m = mirror(p, row, i % 4);
            return (
              <button
                key={i}
                aria-label={
                  animals[p.left[row]!] +
                  " " +
                  ((i % 4) + 1) +
                  ", dot " +
                  ["top left", "top right", "bottom left"][m]
                }
                aria-pressed={v[0] === i}
                className={style(v[0] === i) + " !p-0"}
                onClick={() => pick(i)}
              >
                <svg
                  viewBox="0 0 120 120"
                  style={{ transform: m === 1 ? "scaleX(-1)" : m === 2 ? "scaleY(-1)" : "" }}
                >
                  <Plate item={p.left[row]!} />
                  <circle cx="14" cy="14" r="6" fill="currentColor" />
                </svg>
              </button>
            );
          })}
        </div>
      )}
      {g === 5 && (
        <>
          <div className="relative mx-auto aspect-square w-full max-w-[290px] bg-paper border-2 border-ink overflow-hidden rounded-m">
            <svg
              viewBox="0 0 300 300"
              className="absolute w-full text-ink"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              {[4, 93, 191, 269].map((i) => (
                <path
                  key={i}
                  transform={"translate(" + i + " 0)"}
                  d="M0 223Q21 140 7 0M22 0Q18 96 63 40Q22 113 23 138L65 104L23 154L28 214M38 74Q65 75 56 55Q37 58 38 74M34 143Q65 152 62 127Q44 126 34 143M12 98Q-11 52 -38 55Q-34 83 12 98"
                />
              ))}
              <path d="M0 218Q55 188 99 205T200 210T300 190M0 250Q65 224 110 242T300 230M30 272Q90 255 159 278T300 256M23 240l15 -24 -2 18 15 -9M250 274l12 -34 1 26 15 -15" />
            </svg>
            {hide.map(([l, t], i) => (
              <div
                key={i}
                style={{ left: l + "%", top: t + "%" }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-1/5"
              >
                <button
                  className={style(v[0] === i) + " !p-0 w-full !rounded-pill"}
                  aria-label={"Inspect sketch " + (i + 1)}
                  aria-pressed={v[0] === i}
                  onClick={() => pick(i)}
                >
                  <svg viewBox="0 0 120 120" className={v[0] === i ? "" : "-rotate-12"}>
                    <path
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      d="M9 84Q36 42 13 22Q51 25 36 45M78 91Q111 96 109 64Q90 65 78 91M57 104Q68 87 85 98M52 10Q73 7 98 31"
                    />{" "}
                    <Plate mono item={p.left[i]!} />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-2 flex-wrap">
            {p.right.map((id, i) => (
              <button
                className={button}
                key={i}
                disabled={!v.length}
                onClick={() => check([v[0]!, i])}
              >
                {animals[id]}
              </button>
            ))}
          </div>
        </>
      )}
      {miss && (
        <p role="status" className="text-sm">
          Try another arrangement.
        </p>
      )}
      <button
        className={button}
        aria-expanded={hint}
        onClick={() => {
          used.current = true;
          reveal(!hint);
        }}
      >
        {hint ? "Hide hint" : "Need a hint?"}
      </button>
      {hint && <p className="text-sm">{p.game?.hint || hints[g]}</p>}
    </fieldset>
  );
}
