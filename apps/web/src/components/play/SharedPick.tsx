import { colors, recognition } from "@oddly/ui-tokens";
import styles from "./SharedPick.module.css";

export function WaitHeadline() {
  return (
    <span className="flex flex-col items-start sm:flex-row sm:items-center gap-0 sm:gap-3">
      <span>Wait…</span>
      <span className="sr-only"> you too?</span>
      <svg
        aria-hidden="true"
        className="w-[4.6em] -mt-1 sm:mt-0"
        viewBox="0 -12 274 112"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M72 81Q151 63 254 71Q167 69 105 82"
          fill={colors.coral}
          stroke={colors.coral}
          strokeWidth="2"
        />
        <g
          transform="rotate(-4 120 50) skewX(-7) translate(9 0)"
          stroke={colors.violet}
          strokeWidth="6.6"
        >
          <path d="M17 27C4 70 25 60 38 28C36 48 25 95 7 85C-4 74 41 61 53 39" />
          <path d="M68 29C53 23 42 61 60 57C74 54 77 22 65 30C59 39 75 46 88 33" />
          <path d="M89 28C73 74 99 58 109 29C102 65 112 60 126 44" />
          <g transform="translate(16 0)">
            <path d="M149 10C136 47 130 78 160 41M128 28L167 24" />
            <path d="M175 28C158 23 149 62 167 57C184 51 183 21 172 30C165 38 181 44 193 34M207 29C191 22 179 61 198 57C213 53 214 22 204 30Q200 37 215 39" />
            <path d="M216 17C224 -2 252 4 244 21C240 30 224 31 225 43M224 56l-1 1" />
          </g>
        </g>
      </svg>
    </span>
  );
}

const strokes = [
  {
    color: colors.violet,
    angle: -140,
    line: "M145 104 C160 55 242 78 217 119 C200 149 118 135 148 94",
  },
  {
    color: colors.coral,
    angle: -55,
    line: "M216 113 C203 157 121 128 151 92 C180 58 239 79 214 120",
  },
];

export function SharedPick() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 -8 360 198"
      className="w-full max-w-[360px] justify-self-end overflow-visible"
      stroke={colors.ink}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <g transform="rotate(-5 180 104)">
        <path d="M69 57L292 59L290 156L65 153Z" fill={colors.ink} />
        <path d="M65 52L288 54L286 151L61 148Z" fill={colors.paper} />
        <path
          d="M65 70L287 72M63 132L286 135"
          opacity=".24"
          strokeDasharray="5 7"
          strokeWidth="2"
        />
        <path
          d="M180 119C174 113 155 98 166 91Q173 86 180 96C193 78 211 99 180 119Z"
          fill={colors.mint}
        />
        <path d="M100 102C101 87 123 91 120 105C118 117 98 115 100 102ZM110 82v4M110 120v4M89 103h4M127 103h4M95 88l3 3M123 116l3 3M95 118l3 -3M122 91l3 -3M250 87C220 91 235 134 264 111Q243 110 250 87Z" />
      </g>
      <path
        d={recognition}
        transform="translate(182 43) scale(1.35) translate(-50 -27)"
        fill={colors.mint}
        strokeWidth="2"
      />
      <path d="M154 45l-8 -6M209 40l7 -9M57 165l-10 8M72 166l-3 10M300 142l13 6" />
      {strokes.map(({ line, color, angle }, i) => (
        <g key={color} style={{ "--delay": i ? "var(--dur-ui)" : "0ms" } as React.CSSProperties}>
          <path className={styles.line} d={line} pathLength="1" stroke={color} strokeWidth="4" />
          <g className={styles.tip} style={{ offsetPath: 'path("' + line + '")' }}>
            <g transform={`rotate(${angle})`}>
              <path d="M0 0L28 -11L129 -12Q143 -12 141 2Q141 12 130 11L28 10Z" fill={color} />
              <path d="M0 0L28 -11Q25 -4 32 -3Q25 2 31 4Q26 6 28 10Z" fill={colors.cream} />
              <path d="M0 0L10 -4L10 4Z" fill={colors.ink} />
              <path d="M115 -12L116 11L125 11L124 -12Z" fill={colors.cream} />
              <path d="M40 -4L105 -5" stroke={colors.cream} opacity=".85" />
              <path d="M34 4L114 4" strokeWidth="2" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}
