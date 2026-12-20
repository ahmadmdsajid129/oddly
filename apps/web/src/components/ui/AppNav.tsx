"use client";
import { DeskSketch } from "./DeskSketch";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useHomeHistory } from "@/lib/use-home-history";
import { StreakFlame } from "./StreakFlame";
import { ChevronUp, Clock } from "lucide-react";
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
  art: React.ComponentProps<typeof DeskSketch>["kind"];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Today", art: "match" },
  { href: "/globe", label: "Globe", art: "globe" },
  { href: "/history", label: "History", art: "history" },
  { href: "/orbit", label: "My Orbits", art: "orbit" },
  { href: "/me", label: "Me", art: "account" },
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
    pathname.startsWith("/games") ||
    pathname.startsWith("/friends") ||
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
    setCollapsed(pathname.startsWith("/globe"));
    lastScrollY.current = window.scrollY;
  }, [pathname]);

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
            {NAV_ITEMS.map((item) => {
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
                    kind={item.art}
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
        className={cn("md:hidden fixed left-1 right-1 z-40 flex justify-center pointer-events-none select-none", pathname.startsWith("/orbit/") && "!hidden")}
        style={{ bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}
      >
        {collapsed ? (
          <button
            type="button"
            aria-expanded={false}
            aria-label={`Expand navigation (${activeItem.label})`}
            onClick={() => setCollapsed(false)}
            className="pointer-events-auto min-h-[48px] min-w-[44px] px-3 rounded-pill border-[2.5px] border-ink bg-sun text-ink shadow-sticker sticker-press flex items-center gap-2 font-display text-xs font-bold cursor-pointer"
          >
            <DeskSketch kind={activeItem.art} className="size-7" />
            <span>{activeItem.label}</span>
            <ChevronUp className="w-4 h-4 opacity-80" />
          </button>
        ) : (
          <div className="pointer-events-auto w-full max-w-md min-h-16 px-1 py-1 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker flex items-center justify-around gap-1">
            {NAV_ITEMS.map((item) => {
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
                    "relative min-w-[44px] min-h-[48px] px-1 py-1 rounded-m flex flex-col items-center justify-center border-[2px] font-display font-bold sticker-press",
                    isActive ? "bg-sun border-ink shadow-sticker" : "bg-cream border-ink/30 hover:bg-lavender"
                  )}
                >
                  <DeskSketch kind={item.art} className="size-7" />
                  <span className="text-[9px] leading-tight whitespace-nowrap">{item.href === "/orbit" ? "Orbits" : item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              aria-expanded={true}
              aria-label="Collapse navigation"
              onClick={() => setCollapsed(true)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-m border-2 border-ink bg-lavender shadow-sticker sticker-press cursor-pointer"
            >
              <ChevronUp className="w-4 h-4 rotate-180" />
            </button>
          </div>
        )}
      </nav>
    </>
  );
}
