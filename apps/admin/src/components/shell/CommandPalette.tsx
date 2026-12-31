"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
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
  const [selection, setSelection] = useState(0);
  const [recent, setRecent] = useState<
    Array<{ id: string; label: string; hint: string; href: string }>
  >([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const listId = useId();

  useEffect(() => {
    const current = dialog.current;
    if (!open || !current) return;
    setQuery("");
    setSelection(0);
    try {
      const raw = window.localStorage.getItem("oddly_admin_cmd_recent");
      if (raw) setRecent(JSON.parse(raw));
    } catch {}
    const previous = document.activeElement;
    if (!current.open) current.showModal();
    inputRef.current?.focus();
    return () => {
      if (current.open) current.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);

  const navigateTo = (item: { id: string; label: string; hint: string; href: string }) => {
    try {
      const next = [item, ...recent.filter((r) => r.href !== item.href)].slice(0, 4);
      window.localStorage.setItem("oddly_admin_cmd_recent", JSON.stringify(next));
    } catch {}
    router.push(item.href);
    onClose();
  };

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = ADMIN_NAV_ITEMS.filter((it) => !role || canViewNavRoute(role, it)).map((it) => ({
      id: it.href,
      label: it.label,
      hint: it.group,
      href: it.href,
    }));

    const actions = [
      {
        id: "act-create-q",
        label: "Create question",
        hint: "Action · Content",
        href: "/questions?new=1",
      },
      {
        id: "act-degradation",
        label: "Enable degradation mode",
        hint: "Action · Step-up",
        href: "/incidents",
      },
      { id: "act-audit", label: "Inspect audit log", hint: "Action · System", href: "/audit" },
      { id: "act-health", label: "Check system health", hint: "Action · System", href: "/health" },
    ];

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
      dynamic.push({
        id: `report-${q}`,
        label: `Lookup Report "${q}"`,
        hint: "Reports",
        href: `/reports?q=${encodeURIComponent(q)}`,
      });
    }

    const canVisit = (href: string) => base.some((item) => item.href === href.split("?")[0]);
    const allowed = recent.filter((item) => canVisit(item.href));
    const combined = [...actions.filter((action) => canVisit(action.href)), ...base];
    const filtered = q
      ? combined.filter(
          (b) =>
            b.label.toLowerCase().includes(q) ||
            b.hint.toLowerCase().includes(q) ||
            b.href.toLowerCase().includes(q)
        )
      : [
          ...allowed.map((r) => ({ ...r, hint: `Recent · ${r.hint}` })),
          ...base.filter((item) => !allowed.some((r) => r.href === item.href)),
        ].slice(0, 8);

    return [...dynamic.filter((item) => canVisit(item.href)), ...filtered].slice(0, 10);
  }, [query, role, recent]);

  if (!open) return null;
  const index = Math.min(selection, items.length - 1);

  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-label="Command palette"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="admin-dialog p-0 w-[calc(100%_-_2rem)] max-w-xl m-auto mt-[min(14vh,7rem)] overflow-visible"
    >
      <div className="rounded-card overflow-hidden bg-s1">
        <div className="flex items-center gap-2.5 p-4 border-b border-line bg-bg">
          <Search className="w-5 h-5 text-violet shrink-0" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label="Search workspace"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={index >= 0 ? `${listId}-${index}` : undefined}
            value={query}
            onChange={(e) => {
              setSelection(0);
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length) {
                e.preventDefault();
                const next =
                  (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                setSelection(next);
                document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
              }
              if (e.key === "Enter" && items[index]) {
                e.preventDefault();
                navigateTo(items[index]!);
              }
            }}
            placeholder="Find a tab, Drop date, or ID prefix"
            className="flex-1 min-w-0 text-sm"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close palette"
            className="admin-action shrink-0 grid place-items-center hover:bg-s3"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul
          id={listId}
          role="listbox"
          aria-label="Matching destinations"
          className="max-h-[50dvh] overflow-y-auto p-3 space-y-2"
        >
          {items.length === 0 ? (
            <li role="presentation" className="px-4 py-6 text-center text-sm text-tx3">
              No matching routes or IDs.
            </li>
          ) : (
            items.map((item, optionIndex) => (
              <li key={item.id} role="presentation">
                <button
                  type="button"
                  id={`${listId}-${optionIndex}`}
                  role="option"
                  aria-selected={optionIndex === index}
                  tabIndex={-1}
                  onClick={() => navigateTo(item)}
                  className="admin-action w-full px-3 py-2 flex items-center gap-2 justify-between text-left hover:bg-s3 text-xs"
                >
                  <div>
                    <span className="block font-semibold text-tx">{item.label}</span>
                    <span className="block text-tx">{item.hint}</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-tx3" />
                </button>
              </li>
            ))
          )}
        </ul>

        <footer className="px-4 py-3 bg-bg border-t border-line flex flex-wrap items-center gap-2 text-xs text-tx2">
          <span>
            <Kbd>Enter</Kbd> open &middot; <Kbd>Esc</Kbd> close
          </span>
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
          </span>
        </footer>
      </div>
    </dialog>
  );
}
