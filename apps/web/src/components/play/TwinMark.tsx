import React from "react";
import styles from "./TwinMark.module.css";

export function TwinMark({
  stage = "drift",
  progress = 0,
  className,
}: {
  stage?: "drift" | "paired" | "orbit" | "play";
  progress?: number;
  className: string;
}) {
  const gap = stage === "play" ? 53 - 7 * progress : stage === "drift" ? 51 : 19;
  return (
    <svg aria-hidden="true" viewBox="0 0 240 140" className={className}>
      <g className={styles[stage]}>
        <ellipse
          cx="120"
          cy="70"
          rx="116"
          ry="43"
          transform="rotate(-16 120 70)"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 6"
        />
        {[-1, 1].map((d) => (
          <g key={d}>
            <g
              style={{ transform: "translateX(" + (120 + d * gap) + "px)" }}
              className="motion-safe:transition-transform duration-300"
            >
              <circle
                cy="70"
                r="45"
                className={d < 0 ? "fill-violet" : "fill-coral"}
                stroke="currentColor"
                strokeWidth="3"
              />
              <path
                d={
                  d < 0 ? "M-18 60v6 M-6 60v6 M-19 76q7 8 14 0" : "M6 60v6 M18 60v6 M5 76q7 8 14 0"
                }
                stroke="currentColor"
                fill="none"
                strokeWidth="4"
                strokeLinecap="round"
                className={d < 0 ? "text-paper" : "text-ink"}
              />
            </g>
          </g>
        ))}
        {gap < 45 && (
          <path
            d={
              "M120 " +
              (70 - Math.sqrt(2025 - gap * gap)) +
              " a45 45 0 0 1 0 " +
              2 * Math.sqrt(2025 - gap * gap) +
              " a45 45 0 0 1 0 " +
              -2 * Math.sqrt(2025 - gap * gap)
            }
            className="fill-mint"
            stroke="currentColor"
            strokeWidth="3"
          />
        )}
      </g>
    </svg>
  );
}
