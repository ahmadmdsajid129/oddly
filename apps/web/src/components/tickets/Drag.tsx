import React, { useEffect, useRef } from "react";
import type { Point } from "@oddly/shared";
import s from "./game.module.css";

export const clamp = (v: number, pad: number, max = 300) => Math.max(pad, Math.min(max - pad, v));
type Props = {
  point: Point;
  label: string;
  desk?: boolean;
  children: React.ReactNode;
  onDrop: (p: Point) => void;
  onTap: () => void;
  disabled?: boolean;
  onMove?: (p: Point | null) => void;
};

// Only the active ticket moves on a frame. No layout reads or React renders on pointermove.
export function Drag({ point, label, children, onDrop, onTap, desk, disabled, onMove }: Props) {
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    w: number;
    h: number;
    start: Point;
    next: Point;
    frame: number;
    moved: boolean;
  }>();
  const skip = useRef(false);
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame ?? 0), []);
  function finish(el: HTMLButtonElement, commit: boolean) {
    const d = drag.current;
    if (!d) return;
    drag.current = undefined;
    cancelAnimationFrame(d.frame);
    el.style.removeProperty("transform");
    el.style.removeProperty("z-index");
    el.removeAttribute("data-moving");
    onMove?.(null);
    if (commit && d.moved) {
      skip.current = true;
      onDrop(d.next);
    }
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      className={desk ? s.stub : s.piece}
      style={{ left: point.x / 3 + "%", top: point.y / 3 + "%" }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || drag.current) return;
        skip.current = false;
        const el = e.currentTarget,
          box = el.parentElement!.getBoundingClientRect();
        el.setPointerCapture(e.pointerId);
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          w: box.width,
          h: box.height,
          start: point,
          next: point,
          frame: 0,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        d.next = {
          x: clamp(d.start.x + (dx * 300) / d.w, desk ? 0 : 40),
          y: clamp(d.start.y + (dy * 300) / d.h, desk ? 0 : 54),
        };
        const el = e.currentTarget;
        if (!d.frame)
          d.frame = requestAnimationFrame(() => {
            d.frame = 0;
            el.dataset.moving = "";
            el.style.zIndex = "3";
            el.style.transform =
              "translate3d(" +
              ((d.next.x - d.start.x) * d.w) / 300 +
              "px," +
              ((d.next.y - d.start.y) * d.h) / 300 +
              "px,0)";
            onMove?.(d.next);
          });
      }}
      onPointerUp={(e) => {
        if (drag.current?.id === e.pointerId) finish(e.currentTarget, true);
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id === e.pointerId) finish(e.currentTarget, false);
      }}
      onClick={(e) => {
        if (!skip.current || !e.detail) onTap();
        skip.current = false;
      }}
      onKeyDown={(e) => {
        const delta: Record<string, number[]> = {
          ArrowUp: [0, -6],
          ArrowDown: [0, 6],
          ArrowLeft: [-6, 0],
          ArrowRight: [6, 0],
        };
        const dir = delta[e.key];
        if (!dir) return;
        e.preventDefault();

        onDrop({
          x: clamp(point.x + dir[0]!, desk ? 0 : 40),
          y: clamp(point.y + dir[1]!, desk ? 0 : 54),
        });
      }}
    >
      {children}
    </button>
  );
}
