import type {Tools} from "./atlas";
"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { GlobeArc, GlobeRegionHeat, UserOrbitLine } from "@oddly/api-client";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { TwinGlobeMapFlat } from "./TwinGlobeMapFlat";
import { GLOBE_COLORS } from "./globePalette";
import {
  DEMO_ARCS,
  DEMO_TWIN_REVEAL,
  DEMO_USER_ORBITS,
} from "./globeDemoData";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface TwinRevealData {
  alias: string;
  similarity: number; // 0..1
  twinRegion: string | null;
  twinCoords: [number, number] | null;
  meCoords: [number, number] | null;
}

export interface TwinGlobeMapProps {
  arcs: GlobeArc[];
  userOrbits?: UserOrbitLine[];
  className?: string;
  tools?:Tools;
  onSupport?:(enabled:boolean)=>void;
  lane?: string;
  replayToken?: number;
  twinReveal?: TwinRevealData;
  superTwinArcs?: GlobeArc[];
  antiTwinArc?: GlobeArc | null;
  regionHeat?: GlobeRegionHeat[];
}

const IS_DEMO_MODE = process.env.NEXT_PUBLIC_GLOBE_DEMO === "1";

/* three.js is heavy: load it only on the globe page, only in the browser. */
const TwinGlobeCanvas = dynamic(() => import("./TwinGlobeCanvas"), {
  ssr: false,
  loading: () => <GlobeSkeleton />,
});

function GlobeSkeleton() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="h-40 w-40 rounded-full border-[2.5px] border-ink bg-lavender animate-pulse" />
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
  className,onSupport,tools,
  lane,
  replayToken,
  twinReveal,
  superTwinArcs = [],
  antiTwinArc = null,
  regionHeat = [],
}: TwinGlobeMapProps) {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {const enabled=hasWebGL();setWebgl(enabled);onSupport?.(enabled)}, [onSupport]);

  const effectiveArcs = IS_DEMO_MODE && arcs.length === 0 ? DEMO_ARCS : arcs;
  const effectiveOrbits =
    IS_DEMO_MODE && userOrbits.length === 0 ? DEMO_USER_ORBITS : userOrbits;
  const effectiveReveal =
    IS_DEMO_MODE && !twinReveal ? DEMO_TWIN_REVEAL : twinReveal;

  // Very old devices / blocked WebGL: show the previous flat map instead.
  if (webgl === false) {
    return (
      <TwinGlobeMapFlat
        arcs={effectiveArcs}
        userOrbits={effectiveOrbits}
        className={className}
      />
    );
  }

  return (
    <div
      role="region"
      aria-label="Interactive 3D globe of twin matches. Drag to rotate, scroll or pinch to zoom."
      className={cn(
        "relative w-full h-[min(65svh,94vw)] min-h-[260px] rounded-l border-[2.5px] border-ink shadow-card overflow-hidden select-none",
        className
      )}
      style={{
        background: `radial-gradient(ellipse at 50% 45%, ${GLOBE_COLORS.spaceEdge} 0%, ${GLOBE_COLORS.spaceDeep} 78%)`,
      }}
    >
      {IS_DEMO_MODE && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-full border-[2px] border-ink bg-sun px-2.5 py-1 text-[10px] font-display font-extrabold text-ink shadow-sticker">
          DEMO DATA, not real players
        </div>
      )}

      {webgl === null ? (
        <GlobeSkeleton />
      ) : (
        <TwinGlobeCanvas tools={tools}
          arcs={effectiveArcs}
          userOrbits={effectiveOrbits}
          lane={lane}
          replayToken={replayToken}
          twinReveal={effectiveReveal}
          superTwinArcs={superTwinArcs}
          antiTwinArc={antiTwinArc}
          regionHeat={regionHeat}
        />
      )}
    </div>
  );
}
