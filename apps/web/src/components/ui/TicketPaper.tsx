import { colors, recognition } from "@oddly/ui-tokens";

function Stub({ right = false }: { right?: boolean }) {
  const tint = right ? colors.coral : colors.violet;
  return (
    <svg
      viewBox="0 0 200 260"
      className={`absolute w-[90px] sm:w-[138px] xl:w-[clamp(168px,13vw,260px)] ${right ? "right-0 top-[8%] -scale-x-100" : "left-0 bottom-[14%]"}`}
    >
      <g transform="rotate(-14 0 130)">
        <path
          d="M-55 30 H26 a10 10 0 0 0 20 0 H97 Q106 30 106 39 V60
        a6 6 0 0 0 0 12 v18 a6 6 0 0 0 0 12 v18 a6 6 0 0 0 0 12 v18 a6 6 0 0 0 0 12 v18 a6 6 0 0 0 0 12
        V213 Q106 222 97 222 H46 a10 10 0 0 0 -20 0 H-55Z"
          fill={tint}
          fillOpacity=".085"
          stroke={tint}
          strokeOpacity=".16"
          strokeWidth="2"
        />
        <path d="M36 46V206" stroke={tint} strokeWidth="2" strokeDasharray="5 6" opacity=".30" />
        <path
          d={recognition}
          transform="translate(69 126) scale(.9) translate(-50 -27)"
          fill={tint}
          opacity=".32"
        />
      </g>
      <path
        d={recognition}
        transform="translate(154 164) scale(.72) translate(-50 -27)"
        fill={colors.mint}
        opacity=".55"
      />
      <path
        d="M125 53l7 -10 M139 65l11 -4"
        stroke={tint}
        strokeWidth="4"
        strokeLinecap="round"
        opacity=".32"
      />
    </svg>
  );
}

export function TicketPaper({ hasNav }: { hasNav: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none ${hasNav ? "md:left-[88px] xl:left-[248px]" : ""}`}
    >
      <svg width="100%" height="100%">
        <defs>
          <pattern id="ticket-paper" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="12" cy="12" r=".9" fill={colors.ink} opacity=".085" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ticket-paper)" />
      </svg>
      <div data-ticket-decoration=""><Stub />
      <Stub right /></div>
    </div>
  );
}
