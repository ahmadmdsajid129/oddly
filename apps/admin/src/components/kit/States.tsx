"use client";

import React from "react";
import { AlertTriangle, Inbox, Lock, RefreshCw } from "lucide-react";
import { Button } from "./Button";

export function Skeleton({ className = "h-20 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-card bg-s2/70 border border-line animate-pulse ${className}`}
    />
  );
}

export function EmptyState({
  title,
  reason,
  actionLabel,
  onAction,
  permissionNote,
  icon,
}: {
  title: string;
  reason: string;
  actionLabel?: string;
  onAction?: () => void;
  permissionNote?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-card bg-s1 border border-line p-8 text-center space-y-3">
      <div className="w-10 h-10 rounded-control bg-s2 border border-line mx-auto flex items-center justify-center text-tx2">
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="space-y-1">
        <h3 className="font-display text-base font-bold text-tx">{title}</h3>
        <p className="text-sm text-tx2 max-w-md mx-auto">{reason}</p>
        {permissionNote && (
          <p className="text-xs text-tx3 inline-flex items-center gap-1 justify-center">
            <Lock className="w-3 h-3" />
            <span>{permissionNote}</span>
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <div className="pt-1">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Failed to load",
  message,
  requestId,
  onRetry,
}: {
  title?: string;
  message: string;
  requestId?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-card bg-coral/10 border border-coral/35 p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-danger-tx shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <h3 className="font-display text-sm font-bold text-tx">{title}</h3>
          <p className="text-xs text-tx2">{message}</p>
          {requestId && (
            <p className="font-mono text-[11px] text-tx3">request_id: {requestId}</p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  );
}

export function LastUpdated({ label }: { label: string }) {
  return (
    <span className="font-mono text-[11px] text-tx3 tabular-nums">
      {label}
    </span>
  );
}

