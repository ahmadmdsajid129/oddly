"use client";

import React, { useEffect, useRef, useState } from "react";
import { colors, profile, recognition } from "@oddly/ui-tokens";
import { OmeTwinWordmark } from "../icons/OmeTwinWordmark";
import styles from "./Launch.module.css";

// The coloured profile is the paper left behind when the outer ticket is lifted.
const ticket = "M-10 -7H50V107H-10Q-18 107 -18 99V56A6 6 0 0 0 -18 44V1Q-18 -7 -10 -7Z";
const punches = [10, 30, 50, 70, 90];

function PaperTwin() {
  return (
    <svg width="140" height="140" viewBox="0 0 100 100" className={styles.art}>
      {[colors.violet, colors.coral].map((fill, i) => (
        <g key={fill} transform={i ? "translate(100 0) scale(-1 1)" : undefined}>
          <g className={i ? styles.right : styles.left} fill={fill}>
            <g className={styles.scrap}>
              <path d={ticket + " " + profile} fillRule="evenodd" />
              <path
                d="M-9 5V36 M-9 64V95"
                stroke={colors.cream}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray="2 4"
              />
              <path d={ticket} fill="none" stroke={colors.ink} strokeWidth="1.6" />
            </g>
            <path d={profile} />
            <path
              className={styles.cut}
              d={profile}
              stroke={colors.cream}
              strokeWidth="1.2"
              fill="none"
              strokeDasharray="2 2"
            />
            <g className={styles.scrap}>
              {punches.map((y, n) => (
                <g
                  key={y}
                  transform={"translate(50 " + y + ")"}
                  style={{ "--hit": 365 + n * 300 + i * 40 + "ms" } as React.CSSProperties}
                >
                  <path
                    className={styles.hole}
                    d="M0 -4.5A4.5 4.5 0 0 0 0 4.5Z"
                    fill={colors.cream}
                  />
                  <path
                    className={styles.chip}
                    d="M0 -4.5A4.5 4.5 0 0 0 0 4.5Z"
                    stroke={colors.ink}
                    strokeWidth=".7"
                  />
                </g>
              ))}
            </g>
            <g transform="translate(27 42)">
              <circle className={styles.eye} r="3.8" fill={colors.ink} />
            </g>
          </g>
        </g>
      ))}
      <path className={styles.spark} d={recognition} fill={colors.mint} />
    </svg>
  );
}

export function Launch() {
  const root = useRef<HTMLButtonElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const [done, finish] = useState(false);
  useEffect(() => {
    const button = root.current;
    const logo = mark.current;
    if (!button || !logo || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish(true);
      return;
    }
    const stop = () => finish(true);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") stop();
    };
    // Follow the visible CSS timeline even when hydration starts late.
    const animation = button.getAnimations?.()[0];
    const duration = Number(animation?.effect?.getComputedTiming().duration ?? 4100);
    const remaining = duration - Number(animation?.currentTime ?? 0);
    if (remaining < 80) {
      finish(true);
      return;
    }
    window.addEventListener("keydown", escape);
    const end = setTimeout(stop, remaining);
    const land = setTimeout(
      () => {
        const target = Array.from(
          document.querySelectorAll<SVGElement>("[data-brand-home] svg")
        ).find((el) => el.getBoundingClientRect().width > 0);
        if (
          !target ||
          !logo.animate ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          return;
        const dest = target.getBoundingClientRect(),
          src = logo.getBoundingClientRect();
        const x = dest.x + dest.width / 2 - src.x - src.width / 2;
        const y = dest.y + dest.height / 2 - src.y - src.height / 2;
        logo.animate(
          [
            { transform: "none" },
            {
              transform: "translate(" + x + "px," + y + "px) scale(" + dest.width / src.width + ")",
            },
          ],
          {
            duration: Math.min(540, remaining),
            fill: "forwards",
            easing: "cubic-bezier(.5,0,.2,1)",
          }
        );
      },
      Math.max(0, remaining - 550)
    );
    return () => {
      clearTimeout(end);
      clearTimeout(land);
      window.removeEventListener("keydown", escape);
    };
  }, [done]);
  if (done) return null;
  return (
    <button
      type="button"
      ref={root}
      data-ometwin-launch=""
      className={styles.launch + " bg-cream text-ink font-display"}
      onClick={() => finish(true)}
      aria-label="Skip OmeTwin introduction"
    >
      <span aria-hidden="true" className={styles.stage}>
        <span className="block" ref={mark}>
          <PaperTwin />
        </span>
        <OmeTwinWordmark className={styles.name} />
      </span>
    </button>
  );
}
