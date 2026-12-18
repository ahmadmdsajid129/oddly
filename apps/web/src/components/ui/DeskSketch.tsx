import React from "react";
import { colors as c, recognition } from "@oddly/ui-tokens";

function lens(plus: boolean) {
  return (
    <>
      <path d="M37 43l7-7 16 15q4 7-6 10Z" fill={plus ? c.coral : c.sun} />
      <path d="M49 54l6-6" />
      <path d="M48 25C49 53 6 56 5 27S47-3 48 25Z" fill={plus ? c.mint : c.paper} />
      <path d="M12 23q2-9 10-11" stroke={plus ? c.paper : c.mint} />
      <path d="M16 28l21-2" strokeWidth="6" />
      {plus && <path d="M26 16l1 22" strokeWidth="6" />}
    </>
  );
}

const drawings = {
  zoomIn: lens(true),
  zoomOut: lens(false),
  resetView: (
    <>
      <path
        d="M16 15C42-8 73 26 51 50Q35 66 13 51l6-10C38 56 54 31 38 23Q31 18 24 24L32 32 5 34 8 6Z"
        fill={c.coral}
      />
      <path d="M9 42l-5 2m28-14v10m-5-5h10" />
    </>
  ),
  pauseSpin: (
    <>
      <path fill={c.coral} d="M10 10l15-2 1 46-16 2Z" />
      <path fill={c.sun} d="M38 9l16 2-1 44-16-2Z" />
      <path d="M16 16v11m28-10v7" stroke={c.paper} />
    </>
  ),
  resumeSpin: (
    <>
      <path fill={c.mint} d="M12 6Q10 33 14 58L57 31Z" />
      <path d="M20 20v14" stroke={c.paper} />
    </>
  ),
  starChart: (
    <>
      <path d="M27 5l9 17 20 1-14 14 5 20-19-10-18 10 4-20L2 24l18-2Z" fill={c.sun} />
      <path d="M47 10h13M54 4l-1 13m-1 31 7 5" />
      <path d="M23 28v3m10-4v3m-9 7q5 5 10-1" strokeWidth="3" />
    </>
  ),
  globe: (
    <>
      <path d="M14 6C-10 34 12 64 45 52M30 53l-2 6M16 60l26-1" />
      <circle cx="34" cy="28" r="23" fill={c.mint} />
      <path
        fill={c.sun}
        d="M13 19l15-9 9 9-11 6 3 8-10 3-7-9zM51 14l-8 9 4 6-9 4 2 12 11-3 6-16z"
        strokeWidth="3"
      />
      <path stroke={c.coral} d="M11 40Q36 64 58 26" />
    </>
  ),
  orbit: (
    <>
      <circle cx="31" cy="32" r="16" fill={c.violet} />
      <ellipse
        cx="32"
        cy="32"
        rx="31"
        ry="10"
        transform="rotate(-32 32 32)"
        stroke={c.ink}
        strokeWidth="3"
      />
      <circle cx="49" cy="13" r="7" fill={c.coral} />
      <path d="M9 13h10m-5-5v10M47 50h10m-5-5v10" stroke={c.sun} />
    </>
  ),
  memes: (
    <>
      <path fill={c.coral} d="M22 20Q59 8 57 33Q57 45 49 47L53 56L39 50L22 46Z" />
      <path fill={c.sun} d="M8 44C-5 24 11 7 33 9C57 11 56 46 31 49L14 56L17 48Z" />
      <path d="M13 25L21 21L15 18M39 22L31 19L36 15" />
      <path fill={c.ink} d="M14 32Q28 34 41 27C38 46 21 48 14 32Z" />
      <path stroke={c.coral} d="M24 39Q28 36 32 38" />
      <path d="M47 8L51 3M53 13L60 11M6 11L3 7" />
    </>
  ),
  everyday: (
    <>
      <path d="M42 25Q63 19 58 35Q55 43 44 44" fill={c.paper} />
      <path d="M8 24L47 22Q50 56 30 55Q10 57 8 24Z" fill={c.mint} />
      <path d="M4 55Q24 60 54 54M17 17C9 12 21 10 16 4M43 16Q49 11 44 8" />
      <path fill={c.coral} d="M29 16C10 3 30 0 29 7C36 -3 44 7 29 16Z" />
      <path d="M18 33v3M36 32v3M24 40Q28 44 32 39" />
    </>
  ),
  streak: (
    <>
      <path
        fill={c.coral}
        d="M32 59C11 60 3 38 16 21L20 30Q32 21 26 3Q46 10 43 29L51 20C63 44 51 57 32 59Z"
      />
      <path fill={c.sun} d="M31 58Q15 54 33 32Q50 54 31 58Z" />
      <path d="M9 14L5 9M51 10L55 5" />
    </>
  ),
  account: (
    <>
      <path fill={c.paper} d="M7 15L54 9L59 52L10 55Z" />
      <path d="M21 12L20 5M41 10L40 3" />
      <path fill={c.mint} d="M17 46Q28 28 40 44Z" />
      <path fill={c.sun} d="M20 29C18 18 34 17 35 27S21 39 20 29Z" />
      <path d="M41 25L49 24M42 33L48 32" />
    </>
  ),
  compass: (
    <>
      <circle cx="39" cy="9" r="6" fill={c.sun} />
      <path fill={c.coral} d="M53 34Q55 55 33 59C14 62 3 47 6 31S19 9 34 11Q52 14 53 34Z" />
      <circle cx="31" cy="33" r="20" fill={c.paper} />
      <path d="M30 14v4m2 30v4M12 34h4m30-2h4" strokeWidth="3" />
      <path fill={c.mint} d="M18 46l8-18 18-9-8 19Z" />
      <path fill={c.coral} d="M26 28l18-9-8 19Z" strokeWidth="3" />
      <path d="M52 12l5-6m-2 12 6-1" />
    </>
  ),
  foldedMap: (
    <>
      <path fill={c.paper} d="M4 19l18-9 17 8 17-7 4 39-18 6-18-8-17 9Z" />
      <path fill={c.mint} d="M22 10l17 8 3 38-18-8Z" />
      <path d="M11 42Q20 24 28 37T47 35" strokeDasharray="3 6" strokeWidth="3" />
      <path fill={c.coral} d="M46 32C43 26 32 19 36 10C41 0 56 3 57 13Q58 20 46 32Z" />
      <circle cx="46" cy="14" r="4" fill={c.paper} strokeWidth="2" />
      <path d="M8 8l6 5m0-6-6 7" stroke={c.violet} />
    </>
  ),
  crystalBall: (
    <>
      <path fill={c.mint} d="M20 48C1 38 10 10 29 9S60 34 43 48Z" />
      <path d="M17 29Q17 20 25 17" stroke={c.paper} />
      <path
        fill={c.sun}
        d="M34 17Q35 29 46 30Q35 32 33 42Q31 32 22 31Q32 28 34 17Z"
        strokeWidth="3"
      />
      <path fill={c.violet} d="M17 47Q33 50 46 46L52 56Q35 60 11 57Z" />
      <path d="M49 12l4-7m0 13 7-2M5 13l5 4" />
    </>
  ),
  ticketHunt: (
    <>
      <path fill={c.sun} d="M4 15L45 6l2 10q-8 6 3 11l2 10-41 10-2-10q8-7-3-12Z" />
      <path d="M16 14l6 28" strokeDasharray="3 6" strokeWidth="3" />
      <path fill={c.coral} d="M39 43l6-6 15 16q1 7-7 7Z" />
      <circle cx="34" cy="32" r="16" fill={c.mint} />
      <path d="M24 31q1-7 8-9" stroke={c.paper} />
      <path d="M30 30l8 8m0-9-9 10M53 12l5-5m-3 12 6-1" />
    </>
  ),
  passport: (
    <>
      <path fill={c.paper} d="M12 9L51 7L55 55L14 59Z" />
      <path fill={c.violet} d="M9 10L46 4L51 51L14 57Z" />
      <g stroke={c.paper} strokeWidth="3">
        <circle cx="30" cy="26" r="12" />
        <path d="M18 28L42 24M29 15Q20 26 32 37Q40 26 29 15M23 45L40 42" />
      </g>
    </>
  ),
  history: (
    <>
      <path fill={c.paper} d="M9 14L54 9L58 53L12 58Z" />
      <path fill={c.coral} d="M9 14L54 9L55 23L10 27Z" />
      <path d="M19 6L21 18M43 4L45 15M23 40L30 46L45 31" />
    </>
  ),
  settings: (
    <>
      <path d="M6 18L57 15M7 33L58 31M7 50L56 47" />
      <circle cx="20" cy="17" r="7" fill={c.mint} />
      <circle cx="44" cy="32" r="7" fill={c.sun} />
      <circle cx="27" cy="49" r="7" fill={c.coral} />
    </>
  ),
  help: (
    <>
      <path fill={c.sun} d="M23 49C-6 44 6 4 34 6C62 5 66 46 40 48L22 59Z" />
      <path d="M23 23C24 11 48 15 37 27Q30 31 31 34M31 41h1" />
    </>
  ),
  match: (
    <>
      <path fill={c.paper} d="M3 18L54 10L61 46L10 55Z" />
      <path stroke={c.violet} d="M19 38C9 17 44 11 46 30S21 52 18 33" />
      <path stroke={c.coral} d="M45 27C51 47 19 52 17 35S43 13 46 32" />
      <path
        fill={c.mint}
        d={recognition}
        transform="translate(32 32) scale(.8) translate(-50 -27)"
      />
    </>
  ),
};
export function DeskSketch({
  kind,
  className = "size-8",
}: {
  kind: keyof typeof drawings;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={className + " shrink-0"}
      fill="none"
      stroke={c.ink}
      strokeWidth={kind === "memes" || kind === "everyday" ? 2.7 : 4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawings[kind]}
    </svg>
  );
}

export const deskAction =
  "flex items-center gap-2 px-3 py-2 min-h-[48px] rounded-m border-[2.5px] border-ink bg-paper hover:bg-lavender shadow-sticker sticker-press cursor-pointer font-display font-bold text-sm text-left";
