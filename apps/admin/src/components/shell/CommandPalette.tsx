"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, X } from "lucide-react";
import { ADMIN_NAV_ITEMS, canViewNavRoute } from "@/lib/nav";
import type { AdminRole } from "@/lib/auth";
import { Kbd } from "@/components/kit";

export default function CommandPalette({
  open,
  onClose,
  role,
}: {
  open: boolean;
  onClose: () => void;
  role?: AdminRole;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = ADMIN_NAV_ITEMS.filter((it) => !role || canViewNavRoute(role, it)).map(
      (it) => ({
        id: it.href,
        label: it.label,
        hint: it.group,
        href: it.href,
      })
    );

    const dynamic: Array<{ id: string; label: string; hint: string; href: string }> = [];
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
      dynamic.push({
        id: `drop-${q}`,
        label: `Jump to Drop ${q}`,
        hint: "Drop Calendar",
        href: `/drops?date=${q}`,
      });
    } else if (/^[0-9a-f-]{4,36}$/i.test(q)) {
      dynamic.push({
        id: `user-${q}`,
        label: `Lookup Player prefix "${q}"`,
        hint: "Users",
        href: `/users?q=${encodeURIComponent(q)}`,
      });
      dynamic.push({
        id: `question-${q}`,
        label: `Lookup Question "${q}"`,
        hint: "Questions",
        href: `/questions?q=${encodeURIComponent(q)}`,
      });
    }

    const filtered = q
      ? base.filter(
          (b) =>
            b.label.toLowerCase().includes(q) ||
            b.hint.toLowerCase().includes(q) ||
            b.href.toLowerCase().includes(q)
        )
      : base.slice(0, 8);

    return [...dynamic, ...filtered].slice(0, 10);
  }, [query, role]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-bg/75 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl rounded-card bg-s1 border border-line-strong shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
          <Search className="w-4 h-4 text-tx3 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && items[0]) {
                router.push(items[0].href);
                onClose();
              }
            }}
            placeholder="Jump to route, date (2026-12-20), or ID prefix..."
            className="flex-1 bg-transparent text-sm text-tx placeholder:text-tx3 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close palette"
            className="p-1 text-tx3 hover:text-tx"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto divide-y divide-line/60">
          {items.length === 0 ? (
            <li className="px-4 py-6 text-center text-xs text-tx3">
              No matching routes or IDs.
            </li>
          ) : (
            items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    router.push(item.href);
                    onClose();
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-s2 transition-colors text-xs"
                >
                  <div>
                    <span className="font-medium text-tx">{item.label}</span>
                    <span className="ml-2 text-tx3">{item.hint}</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-tx3" />
                </button>
              </li>
            ))
          )}
        </ul>

        <footer className="px-4 py-2 bg-s2/60 border-t border-line flex items-center justify-between text-[11px] text-tx3">
          <span>
            <Kbd>Enter</Kbd> open &middot; <Kbd>Esc</Kbd> close
          </span>
          <span>Step-up actions still confirm before executing</span>
        </footer>
      </div>
    </div>
  );
}

