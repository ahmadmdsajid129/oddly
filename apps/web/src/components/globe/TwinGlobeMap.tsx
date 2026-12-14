"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
// The OLD flat SVG map, saved under this name as a fallback (see notes).
import { TwinGlobeMapFlat } from "./TwinGlobeMapFlat";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface TwinGlobeMapProps {
  arcs: GlobeArc[];
  userOrbits?: UserOrbitLine[];
  className?: string;
}

/* three.js is heavy: load it only on the globe page, only in the browser. */
const TwinGlobeCanvas = dynamic(() => import("./TwinGlobeCanvas"), {
  ssr: false,
  loading: () => <GlobeSkeleton />,
});

function GlobeSkeleton() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="h-40 w-40 rounded-full border-[2.5px] border-ink bg-[#EEEAFE] animate-pulse" />
    </div>
  );
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext("webgl2") || c.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export function TwinGlobeMap({
  arcs,
  userOrbits = [],
  className,
}: TwinGlobeMapProps) {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGL()), []);

  // Very old devices / blocked WebGL: show the previous flat map instead.
  if (webgl === false) {
    return (
      <TwinGlobeMapFlat
        arcs={arcs}
        userOrbits={userOrbits}
        className={className}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label="Interactive 3D globe of twin matches. Drag to rotate, scroll or pinch to zoom."
      className={cn(
        "relative w-full aspect-[4/3] sm:aspect-[16/9] min-h-[320px] rounded-l border-[2.5px] border-ink shadow-card overflow-hidden select-none",
        className
      )}
      style={{
        background:
          "radial-gradient(ellipse at 50% 38%, #FFFFFF 0%, #FFF8F0 45%, #EEEAFE 100%)",
      }}
    >
      {webgl === null ? (
        <GlobeSkeleton />
      ) : (
        <TwinGlobeCanvas arcs={arcs} userOrbits={userOrbits} />
      )}
    </div>
  );
}

