"use client";

import React from "react";

export function SkeletonPlate({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[28px] bg-paper/75 border-[1.5px] border-ink/10 p-5 space-y-3 animate-pulse motion-reduce:animate-none ${className}`}
    >
      <div className="h-4 w-28 rounded-pill bg-lavender/70" />
      <div className="h-6 w-3/4 rounded-[14px] bg-cream" />
      <div className="h-4 w-1/2 rounded-pill bg-cream" />
    </div>
  );
}

