"use client";

import { useEffect, useRef, useState } from "react";
import { deskAction } from "@/components/ui/DeskSketch";
import { EngineSession, HEIGHT, WIDTH, InkGesture, inkLength, sceneTap, hasJumpControl, type EngineFrame, type EngineProject, type EngineProof, type LiveInput } from "@oddly/shared/engine";
import { canvasPoint, paintEngine, PinchTracker, playEngineSounds } from "@oddly/shared/engine-render";

const keyActions: Record<string, LiveInput["kind"]> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", w: "forward", s: "back", " ": "wait",
};
const buttons = ["left", "right", "up", "down", "forward", "back", "jump", "wait"] as const;

export function PartyRaceBoard({ document, raceKey, busy, submit }: {
  document: EngineProject; raceKey: string; busy: boolean; submit: (proof: EngineProof) => void;
}) {
  const startsWithMovingInk = !!document.scenes.find((scene) => scene.id === document.entry)?.inkBoard?.moving;
  const [frame, setFrame] = useState<EngineFrame>();
  const [proof, setProof] = useState<EngineProof>();
  const [drawing, setDrawing] = useState(startsWithMovingInk);
  const [reset, setReset] = useState(0);
  const [notice, setNotice] = useState("");
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<EngineSession>();
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const ink = useRef(new InkGesture());
  const pinch = useRef(new PinchTracker());
  const send = useRef(submit);
  send.current = submit;
  useEffect(() => () => { void audio.current?.close(); }, []);

  useEffect(() => {
    const checkpoint = `party-race:${raceKey}`;
    const createSession = () => new EngineSession(document, 0, (next) => {
      setFrame(next);
      playEngineSounds(audio.current ?? null, next.sounds, document.assets);
      if (next.tick % 12 === 0 || next.result) {
        try { sessionStorage.setItem(checkpoint, JSON.stringify(run.proof())); } catch {}
      }
      if (next.result?.win) {
        const completed = run.proof();
        setProof(completed);
        send.current(completed);
      }
    });
    let run = createSession();
    if (!reset) {
      try {
        const saved = sessionStorage.getItem(checkpoint);
        if (saved && !run.restore(JSON.parse(saved))) run = createSession();
      } catch {}
    } else {
      try { sessionStorage.removeItem(checkpoint); } catch {}
    }
    session.current = run;
    setFrame(run.frame);
    if (run.frame.result?.win) setProof(run.proof());
    else if (!run.frame.result) run.play();
    return () => { run.pause(); session.current = undefined; };
  }, [document, raceKey, reset]);

  function paint() {
    if (canvas.current && frame) paintEngine(canvas.current, document, frame, { drawing: ink.current.points, onImage: paint });
  }
  useEffect(paint);
  if (!frame) return <p role="status">Opening the course…</p>;
  const scene = document.scenes.find((item) => item.id === frame.scene);
  const rules = scene?.rules.filter((rule) => rule.enabled) ?? [];
  const enqueue = (event: LiveInput) => session.current?.enqueue(event);
  return (
    <div className="space-y-3 min-w-0">
      {scene?.level && <p className="font-bold">Level {scene.level} · {scene.name}</p>}
      <p>{scene?.instructions}</p>
      {document.scenes.some((room) => room.rules.some((rule) => rule.actions.some((action) => action.kind === "sound"))) &&
        <button className={deskAction} aria-pressed={sound} onClick={async () => {
          try {
            audio.current ??= new AudioContext();
            if (sound) await audio.current.suspend();
            else await audio.current.resume();
            setSound(!sound);
          } catch { setNotice("Sound is unavailable on this device."); }
        }}>{sound ? "Sound on" : "Sound off"}</button>}
      {frame.ink && !frame.result && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={deskAction} aria-pressed={drawing} onClick={() => {
            ink.current.cancel(); setDrawing(!drawing); setNotice("");
          }}>{scene?.inkBoard?.moving ? "Draw moving shapes" : "Draw ramps"}</button>
          <span className="text-sm">{frame.ink.remaining} ink left</span>
        </div>
      )}
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} tabIndex={0} role="img" aria-label="Party race board"
        className="block h-auto w-full touch-none select-none rounded-m border-2 border-ink"
        onPointerDown={(event) => {
          if (frame.result) return;
          const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
          event.currentTarget.setPointerCapture(event.pointerId);
          if (drawing && frame.ink) { ink.current.start(event.pointerId, point); return; }
          pointer.current = point;
          enqueue({ kind: event.pointerType === "touch" && pinch.current.down(event.pointerId, point) ? "release" : "press", ...point });
        }}
        onPointerMove={(event) => {
          if (frame.result) return;
          const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
          if (drawing && frame.ink) { ink.current.move(event.pointerId, point); paint(); return; }
          if (pinch.current.active) {
            const gesture = pinch.current.move(event.pointerId, point);
            if (gesture) enqueue(gesture);
          } else if (pointer.current) enqueue({ kind: "drag", ...point });
        }}
        onPointerUp={(event) => {
          if (frame.result) return;
          const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
          if (drawing && frame.ink) {
            const points = ink.current.finish(event.pointerId, point), used = inkLength(points);
            if (points.some((point) => point.y > (scene?.inkBoard?.ceiling ?? HEIGHT))) setNotice("Draw above the dotted line.");
            else if (used >= 16 && used <= frame.ink.remaining && frame.ink.placed < (scene?.inkBoard?.strokes ?? 0)) {
              enqueue({ kind: "draw", points }); setNotice("");
            } else if (used >= 16) setNotice("That shape exceeds your ink allowance.");
            paint(); return;
          }
          const start = pointer.current; pointer.current = null;
          if (pinch.current.up(event.pointerId)) return;
          enqueue({ kind: "release", ...point });
          if (start && Math.hypot(start.x - point.x, start.y - point.y) < 8) enqueue({ kind: "tap", ...point });
        }}
        onPointerCancel={() => {
          ink.current.cancel(); pointer.current = null; pinch.current.reset();
          if (!drawing) enqueue({ kind: "release", x: 0, y: 0 });
          paint();
        }}
        onKeyDown={(event) => {
          const kind = event.key === " " && hasJumpControl(scene) ? "jump" : buttons.find((button) => button === keyActions[event.key]);
          if (kind && (kind === "jump" ? !event.repeat : rules.some((rule) => rule.event === kind))) { event.preventDefault(); enqueue({ kind }); }
        }} />
      {frame.objects.filter((item) => item.visible && item.announce && item.label).map((item) => (
        <p key={item.id} role="status" className="rounded-m bg-lavender p-2">{item.label}</p>
      ))}
      {notice && <p role="status">{notice}</p>}
      {frame.checkpoint && !frame.result && <button className={deskAction} onClick={() => enqueue({ kind: "retry" })}>Restart checkpoint</button>}
      {!frame.result && <div className="flex flex-wrap gap-2">
        {buttons.filter((kind) => kind === "jump" ? hasJumpControl(scene) : rules.some((rule) => rule.event === kind)).map((kind) => (
          <button className={deskAction} key={kind} onClick={() => enqueue({ kind })}>{kind[0]!.toUpperCase() + kind.slice(1)}</button>
        ))}
        {frame.objects.filter((item) => item.visible && item.interactive && rules.some((rule) => rule.event === "tap" && (!rule.target || rule.target === item.id))).map((item) => (
          <button className={deskAction} key={item.id} onClick={() => enqueue({ kind: "tap", ...sceneTap(item, scene) })}>Tap {item.name}</button>
        ))}
      </div>}
      {frame.result?.win && proof && <button className={deskAction} disabled={busy} onClick={() => submit(proof)}>{busy ? "Checking your finish…" : "Send my finish"}</button>}
      {frame.result && !frame.result.win && <button className={deskAction} onClick={() => {
        setDrawing(startsWithMovingInk); ink.current.cancel(); setProof(undefined); setNotice(""); setReset((value) => value + 1);
      }}>Try again · clock keeps running</button>}
    </div>
  );
}
