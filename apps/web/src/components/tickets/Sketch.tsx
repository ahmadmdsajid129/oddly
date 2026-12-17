import React from "react";
import { colors as c, recognition } from "@oddly/ui-tokens";
import { animals } from "@oddly/shared";

// Each engraving uses two ink plates. The same paths are cut into quarters on Monday.
const drawings = [
  [
    "M58 51C30 -8 -8 14 19 58Q7 112 56 79M61 52Q63 32 82 29M20 58Q35 46 49 61M28 32Q35 30 41 42M19 66Q25 91 46 75M55 57Q57 94 62 82",
    "M62 52C91 -3 132 10 101 57C120 103 77 104 63 77M59 52Q60 32 41 26M102 57Q88 43 71 57M89 28Q79 32 76 41M96 65Q86 88 75 73M63 54Q69 84 61 85M29 101l-4 7M93 99l6 5",
  ],
  [
    "M14 11Q38 20 45 33Q60 30 77 33L103 10L99 58L109 69L62 104L17 76L24 67L11 66L19 50ZM33 58Q40 54 45 62M31 47L24 28L39 39M53 84L67 84L60 92Z",
    "M81 40L94 24L88 47M75 61Q80 53 88 56M24 67Q43 66 55 85M65 85Q77 65 99 64M60 92L60 102M55 40l-3 8M64 39l2 8M11 88l15 -4M92 83l16 6",
  ],
  [
    "M17 14L42 27Q62 19 80 26L104 14L99 43C114 98 80 105 53 100Q12 100 21 43ZM59 51C55 16 12 37 30 61Q47 82 59 51ZM42 47v7M14 106L108 102M38 97l-4 11M82 98l4 9",
    "M62 51C64 18 106 32 91 60Q75 82 62 51ZM77 45v9M54 62L61 72L68 61ZM42 77l6 5l5 -5M68 77l6 5l6 -6M54 87l6 5l5 -5M19 62Q6 79 10 89L21 82M100 60L110 88L98 83",
  ],
  [
    "M23 20Q47 24 60 54Q78 25 99 18L94 57C90 80 33 85 27 52ZM60 78Q65 99 58 112M58 108Q28 106 14 78Q43 77 58 108",
    "M41 28Q44 14 58 7Q76 21 78 30M39 60Q43 72 62 75Q79 64 81 47M61 107Q67 80 106 73Q95 106 61 107M12 42l-6 -4M107 45l7 -5M14 56h-6",
  ],
  [
    "M10 60C28 27 65 27 87 51L109 29L106 85L87 68Q43 99 10 60ZM44 37Q63 60 42 80M27 54v4M17 65l9 -2M59 43Q48 52 60 57Q49 64 61 70",
    "M38 38L54 19Q69 20 77 45M47 82L65 95L76 75M73 52Q65 60 74 65M98 47L91 58L101 70M11 36a5 5 0 1 0 1 -10a5 5 0 1 0 -1 10M27 18a3 3 0 1 0 1 -6a3 3 0 1 0 -1 6",
  ],
];
export function Plate({
  item,
  layer,
  mono = false,
}: {
  item: number;
  layer?: number;
  mono?: boolean;
}) {
  return (
    <g fill="none" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
      {drawings[item]!.map((d, i) =>
        layer === undefined || layer === i ? (
          <path key={i} d={d} stroke={mono ? "currentColor" : i ? c.violet : c.ink} />
        ) : null
      )}
    </g>
  );
}
export function Picture({ item, className = "" }: { item: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" role="img" aria-label={animals[item]}>
      <Plate item={item} />
    </svg>
  );
}
export function Flourish() {
  return (
    <svg aria-hidden="true" viewBox="0 0 180 20" className="w-40 mx-auto -mt-1">
      <path d="M2 15Q55 0 158 7Q78 6 2 19Z" fill={c.coral} />
      <path
        d={recognition}
        transform="translate(169 9) scale(.54) translate(-50 -27)"
        fill={c.mint}
        stroke={c.ink}
        strokeWidth="2"
      />
    </svg>
  );
}

export function Binding() {
  return (
    <svg
      viewBox="0 0 120 50"
      className="w-1/4 max-w-[104px] -rotate-3"
      aria-hidden="true"
      fill="none"
      stroke={c.ink}
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M4 34C14 3 37 43 25 31S28 9 42 24Q51 34 56 17" strokeDasharray="3 5" />
      <g transform="rotate(12 80 25)">
        <path fill={c.coral} d="M60 6L100 8Q94 13 101 18L99 38L59 36Q66 31 60 26Z" />
        <path fill={c.cream} d="M51 15L94 12L96 21Q89 25 97 29L98 40L53 44L52 34Q60 31 52 26Z" />
        <path d="M64 16L66 40" strokeDasharray="2 4" />
        <path fill={c.mint} d="M79 36Q61 24 74 21L80 25Q86 16 90 23Q92 28 79 36Z" />
      </g>
      <path d="M105 16L112 9M108 22L117 20M107 29L114 34" />
    </svg>
  );
}
