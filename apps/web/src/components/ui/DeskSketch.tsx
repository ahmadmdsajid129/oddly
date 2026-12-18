import React from "react";
import { colors as c, recognition } from "@oddly/ui-tokens";

const drawings = {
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
