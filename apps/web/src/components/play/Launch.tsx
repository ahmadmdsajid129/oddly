"use client";

import React, { useEffect, useRef, useState } from "react";
import { colors } from "@oddly/ui-tokens";
import { BrandArtwork } from "../icons";
import { OmeTwinWordmark } from "../icons/OmeTwinWordmark";
import styles from "./Launch.module.css";

const durationMs = 1700;

export function Launch() {
  const root = useRef<HTMLButtonElement>(null);
  const [done, setDone] = useState(false);

  function finish() {
    delete document.documentElement.dataset.ometwinIntro;
    setDone(true);
  }

  useEffect(() => {
    if (document.documentElement.dataset.ometwinIntro !== "play") {
      setDone(true);
      return;
    }
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) {
      finish();
      return;
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Tab") finish();
    };
    const motionChanged = (event: MediaQueryListEvent) => {
      if (event.matches) finish();
    };
    const animation = root.current?.getAnimations?.()[0];
    const elapsed = Number(animation?.currentTime ?? 0);
    const timeout = window.setTimeout(finish, Math.max(0, durationMs - elapsed + 50));
    window.addEventListener("keydown", escape);
    preference.addEventListener?.("change", motionChanged);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("keydown", escape);
      preference.removeEventListener?.("change", motionChanged);
    };
  }, []);

  if (done) return null;
  return (
    <button
      ref={root}
      type="button"
      data-ometwin-launch=""
      className={styles.launch + " bg-cream text-ink font-display"}
      onClick={finish}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) finish();
      }}
      aria-label="Skip OmeTwin introduction"
    >
      <span aria-hidden="true" className={styles.stage}>
        <svg viewBox="0 0 160 132" className={styles.art}>
          {/* Five picks travel in pairs of ink marks, then the two silhouettes click together. */}
          <g transform="translate(30 24)">
            <BrandArtwork classes={[styles.left, styles.right]} />
          </g>
          {[0, 1, 2, 3, 4].map((index) => (
            <circle
              key={index}
              cx={54 + index * 13}
              cy={12}
              r="3.6"
              fill={colors.mint}
              stroke={colors.ink}
              strokeWidth="1.4"
              className={styles.dot}
              style={{ "--hit": index * 65 + "ms" } as React.CSSProperties}
            />
          ))}
        </svg>
        <OmeTwinWordmark className={styles.name} />
      </span>
    </button>
  );
}
