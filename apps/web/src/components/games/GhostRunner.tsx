"use client";
import { useEffect, useRef, useState } from "react";
import { colors } from "@oddly/ui-tokens";
import {
  advanceGhost,
  ghostCollision,
  ghostCourse,
  replayGhost,
  gateCentre,
  GHOST_TICKS,
  type GhostCommand,
  type GhostLevel,
} from "@oddly/shared/daily-games";
import { deskAction } from "@/components/ui/DeskSketch";

export function GhostRunner({
  seed,
  level,
  ghost,
  onFinish,
  onInterrupt,
}: {
  seed: number;
  level?: GhostLevel;
  ghost?: GhostCommand[];
  onFinish: (trace: GhostCommand[], ticks: number) => void;
  onInterrupt: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    target = useRef(500),
    callbacks = useRef({ onFinish, onInterrupt });
  callbacks.current = { onFinish, onInterrupt };
  const [seconds, setSeconds] = useState(0);
  const [hint, setHint] = useState(true);
  useEffect(() => {
    const el = canvas.current!,
      context = el.getContext("2d");
    if (!context) return;
    const ctx = context;
    const ghostEnd = ghost ? replayGhost(seed, ghost, level) : null;
    const gates = ghostCourse(seed, level),
      trace: GhostCommand[] = [[0, 500]];
    let frame = 0,
      tick = 0,
      last = 0,
      accumulator = 0,
      x = 500,
      gx = 500,
      gt = 500,
      gi = 0,
      stopped = false;
    function draw() {
      const w = el.width,
        h = el.height,
        playerY = h * 0.78;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = colors.cream;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = colors.lavender;
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      const speed =
        (level?.scrollStart ?? 2) +
        (tick / 1800) * ((level?.scrollEnd ?? 4.5) - (level?.scrollStart ?? 2));
      gates.forEach((g) => {
        const y = playerY - (g.tick - tick) * speed;
        if (y < -25 || y > h + 25) return;
        const c = (gateCentre(g, tick) * w) / 1000,
          gap = (g.half * w) / 1000,
          thickness = g.duration * 2 * speed;
        ctx.fillStyle = colors.sun;
        ctx.strokeStyle = colors.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(0, y - thickness / 2, c - gap, thickness);
        ctx.strokeRect(-2, y - thickness / 2, c - gap + 2, thickness);
        ctx.fillRect(c + gap, y - thickness / 2, w - c - gap, thickness);
        ctx.strokeRect(c + gap, y - thickness / 2, w - c - gap + 2, thickness);
        ctx.strokeStyle = colors.coral;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(c - gap, y);
        ctx.moveTo(c + gap, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        ctx.setLineDash([]);
      });
      if (ghostEnd !== null && tick <= ghostEnd) {
        ctx.strokeStyle = colors.coral;
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc((gx * w) / 1000, playerY, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = colors.violet;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((x * w) / 1000, playerY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    function interrupt() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      callbacks.current.onInterrupt();
    }
    function loop(now: number) {
      if (stopped) return;
      if (!last) last = now;
      const delta = now - last;
      last = now;
      if (delta > 500) {
        interrupt();
        return;
      }
      accumulator += delta;
      while (accumulator >= 1000 / 60 && tick < GHOST_TICKS) {
        accumulator -= 1000 / 60;
        const desired = target.current;
        if (trace[trace.length - 1]![1] !== desired) {
          if (tick === 0) trace[0] = [0, desired];
          else trace.push([tick, desired]);
        }
        const next = advanceGhost(x, desired);
        if (ghost?.[gi]?.[0] === tick) gt = ghost[gi++]![1];
        gx = advanceGhost(gx, gt);
        if (ghostCollision(gates, tick, x, next)) {
          stopped = true;
          draw();
          callbacks.current.onFinish(trace, tick);
          return;
        }
        x = next;
        tick++;
        if (tick % 6 === 0) setSeconds(tick / 60);
      }
      draw();
      if (tick >= GHOST_TICKS) {
        stopped = true;
        callbacks.current.onFinish(trace, tick);
        return;
      }
      frame = requestAnimationFrame(loop);
    }
    const visibility = () => {
      if (document.hidden) interrupt();
    };
    document.addEventListener("visibilitychange", visibility);
    frame = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [seed, ghost, level]);
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    target.current = Math.max(
      0,
      Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000))
    );
    setHint(false);
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between font-display font-extrabold">
        <span>{seconds.toFixed(1)} / 30s</span>
        <button className={deskAction} onClick={onInterrupt}>
          Exit run
        </button>
      </div>
      <canvas
        ref={canvas}
        width={400}
        height={480}
        className="w-full max-h-[55vh] mx-auto border-2 border-ink rounded-m bg-cream touch-none"
        style={{ aspectRatio: "5/6" }}
        tabIndex={0}
        aria-label="Ghost Twin course. Steer with left and right arrows."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => {
          if (
            e.pointerType === "mouse" ||
            e.buttons ||
            e.currentTarget.hasPointerCapture(e.pointerId)
          )
            move(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            target.current = Math.max(
              0,
              Math.min(1000, target.current + (e.key === "ArrowLeft" ? -100 : 100))
            );
            setHint(false);
          }
        }}
      />
      <div className="flex gap-3 justify-center">
        <button
          className={deskAction}
          onPointerDown={() => {
            target.current = Math.max(0, target.current - 180);
            setHint(false);
          }}
          onClick={(e) => {
            if (e.detail === 0) target.current = Math.max(0, target.current - 180);
          }}
        >
          ← Left
        </button>
        <button
          className={deskAction}
          onPointerDown={() => {
            target.current = Math.min(1000, target.current + 180);
            setHint(false);
          }}
          onClick={(e) => {
            if (e.detail === 0) target.current = Math.min(1000, target.current + 180);
          }}
        >
          Right →
        </button>
      </div>
      <p className="text-sm text-center">
        {hint
          ? "Slide your finger, move the mouse or use arrow keys. Stay inside the gaps."
          : "The dotted trail is a recorded run. Keep your ink dot clear of the paper."}
      </p>
    </div>
  );
}
