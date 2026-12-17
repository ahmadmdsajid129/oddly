import React, { useRef, useState } from "react";
import { colors as c, recognition } from "@oddly/ui-tokens";
import { marks, nearest, targets, themes, monday, type Puzzle, type Point } from "@oddly/shared";
import { triggerHaptic } from "@/lib/sound-haptics";
import { Drag, clamp } from "./Drag";
import s from "./game.module.css";

export const button =
  "min-h-[44px] min-w-[44px] px-3 py-2 rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display font-bold text-sm bg-paper disabled:opacity-60";
export const glyphs = ["☀", "☾", "♥", "♣", "★"];
export function CardArt({ index, board }: { index: number; board?: Puzzle }) {
  const order = index ? board?.right : board?.left;
  const sign = (index ? -1 : 1) * ((board?.gap ?? 1) > 0 ? 1 : -1);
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
    </svg>
  );
}
export function restore(key: string, initial: Point[], desk = false) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "null");
    if (
      Array.isArray(list) &&
      list.length === 2 &&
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
export function resumeBoard(storage: string, board: Puzzle) {
  const saved = restore(storage, board.start);
  return nearest(board, saved[0]!, saved[1]!).d <= 3 ? board.start : saved;
}
export function PuzzleBoard({
  board,
  storage,
  busy,
  onPlay,
}: {
  board: Puzzle;
  storage: string;
  busy: boolean;
  onPlay: (p: Point[]) => void;
}) {
  const [points, set] = useState(() => resumeBoard(storage, board));
  const [guide, show] = useState(false),
    [pick, select] = useState<number>();
  const field = useRef<HTMLDivElement>(null);
  const theme = board.day - monday(board.day);
  function check(i: number, p: Point) {
    const next = points.slice();
    next[i] = p;
    return { next, hit: nearest(board, next[0]!, next[1]!) };
  }
  function place(next: Point[]) {
    set(next);
    save(storage, next);
    onPlay(next);
  }
  function snap(t: Point) {
    triggerHaptic(14);
    const x = clamp((points[0]!.x + points[1]!.x) / 2, 40 + Math.abs(t.x) / 2),
      y = clamp((points[0]!.y + points[1]!.y) / 2, 54 + Math.abs(t.y) / 2);
    place([
      { x: x - t.x / 2, y: y - t.y / 2 },
      { x: x + t.x / 2, y: y + t.y / 2 },
    ]);
  }
  const side = board.gap < 0 ? "right" : "left";
  return (
    <>
      <h2 className="text-2xl font-extrabold">{themes[theme]}</h2>
      <p className="text-sm">
        Violet on the {side}.{" "}
        {theme === 3
          ? "Overlap the edges."
          : Math.abs(board.gap) > 95
            ? "Leave a little space."
            : "Bring the edges together."}{" "}
        Line up any two identical symbols. Release on mint.
      </p>
      <div ref={field} className={s.board}>
        <svg
          viewBox="0 0 300 300"
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          <path
            d="M32 150Q150 148 268 150"
            fill="none"
            stroke={c.ink}
            strokeDasharray="3 6"
            opacity=".35"
          />
          {[0, 1].map((i) => (
            <g key={i} transform={"translate(" + (150 + ((i ? 1 : -1) * board.gap) / 2) + " 150)"}>
              <rect
                x="-39"
                y="-54"
                width="78"
                height="108"
                fill="none"
                stroke={i ? c.coral : c.violet}
                strokeWidth="2"
                strokeDasharray="5 6"
                opacity=".6"
              />
              <path d={recognition} transform="translate(-50 -27)" fill={i ? c.coral : c.violet} />
            </g>
          ))}
        </svg>
        {points.map((p, i) => (
          <Drag
            point={p}
            key={i}
            label={(i ? "Coral" : "Violet") + " ticket. Drag or tap for matching controls"}
            disabled={busy}
            onTap={() => show(true)}
            onMove={(pos) =>
              field.current?.toggleAttribute("data-hot", !!pos && check(i, pos).hit.d <= 16)
            }
            onDrop={(pos) => {
              const { next, hit } = check(i, pos);
              if (hit.d <= 16) snap(hit);
              else {
                place(next);
                show(true);
              }
            }}
          >
            <CardArt index={i} board={board} />
          </Drag>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {guide ? (
          <div className="space-y-2">
            <p className="text-sm" aria-live="polite">
              {pick === undefined
                ? "Tap a violet symbol to move it into place."
                : "Now find " + marks[pick] + " on coral."}
            </p>
            <div className="flex justify-center gap-1.5 -mx-2">
              {(pick === undefined ? board.left : board.right).map((mark) => (
                <button
                  key={mark}
                  disabled={busy}
                  className={
                    button +
                    " !px-1" +
                    (pick === undefined ? " !bg-violet text-paper" : " !bg-coral")
                  }
                  aria-label={marks[mark]}
                  onClick={() => {
                    if (pick === undefined) select(mark);
                    else if (pick === mark) snap(targets(board).find((t) => t.mark === mark)!);
                    else select(undefined);
                  }}
                >
                  {glyphs[mark]}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button className={button} onClick={() => show(true)}>
            Hint · tap instead
          </button>
        )}
        <button
          className={button}
          onClick={() => {
            set(board.start);
            save(storage, board.start);
            select(undefined);
            show(false);
          }}
        >
          Reposition
        </button>
      </div>
    </>
  );
}
