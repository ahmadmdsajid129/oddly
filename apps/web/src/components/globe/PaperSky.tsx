import { colors as c } from "@oddly/ui-tokens";
import { CanvasTexture, SRGBColorSpace } from "three";
import { useId } from "react";

export function ocean() {
  const tile = document.createElement("canvas");
  tile.width = 2048;
  tile.height = 1024;
  const p = tile.getContext("2d")!;
  p.fillStyle = c.paper;
  p.fillRect(0, 0, 2048, 1024);
  p.globalAlpha = 0.48;
  p.fillStyle = c.mint;
  p.fillRect(0, 0, 2048, 1024);
  p.globalAlpha = 0.23;
  p.strokeStyle = c.ink;
  p.lineWidth = 1.6;
  p.setLineDash([5, 9]);
  for (let i = 1; i < 24; i++) {
    const n = (i * 2048) / 24;
    p.beginPath();
    p.moveTo(n, 0);
    p.lineTo(n, 1024);
    p.stroke();
    if (i < 12) {
      p.beginPath();
      p.moveTo(0, n);
      p.lineTo(2048, n);
      p.stroke();
    }
  }
  p.setLineDash([]);
  p.lineCap = "round";
  p.lineWidth = 3;
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 27; j++) {
      const x = 12 + j * 75 + ((i * 37 + j * 17) % 30),
        y = 60 + i * 52 + ((j * 31 + i * 7) % 22);
      p.strokeStyle = (i + j) % 3 ? c.paper : c.ink;
      p.globalAlpha = (i + j) % 3 ? 0.86 : 0.33;
      p.beginPath();
      p.moveTo(x, y);
      p.quadraticCurveTo(x + 8, y + 9, x + 15, y - 1);
      p.quadraticCurveTo(x + 21, y + 7, x + 30, y - 2);
      p.stroke();
    }
  const t = new CanvasTexture(tile);
  t.colorSpace = SRGBColorSpace;
  return t;
}
export function PaperSky({ stars }: { stars: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <div
      aria-hidden="true"
      className={"absolute inset-0 pointer-events-none " + (stars ? "bg-ink" : "bg-lavender")}
    >
      <svg className="absolute inset-0 size-full">
        <defs>
          <pattern
            id={id}
            width={stars ? 108 : 24}
            height={stars ? 96 : 24}
            patternUnits="userSpaceOnUse"
          >
            {stars ? (
              <>
                <path fill={c.sun} d="M17 8q0 7 6 7-6 0-6 7 0-7-6-7 6 0 6-7" />
                <circle cx="74" cy="63" r="1.6" fill={c.paper} />
                <circle cx="42" cy="85" r="1" fill={c.lilac} />
              </>
            ) : (
              <path stroke={c.violet} opacity=".12" fill="none" d="M0 24V0H24" />
            )}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={"url(#" + id + ")"} />
      </svg>
      <svg
        viewBox="0 0 180 150"
        className="absolute left-[2%] top-[9%] w-[22%] max-w-[190px]"
        stroke={c.ink}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4"
        fill="none"
      >
        {stars ? (
          <path fill={c.sun} d="M93 24Q50 80 126 89A46 46 0 1 1 93 24Z" />
        ) : (
          <>
            <path d="M74 6l2 10m-43 5 7 10M14 56l13 2m87-37-7 10m29 22-13 4" />
            <circle cx="76" cy="64" r="38" fill={c.sun} />
            <path d="M59 56v5m30-7v5M68 69q8 10 15-1" />
          </>
        )}
        <path fill={c.paper} d="M21 114C-2 103 15 82 33 89Q49 61 73 87C111 75 115 116 90 113Z" />
        <path d="M38 123h38m11 0h9" stroke={stars ? c.paper : c.violet} />
      </svg>
      <svg
        viewBox="0 0 220 230"
        className="absolute right-[1%] bottom-[18%] w-[25%] max-w-[245px]"
        fill="none"
        stroke={stars ? c.paper : c.ink}
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          strokeDasharray="7 11"
          d="M215 210C108 226 49 157 101 143S143 212 80 180Q8 144 111 68"
        />
        <g stroke={c.ink}>
          <path fill={c.coral} d="M69 40L198 8 142 108 116 73 91 87 97 56Z" />
          <path fill={c.paper} d="M97 56L198 8 116 73 91 87Z" />
          <path fill={c.violet} d="M91 87L198 8 116 73Z" />
        </g>
        <path d="M42 57l24-6M52 74l24-9m92 70h23m-12-12v24" />
      </svg>
    </div>
  );
}
