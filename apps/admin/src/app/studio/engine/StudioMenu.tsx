"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function StudioMenu({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <details className="studio-menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}>
      <summary aria-controls={id} aria-label={label} title={label} data-compact={icon ? "" : undefined}>
        {icon}<span>{label}</span> <ChevronDown size={12} aria-hidden="true" />
      </summary>
      <div id={id} className="studio-menu-list" onClick={(event) => {
        if (!(event.target instanceof Element) || !event.target.closest("button")) return;
        const details = event.currentTarget.closest("details");
        const summary = details?.querySelector("summary");
        details?.removeAttribute("open");
        summary?.focus();
      }}>
        {children}
      </div>
    </details>
  );
}
