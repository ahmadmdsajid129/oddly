"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  ChevronRight,
  Crosshair,
  FileCode,
  Flag,
  HelpCircle,
  LayoutDashboard,
  Layers,
  ScanLine,
  Workflow,
  Menu,
  MessageSquareWarning,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Upload,
  Users,
  Activity,
  Award,
  LogOut,
  X,
} from "lucide-react";
import { ADMIN_NAV_ITEMS, canViewNavRoute, type NavRouteItem } from "@/lib/nav";
import { getDropClockState, syncAdminServerClock } from "@/lib/server-clock";
import type { AdminSession } from "@/lib/auth";
import { Button, Chip, Dialog, Kbd, PulseDot, ToastProvider } from "@/components/kit";
import { brandClips, brandShape } from "@oddly/ui-tokens";

const CommandPalette = dynamic(() => import("./CommandPalette"), { ssr: false });

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  "/": LayoutDashboard,
  "/drops": Calendar,
  "/runbook": CheckSquare,
  "/qa": ScanLine,
  "/studio": Layers,
  "/studio/engine": Workflow,
  "/studio/daily": Crosshair,
  "/coincidence": Sparkles,
  "/content-radar": Activity,
  "/incidents": ShieldAlert,
  "/questions": FileCode,
  "/import": Upload,
  "/lanes": Layers,
  "/bonus": Award,
  "/users": Users,
  "/reports": Flag,
  "/moderation": MessageSquareWarning,
  "/matching": Sparkles,
  "/super-twin": Bell,
  "/config": Settings,
  "/roadmap": Terminal,
  "/audit": ShieldCheck,
  "/team": Users,
  "/health": Activity,
};

function BrandTile() {
  const id = useId();
  return (
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-control bg-bg border border-line-strong">
      <svg className="size-8" viewBox="0 0 100 100">
        <defs>{brandClips.map((path, index) => <clipPath id={id + index} key={path}><path d={path} /></clipPath>)}</defs>
        {["var(--violet)", "var(--coral)"].map((fill, index) => (
          <path key={fill} d={brandShape} fill={fill} fillRule="evenodd" clipPath={`url(#${id + index})`} />
        ))}
      </svg>
    </span>
  );
}

function matchesRoute(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const engineWorkspace = pathname === "/studio/engine" || pathname === "/studio/engine/";
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [density, setDensity] = useState<"default" | "compact">("default");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [clock, setClock] = useState<ReturnType<typeof getDropClockState> | null>(null);
  const [healthStatus, setHealthStatus] = useState<"ok" | "danger" | "stale">("stale");
  const [inboxCount, setInboxCount] = useState<number | null>(null);
  const gChordRef = useRef<number>(0);
  const mobileNav = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = mobileNav.current;
    if (!mobileMenuOpen || !dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    try {
      if (localStorage.getItem("adm_rail_collapsed") === "1") setCollapsed(true);
      if (localStorage.getItem("adm_density") === "compact") setDensity("compact");
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-density", density);
  }, [density]);

  useEffect(() => {
    if (engineWorkspace) return;
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.authenticated && d.session) setSession(d.session);
      })
      .catch(() => {});

    setClock(getDropClockState());
    void syncAdminServerClock().then(() => setClock(getDropClockState()));
    const clockId = setInterval(() => setClock(getDropClockState()), 1000);

    fetch("/v1/health")
      .then((r) => setHealthStatus(r.ok ? "ok" : "danger"))
      .catch(() => setHealthStatus("danger"));

    fetch("/v1/admin/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const inbox = d?.data?.inbox ?? d?.inbox;
        if (Array.isArray(inbox)) setInboxCount(inbox.length);
      })
      .catch(() => {});

    return () => clearInterval(clockId);
  }, [engineWorkspace]);

  useEffect(() => {
    if (engineWorkspace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.key.toLowerCase() === "g") {
        gChordRef.current = Date.now();
        return;
      }
      if (Date.now() - gChordRef.current < 1000) {
        const map: Record<string, string> = {
          t: "/",
          d: "/drops",
          q: "/questions",
          u: "/users",
          r: "/reports",
          m: "/matching",
          a: "/audit",
          h: "/health",
        };
        const target = map[e.key.toLowerCase()];
        if (target) {
          e.preventDefault();
          gChordRef.current = 0;
          router.push(target);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engineWorkspace, router]);

  const visibleNav = useMemo(() => {
    if (!session) return ADMIN_NAV_ITEMS;
    return ADMIN_NAV_ITEMS.filter((item) => canViewNavRoute(session.role, item));
  }, [session]);

  const activeItem = useMemo(() => {
    return (
      ADMIN_NAV_ITEMS.filter(item => matchesRoute(pathname, item.href))
        .sort((a, b) => b.href.length - a.href.length)[0] ??
      { href: pathname, label: "Mission Control", group: "top" as const }
    );
  }, [pathname]);

  if (engineWorkspace || pathname.startsWith("/dev/kit")) {
    return <ToastProvider>{children}</ToastProvider>;
  }

  const groups: Array<NavRouteItem["group"]> = [
    "top",
    "Operate",
    "Content",
    "People",
    "Matching",
    "System",
  ];

  const changeDensity = (next: typeof density) => {
    setDensity(next);
    try {
      localStorage.setItem("adm_density", next);
    } catch {}
  };

  const toggleRail = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem("adm_rail_collapsed", next ? "1" : "0");
    } catch {}
  };

  const handleLogout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSession(null);
    router.push("/");
  };

  const isDemo = process.env.NEXT_PUBLIC_ADMIN_DEMO === "1" && process.env.NODE_ENV !== "production";

  const workspaceControls = (
    <div className="min-w-0 space-y-3">
      <div className="min-w-0 rounded-control border border-line-strong bg-bg p-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-control border border-line-strong bg-s3 px-1.5 py-0.5 font-mono text-xs font-bold">
            {process.env.NODE_ENV === "production" ? "PROD" : "DEV"}
          </span>
          {session && <span className="text-xs font-semibold capitalize text-tx2">{session.role}</span>}
        </div>
        {session && (
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <span className="text-xs font-semibold leading-snug [overflow-wrap:anywhere]">{session.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="admin-action grid place-items-center hover:bg-s3 hover:text-danger-tx"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-xs font-semibold text-tx2">Display density</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["default", "compact"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className="admin-action px-1 text-xs font-semibold"
              aria-pressed={density === option}
              onClick={() => changeDensity(option)}
            >
              {option === "default" ? "Comfortable" : "Compact"}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );

  function renderNavigation(mobile = false) {
    const iconOnly = collapsed && !mobile;
    return (
      <nav
        aria-label="Admin sections"
        className={mobile ? "min-h-[88px] flex-1 space-y-4 overflow-y-auto px-1 py-2" : "min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4"}
      >
        {groups.map((group) => {
          const items = visibleNav.filter((item) => item.group === group);
          if (!items.length) return null;
          return (
            <div key={group} className="space-y-1">
              {!iconOnly && group !== "top" && (
                <h2 className="px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-tx3">
                  {group}
                </h2>
              )}
              {items.map((item) => {
                const Icon = ICON_MAP[item.href] || LayoutDashboard;
                const active = activeItem.href === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={iconOnly ? item.label : undefined}
                    aria-label={iconOnly ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    onClick={mobile ? () => setMobileMenuOpen(false) : undefined}
                    className={`admin-nav-item flex items-center gap-2.5 px-2 py-1.5 text-sm font-medium text-tx2 ${iconOnly ? "justify-center" : ""}`}
                  >
                    <span className="admin-nav-icon grid size-7 shrink-0 place-items-center rounded-control">
                      <Icon className="size-4" />
                    </span>
                    {!iconOnly && <span className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{item.label}</span>}
                    {!iconOnly && active && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-violet" />}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen flex bg-bg text-tx">
        {/* Persistent Left Rail (md+) */}
        <aside
          aria-label="Admin navigation"
          className={`hidden md:flex flex-col shrink-0 border-r border-line bg-s1 sticky top-0 h-screen transition-[width] duration-150 ${
            collapsed ? "w-[76px]" : "w-[248px]"
          }`}
        >
          <div className={`min-h-20 px-3 border-b border-line flex items-center justify-between gap-2 ${collapsed ? "flex-col py-3" : ""}`}>
            <Link href="/" aria-label="OmeTwin Mission Control home" className="flex items-center gap-2.5 min-w-0">
              <BrandTile />
              {!collapsed && <span className="min-w-0">
                <strong className="block font-display font-extrabold text-lg leading-none tracking-tight">OmeTwin</strong>
                <span className="block mt-1 text-xs font-medium text-tx2">Mission Control</span>
              </span>}
            </Link>
            <button
              type="button"
              onClick={toggleRail}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="admin-action hover:bg-s3 grid place-items-center shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {renderNavigation()}
          {!collapsed && (
            <div className="shrink-0 border-t border-line p-3">{workspaceControls}</div>
          )}
        </aside>

        {/* Main Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {isDemo && (
            <div className="bg-coral/25 border-b border-coral/50 px-4 py-1.5 text-center font-mono text-xs font-bold text-danger-tx">
              DEMO DATA — NOT REAL PLAYERS OR PRODUCTION METRICS
            </div>
          )}

          {/* Top Bar */}
          <header className="sticky top-0 z-30 min-h-[68px] bg-s1 border-b border-line-strong px-3 sm:px-5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="admin-action md:hidden grid place-items-center shrink-0 hover:bg-s3"
              >
                <Menu className="w-4 h-4" />
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
                <span className="text-tx3 hidden sm:inline">{activeItem.group === "top" ? "Workspace" : activeItem.group}</span>
                <span className="text-tx3 hidden sm:inline">/</span>
                <span className="min-w-0 font-display text-sm font-extrabold leading-tight text-tx">{activeItem.label}</span>
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Search Mission Control"
                className="admin-action bg-bg hover:bg-s3 px-2.5 lg:w-56 text-xs text-tx2 flex items-center justify-center lg:justify-start gap-2"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden lg:inline mr-auto">Search workspace</span>
                <span className="hidden lg:inline"><Kbd>Ctrl K</Kbd></span>
              </button>

              <Chip className="hidden lg:inline-flex tabular-nums" title={clock ? `Local: ${clock.localLabel}` : "Syncing clock"}>
                <Clock className="w-3.5 h-3.5 text-violet" />
                <span>{clock?.phase ?? "Syncing"}</span>
                <span className="font-mono text-tx">{clock?.countdown ?? "—"}</span>
              </Chip>

              <Link
                href="/health"
                aria-label="System health"
                className="admin-action hidden sm:flex px-2.5 items-center justify-center gap-1.5 hover:bg-s3"
              >
                <PulseDot status={healthStatus} label={healthStatus === "ok" ? "Healthy" : healthStatus === "danger" ? "Unavailable" : "Checking"} />
              </Link>

              <Link
                href="/"
                aria-label={inboxCount === null ? "Operator inbox" : `Operator inbox (${inboxCount} items)`}
                className="admin-action px-2.5 flex items-center justify-center gap-1.5 text-xs hover:bg-s3"
              >
                <Bell className="w-3.5 h-3.5" />
                {inboxCount !== null && <span className="font-mono tabular-nums">{inboxCount}</span>}
              </Link>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Keyboard shortcuts help"
                className="admin-action hidden sm:inline-flex items-center justify-center hover:bg-s3"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          <main className="admin-workspace flex-1 min-w-0 p-4 sm:p-6 xl:p-8 max-w-[1560px] w-full mx-auto">
            {children}
          </main>
        </div>

        {/* Mobile Bottom-Sheet Navigation (<768px) */}
        {mobileMenuOpen && (
          <dialog ref={mobileNav} className="admin-dialog md:hidden mt-auto mb-0 w-full max-w-none max-h-[82dvh] rounded-b-none p-0"
            aria-label="Admin navigation"
            onCancel={event => { event.preventDefault(); setMobileMenuOpen(false); }}
            onClick={event => { if (event.target === event.currentTarget) setMobileMenuOpen(false); }}>
            <div className="flex max-h-[80dvh] flex-col p-4">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex min-w-0 items-center gap-2"><BrandTile /><span className="font-display text-base font-bold">Mission Control</span></div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="admin-action flex items-center justify-center hover:bg-s3"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavigation(true)}
              <div className="shrink-0 border-t border-line pt-3">{workspaceControls}</div>
            </div>
          </dialog>
        )}

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          role={session?.role}
        />

        <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Keyboard Shortcuts">
          <div className="space-y-2 text-xs text-tx2">
            <div className="flex justify-between"><span>Command palette</span><Kbd>⌘K</Kbd></div>
            <div className="flex justify-between"><span>Jump to search</span><Kbd>/</Kbd></div>
            <div className="flex justify-between"><span>Today / Drops / Questions</span><span><Kbd>g</Kbd> <Kbd>t</Kbd> / <Kbd>d</Kbd> / <Kbd>q</Kbd></span></div>
            <div className="flex justify-between"><span>Users / Reports / Matching</span><span><Kbd>g</Kbd> <Kbd>u</Kbd> / <Kbd>r</Kbd> / <Kbd>m</Kbd></span></div>
            <div className="flex justify-between"><span>Audit / Health</span><span><Kbd>g</Kbd> <Kbd>a</Kbd> / <Kbd>h</Kbd></span></div>
            <div className="flex justify-between"><span>Close drawer / dialog</span><Kbd>Esc</Kbd></div>
            <div className="pt-2 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setHelpOpen(false)}>Close</Button>
            </div>
          </div>
        </Dialog>
      </div>
    </ToastProvider>
  );
}
