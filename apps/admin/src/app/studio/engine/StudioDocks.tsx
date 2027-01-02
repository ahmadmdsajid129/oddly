"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Side = "hierarchy" | "inspector";
type Dock = Side | "assets";
type Sizes = Record<Dock, number>;
type Layout = {
  desktop: Sizes;
  mobile: Sizes;
  collapsed: Record<Side, boolean>;
};

const storageKey = "ometwin:studio-docks:v1";
const defaults: Layout = {
  desktop: { hierarchy: 224, inspector: 336, assets: 220 },
  mobile: { hierarchy: 236, inspector: 246, assets: 164 },
  collapsed: { hierarchy: false, inspector: false },
};
const dockNames = { hierarchy: "Hierarchy", inspector: "Inspector", assets: "Assets" };
const clamp = (size: number, min: number, max: number) => Math.round(Math.max(min, Math.min(size, max)));

function restoreLayout(): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Layout> | null;
    const layout = structuredClone(defaults);
    for (const mode of ["desktop", "mobile"] as const) {
      for (const dock of ["hierarchy", "inspector", "assets"] as const) {
        const size = saved?.[mode]?.[dock];
        if (typeof size === "number" && Number.isFinite(size)) layout[mode][dock] = clamp(size, 0, 900);
      }
    }
    for (const side of ["hierarchy", "inspector"] as const) {
      if (typeof saved?.collapsed?.[side] === "boolean") layout.collapsed[side] = saved.collapsed[side];
    }
    return layout;
  } catch {
    return defaults;
  }
}

export function useStudioDocks() {
  const surface = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [viewport, setViewport] = useState({ width: 1280, height: 720 });

  useEffect(() => {
    setLayout(restoreLayout());
    setReady(true);
    const element = surface.current;
    if (!element) return;
    const measure = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready) return;
    const save = () => {
      try { localStorage.setItem(storageKey, JSON.stringify(layout)); } catch { /* Optional local preference. */ }
    };
    const timer = window.setTimeout(save, 150);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [ready, layout]);

  const compact = viewport.width < 960;
  const mode = compact ? "mobile" : "desktop";
  function bounds(dock: Dock) {
    if (dock === "assets") {
      const max = Math.max(0, Math.floor(viewport.height * .44));
      return { min: Math.min(84, max), max };
    }
    const min = dock === "hierarchy" ? 176 : 216;
    const max = compact
      ? Math.max(0, viewport.width - 96)
      : Math.min(dock === "hierarchy" ? 460 : 580, (viewport.width - 352) * (dock === "hierarchy" ? .43 : .57));
    return { min: Math.min(min, Math.floor(max)), max: Math.floor(max) };
  }
  function divider(dock: Dock) {
    const { min, max } = bounds(dock);
    return {
      dock, min, max,
      value: clamp(layout[mode][dock], min, max),
      setSize: (size: number) => {
        const value = clamp(size, min, max);
        setLayout((current) => current[mode][dock] === value ? current : {
          ...current, [mode]: { ...current[mode], [dock]: value },
        });
      },
      defaultSize: defaults[mode][dock],
    };
  }
  function setCollapsed(side: Side, collapsed: boolean) {
    setLayout((current) => current.collapsed[side] === collapsed ? current : {
      ...current, collapsed: { ...current.collapsed, [side]: collapsed },
    });
  }
  return { surface, compact, collapsed: layout.collapsed, setCollapsed, divider };
}

type Divider = ReturnType<ReturnType<typeof useStudioDocks>["divider"]>;

export function StudioDivider({ dock, min, max, value, setSize, defaultSize }: Divider) {
  const drag = useRef<{ pointer: number; origin: number; size: number; preview: number; surface: HTMLDivElement } | null>(null);
  const horizontal = dock === "assets";
  const direction = dock === "hierarchy" ? 1 : -1;
  const label = dockNames[dock];
  return (
    <div className="studio-divider" data-orientation={horizontal ? "horizontal" : "vertical"} role="separator"
      aria-label={`Resize ${label}`} aria-controls={`studio-panel-${dock}`}
      aria-orientation={horizontal ? "horizontal" : "vertical"}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value} pixels`}
      tabIndex={0} title={`Drag to resize ${label}. Double-click to reset.`}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        const surface = event.currentTarget.closest<HTMLDivElement>(".studio-docks");
        if (!surface) return;
        drag.current = {
          pointer: event.pointerId, origin: horizontal ? event.clientY : event.clientX,
          size: value, preview: value, surface,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const point = horizontal ? event.clientY : event.clientX;
        const preview = clamp(active.size + (point - active.origin) * direction, min, max);
        if (preview === active.preview) return;
        // Let CSS fit the existing canvas while dragging. Repaint the scene once on release.
        active.surface.style.setProperty(`--studio-${dock}-size`, `${preview}px`);
        active.preview = preview;
        event.currentTarget.setAttribute("aria-valuenow", String(preview));
        event.currentTarget.setAttribute("aria-valuetext", `${preview} pixels`);
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer !== event.pointerId) return;
        const { preview } = drag.current;
        drag.current = null;
        setSize(preview);
      }}
      onDoubleClick={() => setSize(defaultSize)}
      onKeyDown={(event) => {
        const negative = horizontal ? "ArrowUp" : "ArrowLeft";
        const positive = horizontal ? "ArrowDown" : "ArrowRight";
        if (event.key === "Home") setSize(min);
        else if (event.key === "End") setSize(max);
        else if (event.key === negative || event.key === positive) {
          setSize(value + (event.key === positive ? 1 : -1) * direction * (event.shiftKey ? 32 : 12));
        } else return;
        event.preventDefault();
      }}
    />
  );
}

export function StudioSideDock({ side, collapsed, toggle, title, label, divider, children }: {
  side: Side;
  collapsed: boolean;
  toggle: () => void;
  title: ReactNode;
  label: string;
  divider: Divider;
  children: ReactNode;
}) {
  const pointsLeft = (side === "hierarchy") !== collapsed;
  const Icon = pointsLeft ? ChevronLeft : ChevronRight;
  const action = `${collapsed ? "Expand" : "Collapse"} ${dockNames[side]}`;
  return (
    <aside className={`studio-side-dock studio-${side}`} aria-label={label} data-collapsed={collapsed}>
      <div className="studio-pane-heading">
        <div className="studio-dock-title">{title}</div>
        <button className="studio-command-icon studio-icon studio-dock-toggle" aria-label={action}
          aria-controls={`studio-panel-${side}`} aria-expanded={!collapsed} title={action} onClick={toggle}>
          <Icon size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="studio-side-content" id={`studio-panel-${side}`} hidden={collapsed}>{children}</div>
      {!collapsed && <StudioDivider {...divider} />}
    </aside>
  );
}
