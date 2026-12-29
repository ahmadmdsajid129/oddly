"use client";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import {
  WIDTH,
  HEIGHT,
  TICK_MS,
  type EngineFrame,
  type EngineProject,
  type LiveInput,
} from "@oddly/shared/engine";
import { paintEngine, canvasPoint, PinchTracker } from "@oddly/shared/engine-render";
import { deskAction } from "@/components/ui/DeskSketch";

type State = {
  waiting: boolean;
  startsAt: string | null;
  frame: EngineFrame;
  role: number;
  accepted?: boolean;
  running?: boolean;
  retryMine?: boolean;
};
export function LiveRoom({
  attemptId,
  project,
  qaEndpoint,
  onExit,
}: {
  attemptId: string;
  project: EngineProject;
  qaEndpoint?: string;
  onExit?: () => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    inflight = useRef(false),
    mounted = useRef(true),
    stopped = useRef(false);
  const queue = useRef<{ id: string; event: LiveInput }[]>([]);
  const lastMove = useRef(0),
    pointer = useRef<number | null>(null),
    downPoint = useRef<{ x: number; y: number } | null>(null),
    pinch = useRef(new PinchTracker());
  async function sync() {
    const next = queue.current[0];
    if (inflight.current || stopped.current || (!next && document.hidden)) return;
    inflight.current = true;
    try {
      const r = await fetch(qaEndpoint ?? "/v1/engine/attempts/" + attemptId + "/live", {
        credentials: "include",
        cache: "no-store",
        ...(next
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: next.id, event: { ...next.event, tick: 1 } }),
            }
          : {}),
      });
      if (r.status === 404 || r.status === 403) {
        stopped.current = true;
        setError(
          qaEndpoint
            ? "This private test is no longer available."
            : "This Orbit is no longer available."
        );
        return;
      }
      if (!r.ok) throw Error("Connection interrupted.");
      const result: State = await r.json();
      if (!mounted.current) return;
      if (next && result.accepted !== false) queue.current.shift();
      setState(result);
      setOnline(true);
      setError("");
      if (result.frame.result) {
        queue.current = [];
        stopped.current = !result.retryMine;
      }
    } catch {
      if (mounted.current) {
        setOnline(false);
        setError("Reconnecting to your Twin…");
      }
    } finally {
      inflight.current = false;
    }
  }
  useEffect(() => {
    mounted.current = true;
    stopped.current = false;
    void sync();
    const id = setInterval(() => {
      void sync();
    }, 750);
    return () => {
      mounted.current = false;
      clearInterval(id);
    };
  }, [attemptId]);
  function paint() {
    if (canvas.current && state)
      paintEngine(canvas.current, project, state.frame, { onImage: paint });
  }
  useEffect(paint, [state, project]);
  const ready =
    !!state?.startsAt &&
    (state.running ?? Date.now() >= Date.parse(state.startsAt)) &&
    !state.frame.result &&
    online &&
    !stopped.current;
  function send(event: LiveInput) {
    if (!ready) return;
    const pending = queue.current;
    if (event.kind === "drag" && pending.at(-1)?.event.kind === "drag" && pending.length > 1)
      pending[pending.length - 1] = { id: crypto.randomUUID(), event };
    else if (pending.length < 8) pending.push({ id: crypto.randomUUID(), event });
    void sync();
  }
  async function retry() {
    if(!qaEndpoint||!state?.startsAt||retrying)return;
    setRetrying(true);
    try{
      const response=await fetch(qaEndpoint,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({retry:state.startsAt})});
      if(!response.ok)throw Error();
      const next:State=await response.json();
      setState(next);setError("");setOnline(true);stopped.current=false;
    }catch{setError("Could not request a retry. Try again.");}finally{setRetrying(false);}
  }
  const scene = project.scenes.find((s) => s.id === state?.frame.scene);
  return (
    <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4 pb-24">
      {onExit ? (
        <button className={deskAction} onClick={onExit}>
          Back to private QA
        </button>
      ) : (
        <Link className={deskAction} href="/games/workshop">
          ← Workshop
        </Link>
      )}
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{project.name}</h1>
      <section className="bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-4 space-y-3">
        <p role="status" className="font-bold">
          {error ||
            (!state
              ? "Connecting…"
              : state.waiting
                ? "Waiting for your Twin to join this game."
                : state.frame.result
                  ? "Shared round complete"
                  : !ready
                    ? "Both Twins ready. Starting…"
                    : "Live together · Player " + (state.role + 1))}
        </p>
        {state && !state.waiting && (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <p>{scene?.instructions}</p>
              <span>{Math.ceil(((project.maxTicks - state.frame.tick) * TICK_MS) / 1000)}s</span>
            </div>
            {qaEndpoint && !state.frame.result && (
              <div className="flex flex-wrap items-center gap-3">
                <button disabled={!ready} className={deskAction+" !bg-mint"} onClick={()=>send({kind:state.role===0?"right":"left"})}>Move my half</button>
                <p aria-live="polite">Player 1 {state.frame.variables.leftready?"moved":"ready"} · Player 2 {state.frame.variables.rightready?"moved":"ready"}</p>
              </div>
            )}
            <canvas
              className="w-full h-auto touch-none border-2 border-ink rounded-m"
              width={WIDTH}
              height={HEIGHT}
              ref={canvas}
              aria-label="Shared live puzzle canvas"
              role="img"
              tabIndex={0}
              onPointerDown={(e) => {
                if (!ready) return;
                const p = canvasPoint(e.currentTarget, e.clientX, e.clientY);
                e.currentTarget.setPointerCapture(e.pointerId);
                if (e.pointerType === "touch" && pinch.current.down(e.pointerId, p)) {
                  send({ kind: "release", ...p });
                  return;
                }
                if (pointer.current !== null) return;
                pointer.current = e.pointerId;
                downPoint.current = p;
                send({ kind: "press", ...p });
              }}
              onPointerMove={(e) => {
                if (pinch.current.active) {
                  const event = pinch.current.move(
                    e.pointerId,
                    canvasPoint(e.currentTarget, e.clientX, e.clientY)
                  );
                  if (event) send(event);
                  return;
                }
                if (pointer.current !== e.pointerId || Date.now() - lastMove.current < 100) return;
                lastMove.current = Date.now();
                send({ kind: "drag", ...canvasPoint(e.currentTarget, e.clientX, e.clientY) });
              }}
              onPointerUp={(e) => {
                if (pinch.current.up(e.pointerId)) {
                  pointer.current = null;
                  return;
                }
                if (pointer.current !== e.pointerId) return;
                pointer.current = null;
                const p = canvasPoint(e.currentTarget, e.clientX, e.clientY);
                send({ kind: "release", ...p });
                if (
                  downPoint.current &&
                  Math.hypot(p.x - downPoint.current.x, p.y - downPoint.current.y) < 18
                )
                  send({ kind: "tap", ...p });
                downPoint.current = null;
              }}
              onPointerCancel={() => {
                pointer.current = null;
                pinch.current.reset();
                send({ kind: "release", x: 0, y: 0 });
              }}
              onKeyDown={(e) => {
                const d = {
                  ArrowLeft: "left",
                  ArrowRight: "right",
                  ArrowUp: "up",
                  ArrowDown: "down",
                }[e.key] as "left" | "right" | "up" | "down" | undefined;
                if (d) {
                  e.preventDefault();
                  send({ kind: d });
                }
              }}
            />
            {!qaEndpoint && !state.frame.result && (
              <div className="flex flex-wrap gap-2">
                {scene?.rules.some((r) => r.event === "pinch") &&
                  [-20, 20].map((delta) => (
                    <button
                      key={delta}
                      className={deskAction}
                      disabled={!ready}
                      onClick={() => send({ kind: "pinch", x: WIDTH / 2, y: HEIGHT / 2, delta })}
                    >
                      {delta < 0 ? "Pinch in" : "Pinch out"}
                    </button>
                  ))}
                {(["left", "right", "up", "down", "wait"] as const).map((kind) => (
                  <button
                    className={deskAction}
                    disabled={!ready}
                    key={kind}
                    onClick={() => send({ kind })}
                  >
                    {kind}
                  </button>
                ))}
                {state.frame.objects
                  .filter((o) => o.interactive && o.visible)
                  .map((o) => (
                    <button
                      className={deskAction}
                      disabled={!ready}
                      key={o.id}
                      onClick={() => send({ kind: "tap", x: o.x, y: o.y })}
                    >
                      Tap {o.name}
                    </button>
                  ))}
              </div>
            )}
            {state.frame.result && (
              <div className="border-2 border-ink bg-mint/30 rounded-m p-3">
                <h2 className="font-bold">
                  {state.frame.result.win ? "You solved it together!" : "Round finished"}
                </h2>
                <p>Verified shared score {state.frame.result.score}/100</p>
                {qaEndpoint&&<button className={deskAction+" mt-3"} disabled={retrying||state.retryMine} onClick={()=>void retry()}>
                  {state.retryMine?"Waiting for your Twin to retry":"Retry private game"}
                </button>}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
