"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { colors } from "@oddly/ui-tokens";
import {
  perceptionBoard,
  foldOutline,
  type PerceptionLevel,
  PERCEPTION_NAMES,
  type PerceptionAnswer,
} from "@oddly/shared/daily-games";
import { deskAction } from "@/components/ui/DeskSketch";
const symbols = ["●", "▲", "◆", "✦"];
const descriptions = [
  "Slide the loose weight until the pencil would balance on the fulcrum.",
  "Estimate the invisible crease: position and tilt.",
  "Watch the footprints. Recreate the sequence from memory.",
  "Estimate how long the winding thread would be if pulled straight. Each ruler mark is 50 units.",
  "Watch the shadow move. Mark where its tip would end after the same movement again.",
];
const defaults = [[230], [160, 0], [], [350], [160, 90]];
export function PerceptionGame({
  seed,
  hard,
  level,
  onFinish,
  onExit,
}: {
  seed: number;
  hard: boolean;
  level?: PerceptionLevel;
  onFinish: (answers: PerceptionAnswer[]) => void;
  onExit: () => void;
}) {
  const board = useMemo(() => perceptionBoard(seed, hard, level), [seed, hard, level]);
  const [step, setStep] = useState(0),
    [values, setValues] = useState<number[]>(defaults[0]!),
    [answers, setAnswers] = useState<PerceptionAnswer[]>([]),
    [preview, setPreview] = useState(true),
    [frame, setFrame] = useState(0);
  const started = useRef(Date.now());
  useEffect(() => {
    started.current = Date.now();
    setPreview(true);
    setFrame(0);
    if (step === 2) {
      const timer = setInterval(() => setFrame((f) => f + 1), board.echoMs);
      const end = setTimeout(() => {
        setPreview(false);
        clearInterval(timer);
      }, board.echo.length * board.echoMs);
      return () => {
        clearInterval(timer);
        clearTimeout(end);
      };
    }
    if (step === 4) {
      const timer = setInterval(
        () => setFrame((f) => Math.min(20, f + 1)),
        Math.max(1, Math.floor(board.shadowMs / 20))
      );
      const end = setTimeout(() => {
        setPreview(false);
        clearInterval(timer);
      }, board.shadowMs);
      return () => {
        clearInterval(timer);
        clearTimeout(end);
      };
    }
  }, [step, board.echo.length, board.echoMs, board.shadowMs]);
  function next() {
    const result = [...answers, { values, ms: Math.min(600000, Date.now() - started.current) }];
    if (step === 4) onFinish(result);
    else {
      setAnswers(result);
      setStep(step + 1);
      setValues(defaults[step + 1]!);
    }
  }
  function slider(label: string, index: number, min: number, max: number) {
    return (
      <label className="block space-y-1 font-bold">
        {label}
        <input
          className="block w-full min-h-11 accent-violet"
          type="range"
          min={min}
          max={max}
          step={1}
          value={values[index] ?? min}
          onChange={(e) =>
            setValues((old) => old.map((v, i) => (i === index ? Number(e.target.value) : v)))
          }
        />
      </label>
    );
  }
  const c = colors;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="font-bold">Test {step + 1} of 5</span>
        <button className={deskAction} onClick={onExit}>
          Exit
        </button>
      </div>
      <div className="grid grid-cols-5 gap-2" aria-label="Progress">
        {PERCEPTION_NAMES.map((name, i) => (
          <div
            key={name}
            className={`h-3 rounded-pill border-2 border-ink ${i < step ? "bg-mint" : i === step ? "bg-sun" : "bg-paper"}`}
          />
        ))}
      </div>
      <h2 className="font-display text-2xl font-extrabold">{PERCEPTION_NAMES[step]}</h2>
      <p>{descriptions[step]}</p>
      <svg
        viewBox="0 0 320 180"
        className="w-full border-2 border-ink rounded-m bg-cream"
        role="img"
        aria-label={PERCEPTION_NAMES[step]}
      >
        {step === 0 && (
          <>
            <path d="M15 92L305 85L305 98L15 101Z" fill={c.sun} stroke={c.ink} strokeWidth="2" />
            <path d="M145 136L160 97L175 136Z" fill={c.mint} stroke={c.ink} strokeWidth="2" />
            <rect
              x={board.left - 17}
              y={60}
              width="34"
              height="32"
              rx="3"
              fill={c.violet}
              stroke={c.ink}
              strokeWidth="2"
            />
            <text x={board.left} y="82" textAnchor="middle" fill={c.paper} fontWeight="bold">
              {board.mass}
            </text>
            <rect
              x={values[0]! - 17}
              y={52}
              width="34"
              height="39"
              rx="3"
              fill={c.coral}
              stroke={c.ink}
              strokeWidth="2"
            />
            <text x={values[0]} y="77" textAnchor="middle" fontWeight="bold" fill={c.ink}>
              {board.counter}
            </text>
            <path d="M15 145H305" stroke={c.ink} strokeDasharray="3 8" />
          </>
        )}
        {step === 1 && (
          <>
            <g transform={`translate(${board.foldX} 90) rotate(${board.foldAngle})`}>
              <path
                d={foldOutline(board.foldPoints)}
                fill={c.lavender}
                stroke={c.ink}
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </g>
            <g transform={`translate(${values[0]} 90) rotate(${values[1]})`}>
              <path d="M0 -83V83" stroke={c.coral} strokeWidth="3" strokeDasharray="7 5" />
            </g>
          </>
        )}
        {step === 2 && (
          <>
            <rect
              x="84"
              y="22"
              width="152"
              height="136"
              rx="9"
              fill={c.lavender}
              stroke={c.ink}
              strokeWidth="2"
            />
            <text x="160" y="113" fontSize="65" fontWeight="bold" fill={c.ink} textAnchor="middle">
              {preview ? symbols[board.echo[Math.min(frame, board.echo.length - 1)]!] : "?"}
            </text>
          </>
        )}
        {step === 3 && (
          <>
            <polyline
              points={board.thread.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke={c.ink}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={board.thread.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke={c.coral}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M25 160H295" stroke={c.ink} strokeWidth="2" />
            {[0, 50, 100, 150, 200, 250].map((n) => (
              <g key={n}>
                <path d={`M${25 + n} 152v8`} stroke={c.ink} strokeWidth="2" />
                <text x={25 + n} y="174" fontSize="9" fill={c.ink} textAnchor="middle">
                  {n}
                </text>
              </g>
            ))}
          </>
        )}
        {step === 4 && (
          <>
            <circle
              cx={board.shadow.x}
              cy={board.shadow.y}
              r="9"
              fill={c.sun}
              stroke={c.ink}
              strokeWidth="2"
            />
            {preview ? (
              <>
                <path
                  d={`M${board.shadow.x - board.shadow.dx} ${board.shadow.y - board.shadow.dy}L${board.shadow.x - board.shadow.dx + (board.shadow.dx * frame) / 20} ${board.shadow.y - board.shadow.dy + (board.shadow.dy * frame) / 20}`}
                  stroke={c.violet}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle
                  cx={board.shadow.x - board.shadow.dx + (board.shadow.dx * frame) / 20}
                  cy={board.shadow.y - board.shadow.dy + (board.shadow.dy * frame) / 20}
                  r="7"
                  fill={c.ink}
                />
              </>
            ) : (
              <>
                <path
                  d={`M${board.shadow.x} ${board.shadow.y}L${values[0]} ${values[1]}`}
                  stroke={c.coral}
                  strokeWidth="3"
                  strokeDasharray="5 5"
                />
                <circle
                  cx={values[0]}
                  cy={values[1]}
                  r="8"
                  fill={c.mint}
                  stroke={c.ink}
                  strokeWidth="2"
                />
              </>
            )}
          </>
        )}
      </svg>
      {step === 0 && slider("Counterweight position", 0, 0, 320)}
      {step === 1 && (
        <>
          {slider("Crease position", 0, 0, 320)}
          {slider("Crease tilt", 1, -45, 45)}
        </>
      )}
      {step === 2 &&
        (!preview ? (
          <>
            <div className="flex gap-2 flex-wrap">
              {symbols.map((symbol, i) => (
                <button
                  key={i}
                  className={deskAction + " !bg-lavender"}
                  aria-label={`Footprint ${i + 1}`}
                  disabled={values.length >= board.echo.length}
                  onClick={() => setValues((v) => [...v, i])}
                >
                  {symbol}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-extrabold text-xl">
                {values.map((v) => symbols[v]).join(" ") || "…"}
              </span>
              <button className={deskAction} onClick={() => setValues((v) => v.slice(0, -1))}>
                Undo
              </button>
            </div>
          </>
        ) : (
          <p role="status">Remember each footprint.</p>
        ))}
      {step === 3 && slider(`Estimated length: ${values[0]} units`, 0, 0, 650)}
      {step === 4 &&
        (!preview ? (
          <>
            {slider("Horizontal position", 0, 0, 320)}
            {slider("Vertical position", 1, 0, 180)}
          </>
        ) : (
          <p role="status">Watch the moving shadow.</p>
        ))}
      <button
        className={deskAction + " w-full justify-center !bg-mint"}
        disabled={
          (step === 2 && (preview || values.length !== board.echo.length)) ||
          (step === 4 && preview)
        }
        onClick={next}
      >
        {step === 4 ? "Seal my perception" : "Seal and continue"}
      </button>
    </div>
  );
}
