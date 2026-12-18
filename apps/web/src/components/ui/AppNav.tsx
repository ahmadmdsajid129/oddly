"use client";
import { DeskSketch } from "./DeskSketch";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useHomeHistory } from "@/lib/use-home-history";
import { StreakFlame } from "./StreakFlame";
import { Orbit, Sparkles, Globe, History, User, ChevronUp, Clock } from "lucide-react";
import { OmeTwinWordmark } from "@/components/icons/OmeTwinWordmark";
import { BrandMark } from "@/components/icons";
import { useAuth } from "@/components/providers/AuthProvider";
import { getSyncedNowMs, syncServerClock } from "@/lib/server-clock";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const sketches = ["match", "globe", "history", "orbit", "account"] as const;
const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Today", icon: Sparkles },
  { href: "/globe", label: "Globe", icon: Globe },
  { href: "/history", label: "History", icon: History },
  { href: "/orbit", label: "My Orbits", icon: Orbit },
  { href: "/me", label: "Me", icon: User },
];

export function formatNextDropCountdown(nowMs: number): string {
  // Next 07:00 IST = 01:30 UTC
  const now = new Date(nowMs);
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 30, 0)
  );
  if (next.getTime() <= nowMs) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((next.getTime() - nowMs) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function shouldShowAppNav(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/globe") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/me") ||
    pathname.startsWith("/orbit")
  );
}

export function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [countdown, setCountdown] = useState<string | null>(null);
  const lastScrollY = useRef(0);

  const { history } = useHomeHistory(pathname === "/");
  const visible = shouldShowAppNav(pathname);

  useEffect(() => {
    void syncServerClock().then(() => setCountdown(formatNextDropCountdown(getSyncedNowMs())));
    const update = () => setCountdown(formatNextDropCountdown(getSyncedNowMs()));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y > lastScrollY.current + 12 && y > 64) {
        setCollapsed(true);
      } else if (y < lastScrollY.current - 12 || y <= 32) {
        setCollapsed(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  const activeItem =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];
  const ActiveIcon = activeItem.icon;

  return (
    <>
      {/* Tablet & Desktop Sticky Left Rail (>= 768px) */}
      <aside
        aria-label="Primary rail"
        className="hidden md:flex fixed top-0 left-0 bottom-0 z-40 overflow-y-auto w-[88px] xl:w-[248px] flex-col justify-between bg-paper border-r border-ink/10 p-3 xl:p-5 select-none"
      >
        <div className="space-y-6">
          {/* Logo + Countdown */}
          <div className="space-y-3">
            <Link
              href="/"
              className="min-h-[44px] flex items-center justify-center flex-col xl:flex-row xl:justify-start gap-1 xl:gap-2.5 xl:px-2"
              aria-label="OmeTwin home"
              data-brand-home
            >
              <BrandMark size={40} className="shrink-0" />
              <OmeTwinWordmark className="w-[60px] xl:w-[128px] text-ink" />
            </Link>
            {countdown && (
              <div className="flex justify-center items-center gap-1.5 xl:px-3 py-1.5 rounded-pill bg-lavender/70 text-ink text-xs font-display font-bold tabular-nums">
                <Clock className="hidden xl:block w-3.5 h-3.5 text-violet shrink-0" />
                <span>
                  <span className="sr-only xl:not-sr-only">Next Drop in </span>
                  {countdown}
                </span>
              </div>
            )}
          </div>

          {/* Navigation destinations */}
          <nav aria-label="Main" className="space-y-3">
            {NAV_ITEMS.map((item, i) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "group relative min-h-[48px] flex items-center justify-center xl:justify-start gap-3 px-1 xl:px-3 py-1.5 rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display text-sm font-bold text-ink transition-colors",
                    isActive ? "bg-sun" : "bg-paper hover:bg-lavender"
                  )}
                >
                  <DeskSketch
                    kind={sketches[i]!}
                    className="size-8 motion-safe:transition-transform motion-safe:group-hover:-rotate-6"
                  />
                  <span className="hidden xl:inline relative">
                    {item.label}
                    {isActive && (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 90 9"
                        preserveAspectRatio="none"
                        className="absolute w-full h-2 -bottom-1 left-0 text-coral"
                      >
                        <path
                          d="M2 6Q30 0 87 4"
                          stroke="currentColor"
                          strokeWidth="4"
                          fill="none"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4">
          {history?.streak && (
            <StreakFlame
              streak={history.streak.current}
              longestStreak={history.streak.longest}
              onFlameClick={() => router.push("/history")}
            />
          )}
          <button
            type="button"
            onClick={() => (auth.isAuthenticated ? router.push("/me") : auth.openLoginModal())}
            aria-label={auth.isAuthenticated ? "Profile settings" : "Sign in"}
            className="min-h-[44px] w-full flex items-center justify-center xl:justify-start gap-2.5 px-3 py-2 rounded-m shadow-sticker sticker-press bg-mint hover:bg-lavender border-[2.5px] border-ink font-display text-sm font-bold text-ink cursor-pointer transition-colors"
          >
            <DeskSketch kind="account" className="size-7" />
            <span className="hidden xl:inline truncate">
              {auth.isAuthenticated ? auth.account?.displayName || "Profile" : "Sign in"}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Floating Pill Dock (< 768px) */}
      <nav
        aria-label="Main"
        className="md:hidden fixed left-1 right-1 z-40 flex justify-center pointer-events-none select-none"
        style={{ bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}
      >
        {collapsed ? (
          <button
            type="button"
            aria-expanded={false}
            aria-label={`Expand navigation (${activeItem.label})`}
            onClick={() => setCollapsed(false)}
            className="pointer-events-auto min-h-[44px] min-w-[44px] h-11 px-4 rounded-pill bg-ink text-cream shadow-sticker flex items-center gap-2 font-display text-xs font-bold cursor-pointer"
          >
            <ActiveIcon className="w-4 h-4 stroke-[2.3]" />
            <span>{activeItem.label}</span>
            <ChevronUp className="w-4 h-4 opacity-80" />
          </button>
        ) : (
          <div className="pointer-events-auto w-full max-w-md h-16 px-1 rounded-pill bg-ink text-cream shadow-sticker flex items-center justify-around gap-0">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "relative min-w-[44px] min-h-[44px] px-1 sm:px-3 py-1.5 rounded-pill flex items-center justify-center gap-1.5 font-display text-xs font-bold transition-all duration-[140ms]",
                    isActive ? "bg-paper/15 text-cream" : "text-cream/70 hover:text-cream"
                  )}
                >
                  <Icon className="relative z-10 w-5 h-5 stroke-[2.2]" />
                  {isActive && <span className="relative z-10 hidden sm:inline">{item.label}</span>}
                </Link>
              );
            })}
            <button
              type="button"
              aria-expanded={true}
              aria-label="Collapse navigation"
              onClick={() => setCollapsed(true)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-cream/70 hover:text-cream rounded-pill cursor-pointer"
            >
              <ChevronUp className="w-4 h-4 rotate-180" />
            </button>
          </div>
        )}
      </nav>
    </>
  );
}
