import React, { useState } from "react";
import { marks, rounds, type Puzzle } from "@oddly/shared";
import { button, glyphs } from "./PuzzleBoard";
import { Picture } from "./Sketch";
export function FlowBoard({
  board: p,
  busy,
  onPlay,
}: {
  board: Puzzle;
  busy: boolean;
  onPlay: (proof: number[], tries?: number, hinted?: boolean) => void;
}) {
  const [proof, write] = useState<number[]>([]),
    [index, advance] = useState(0),
    [entry, input] = useState<number[]>([]),
    [hidden, hide] = useState(false),
    [tries, count] = useState(1),
    [error, warn] = useState(false),
    [hint, help] = useState(false);
  const steps = rounds(p, proof[0] ?? -1),
    step = steps[index],
    echo = step?.op === "echo",
    lights = step?.op === "lights";
  function check(v: number[]) {
    if (!step) return;
    if (v.length !== step.answer.length || v.some((k, i) => k !== step.answer[i])) {
      count(tries + 1);
      warn(true);
      input([]);
      hide(false);
      return;
    }
    const next = [...proof, ...v];
    if (index + 1 === steps.length) {
      onPlay(next, tries, hint);
      return;
    }
    write(next);
    advance(index + 1);
    warn(false);
    input([]);
    hide(false);
  }
  function tap(i: number) {
    warn(false);
    if (!step) {
      write([i]);
      return;
    }
    if (lights) {
      input(entry.includes(i) ? entry.filter((x) => x !== i) : [...entry, i]);
      return;
    }
    const v = [...entry, i];
    if (v.length === step.answer.length) check(v);
    else input(v);
  }
  return (
    <fieldset disabled={busy} className="space-y-4 py-3 text-center">
      <Picture item={p.game!.art} className="mx-auto w-10" />
      <h2 className="font-display text-2xl font-bold break-words">{p.game!.title}</h2>
      {!step ? (
        <p>Choose your starting stamp. Aim for {p.game!.goal}s.</p>
      ) : (
        <>
          <p className="font-bold">
            Round {index + 1} of {steps.length}
          </p>
          {echo ? (
            <>
              <p>{hidden ? "Repeat the pattern in order." : "Remember this pattern."}</p>
              <div className="text-2xl tracking-widest">
                {step.answer.map((a, k) => (
                  <span key={k}>
                    {hidden
                      ? entry[k] === undefined
                        ? "·"
                        : glyphs[p.right[entry[k]!]!]
                      : glyphs[p.right[a]!]}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <>
              <p>
                Start at <strong>{marks[p.right[step.from]!]}</strong>. {step.rules.join(" ")}
              </p>
              <p>
                {lights
                  ? "Light " +
                    step.mask.length +
                    " consecutive stamps starting there. Go right and wrap around."
                  : "Tap the stamp you land on."}
              </p>
            </>
          )}
        </>
      )}
      {echo && !hidden ? (
        <button
          className={button}
          onClick={() => {
            hide(true);
            warn(false);
          }}
        >
          Hide &amp; play
        </button>
      ) : (
        <div className="flex justify-center flex-wrap gap-2">
          {(step ? p.right : [0, 1, 2, 3, 4]).map((id, i) => (
            <button
              key={i}
              aria-label={marks[id]}
              aria-pressed={lights ? entry.includes(i) : undefined}
              className={button + " aria-pressed:bg-mint"}
              onClick={() => tap(i)}
            >
              <span className="text-xl">{glyphs[id]}</span>
              {lights && entry.includes(i) ? "✓" : ""}
            </button>
          ))}
        </div>
      )}
      {lights && (
        <button className={button} onClick={() => check(entry.slice().sort((a, b) => a - b))}>
          Check lights
        </button>
      )}
      {error && <p role="status">Try that round again.</p>}
      {step && (
        <button className={button} onClick={() => help(true)}>
          Hint
        </button>
      )}
      {hint && (
        <p className="break-words">
          {p.game!.hint ||
            (echo
              ? "Say the names aloud before hiding them."
              : "Reflection swaps the outer pair and inner pair. The middle stays put.")}
        </p>
      )}
    </fieldset>
  );
}
