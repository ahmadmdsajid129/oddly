"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  FileCode,
  Flag,
  HelpCircle,
  LayoutDashboard,
  Layers,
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

const CommandPalette = dynamic(() => import("./CommandPalette"), { ssr: false });

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  "/": LayoutDashboard,
  "/drops": Calendar,
  "/runbook": CheckSquare,
  "/qa": CheckSquare,
  "/studio": Layers,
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

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [density, setDensity] = useState<"default" | "compact">("default");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [clock, setClock] = useState<ReturnType<typeof getDropClockState> | null>(null);
  const [healthStatus, setHealthStatus] = useState<"ok" | "danger">("ok");
  const [inboxCount, setInboxCount] = useState<number>(0);
  const gChordRef = useRef<number>(0);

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
  }, []);

  useEffect(() => {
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
  }, [router]);

  const visibleNav = useMemo(() => {
    if (!session) return ADMIN_NAV_ITEMS;
    return ADMIN_NAV_ITEMS.filter((item) => canViewNavRoute(session.role, item));
  }, [session]);

  const activeItem = useMemo(() => {
    return (
      ADMIN_NAV_ITEMS.find((i) =>
        i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)
      ) ?? { href: pathname, label: "Mission Control", group: "top" as const }
    );
  }, [pathname]);

  // Bypass shell on dev/kit so kit renders standalone
  if (pathname.startsWith("/dev/kit")) {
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

  const toggleDensity = () => {
    const next = density === "default" ? "compact" : "default";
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

  return (
    <ToastProvider>
      <div className="min-h-screen flex bg-bg text-tx">
        {/* Persistent Left Rail (md+) */}
        <aside
          aria-label="Admin navigation"
          className={`hidden md:flex flex-col shrink-0 border-r border-line bg-s1 sticky top-0 h-screen transition-[width] duration-150 ${
            collapsed ? "w-[68px]" : "w-[244px]"
          }`}
        >
          <div className="h-14 px-3 border-b border-line flex items-center justify-between gap-2">
            {!collapsed && (
              <Link href="/" className="font-display font-bold text-sm text-tx truncate">
                Oddly Control
              </Link>
            )}
            <button
              type="button"
              onClick={toggleRail}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="min-w-[32px] min-h-[32px] rounded-[8px] hover:bg-s2 flex items-center justify-center text-tx2 hover:text-tx"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
            {groups.map((grp) => {
              const items = visibleNav.filter((i) => i.group === grp);
              if (items.length === 0) return null;
              return (
                <div key={grp} className="space-y-1">
                  {grp !== "top" && !collapsed && (
                    <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-tx3">
                      {grp}
                    </div>
                  )}
                  {items.map((item) => {
                    const Icon = ICON_MAP[item.href] || LayoutDashboard;
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={item.label}
                        className={`min-h-[34px] px-2.5 py-1.5 rounded-[8px] flex items-center gap-2.5 text-xs font-medium transition-colors ${
                          active
                            ? "bg-s3 text-tx border border-line-strong"
                            : "text-tx2 hover:text-tx hover:bg-s2"
                        } ${collapsed ? "justify-center" : ""}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Rail Footer */}
          <div className="p-2.5 border-t border-line space-y-2 text-xs">
            {!collapsed && (
              <div className="flex items-center justify-between gap-2 px-1">
                <span
                  className={`px-2 py-0.5 rounded-[6px] font-mono text-[10px] font-bold ${
                    process.env.NODE_ENV === "production"
                      ? "bg-coral/20 text-danger-tx border border-coral/35"
                      : "bg-mint/15 text-mint border border-mint/30"
                  }`}
                >
                  {process.env.NODE_ENV === "production" ? "PROD" : "DEV"}
                </span>
                <button
                  type="button"
                  onClick={toggleDensity}
                  className="text-[11px] font-mono text-tx2 hover:text-tx"
                >
                  {density === "compact" ? "Compact" : "Default"}
                </button>
              </div>
            )}
            {session && !collapsed && (
              <div className="px-1 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-medium text-tx">{session.email}</div>
                  <div className="text-[10px] font-mono text-tx3 uppercase">{session.role}</div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="p-1.5 rounded-[8px] hover:bg-s2 text-tx2 hover:text-danger-tx"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {isDemo && (
            <div className="bg-coral/25 border-b border-coral/50 px-4 py-1.5 text-center font-mono text-xs font-bold text-danger-tx">
              DEMO DATA — NOT REAL PLAYERS OR PRODUCTION METRICS
            </div>
          )}

          {/* Top Bar */}
          <header className="sticky top-0 z-30 h-14 bg-s1/90 backdrop-blur-md border-b border-line px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden min-w-[44px] min-h-[44px] rounded-control bg-s2 border border-line flex items-center justify-center text-tx"
              >
                <Menu className="w-4 h-4" />
              </button>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs truncate">
                <span className="text-tx3 hidden sm:inline">Control</span>
                <span className="text-tx3 hidden sm:inline">/</span>
                <span className="font-display font-bold text-tx truncate">{activeItem.label}</span>
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="min-h-[34px] px-2.5 rounded-[8px] bg-s2 border border-line hover:border-line-strong text-xs text-tx2 flex items-center gap-2"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Jump...</span>
                <Kbd>⌘K</Kbd>
              </button>

              <Chip className="hidden lg:inline-flex tabular-nums" title={clock ? `Local: ${clock.localLabel}` : "Syncing clock"}>
                <Clock className="w-3.5 h-3.5 text-violet" />
                <span>{clock?.phase ?? "Syncing"}</span>
                <span className="font-mono text-tx">{clock?.countdown ?? "—"}</span>
              </Chip>

              <Link
                href="/health"
                aria-label="System health"
                className="min-h-[34px] px-2.5 rounded-[8px] bg-s2 border border-line flex items-center"
              >
                <PulseDot status={healthStatus} />
              </Link>

              <Link
                href="/"
                aria-label={`Operator inbox (${inboxCount} items)`}
                className="min-h-[34px] px-2.5 rounded-[8px] bg-s2 border border-line flex items-center gap-1.5 text-xs text-tx2 hover:text-tx"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{inboxCount}</span>
              </Link>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Keyboard shortcuts help"
                className="hidden sm:inline-flex min-w-[34px] min-h-[34px] rounded-[8px] bg-s2 border border-line items-center justify-center text-tx2 hover:text-tx"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>

        {/* Mobile Bottom-Sheet Navigation (<768px) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end bg-bg/80 backdrop-blur-xs">
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
            <div className="rounded-t-card bg-s1 border-t border-line-strong max-h-[75vh] overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm text-tx">Navigation</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-tx2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {visibleNav.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] px-3 rounded-control bg-s2/60 border border-line flex items-center justify-between text-sm font-medium text-tx"
                  >
                    <span>{item.label}</span>
                    <span className="text-[11px] text-tx3">{item.group}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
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
