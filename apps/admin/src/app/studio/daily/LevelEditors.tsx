"use client";
import { useEffect, useRef, useState } from "react";
import { colors as c } from "@oddly/ui-tokens";
import {
  foldOutline,
  perceptionBoard,
  solveAuthoredGhost,
  threadLength,
  type GhostLevel,
  type PerceptionLevel,
} from "@oddly/shared/daily-games";
import { Plus, Trash2, Copy, ChevronLeft, ChevronRight } from "lucide-react";
export const press =
  "min-h-11 min-w-11 inline-flex items-center justify-center gap-2 rounded-chip border border-line-strong px-3 text-sm font-bold hover:border-mint disabled:opacity-40 disabled:cursor-not-allowed active:translate-y-0.5";
export const panel = "bg-s1 border border-line rounded-card p-3 sm:p-4 space-y-3 min-w-0";
export const field = "min-h-11 rounded-md border border-line bg-bg text-tx px-2 w-full";
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)));
function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block min-w-0 text-xs font-bold text-tx2">
      {label}
      <input
        type="number"
        aria-label={label}
        className={field + " mt-1"}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const raw = e.target.valueAsNumber;
          if (Number.isFinite(raw))
            onChange(Math.max(min, Math.min(max, step === 1 ? Math.round(raw) : raw)));
        }}
      />
    </label>
  );
}
function svgPoint(e: React.PointerEvent<SVGSVGElement>, w: number, h: number) {
  const rect = e.currentTarget.getBoundingClientRect();
  const p = e.currentTarget.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  const matrix = e.currentTarget.getScreenCTM();
  return matrix
    ? p.matrixTransform(matrix.inverse())
    : {
        x: ((e.clientX - rect.left) * w) / rect.width,
        y: ((e.clientY - rect.top) * h) / rect.height,
      };
}
export function GhostEditor({
  level,
  onChange,
  checkpoint,
  locked,
}: {
  level: GhostLevel;
  onChange: (v: GhostLevel, drag?: boolean) => void;
  checkpoint: () => void;
  locked: boolean;
}) {
  const [selected, setSelected] = useState(0),
    [safe, setSafe] = useState(true);
  const drag = useRef<number | null>(null);
  const i = Math.min(selected, level.gates.length - 1),
    gate = level.gates[i]!;
  const solution = solveAuthoredGhost(level);
  function edit(patch: Partial<typeof gate>, dragging = false, index = i) {
    const gates = level.gates.map((g, n) => (n === index ? { ...g, ...patch } : g));
    onChange({ ...level, gates }, dragging);
  }
  function add(duplicate = false) {
    if (level.gates.length >= 32) return;
    let best = 0,
      slot = 0;
    for (let j = 0; j <= level.gates.length; j++) {
      const left = j ? level.gates[j - 1]!.tick : 25,
        right = j < level.gates.length ? level.gates[j]!.tick : 1770;
      if (right - left > best) {
        best = right - left;
        slot = j;
      }
    }
    if (best < 2) return;
    const tick = Math.round(
      ((slot ? level.gates[slot - 1]!.tick : 25) +
        (slot < level.gates.length ? level.gates[slot]!.tick : 1770)) /
        2
    );
    const next = duplicate
      ? { ...gate, tick }
      : { tick, centre: 500, half: 150, duration: 10, drift: 0 };
    const gates = [...level.gates];
    gates.splice(slot, 0, next);
    onChange({ ...level, gates });
    setSelected(slot);
  }
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-3">
      <section className={panel}>
        <header className="flex items-center gap-2 flex-wrap">
          <h2 className="font-display text-xl font-bold mr-auto">Track canvas</h2>
          <button className={press} onClick={() => setSafe(!safe)} aria-pressed={safe}>
            Safe path {safe ? "on" : "off"}
          </button>
        </header>
        <svg
          viewBox="0 0 1000 680"
          aria-label="Ghost Twin track timeline"
          className="w-full bg-cream border-2 border-line rounded-md touch-none select-none"
          onPointerMove={(e) => {
            if (drag.current === null || locked) return;
            const n = drag.current,
              p = svgPoint(e, 1000, 680);
            edit(
              {
                centre: clamp(p.x, 22, 978),
                tick: clamp(
                  (p.y * 1800) / 640,
                  Math.max(25, (level.gates[n - 1]?.tick ?? 24) + 1),
                  Math.min(1770, (level.gates[n + 1]?.tick ?? 1771) - 1)
                ),
              },
              true,
              n
            );
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          {[0, 5, 10, 15, 20, 25, 30].map((sec) => (
            <g key={sec}>
              <path
                d={`M0 ${(sec * 640) / 30}H1000`}
                stroke={c.lilac}
                strokeWidth="2"
                strokeDasharray="8 9"
              />
              <text x="8" y={Math.max(15, (sec * 640) / 30 - 5)} fontSize="18" fill={c.ink}>
                {sec}s
              </text>
            </g>
          ))}
          {[250, 500, 750].map((x) => (
            <path
              key={x}
              d={`M${x} 0V640`}
              stroke={c.lilac}
              strokeWidth="2"
              strokeDasharray="6 12"
            />
          ))}
          {safe && solution.failedTick === null && (
            <polyline
              points={[[0, 500], ...solution.trace, [1800, solution.trace.at(-1)?.[1] ?? 500]]
                .map(([t, x]) => `${x},${(t! * 640) / 1800}`)
                .join(" ")}
              fill="none"
              stroke={c.mint}
              strokeWidth="10"
              strokeDasharray="8 8"
            />
          )}
          {level.gates.map((g, n) => {
            const y = (g.tick * 640) / 1800,
              h = Math.max(8, (g.duration * 640) / 900),
              a = Math.max(0, g.centre - g.half),
              b = Math.min(1000, g.centre + g.half);
            return (
              <g
                key={n}
                role="button"
                tabIndex={0}
                aria-label={`Gate ${n + 1}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(n);
                  }
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelected(n);
                  if (!locked) {
                    checkpoint();
                    drag.current = n;
                    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                  }
                }}
              >
                <rect
                  x="0"
                  y={y - h / 2}
                  width={a}
                  height={h}
                  fill={n === i ? c.coral : c.sun}
                  stroke={c.ink}
                  strokeWidth="2"
                />
                <rect
                  x={b}
                  y={y - h / 2}
                  width={1000 - b}
                  height={h}
                  fill={n === i ? c.coral : c.sun}
                  stroke={c.ink}
                  strokeWidth="2"
                />
                <rect
                  x={Math.max(0, g.centre - 35)}
                  y={y - 16}
                  width="70"
                  height="32"
                  rx="7"
                  fill={n === i ? c.violet : c.paper}
                  stroke={c.ink}
                  strokeWidth="2"
                />
                <text
                  x={g.centre}
                  y={y + 7}
                  textAnchor="middle"
                  fontSize="20"
                  fill={n === i ? c.paper : c.ink}
                >
                  {n + 1}
                </text>
                <rect x="0" y={y - 18} width="1000" height="36" fill="transparent" />
              </g>
            );
          })}
          <text x="500" y="667" fontSize="22" textAnchor="middle" fill={c.ink}>
            Finish
          </text>
        </svg>
        <div className="flex items-center flex-wrap gap-2">
          <button
            className={press}
            disabled={locked || level.gates.length >= 32}
            onClick={() => add()}
          >
            <Plus size={16} /> Add gate
          </button>
          <button
            className={press}
            disabled={locked || level.gates.length >= 32}
            onClick={() => add(true)}
          >
            <Copy size={16} /> Duplicate gate
          </button>
          <button
            className={press}
            disabled={locked || level.gates.length <= 1}
            onClick={() => {
              onChange({ ...level, gates: level.gates.filter((_, n) => n !== i) });
              setSelected(Math.max(0, i - 1));
            }}
          >
            <Trash2 size={16} /> Delete gate
          </button>
        </div>
        <p className="text-xs text-tx2">
          Drag the gate handle to change its arrival time and gap position. Green dashes show the
          verified safe route.
        </p>
      </section>
      <section className={panel}>
        <h2 className="font-display text-xl font-bold">Gate inspector</h2>
        <div
          className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-1"
          aria-label="Select track gate"
        >
          {level.gates.map((_, n) => (
            <button
              key={n}
              className={press + (i === n ? " bg-s2 border-mint text-mint" : "")}
              onClick={() => setSelected(n)}
              aria-pressed={i === n}
            >
              {n + 1}
            </button>
          ))}
        </div>
        <fieldset disabled={locked} className="grid grid-cols-2 gap-3">
          <NumberField
            label="Arrival tick (60 = 1 sec)"
            value={gate.tick}
            min={Math.max(25, (level.gates[i - 1]?.tick ?? 24) + 1)}
            max={Math.min(1770, (level.gates[i + 1]?.tick ?? 1771) - 1)}
            onChange={(tick) => edit({ tick })}
          />
          <NumberField
            label="Gap centre"
            value={gate.centre}
            min={22}
            max={978}
            onChange={(centre) => edit({ centre })}
          />
          <NumberField
            label="Gap half width"
            value={gate.half}
            min={45}
            max={350}
            onChange={(half) => edit({ half })}
          />
          <NumberField
            label="Gate duration (ticks)"
            value={gate.duration}
            min={4}
            max={24}
            onChange={(duration) => edit({ duration })}
          />
          <NumberField
            label="Gap drift per tick"
            value={gate.drift}
            min={-4}
            max={4}
            onChange={(drift) => edit({ drift })}
          />
          <div className="bg-bg rounded-md border border-line p-2 text-sm">
            {(gate.tick / 60).toFixed(2)}s<br />
            Gap: {gate.half * 2} units
          </div>
          <NumberField
            label="Start scroll speed"
            value={level.scrollStart}
            min={1}
            max={5}
            step={0.1}
            onChange={(scrollStart) => onChange({ ...level, scrollStart })}
          />
          <NumberField
            label="End scroll speed"
            value={level.scrollEnd}
            min={1}
            max={7}
            step={0.1}
            onChange={(scrollEnd) => onChange({ ...level, scrollEnd })}
          />
        </fieldset>
        <div className="border border-line rounded-md bg-bg p-3">
          <strong className={solution.failedTick === null ? "text-mint" : "text-coral"}>
            {solution.failedTick === null
              ? "Reachable · 30 seconds"
              : `Blocked at ${(solution.failedTick / 60).toFixed(2)}s`}
          </strong>
          <p className="text-xs text-tx2 mt-1">
            The solver checks every physics tick using the real steering limit.
          </p>
        </div>
      </section>
    </div>
  );
}
const tabs = ["Paper Balance", "Missing Fold", "Echo Steps", "Thread Measure", "Shadow Shift"];
const glyphs = ["●", "▲", "◆", "✦"];
export function PerceptionEditor({
  level,
  onChange,
  checkpoint,
  locked,
}: {
  level: PerceptionLevel;
  onChange: (v: PerceptionLevel, drag?: boolean) => void;
  checkpoint: () => void;
  locked: boolean;
}) {
  const [tab, setTab] = useState(0),
    [selected, setSelected] = useState(0),
    [playing, setPlaying] = useState(false),
    [frame, setFrame] = useState(0);
  const drag = useRef<string | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const board = perceptionBoard(0, level.hard, level);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  useEffect(() => {
    setSelected((n) =>
      Math.min(
        n,
        tab === 1
          ? level.foldPoints.length - 1
          : tab === 2
            ? level.echo.length - 1
            : tab === 3
              ? level.thread.length - 1
              : 0
      )
    );
  }, [tab, level.foldPoints.length, level.echo.length, level.thread.length]);
  function update(patch: Partial<PerceptionLevel>, dragging = false) {
    onChange({ ...level, ...patch }, dragging);
  }
  function choose(n: number) {
    if (timer.current) clearTimeout(timer.current);
    setPlaying(false);
    setTab(n);
    setSelected(0);
  }
  function play() {
    if (timer.current) clearTimeout(timer.current);
    setPlaying(true);
    setFrame(0);
    let n = 0;
    const advance = () => {
      n++;
      setFrame(n);
      if (n < level.echo.length - 1) timer.current = setTimeout(advance, level.echoMs);
      else timer.current = setTimeout(() => setPlaying(false), level.echoMs);
    };
    timer.current = setTimeout(advance, level.echoMs);
  }
  function pointer(e: React.PointerEvent<SVGSVGElement>) {
    if (locked || !drag.current) return;
    const { x, y } = svgPoint(e, 320, 180);
    if (drag.current === "balance") update({ left: clamp(x, 25, 135) }, true);
    else if (drag.current === "crease") update({ foldX: clamp(x, 90, 230) }, true);
    else if (drag.current === "fold") {
      const a = (level.foldAngle * Math.PI) / 180,
        dx = x - level.foldX,
        dy = y - 90;
      const pts = level.foldPoints.map((p, n) =>
        n === selected
          ? ([
              n === 0 || n === level.foldPoints.length - 1
                ? 0
                : clamp(dx * Math.cos(a) + dy * Math.sin(a), -76, 0),
              clamp(
                -dx * Math.sin(a) + dy * Math.cos(a),
                selected ? level.foldPoints[selected - 1]![1] + 1 : -75,
                selected < level.foldPoints.length - 1 ? level.foldPoints[selected + 1]![1] - 1 : 75
              ),
            ] as [number, number])
          : p
      );
      update({ foldPoints: pts }, true);
    } else if (drag.current === "thread")
      update(
        {
          thread: level.thread.map((p, n) =>
            n === selected ? [clamp(x, 0, 320), clamp(y, 0, 155)] : p
          ),
        },
        true
      );
    else if (drag.current === "origin")
      update({ shadow: { ...level.shadow, x: clamp(x, 20, 300), y: clamp(y, 20, 160) } }, true);
    else if (drag.current === "end")
      update(
        {
          shadow: {
            ...level.shadow,
            dx: clamp(x - level.shadow.x, -120, 120),
            dy: clamp(y - level.shadow.y, -70, 70),
          },
        },
        true
      );
  }
  function handle(e: React.PointerEvent<SVGElement>, kind: string, index = 0) {
    e.stopPropagation();
    setSelected(index);
    if (locked) return;
    checkpoint();
    drag.current = kind;
    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
  }
  function editPoint(key: "foldPoints" | "thread", axis: 0 | 1, value: number) {
    update({
      [key]: level[key].map((p, n) =>
        n === selected ? (p.map((v, i) => (i === axis ? value : v)) as [number, number]) : p
      ),
    });
  }
  function addPoint(key: "foldPoints" | "thread") {
    const points = level[key];
    if (points.length >= 10) return;
    const n = Math.min(selected, points.length - 2),
      a = points[n]!,
      b = points[n + 1]!;
    const next = [...points];
    next.splice(n + 1, 0, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]);
    update({ [key]: next });
    setSelected(n + 1);
  }
  function removePoint(key: "foldPoints" | "thread") {
    const pts = level[key];
    if (
      pts.length <= 3 ||
      (key === "foldPoints" && (selected === 0 || selected === pts.length - 1))
    )
      return;
    update({ [key]: pts.filter((_, n) => n !== selected) });
    setSelected(Math.max(0, selected - 1));
  }
  const moveEcho = (dir: number) => {
    const i = selected + dir;
    if (i < 0 || i >= level.echo.length) return;
    const echo = [...level.echo];
    [echo[i], echo[selected]] = [echo[selected]!, echo[i]!];
    update({ echo });
    setSelected(i);
  };
  return (
    <div className="space-y-3">
      <nav className="grid grid-cols-2 sm:grid-cols-5 gap-2" aria-label="Perception puzzle tabs">
        {tabs.map((name, i) => (
          <button
            key={name}
            className={press + (i === tab ? " bg-s2 text-mint border-mint" : "")}
            aria-pressed={i === tab}
            onClick={() => choose(i)}
          >
            {i + 1}. {name}
          </button>
        ))}
      </nav>
      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
        <section className={panel}>
          <h2 className="font-display text-xl font-bold">{tabs[tab]} canvas</h2>
          {tab === 2 ? (
            <>
              <div className="min-h-48 bg-cream rounded-md border-2 border-line p-4 text-ink grid place-items-center">
                {playing ? (
                  <span className="text-7xl font-bold">{glyphs[level.echo[frame]!]}</span>
                ) : (
                  <div className="flex flex-wrap justify-center gap-2">
                    {level.echo.map((v, n) => (
                      <button
                        key={n}
                        className={`min-h-11 min-w-11 text-2xl font-bold border-2 border-ink rounded-md ${selected === n ? "bg-sun" : "bg-paper"}`}
                        onClick={() => setSelected(n)}
                        aria-label={`Step ${n + 1}`}
                      >
                        {glyphs[v]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button className={press} disabled={playing} onClick={play}>
                Play memory sequence
              </button>
            </>
          ) : (
            <svg
              viewBox="0 0 320 180"
              className="w-full bg-cream border-2 border-line rounded-md touch-none"
              aria-label={`${tabs[tab]} visual board`}
              onPointerMove={pointer}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              {tab === 0 && (
                <>
                  <path
                    d="M15 92L305 85L305 98L15 101Z"
                    fill={c.sun}
                    stroke={c.ink}
                    strokeWidth="2"
                  />
                  <path d="M145 136L160 97L175 136Z" fill={c.mint} stroke={c.ink} strokeWidth="2" />
                  <g onPointerDown={(e) => handle(e, "balance")}>
                    <rect
                      x={level.left - 17}
                      y="60"
                      width="34"
                      height="32"
                      rx="3"
                      fill={c.violet}
                      stroke={c.ink}
                      strokeWidth="2"
                    />
                    <text x={level.left} y="82" textAnchor="middle" fill={c.paper}>
                      {level.mass}
                    </text>
                  </g>
                  <rect
                    x={board.targets[0]![0]! - 17}
                    y="52"
                    width="34"
                    height="39"
                    rx="3"
                    fill={c.coral}
                    stroke={c.ink}
                    strokeWidth="2"
                  />
                  <text x={board.targets[0]![0]} y="77" textAnchor="middle" fill={c.ink}>
                    {level.counter}
                  </text>
                </>
              )}
              {tab === 1 && (
                <g transform={`translate(${level.foldX} 90) rotate(${level.foldAngle})`}>
                  <path
                    d={foldOutline(level.foldPoints)}
                    fill={c.lavender}
                    stroke={c.ink}
                    strokeWidth="2"
                  />
                  <path
                    d="M0 -84V84"
                    stroke={c.coral}
                    strokeWidth="3"
                    strokeDasharray="4 4"
                    onPointerDown={(e) => handle(e, "crease")}
                  />
                  {level.foldPoints.map(([x, y], n) => (
                    <circle
                      key={n}
                      cx={x}
                      cy={y}
                      r="5"
                      fill={selected === n ? c.coral : c.mint}
                      stroke={c.ink}
                      strokeWidth="1.5"
                      onPointerDown={(e) => handle(e, "fold", n)}
                    />
                  ))}
                </g>
              )}
              {tab === 3 && (
                <>
                  <polyline
                    points={level.thread.map((p) => p.join(",")).join(" ")}
                    fill="none"
                    stroke={c.ink}
                    strokeWidth="7"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <polyline
                    points={level.thread.map((p) => p.join(",")).join(" ")}
                    fill="none"
                    stroke={c.coral}
                    strokeWidth="4"
                    strokeLinejoin="round"
                  />
                  {level.thread.map(([x, y], n) => (
                    <circle
                      key={n}
                      cx={x}
                      cy={y}
                      r="6"
                      fill={selected === n ? c.sun : c.mint}
                      stroke={c.ink}
                      strokeWidth="2"
                      onPointerDown={(e) => handle(e, "thread", n)}
                    />
                  ))}
                </>
              )}
              {tab === 4 && (
                <>
                  <path
                    d={`M${level.shadow.x - level.shadow.dx} ${level.shadow.y - level.shadow.dy}L${level.shadow.x} ${level.shadow.y}`}
                    stroke={c.violet}
                    strokeWidth="4"
                  />
                  <path
                    d={`M${level.shadow.x} ${level.shadow.y}L${level.shadow.x + level.shadow.dx} ${level.shadow.y + level.shadow.dy}`}
                    stroke={c.coral}
                    strokeWidth="3"
                    strokeDasharray="5 5"
                  />
                  <circle
                    cx={level.shadow.x - level.shadow.dx}
                    cy={level.shadow.y - level.shadow.dy}
                    r="4"
                    fill={c.ink}
                  />
                  <circle
                    cx={level.shadow.x}
                    cy={level.shadow.y}
                    r="8"
                    fill={c.sun}
                    stroke={c.ink}
                    strokeWidth="2"
                    onPointerDown={(e) => handle(e, "origin")}
                  />
                  <circle
                    cx={level.shadow.x + level.shadow.dx}
                    cy={level.shadow.y + level.shadow.dy}
                    r="8"
                    fill={c.mint}
                    stroke={c.ink}
                    strokeWidth="2"
                    onPointerDown={(e) => handle(e, "end")}
                  />
                </>
              )}
            </svg>
          )}
          <p className="text-xs text-tx2">
            {
              [
                "Drag the left weight. The coral counterweight marks the exact solution.",
                "Drag the crease or mint points on the left half. The other half mirrors it.",
                "Select a step to replace or reorder its symbol; play to check memory pacing.",
                "Drag thread vertices to create your own winding path.",
                "Drag the sun origin or mint predicted endpoint. The violet line shows the visible movement.",
              ][tab]
            }
          </p>
        </section>
        <section className={panel}>
          <h2 className="font-display text-xl font-bold">Puzzle inspector</h2>
          <fieldset disabled={locked} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {tab === 0 && (
                <>
                  <NumberField
                    label="Weight position"
                    value={level.left}
                    min={25}
                    max={135}
                    onChange={(left) => update({ left })}
                  />
                  <NumberField
                    label="Left mass"
                    value={level.mass}
                    min={1}
                    max={6}
                    onChange={(mass) => update({ mass })}
                  />
                  <NumberField
                    label="Counterweight mass"
                    value={level.counter}
                    min={1}
                    max={6}
                    onChange={(counter) => update({ counter })}
                  />
                </>
              )}
              {tab === 1 && (
                <>
                  <NumberField
                    label="Crease position"
                    value={level.foldX}
                    min={90}
                    max={230}
                    onChange={(foldX) => update({ foldX })}
                  />
                  <NumberField
                    label="Crease tilt"
                    value={level.foldAngle}
                    min={-30}
                    max={30}
                    onChange={(foldAngle) => update({ foldAngle })}
                  />
                  <NumberField
                    label="Point X"
                    value={level.foldPoints[selected]?.[0] ?? 0}
                    min={selected === 0 || selected === level.foldPoints.length - 1 ? 0 : -76}
                    max={0}
                    onChange={(v) => editPoint("foldPoints", 0, v)}
                  />
                  <NumberField
                    label="Point Y"
                    value={level.foldPoints[selected]?.[1] ?? 0}
                    min={-75}
                    max={75}
                    onChange={(v) => editPoint("foldPoints", 1, v)}
                  />
                </>
              )}
              {tab === 2 && (
                <>
                  <NumberField
                    label="Memory preview ms per step"
                    value={level.echoMs}
                    min={350}
                    max={1200}
                    onChange={(echoMs) => update({ echoMs })}
                  />
                  <p className="text-sm self-end">{level.echo.length} steps</p>
                </>
              )}
              {tab === 3 && (
                <>
                  <NumberField
                    label="Point X"
                    value={level.thread[selected]?.[0] ?? 0}
                    min={0}
                    max={320}
                    onChange={(v) => editPoint("thread", 0, v)}
                  />
                  <NumberField
                    label="Point Y"
                    value={level.thread[selected]?.[1] ?? 0}
                    min={0}
                    max={155}
                    onChange={(v) => editPoint("thread", 1, v)}
                  />
                </>
              )}
              {tab === 4 && (
                <>
                  {(
                    [
                      ["x", 20, 300],
                      ["y", 20, 160],
                      ["dx", -120, 120],
                      ["dy", -70, 70],
                    ] as const
                  ).map(([key, min, max]) => (
                    <NumberField
                      key={key}
                      label={
                        {
                          x: "Origin X",
                          y: "Origin Y",
                          dx: "Horizontal movement",
                          dy: "Vertical movement",
                        }[key]
                      }
                      value={level.shadow[key]}
                      min={min}
                      max={max}
                      onChange={(v) => update({ shadow: { ...level.shadow, [key]: v } })}
                    />
                  ))}
                  <NumberField
                    label="Shadow preview ms"
                    value={level.shadowMs}
                    min={1200}
                    max={4000}
                    onChange={(shadowMs) => update({ shadowMs })}
                  />
                </>
              )}
            </div>
            {(tab === 1 || tab === 3) && (
              <>
                <div className="flex flex-wrap gap-1">
                  {(tab === 1 ? level.foldPoints : level.thread).map((_, n) => (
                    <button
                      key={n}
                      className={press + (selected === n ? " border-mint text-mint" : "")}
                      onClick={() => setSelected(n)}
                    >
                      {n + 1}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className={press}
                    onClick={() => addPoint(tab === 1 ? "foldPoints" : "thread")}
                  >
                    <Plus size={16} /> Insert point
                  </button>
                  <button
                    className={press}
                    onClick={() => removePoint(tab === 1 ? "foldPoints" : "thread")}
                  >
                    <Trash2 size={16} /> Remove point
                  </button>
                </div>
              </>
            )}
            {tab === 2 && (
              <>
                <div className="flex gap-2 flex-wrap">
                  {glyphs.map((g, n) => (
                    <button
                      className={press}
                      key={n}
                      aria-label={`Set symbol ${n + 1}`}
                      onClick={() =>
                        update({ echo: level.echo.map((v, i) => (i === selected ? n : v)) })
                      }
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className={press}
                    disabled={level.echo.length >= 7}
                    onClick={() => {
                      update({ echo: [...level.echo, 0] });
                      setSelected(level.echo.length);
                    }}
                  >
                    <Plus size={16} /> Add step
                  </button>
                  <button
                    className={press}
                    disabled={level.echo.length <= 3}
                    onClick={() => {
                      update({ echo: level.echo.filter((_, i) => i !== selected) });
                      setSelected(Math.max(0, selected - 1));
                    }}
                  >
                    <Trash2 size={16} /> Remove
                  </button>
                  <button
                    className={press}
                    aria-label="Move step left"
                    onClick={() => moveEcho(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className={press}
                    aria-label="Move step right"
                    onClick={() => moveEcho(1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </>
            )}
            <div className="border-t border-line pt-3">
              <p className="font-bold text-sm mb-2">Accuracy tolerance</p>
              {([0, 1, 3, 4].includes(tab)
                ? tab === 1
                  ? [1, 2]
                  : [tab === 3 ? 3 : tab === 4 ? 4 : 0]
                : []
              ).map((n) => (
                <NumberField
                  key={n}
                  label={
                    [
                      "Balance tolerance",
                      "Fold position tolerance",
                      "Fold angle tolerance",
                      "Length tolerance",
                      "Shadow position tolerance",
                    ][n]!
                  }
                  value={level.tolerances[n]!}
                  min={[15, 15, 8, 40, 20][n]!}
                  max={[120, 100, 50, 250, 160][n]!}
                  onChange={(v) =>
                    update({
                      tolerances: level.tolerances.map((t, i) =>
                        i === n ? v : t
                      ) as PerceptionLevel["tolerances"],
                    })
                  }
                />
              ))}
              <label className="flex items-center gap-2 min-h-11">
                <input
                  type="checkbox"
                  checked={level.hard}
                  onChange={(e) => update({ hard: e.target.checked })}
                />{" "}
                Hard edition (tighter scoring)
              </label>
            </div>
          </fieldset>
          <div className="border border-line bg-bg rounded-md p-3 text-sm">
            <strong>Exact target</strong>
            <p className="font-mono text-mint">
              {tab === 3 ? `${threadLength(level.thread)} units` : board.targets[tab]!.join(" · ")}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
