import { colors } from "./tokens";

// Two interlocking coloured halves around a transparent T, on a 100-unit square.
export const brandShape =
  "M50 5C76 5 94 25 94 50S76 95 50 95 6 75 6 50 24 5 50 5ZM27 30H73V43H57V72H43V43H27Z";
export const brandClips = [
  "M0 0H58L47 26 72 50 43 76 49 100H0Z",
  "M58 0H100V100H49L43 76 72 50 47 26Z",
] as const;

export function brandSvg() {
  const clips = brandClips
    .map((d, i) => `<clipPath id="half${i}"><path d="${d}"/></clipPath>`)
    .join("");
  const artwork = [colors.violet, colors.coral]
    .map(
      (fill, i) =>
        `<path d="${brandShape}" fill="${fill}" fill-rule="evenodd" clip-path="url(#half${i})"/>`
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${clips}</defs>${artwork}</svg>`;
}

// The mint spark remains a decorative recognition motif on the handwritten desk.
export const recognition =
  "M48 18Q50 12 52 18Q53 24 59 25Q65 27 59 29Q53 30 52 36Q50 42 48 36Q47 30 41 29Q35 27 41 25Q47 24 48 18Z";
