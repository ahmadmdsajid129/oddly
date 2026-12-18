"use client";
import React, { useState } from "react";
import {
  actions,
  checks,
  events,
  fields,
  marks,
  newRule,
  replay,
  shapes,
  structuralError,
  type Game,
  type Scene,
  type Rule,
} from "@oddly/shared/tickets";

const press =
  "min-h-11 px-3 bg-s2 hover:border-mint border border-line-strong rounded-control disabled:opacity-40 text-xs font-bold";
const control =
  "block rounded-control border border-line-strong p-2 bg-s2 text-tx w-full min-h-11 text-sm";
export const blankScene: Scene = {
  version: 1,
  instructions: "Move the pieces to solve the puzzle.",
  objects: [{ name: "Sun", shape: "☀", x: 2, y: 1 }],
  vars: [0, 0, 0],
  rules: [],
};
export const exampleScene: Scene = {
  ...blankScene,
  instructions:
    "Move the sun left or right. The moon follows one turn behind, reflected. Wait to lock the pair on opposite sides of the centre line.",
  objects: [...blankScene.objects, { name: "Moon", shape: "☾", x: 2, y: 3 }],
  rules: [
    { ...newRule, event: "Left", op: "Subtract" },
    { ...newRule },
    { ...newRule, event: "Left", target: 2, op: "Reflect", source: 0, delay: 1 },
    { ...newRule, event: "Right", target: 2, op: "Reflect", source: 0, delay: 1 },
    { ...newRule, event: "Wait", when: ">", left: 15, right: 1, target: 12, op: "Set", source: 0 },
    { ...newRule, event: "Wait", target: 12, op: "Add", source: 2 },
    { ...newRule, event: "Wait", when: "=", left: 12, right: 4, op: "Win", source: 0 },
  ],
};
export const exampleWins = [
  [0, 0, 4],
  [0, 4],
  [0, 1, 4],
  [1, 4],
  [1, 1, 4],
];
export const emptyWins = () => Array.from({ length: 5 }, () => [] as number[]);
function select(label: string, values: readonly string[], value: string, set: (s: string) => void) {
  return (
    <label className="min-w-0">
      {label}
      <select className={control} value={value} onChange={(e) => set(e.target.value)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
function number(label: string, n: number, set: (v: number) => void, min = -50, max = 50) {
  return (
    <label>
      {label}
      <input
        className={control}
        type="number"
        min={min}
        max={max}
        defaultValue={n}
        key={n}
        onBlur={(e) => {
          const v = Math.min(max, Math.max(min, Math.trunc(+e.target.value)));
          e.target.value = String(v);
          set(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
export function SceneEditor({
  game,
  commit,
  locked,
}: {
  game: Game;
  commit: (g: Partial<Game>) => void;
  locked: boolean;
}) {
  const s = game.scene!,
    proofs = game.proofs ?? emptyWins();
  const [object, choose] = useState(0),
    [moves, record] = useState<number[]>([]),
    [cursor, seek] = useState(0),
    [playing, play] = useState(false);
  const view = replay(s, game.seed, moves.slice(0, cursor));
  const slots = fields(s);
  const error = structuralError(s);
  const active = s.objects[object] ?? s.objects[0]!;
  function reset() {
    record([]);
    seek(0);
  }
  function patch(change: Partial<Scene>) {
    reset();
    play(false);
    commit({ scene: { ...s, ...change } });
  }
  function update(o: Partial<Scene["objects"][number]>) {
    patch({ objects: s.objects.map((v) => (v === active ? { ...v, ...o } : v)) });
  }
  function rules(next: Rule[]) {
    patch({ rules: next });
  }
  function field(
    label: string,
    v: number,
    set: (x: number) => void,
    mode: "read" | "write" | "source" = "read"
  ) {
    return (
      <label className="min-w-0">
        {label}
        <select className={control} value={v} onChange={(e) => set(+e.target.value)}>
          {mode === "source" && <option value={-1}>Number</option>}
          {slots
            .filter((x) => mode !== "write" || x.id !== 15)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
        </select>
      </label>
    );
  }
  const inputs = events.slice(0, 5 + s.objects.length);
  return (
    <section className="rounded-card bg-s1 border border-line p-4 space-y-4 text-xs">
      <header className="flex flex-wrap gap-2 items-center">
        <h2 className="text-lg font-bold mr-auto">Scene workshop</h2>
        <button
          className={press}
          aria-pressed={!playing}
          onClick={() => {
            reset();
            play(false);
          }}
        >
          Arrange
        </button>
        <button
          className={press + " text-mint"}
          disabled={!!error}
          onClick={() => {
            reset();
            play(true);
          }}
        >
          Debug from start
        </button>
      </header>
      <div className="grid xl:grid-cols-[minmax(260px,1fr)_2fr] gap-4 items-start">
        <div className="space-y-3 xl:sticky xl:top-3">
          <div className="grid grid-cols-5 gap-1 max-w-sm mx-auto bg-bg p-2 rounded-card">
            {Array.from({ length: 25 }, (_, i) => (
              <button
                key={i}
                disabled={locked || playing}
                aria-label={"Place at " + (i % 5) + "," + Math.floor(i / 5)}
                className={
                  "aspect-square border rounded-control text-xl " +
                  (!playing && active.x + 5 * active.y === i
                    ? "bg-s3 text-mint border-mint"
                    : "bg-s2 border-line")
                }
                onClick={() => update({ x: i % 5, y: Math.floor(i / 5) })}
              >
                {s.objects
                  .map((o, j) => (view.v[j * 2]! + 5 * view.v[j * 2 + 1]! === i ? o.shape : ""))
                  .join("")}
              </button>
            ))}
          </div>
          {!playing ? (
            <fieldset disabled={locked} className="space-y-3">
              <p>Choose a piece, then tap a square to place it. Coordinates run from 0 to 4.</p>
              <div className="flex flex-wrap gap-1">
                {s.objects.map((o, i) => (
                  <button
                    key={i}
                    className={press + (o === active ? " text-mint" : "")}
                    onClick={() => choose(i)}
                  >
                    {i + 1} {o.shape}
                  </button>
                ))}
                <button
                  className={press}
                  disabled={s.objects.length >= 6}
                  onClick={() => {
                    choose(s.objects.length);
                    patch({
                      objects: [
                        ...s.objects,
                        {
                          name: "Piece " + (s.objects.length + 1),
                          shape: shapes[s.objects.length]!,
                          x: 0,
                          y: 0,
                        },
                      ],
                    });
                  }}
                >
                  + Piece
                </button>
                <button
                  className={press}
                  disabled={
                    s.objects.length === 1 ||
                    s.rules.some(
                      (r) =>
                        [r.source, r.left, r.target].some(
                          (k) => Math.floor(k / 2) === s.objects.length - 1
                        ) || r.event === "Tap " + s.objects.length
                    )
                  }
                  onClick={() => {
                    choose(0);
                    patch({ objects: s.objects.slice(0, -1) });
                  }}
                >
                  Remove last
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  Name
                  <input
                    className={control}
                    maxLength={16}
                    value={active.name}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                {select("Symbol", shapes, active.shape, (v) =>
                  update({ shape: v as typeof active.shape })
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {s.vars.map((n, i) => (
                  <React.Fragment key={i}>
                    {number("Initial " + "ABC"[i], n, (v) =>
                      patch({ vars: s.vars.map((x, j) => (i === j ? v : x)) })
                    )}
                  </React.Fragment>
                ))}
              </div>
              <label className="block">
                Player instructions
                <textarea
                  className={control}
                  maxLength={140}
                  value={s.instructions}
                  onChange={(e) => patch({ instructions: e.target.value })}
                />
              </label>
            </fieldset>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {inputs.map((t, i) => (
                  <button
                    key={t}
                    className={press}
                    disabled={
                      view.outcome !== null ||
                      cursor >= 32 ||
                      !s.rules.some((r) => r.event === t || r.event === "Every turn")
                    }
                    onClick={() => {
                      record([...moves.slice(0, cursor), i]);
                      seek(cursor + 1);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 items-center">
                <button className={press} disabled={!cursor} onClick={() => seek(cursor - 1)}>
                  Back
                </button>
                Turn {cursor} / {moves.length}
                <button
                  className={press}
                  disabled={cursor === moves.length}
                  onClick={() => seek(cursor + 1)}
                >
                  Step
                </button>
              </div>
              <p>
                {moves
                  .slice(0, cursor)
                  .map((i) => events[i])
                  .join(" → ") || "Choose an input to step."}
              </p>
              <p className="font-mono text-mint">
                {slots.map((f) => f.label + "=" + view.v[f.id]).join(" · ")}
              </p>
              <p>{view.trace.join(" → ")}</p>
              <p>
                Timers{" "}
                {view.queue.map((t) => "#" + (t.index + 1) + " at " + t.at).join(", ") || "empty"}
              </p>
              {view.outcome !== null && (
                <button
                  disabled={locked}
                  className={press + " text-mint"}
                  onClick={() =>
                    commit({
                      proofs: proofs.map((p, i) =>
                        i === view.outcome ? moves.slice(0, cursor) : p
                      ),
                    })
                  }
                >
                  Record win · {marks[view.outcome]}
                </button>
              )}
            </>
          )}
          <p>Test every stamp. Select a recording to inspect its turns.</p>
          <div className="flex flex-wrap gap-1">
            {proofs.map((p, i) => (
              <button
                key={i}
                disabled={!p.length || !!error}
                className={
                  press + (replay(s, game.seed, p).outcome === i ? " text-mint" : " text-sun")
                }
                onClick={() => {
                  play(true);
                  record(p);
                  seek(0);
                }}
              >
                {marks[i]} {replay(s, game.seed, p).outcome === i ? "✓" : "—"}
              </button>
            ))}
          </div>
        </div>
        <fieldset disabled={locked || playing} className="space-y-3">
          <p className="leading-relaxed">
            Rules run top to bottom. Timers capture a value now and run before input on a later
            turn. Coordinates wrap. Reflect returns 4 minus the value. Random draws from zero
            through the absolute value using the page seed. Win uses 0 Sun, 1 Moon, 2 Heart, 3 Club
            or 4 Star.
          </p>
          {s.rules.map((r, i) => {
            const edit = (change: Partial<Rule>) =>
              rules(s.rules.map((x, j) => (j === i ? { ...x, ...change } : x)));
            return (
              <div key={i} className="rounded-control bg-bg border border-line p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-mint mr-auto">Rule {i + 1}</strong>
                  <button
                    className={press}
                    disabled={!i}
                    onClick={() => {
                      const next = s.rules.slice();
                      next.splice(i, 1);
                      next.splice(i - 1, 0, r);
                      rules(next);
                    }}
                  >
                    Move up
                  </button>
                  <button
                    className={press}
                    disabled={s.rules.length >= 24}
                    onClick={() => rules([...s.rules, r])}
                  >
                    Duplicate
                  </button>
                  <button
                    className={press}
                    onClick={() => rules(s.rules.filter((_, j) => j !== i))}
                  >
                    Delete
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {select("When", [...inputs, "Every turn"], r.event, (event) =>
                    edit({ event: event as Rule["event"] })
                  )}
                  {select("If", checks, r.when, (when) => edit({ when: when as Rule["when"] }))}
                  {r.when !== "Always" && (
                    <>
                      {field("Property", r.left, (left) => edit({ left }))}
                      {number("Compare with", r.right, (right) => edit({ right }))}
                    </>
                  )}
                  {select("Do", actions, r.op, (op) => edit({ op: op as Rule["op"] }))}
                  {r.op !== "Win" &&
                    field("Target", r.target, (target) => edit({ target }), "write")}
                  {field("Value from", r.source, (source) => edit({ source }), "source")}
                  {r.source === -1 && number("Number", r.amount, (amount) => edit({ amount }))}
                  {number("Delay in turns", r.delay, (delay) => edit({ delay }), 0, 5)}
                </div>
              </div>
            );
          })}
          <button
            className={press}
            disabled={s.rules.length >= 24}
            onClick={() => rules([...s.rules, newRule])}
          >
            + Add rule
          </button>
          {error && <p role="alert">{error}</p>}
        </fieldset>
      </div>
    </section>
  );
}
