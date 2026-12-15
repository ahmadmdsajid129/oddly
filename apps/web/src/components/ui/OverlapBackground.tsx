"use client";

import React, { useEffect, useState } from "react";

export function OverlapBackground() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none overflow-hidden select-none ${
        hidden ? "overlap-paused" : ""
      }`}
    >
      {/* Orbit Pair Watermark (transform-only 60s drift loop) */}
      <div className="overlap-watermark-a absolute -top-[18vmax] -left-[16vmax] w-[36vmax] h-[36vmax] sm:w-[70vmax] sm:h-[70vmax] rounded-full opacity-[0.08]" />
      <div className="overlap-watermark-b absolute -bottom-[20vmax] -right-[16vmax] w-[36vmax] h-[36vmax] sm:w-[70vmax] sm:h-[70vmax] rounded-full opacity-[0.09] mix-blend-multiply" />

      {/* Tactile Grain Overlay (~3% opacity, inline SVG, zero external requests) */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
        <filter id="oddly-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#oddly-grain)" />
      </svg>
    </div>
  );
}

