"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";

/* ------------------------------------------------------------------ */
/* Toast (live region)                                                 */
/* ------------------------------------------------------------------ */
interface ToastItem {
  id: string;
  message: string;
  kind: "info" | "ok" | "danger";
}

const ToastCtx = createContext<{
  pushToast: (message: string, kind?: ToastItem["kind"]) => void;
}>({ pushToast: () => {} });

export function useAdminToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = (message: string, kind: ToastItem["kind"] = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  return (
    <ToastCtx.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-control border px-4 py-3 text-xs font-medium shadow-lg ${
              t.kind === "danger"
                ? "bg-s2 border-coral/40 text-danger-tx"
                : t.kind === "ok"
                ? "bg-s2 border-mint/40 text-mint"
                : "bg-s2 border-line-strong text-tx"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Drawer (Esc to close + focus restore)                               */
/* ------------------------------------------------------------------ */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const prevFocus = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    prevFocus.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-bg/70 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg bg-s1 border-l border-line-strong h-full flex flex-col outline-none"
      >
        <header className="flex items-start justify-between gap-3 p-5 border-b border-line">
          <div>
            <h2 className="font-display text-lg font-bold text-tx">{title}</h2>
            {subtitle && <p className="text-xs text-tx2 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="min-w-[36px] min-h-[36px] rounded-control bg-s2 border border-line flex items-center justify-center text-tx2 hover:text-tx"
          >
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog & DiffDialog                                                 */
/* ------------------------------------------------------------------ */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/75 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-card bg-s1 border border-line-strong p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-tx">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[32px] min-h-[32px] rounded-control bg-s2 border border-line flex items-center justify-center text-tx2 hover:text-tx"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function DiffDialog({
  open,
  onClose,
  onConfirm,
  title,
  before,
  after,
  confirmLabel = "Save change",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  before: unknown;
  after: unknown;
  confirmLabel?: string;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
        <div className="rounded-control bg-bg border border-line p-3 space-y-1 overflow-x-auto">
          <div className="text-[11px] text-tx3 uppercase">Before</div>
          <pre className="text-danger-tx whitespace-pre-wrap">
            {JSON.stringify(before, null, 2)}
          </pre>
        </div>
        <div className="rounded-control bg-bg border border-line p-3 space-y-1 overflow-x-auto">
          <div className="text-[11px] text-tx3 uppercase">After</div>
          <pre className="text-mint whitespace-pre-wrap">
            {JSON.stringify(after, null, 2)}
          </pre>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

