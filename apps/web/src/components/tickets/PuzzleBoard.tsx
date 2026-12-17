import React from "react";
import { colors as c, recognition, smallProfile } from "@oddly/ui-tokens";
import { type Puzzle, type Point } from "@oddly/shared";
import { clamp } from "./Drag";

export const button =
  "min-h-[44px] min-w-[44px] px-3 py-2 rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display font-bold text-sm bg-paper disabled:opacity-60";
export const glyphs = ["☀", "☾", "♥", "♣", "★"];
export function CardArt({ index, board, half }: { half?: number; index: number; board?: Puzzle }) {
  const cut = React.useId().replaceAll(":", "");
  const order = index ? board?.right : board?.left;
  const sign = (index ? -1 : 1) * 1;
  return (
    <svg
      viewBox="0 0 80 108"
      aria-hidden="true"
      width="100%"
      fill={index ? c.coral : c.violet}
      stroke={c.ink}
      strokeWidth="2.4"
      strokeLinejoin="round"
    >
      <defs>
        <mask id={cut}>
          <rect width="80" height="108" fill={c.paper} stroke="none" />
          {half != null && half >= 0 && (
            <path
              d={smallProfile}
              fill={c.ink}
              stroke="none"
              transform={
                "translate(" + (half ? 45 : 23) + " 75) scale(" + (half ? -0.23 : 0.23) + " .23)"
              }
            />
          )}
        </mask>
      </defs>
      <g mask={"url(#" + cut + ")"}>
        <g transform={sign === 1 ? undefined : "translate(80 0) scale(-1 1)"}>
          <path d="M2 2H34a6 6 0 0 0 12 0H78V106H46a6 6 0 0 0-12 0H2Z" />
          <path stroke={c.cream} strokeDasharray="3 4" d="M16 5V103" />
          <path
            d={recognition}
            transform="translate(32 54) scale(.72) translate(-50 -27)"
            fill={c.mint}
            strokeWidth="3"
          />
        </g>
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i} transform={"translate(" + (40 + sign * 22) + " " + (18 + i * 18) + ")"}>
            <circle r="8.5" fill={c.cream} strokeWidth="1.4" />
            {order && (
              <text
                y="4.6"
                textAnchor="middle"
                stroke="none"
                fill={c.ink}
                fontSize="13"
                fontWeight="bold"
              >
                {glyphs[order[i]!]}
              </text>
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
export function restore(key: string, initial: Point[], desk = false) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "null");
    if (
      Array.isArray(list) &&
      list.length === initial.length &&
      list.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
    )
      return list.map((p) => ({ x: clamp(p.x, desk ? 0 : 40), y: clamp(p.y, desk ? 0 : 54) }));
  } catch {}
  return initial;
}
export function save(key: string, points: Point[]) {
  try {
    localStorage.setItem(key, JSON.stringify(points));
  } catch {}
}
