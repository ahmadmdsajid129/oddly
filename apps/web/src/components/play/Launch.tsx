"use client";

import React, { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/icons";
import styles from "./Launch.module.css";

// Example choices, independent of the questions and results in today's Drop.
const choices = ["Rain", "Coffee", "Sunrise", "Music", "Cats"];
const travel = [-16, 13, -6, 20, -11];

export function Launch() {
  const root = useRef<HTMLButtonElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const [done, finish] = useState(false);
  useEffect(() => {
    const mode = document.documentElement.dataset.launch;
    const button = root.current;
    const logo = mark.current;
    if (!mode || !button || !logo) {
      finish(true);
      return;
    }
    const stop = () => finish(true);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") stop();
    };
    const duration = mode === "first" ? 2300 : 720;
    const started = Number(document.documentElement.dataset.launchStart);
    const remaining = Math.max(0, duration - (performance.now() - started));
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
            duration: mode === "first" ? 400 : 220,
            fill: "forwards",
            easing: "cubic-bezier(.5,0,.2,1)",
          }
        );
      },
      Math.max(0, remaining - (mode === "first" ? 410 : 230))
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
      className={styles.launch + " bg-cream text-ink font-display"}
      onClick={() => finish(true)}
      aria-label="Skip OmeTwin introduction"
    >
      <span aria-hidden="true" className={styles.stage}>
        {choices.map((word, i) =>
          [-1, 1].map((d) => (
            <span
              key={word + d}
              className={styles.pick + " " + (d < 0 ? "text-violet" : "text-coral")}
              style={
                {
                  "--delay": i * 65 + "ms",
                  "--start": d * (31 + travel[i] / 3) + "vw",
                  "--end": d * (i === 0 || i === 4 ? 27 : 36) + "px",
                  "--tilt": d * travel[i] + "deg",
                  top: 12 + i * 24 + "px",
                } as React.CSSProperties
              }
            >
              {word}
            </span>
          ))
        )}
        <span className="block" ref={mark}>
          <BrandMark size={140} className={styles.logo} />
        </span>
        <span className={styles.name + " text-xl font-bold"}>OmeTwin</span>
      </span>
    </button>
  );
}
