"use client";

import React from "react";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-card bg-s1 border border-line p-4 sm:p-5 ${className}`}
    >
      {children}
    </section>
  );
}

export function Sparkline({
  points,
  color = "var(--mint)",
  width = 96,
  height = 24,
}: {
  points: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  const safe = points.slice(0, 48);
  if (safe.length < 2) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="var(--line-strong)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const d = safe
    .map((val, idx) => {
      const x = (idx / (safe.length - 1)) * width;
      const y = height - 2 - ((val - min) / span) * (height - 4);
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function KpiCard({
  label,
  value,
  delta,
  sparkline,
  notBuilt = false,
}: {
  label: string;
  value: string | number;
  delta?: string;
  sparkline?: number[];
  notBuilt?: boolean;
}) {
  return (
    <div className="rounded-card bg-s1 border border-line p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-tx2 truncate">{label}</span>
        {delta && !notBuilt && (
          <span className="font-mono text-[11px] tabular-nums text-tx3">{delta}</span>
        )}
      </div>
      <div className="flex items-end justify-between gap-2">
        <span
          className={`font-display font-bold tabular-nums ${
            notBuilt ? "text-sm text-tx3" : "text-2xl text-tx"
          }`}
        >
          {notBuilt ? "Not built" : value}
        </span>
        {sparkline && !notBuilt && <Sparkline points={sparkline} />}
      </div>
    </div>
  );
}

