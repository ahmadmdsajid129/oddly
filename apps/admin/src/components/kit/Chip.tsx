"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, Clock } from "lucide-react";

export function Chip({
  children,
  className = "",
  title,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-chip border border-line bg-s2 text-tx2 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  );
}

export type StatusKind = "ok" | "warn" | "danger" | "info" | "neutral";

const STATUS_MAP: Record<
  StatusKind,
  { cls: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  ok: {
    cls: "bg-mint/25 text-tx border-line-strong",
    Icon: CheckCircle2,
  },
  warn: {
    cls: "bg-sun/40 text-tx border-line-strong",
    Icon: AlertTriangle,
  },
  danger: {
    cls: "bg-coral/20 text-danger-tx border-line-strong",
    Icon: XCircle,
  },
  info: {
    cls: "bg-s3 text-tx border-line-strong",
    Icon: Info,
  },
  neutral: {
    cls: "bg-s2 text-tx2 border-line",
    Icon: Clock,
  },
};

export function StatusChip({
  status,
  label,
  className = "",
}: {
  status: StatusKind;
  label: string;
  className?: string;
}) {
  const cfg = STATUS_MAP[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-chip border text-xs font-medium ${cfg.cls} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

const LANE_PAIR_COLORS: Record<string, { a: string; b: string }> = {
  everyday: { a: "var(--violet)", b: "var(--mint)" },
  memes: { a: "var(--coral)", b: "var(--sun)" },
  situations: { a: "var(--mint)", b: "var(--lilac)" },
};

export function LaneGlyph({
  slug,
  label,
}: {
  slug: string;
  label?: string;
}) {
  const pair = LANE_PAIR_COLORS[slug.toLowerCase()] ?? LANE_PAIR_COLORS.everyday;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-tx">
      <span className="relative inline-flex items-center w-5 h-3.5 shrink-0" aria-hidden="true">
        <span
          className="w-3 h-3 rounded-full opacity-90"
          style={{ backgroundColor: pair.a }}
        />
        <span
          className="w-3 h-3 rounded-full -ml-1 opacity-90"
          style={{ backgroundColor: pair.b }}
        />
      </span>
      {label !== undefined ? (
        <span>{label}</span>
      ) : (
        <span className="capitalize">{slug}</span>
      )}
    </span>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center px-1.5 py-0.5 min-w-[20px] rounded-control bg-bg border border-line-strong font-mono text-[11px] text-tx2">
      {children}
    </kbd>
  );
}

export function PulseDot({
  status = "ok",
  label,
}: {
  status?: "ok" | "warn" | "danger" | "stale";
  label?: string;
}) {
  const color =
    status === "ok"
      ? "bg-mint animate-pulse"
      : status === "warn"
      ? "bg-sun animate-pulse"
      : status === "danger"
      ? "bg-coral animate-pulse"
      : "bg-tx3";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-tx2">
      <span className={`w-2 h-2 rounded-full shrink-0 ${color}`} aria-hidden="true" />
      {label && <span>{label}</span>}
    </span>
  );
}

