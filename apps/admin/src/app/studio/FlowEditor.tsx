"use client";
import React, { useState, useRef } from "react";
import { blocks, graphError, marks, type Block, type Graph } from "@oddly/shared/tickets";
import {
  Flag,
  GitFork,
  MoveRight,
  Brain,
  MousePointer2,
  FlipHorizontal,
  ToggleRight,
  Stamp,
  GripHorizontal,
  Trash2,
  Plus,
  Minus,
  Waypoints,
} from "lucide-react";
const ops = {
  start: Stamp,
  shift: MoveRight,
  mirror: FlipHorizontal,
  fork: GitFork,
  pick: MousePointer2,
  echo: Brain,
  lights: ToggleRight,
  end: Flag,
};
const style =
  "inline-flex items-center justify-center gap-1 rounded-chip min-h-[44px] min-w-[44px] border border-line-strong hover:border-mint disabled:opacity-40 px-2 text-xs";
const root: Block = { id: 0, x: 24, y: 24, n: 2, op: "start" };
export const blank: Graph = { version: 1, nodes: [root] };
export const demo: Graph = {
  version: 1,
  nodes: [
    { ...root, next: 1, y: 120 },
    { id: 1, x: 260, y: 120, op: "fork", n: 2, next: 2, alt: 3 },
    { id: 2, x: 500, y: 24, op: "shift", n: 2, next: 4 },
    { id: 3, x: 500, y: 216, op: "echo", n: 2, next: 5 },
    { id: 4, x: 740, y: 24, op: "lights", n: 3, next: 6 },
    { id: 5, x: 740, y: 216, op: "pick", n: 1, next: 6 },
    { id: 6, x: 980, y: 120, op: "end", n: 1 },
  ],
};
const param: Partial<Record<Block["op"], string>> = {
  shift: "Steps right",
  fork: "First stamps on path A",
  lights: "Lights required",
  echo: "Pattern length",
};
function caption(b: Block) {
  switch (b.op) {
    case "start":
      return "5 starting stamps";
    case "fork":
      return "A: " + marks.slice(0, b.n).join(", ");
    case "end":
      return "Submit solution";
    case "shift":
      return "+" + b.n + " spaces, wrapping";
    case "echo":
      return b.n + 1 + " symbols in order";
    case "pick":
      return "Tap destination";
    case "lights":
      return b.n + " in a row";
    case "mirror":
      return "Flip around centre";
  }
}
type Port = "next" | "alt";
function outputs(b: Block): Port[] {
  return b.op === "fork" ? ["next", "alt"] : b.op === "end" ? [] : ["next"];
}
export function FlowEditor({
  graph,
  commit,
  locked,
}: {
  graph: Graph;
  commit: (g: Graph) => void;
  locked: boolean;
}) {
  const [selected, pick] = useState(0),
    [zoom, scale] = useState(1),
    [wire, connect] = useState<Port>(),
    [moving, move] = useState<Block>();
  const scroller = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; b: Block } | null>(null);
  const nodes = graph.nodes.map((b) => (b.id === moving?.id ? moving : b));
  const active = nodes.find((b) => b.id === selected) ?? nodes[0]!;
  const issue = graphError(graph);
  React.useEffect(() => {
    connect(undefined);
  }, [graph]);
  const W = Math.max(960, ...nodes.map((b) => b.x + 260)),
    H = Math.max(420, ...nodes.map((b) => b.y + 185));
  function save(next: Block[]) {
    if (!locked) commit({ version: 1, nodes: next });
    connect(undefined);
  }
  function patch(v: Partial<Block>) {
    save(nodes.map((b) => (b === active ? { ...b, ...v } : b)));
  }
  function choose(b: Block) {
    if (wire && b !== active && b.op !== "start") {
      patch({ [wire]: b.id });
      return;
    }
    pick(b.id);
    connect(undefined);
  }
  function add(op: Block["op"]) {
    const id = Array.from({ length: 21 }, (_, i) => i).find((i) => !nodes.some((b) => b.id === i))!;
    const port = wire ?? outputs(active).find((k) => active[k] === undefined);
    let x = active.x + 240,
      y = active.y + (port === "alt" ? 180 : 0);
    if (x > 2600) {
      x = 24;
      y += 180;
    }
    for (
      let j = 0;
      j < 180 && nodes.some((b) => Math.abs(b.x - x) < 215 && Math.abs(b.y - y) < 150);
      j++
    ) {
      y += 180;
      if (y > 2600) {
        x = (x + 240) % 2400;
        y = 24;
      }
    }
    const child = { id, x, y: Math.min(2600, y), op, n: 2 };
    save([...nodes.map((b) => (b === active && port ? { ...b, [port]: id } : b)), child]);
    pick(id);
    requestAnimationFrame(() =>
      scroller.current?.scrollTo({
        left: (x + 216) * zoom - scroller.current.clientWidth,
        top: y * zoom - 80,
      })
    );
  }
  function remove() {
    save(
      nodes
        .filter((b) => b.id !== active.id)
        .map((b) => ({
          ...b,
          next: b.next === active.id ? undefined : b.next,
          alt: b.alt === active.id ? undefined : b.alt,
        }))
    );
    pick(0);
  }
  function finish() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (moving && (moving.x !== d.b.x || moving.y !== d.b.y)) save(nodes);
    move(undefined);
  }
  return (
    <section className="rounded-card border border-line-strong bg-s1 overflow-hidden">
      <div className="p-3 flex items-center flex-wrap gap-2">
        <strong className="mr-auto flex gap-2 items-center">
          <Waypoints className="text-mint" />
          Rules &middot; {nodes.length}/20
        </strong>
        <button
          className={style}
          title="Zoom out"
          disabled={zoom <= 0.5}
          onClick={() => scale(zoom - 0.25)}
        >
          <Minus size={16} />
        </button>
        <button className={style} onClick={() => scale(1)}>
          {zoom * 100}%
        </button>
        <button
          className={style}
          title="Zoom in"
          disabled={zoom >= 1.5}
          onClick={() => scale(zoom + 0.25)}
        >
          <Plus size={16} />
        </button>
      </div>
      <fieldset disabled={locked} className="flex flex-wrap gap-2 px-3 pb-3">
        {(Object.keys(ops) as Block["op"][])
          .filter((k) => k !== "start")
          .map((k) => {
            const Icon = ops[k];
            return (
              <button
                key={k}
                className={style + " bg-s2"}
                disabled={nodes.length >= 20}
                onClick={() => add(k)}
              >
                <Icon size={16} className="text-lilac" />+ {blocks[k]}
              </button>
            );
          })}
      </fieldset>
      <div className="flex flex-wrap gap-2 px-3 py-2 items-center bg-s2 text-sm">
        <strong>
          #{active.id} {blocks[active.op]}
        </strong>
        {param[active.op] && (
          <label>
            {param[active.op]}{" "}
            <select
              disabled={locked}
              className={style + " bg-bg"}
              value={active.n}
              onChange={(e) => patch({ n: +e.target.value })}
            >
              {[1, 2, 3, 4].map((i) => (
                <option key={i} value={i}>
                  {active.op === "echo" ? i + 1 : i}
                </option>
              ))}
            </select>
          </label>
        )}
        {outputs(active).map((k) => (
          <label key={k}>
            {active.op === "fork" ? (k === "next" ? "A" : "B") : "Next"}{" "}
            <select
              disabled={locked}
              className={style + " bg-bg max-w-[180px]"}
              value={active[k] ?? ""}
              onChange={(e) => patch({ [k]: e.target.value === "" ? undefined : +e.target.value })}
            >
              <option value="">Unwired</option>
              {nodes
                .filter((b) => b !== active && b.op !== "start")
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    #{b.id} {blocks[b.op]}
                  </option>
                ))}
            </select>
          </label>
        ))}
        <button
          className={style + " ml-auto text-coral"}
          disabled={locked || active.op === "start"}
          onClick={remove}
        >
          <Trash2 size={16} />
          Delete block
        </button>
      </div>
      <p className="px-3 py-2 text-sm text-tx2">
        {wire
          ? "Choose a destination block or add a new block. Select the source again to cancel."
          : "Drag the grip to move. Adding a block fills the first open output. Click an output, then a block to rewire."}
      </p>
      <div className="overflow-auto h-[420px] bg-bg" ref={scroller}>
        <div className="relative overflow-hidden" style={{ width: W * zoom, height: H * zoom }}>
          <div
            className="absolute origin-top-left"
            style={{ width: W, height: H, transform: "scale(" + zoom + ")" }}
          >
            <svg className="absolute inset-0 w-full h-full text-line-strong" aria-hidden="true">
              <defs>
                <pattern id="graphdots" width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="8" cy="8" r="1" fill="currentColor" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#graphdots)" />
              {nodes.flatMap((b) =>
                outputs(b).map((k) => {
                  const to = nodes.find((t) => t.id === b[k]);
                  if (!to) return null;
                  const x = b.x + 200,
                    y = b.y + (b.op === "fork" ? (k === "next" ? 78 : 116) : 100),
                    u = to.x,
                    v = to.y + 52;
                  return (
                    <g key={b.id + k} className={k === "alt" ? "text-sun" : "text-mint"}>
                      <path
                        d={`M${x} ${y} C${x + 62} ${y} ${u - 62} ${v} ${u} ${v}`}
                        stroke="currentColor"
                        strokeWidth="2.5"
                        fill="none"
                      />
                      <path d={`M${u} ${v}l-10 -6v12z`} fill="currentColor" />
                    </g>
                  );
                })
              )}
            </svg>

            {nodes.map((b) => {
              const Icon = ops[b.op];
              return (
                <div
                  key={b.id}
                  style={{ left: b.x, top: b.y }}
                  className={
                    "absolute w-[200px] rounded-control border-2 p-2 " +
                    (active.id === b.id ? "border-mint bg-s3 z-10" : "border-line-strong bg-s1")
                  }
                >
                  <div className="flex gap-1 items-center">
                    <button
                      aria-pressed={active.id === b.id}
                      onClick={() => choose(b)}
                      className="text-left flex-1 min-h-[44px] text-sm font-semibold"
                    >
                      <span className="flex items-center gap-1 text-xs text-lilac">
                        <Icon size={16} /> #{b.id}
                      </span>
                      {blocks[b.op]}
                    </button>
                    <button
                      disabled={locked}
                      className={style + " cursor-grab touch-none"}
                      aria-label={"Move block " + b.id}
                      onPointerDown={(e) => {
                        if (!e.isPrimary) return;
                        drag.current = { x: e.clientX, y: e.clientY, b };
                        e.currentTarget.setPointerCapture(e.pointerId);
                        pick(b.id);
                        connect(undefined);
                      }}
                      onPointerMove={(e) => {
                        const d = drag.current;
                        if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                        const snap = (v: number) =>
                          Math.max(0, Math.min(2600, Math.round(v / 8) * 8));
                        move({
                          ...b,
                          x: snap(d.b.x + (e.clientX - d.x) / zoom),
                          y: snap(d.b.y + (e.clientY - d.y) / zoom),
                        });
                      }}
                      onPointerCancel={() => {
                        drag.current = null;
                        move(undefined);
                      }}
                      onPointerUp={finish}
                    >
                      <GripHorizontal size={18} />
                    </button>
                  </div>
                  <p className="text-xs text-tx2 py-1">{caption(b)}</p>
                  <div className="flex gap-1">
                    {outputs(b).map((k) => (
                      <button
                        disabled={locked}
                        key={k}
                        className={style + " flex-1 " + (k === "alt" ? "text-sun" : "text-mint")}
                        aria-pressed={wire === k && active.id === b.id}
                        onClick={() => {
                          pick(b.id);
                          connect(active.id === b.id && wire === k ? undefined : k);
                        }}
                      >
                        {b.op === "fork" ? (k === "next" ? "A" : "B") : "Next"}{" "}
                        {b[k] === undefined ? "+" : "→ #" + b[k]}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p role="status" className={"p-3 text-sm " + (issue ? "text-sun" : "text-mint")}>
        {issue || "All five paths reach Finish. Try the playable board below."}
      </p>
    </section>
  );
}
