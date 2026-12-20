"use client";
import { useState } from "react";
import { colors as c } from "@oddly/ui-tokens";
import {
  adjacent,
  CIRCUIT_HEIGHT,
  CIRCUIT_WIDTH,
  DUO_GLYPHS,
  DUO_SYMBOLS,
  validDuoInput,
  type DuoPart,
  type DuoResult,
  type DuoInput,
} from "@oddly/shared/duo";
import { deskAction } from "@/components/ui/DeskSketch";
import { ArrowLeft, ArrowRight, Check, Undo2 } from "lucide-react";
export function initialDuo(part: DuoPart): DuoInput {
  return part.kind === "circuit"
    ? [part.start]
    : part.kind === "mirror"
      ? Array(6).fill(-1)
      : part.kind === "words"
        ? Array(5).fill(-1)
        : [];
}
export function validDraft(part: DuoPart, input: DuoInput) {
  if (!Array.isArray(input) || !input.every(Number.isInteger)) return false;
  if (part.kind === "circuit")
    return (
      input.length >= 1 &&
      input.length <= 20 &&
      input[0] === part.start &&
      new Set(input).size === input.length &&
      input.every(
        (v, i) =>
          v >= 0 && v < 20 && !part.blocked.includes(v) && (i === 0 || adjacent(input[i - 1]!, v))
      )
    );
  if (part.kind === "rule") return !input.length || validDuoInput(part, input);
  return (
    input.length === (part.kind === "words" ? 5 : 6) &&
    input.every(
      (v, i) =>
        v >= -1 &&
        v < (part.kind === "words" ? part.prompts[i]!.choices.length : DUO_SYMBOLS.length)
    )
  );
}
function SymbolTile({ value }: { value: number }) {
  return (
    <span aria-hidden className="font-display text-2xl sm:text-3xl leading-none">
      {DUO_GLYPHS[value] ?? "·"}
    </span>
  );
}
function Pattern({ values, label }: { values: number[]; label: string }) {
  return (
    <div aria-label={label} className="grid grid-cols-3 gap-1 max-w-[220px] mx-auto">
      {values.map((v, i) => (
        <div
          key={i}
          className="min-h-11 aspect-square grid place-items-center bg-paper border-2 border-ink rounded-m"
          aria-label={DUO_SYMBOLS[v] ?? "Empty"}
        >
          <SymbolTile value={v} />
        </div>
      ))}
    </div>
  );
}
export function DuoPuzzleCard({
  part,
  input,
  onChange,
  locked,
}: {
  part: DuoPart;
  input: DuoInput;
  onChange: (input: DuoInput) => void;
  locked: boolean;
}) {
  const [cell, setCell] = useState(0),
    [step, setStep] = useState(0),
    [reference, setReference] = useState(true);
  if (part.kind === "circuit") {
    const last = input.at(-1) ?? part.start,
      done = validDuoInput(part, input);
    return (
      <div className="space-y-3">
        <p>
          Connect the two terminals by tapping adjacent open squares. Your Twin routes the other
          half of the circuit.
        </p>
        <div
          className="grid grid-cols-4 gap-2 max-w-sm mx-auto border-2 border-ink bg-lavender rounded-l p-3"
          aria-label="Circuit grid"
        >
          {Array.from({ length: CIRCUIT_WIDTH * CIRCUIT_HEIGHT }, (_, n) => {
            const pos = input.indexOf(n),
              blocked = part.blocked.includes(n),
              previous = input.length > 1 && n === input[input.length - 2],
              open = !blocked && (previous || (!done && pos < 0 && adjacent(last, n)));
            return (
              <button
                key={n}
                className={`min-h-11 min-w-0 aspect-square border-2 rounded-m border-ink font-display font-extrabold flex items-center justify-center sticker-press ${blocked ? "bg-coral/30" : pos >= 0 ? "bg-mint" : n === part.end ? "bg-sun" : "bg-paper"}`}
                disabled={locked || !open}
                aria-label={`Cell ${n + 1}${blocked ? " obstacle" : n === part.start ? " start" : n === part.end ? " end" : pos >= 0 ? " connected" : ""}`}
                onClick={() => onChange(previous ? input.slice(0, -1) : [...input, n])}
              >
                {blocked ? (
                  <span>
                    ×<span className="text-xs">{part.blocked.indexOf(n) + 1}</span>
                  </span>
                ) : n === part.start ? (
                  "S"
                ) : n === part.end ? (
                  "E"
                ) : pos >= 0 ? (
                  pos + 1
                ) : (
                  "·"
                )}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-sm mr-auto">
            {done ? "Circuit connected!" : `${input.length} linked squares`}
          </span>
          <button
            className={deskAction}
            disabled={locked || input.length <= 1}
            onClick={() => onChange(input.slice(0, -1))}
          >
            <Undo2 size={16} />
            Undo
          </button>
          <button className={deskAction} disabled={locked} onClick={() => onChange([part.start])}>
            Reset
          </button>
        </div>
      </div>
    );
  }
  if (part.kind === "mirror")
    return (
      <div className="space-y-4">
        <p>
          {part.reference
            ? "Copy the miniature pattern onto your six paper tiles."
            : "Use the spatial clues to place the six tiles. Your pieces will join your Twin’s pattern."}
        </p>
        {part.reference ? (
          <div className="border-2 border-dashed border-ink bg-lavender rounded-l p-3 space-y-2">
            <div className="flex justify-between items-center gap-2">
              <h3 className="font-bold">Miniature reference</h3>
              <button className={deskAction} onClick={() => setReference(!reference)}>
                {reference ? "Hide" : "Peek again"}
              </button>
            </div>
            {reference && <Pattern values={part.reference} label="Reference pattern" />}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {part.clues?.map((clue) => (
              <p
                key={clue}
                className="border-2 border-ink rounded-m p-2 bg-sun/30 font-bold text-sm"
              >
                {clue}
              </p>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto" aria-label="Your six tiles">
          {input.map((v, i) => (
            <button
              key={i}
              className={`min-h-11 aspect-square rounded-m border-2 border-ink sticker-press font-bold ${cell === i ? "bg-sun" : "bg-paper"}`}
              aria-label={`Tile ${i + 1}: ${DUO_SYMBOLS[v] ?? "empty"}`}
              aria-pressed={cell === i}
              disabled={locked}
              onClick={() => setCell(i)}
            >
              <SymbolTile value={v} />
            </button>
          ))}
        </div>
        <div className="flex justify-center flex-wrap gap-2">
          {DUO_SYMBOLS.map((symbol, i) => (
            <button
              key={symbol}
              aria-label={`Place ${symbol}`}
              className={deskAction + " !bg-lavender"}
              disabled={locked}
              onClick={() => {
                const next = input.map((v, n) => (n === cell ? i : v));
                onChange(next);
                const empty = next.findIndex((v) => v < 0);
                if (empty >= 0) setCell(empty);
              }}
            >
              <SymbolTile value={i} />
              <span className="text-xs">{symbol}</span>
            </button>
          ))}
        </div>
      </div>
    );
  if (part.kind === "rule")
    return (
      <div className="space-y-4">
        <p>
          Find the missing number in your section. Your Twin has a different section of the same
          sequence.
        </p>
        <div className="border-2 border-dashed border-ink bg-lavender rounded-l p-3 font-bold">
          {part.clue}
        </div>
        <div className="grid grid-cols-5 gap-2">
          {part.sequence.map((v, i) => (
            <div
              key={i}
              className={`min-h-11 flex items-center justify-center border-2 border-ink rounded-m text-lg font-display font-extrabold ${v === null ? "bg-sun" : "bg-paper"}`}
            >
              {v === null ? (input[0] ?? "?") : v}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {part.options.map((v) => (
            <button
              key={v}
              className={deskAction + (input[0] === v ? " !bg-mint" : " !bg-paper")}
              disabled={locked}
              aria-pressed={input[0] === v}
              onClick={() => onChange([v])}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    );
  const prompt = part.prompts[step]!;
  return (
    <div className="space-y-3">
      <p>
        Pick one word that feels right for each prompt. Your Twin chooses independently. All five
        reveal together.
      </p>
      <nav aria-label="Word relay rounds" className="grid grid-cols-5 gap-2">
        {part.prompts.map((p, i) => (
          <button
            key={p.label}
            className={`min-h-11 border-2 border-ink rounded-m font-bold sticker-press ${i === step ? "bg-sun" : input[i]! >= 0 ? "bg-mint" : "bg-paper"}`}
            aria-label={`Round ${i + 1}`}
            aria-pressed={i === step}
            onClick={() => setStep(i)}
          >
            {input[i]! >= 0 && i !== step ? <Check className="mx-auto" size={18} /> : i + 1}
          </button>
        ))}
      </nav>
      <div className="border-2 border-dashed border-ink bg-lavender rounded-l p-4">
        <p className="text-xs font-bold">Round {step + 1} of five</p>
        <h3 className="font-display text-xl font-extrabold">{prompt.label}</h3>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {prompt.choices.map((word, i) => (
          <button
            key={word}
            className={deskAction + (input[step] === i ? " !bg-mint" : " !bg-paper")}
            aria-pressed={input[step] === i}
            disabled={locked}
            onClick={() => {
              onChange(input.map((v, n) => (n === step ? i : v)));
              if (step < 4) setStep(step + 1);
            }}
          >
            {word}
          </button>
        ))}
      </div>
      <div className="flex justify-between gap-2">
        <button className={deskAction} disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          <ArrowLeft size={16} /> Previous
        </button>
        <button className={deskAction} disabled={step === 4} onClick={() => setStep((s) => s + 1)}>
          Next <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
function CircuitReveal({ result }: { result: Extract<DuoResult, { kind: "circuit" }> }) {
  const size = 38;
  const coords = (n: number, side: number) => [
    ((n % CIRCUIT_WIDTH) + side * CIRCUIT_WIDTH) * size + size / 2,
    Math.floor(n / CIRCUIT_WIDTH) * size + size / 2,
  ];
  return (
    <svg
      viewBox={`0 0 ${size * 8} ${size * 5}`}
      className="w-full rounded-l border-2 border-ink bg-paper"
      role="img"
      aria-label="Joined eight-column circuit"
    >
      <rect width={size * 4} height={size * 5} fill={c.lavender} />
      <rect x={size * 4} width={size * 4} height={size * 5} fill={c.mint} opacity="0.3" />
      {result.parts.map((part, s) =>
        Array.from({ length: 20 }, (_, n) => {
          const [x, y] = coords(n, s);
          return (
            <g key={`${s}-${n}`}>
              <rect
                x={x! - size / 2}
                y={y! - size / 2}
                width={size}
                height={size}
                stroke={c.ink}
                opacity="0.3"
                fill={part.blocked.includes(n) ? c.coral : "none"}
              />
              {part.blocked.includes(n) && (
                <text x={x} y={y! + 5} textAnchor="middle" fontSize="15" fill={c.ink}>
                  ×
                </text>
              )}
            </g>
          );
        })
      )}
      <polyline
        points={result.paths
          .flatMap((path, s) => path.map((n) => coords(n, s).join(",")))
          .join(" ")}
        fill="none"
        stroke={c.ink}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {result.paths.map((path, s) => (
        <polyline
          key={s}
          points={path.map((n) => coords(n, s).join(",")).join(" ")}
          fill="none"
          stroke={s === 0 ? c.violet : c.mint}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <path d={`M${size * 4} 0V${size * 5}`} stroke={c.ink} strokeDasharray="5 5" strokeWidth="2" />
    </svg>
  );
}
export function DuoReveal({ result, side }: { result: DuoResult; side: number }) {
  return (
    <div className="space-y-4">
      {result.kind === "circuit" ? (
        <>
          <CircuitReveal result={result} />
          <p>
            Both paths connected! Your route took {result.paths[side]!.length} squares, and your
            Twin used {result.paths[1 - side]!.length}. The score rewards shorter valid routes.
          </p>
        </>
      ) : result.kind === "mirror" ? (
        <>
          <div className="grid grid-cols-2 gap-2 border-2 border-dashed border-ink bg-lavender rounded-l p-3">
            <div>
              <h3 className="font-bold text-sm mb-2">{side === 0 ? "You" : "Your Twin"}</h3>
              <Pattern values={result.picks[0]} label="Left pattern" />
            </div>
            <div>
              <h3 className="font-bold text-sm mb-2">{side === 1 ? "You" : "Your Twin"}</h3>
              <Pattern values={result.picks[1]} label="Right pattern" />
            </div>
          </div>
          <p className="font-bold">{result.matches} of 12 tiles in the right places</p>
          <details className="border-2 border-ink rounded-m p-3">
            <summary className="font-bold min-h-11 cursor-pointer">See the intended mirror</summary>
            <div className="grid grid-cols-2 gap-2">
              <Pattern values={result.targets[0]} label="Target left" />
              <Pattern values={result.targets[1]} label="Target right" />
            </div>
          </details>
        </>
      ) : result.kind === "rule" ? (
        <>
          <div className="flex flex-wrap gap-2">
            {result.sequence.map((n, i) => (
              <span
                key={i}
                className={`px-3 min-h-11 flex items-center border-2 border-ink rounded-m font-display font-extrabold ${i === 2 || i === 6 ? "bg-mint" : "bg-paper"}`}
              >
                {n}
              </span>
            ))}
          </div>
          <p className="font-bold">{result.explanation}</p>
          <p>
            Your deduction: {result.picks[side]}. Your Twin: {result.picks[1 - side]}. The missing
            numbers were {result.targets.join(" and ")}.
          </p>
        </>
      ) : (
        <>
          <p className="font-bold">{result.matches} of five word coincidences</p>
          {result.rounds.map((round, i) => (
            <div
              key={i}
              className={`rounded-l border-2 border-ink p-3 ${round.matched ? "bg-mint/30" : "bg-paper"}`}
            >
              <p className="font-bold">{round.prompt}</p>
              <div className="grid grid-cols-2 gap-2 text-sm mt-2">
                <span>You · {side === 0 ? round.left : round.right}</span>
                <span>Twin · {side === 0 ? round.right : round.left}</span>
              </div>
              <p className="text-xs font-bold mt-2">
                {round.matched ? "Same word!" : "Two different takes"}
              </p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
