"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkles, Globe, History, User, ChevronUp, Clock } from "lucide-react";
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

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Today", icon: Sparkles },
  { href: "/globe", label: "Globe", icon: Globe },
  { href: "/history", label: "History", icon: History },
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

function TwinBlob() {
  return (
    <span aria-hidden="true" className="relative inline-flex items-center w-6 h-4 shrink-0">
      <span
        className="w-3.5 h-3.5 rounded-full opacity-90"
        style={{ backgroundColor: "var(--plate-a, #6C4CF1)" }}
      />
      <span
        className="w-3.5 h-3.5 rounded-full -ml-1.5 opacity-90 mix-blend-multiply"
        style={{ backgroundColor: "var(--plate-b, #3DDBB0)" }}
      />
    </span>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [countdown, setCountdown] = useState<string | null>(null);
  const lastScrollY = useRef(0);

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
        className="hidden md:flex fixed top-0 left-0 bottom-0 z-40 w-[88px] xl:w-[248px] flex-col justify-between bg-paper/90 backdrop-blur-md border-r border-ink/10 p-3 xl:p-5 select-none"
      >
        <div className="space-y-6">
          {/* Logo + Countdown */}
          <div className="space-y-3">
            <Link
              href="/"
              className="min-h-[44px] flex items-center justify-center xl:justify-start gap-2.5 rounded-[14px] px-2"
              aria-label="Oddly home"
            >
              <BrandMark size={30} />
              <span className="hidden xl:inline font-display text-xl font-extrabold tracking-tight text-ink">
                oddly
              </span>
            </Link>
            {countdown && (
              <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-pill bg-lavender/70 text-ink text-xs font-display font-bold tabular-nums">
                <Clock className="w-3.5 h-3.5 text-violet shrink-0" />
                <span>Next Drop in {countdown}</span>
              </div>
            )}
          </div>

          {/* 4 Navigation Destinations */}
          <nav aria-label="Main" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "relative min-h-[44px] flex items-center justify-center xl:justify-start gap-3 px-3 py-2.5 rounded-[18px] font-display text-sm font-bold transition-all duration-[140ms]",
                    isActive
                      ? "bg-ink text-cream shadow-[0_12px_24px_-14px_rgba(20,18,58,0.45)]"
                      : "text-muted hover:text-ink hover:bg-lavender/50"
                  )}
                >
                  {isActive && (
                    <span className="hidden xl:inline-flex">
                      <TwinBlob />
                    </span>
                  )}
                  <Icon className="w-5 h-5 shrink-0 stroke-[2.2]" />
                  <span className="hidden xl:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile / Sign-in */}
        <button
          type="button"
          onClick={() =>
            auth.isAuthenticated ? router.push("/me") : auth.openLoginModal()
          }
          aria-label={auth.isAuthenticated ? "Profile settings" : "Sign in"}
          className="min-h-[44px] w-full flex items-center justify-center xl:justify-start gap-2.5 px-3 py-2 rounded-[16px] bg-cream hover:bg-lavender/60 border border-ink/12 font-display text-xs font-bold text-ink cursor-pointer transition-colors"
        >
          <User className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline truncate">
            {auth.isAuthenticated
              ? auth.account?.displayName || "Profile"
              : "Sign in"}
          </span>
        </button>
      </aside>

      {/* Mobile Floating Pill Dock (< 768px) */}
      <nav
        aria-label="Main"
        className="md:hidden fixed left-4 right-4 z-40 flex justify-center pointer-events-none select-none"
        style={{ bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}
      >
        {collapsed ? (
          <button
            type="button"
            aria-expanded={false}
            aria-label={`Expand navigation (${activeItem.label})`}
            onClick={() => setCollapsed(false)}
            className="pointer-events-auto min-h-[44px] min-w-[44px] h-11 px-4 rounded-pill bg-ink text-cream shadow-[0_20px_36px_-12px_rgba(20,18,58,0.45)] flex items-center gap-2 font-display text-xs font-bold cursor-pointer"
          >
            <ActiveIcon className="w-4 h-4 stroke-[2.3]" />
            <span>{activeItem.label}</span>
            <ChevronUp className="w-4 h-4 opacity-80" />
          </button>
        ) : (
          <div className="pointer-events-auto w-full max-w-sm h-16 px-2 rounded-pill bg-ink text-cream shadow-[0_24px_48px_-16px_rgba(20,18,58,0.5)] flex items-center justify-around gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "relative min-w-[44px] min-h-[44px] px-3 py-1.5 rounded-pill flex items-center justify-center gap-1.5 font-display text-xs font-bold transition-all duration-[140ms]",
                    isActive
                      ? "bg-paper/15 text-cream"
                      : "text-cream/70 hover:text-cream"
                  )}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-pill opacity-35 mix-blend-screen pointer-events-none"
                      style={{
                        background:
                          "linear-gradient(120deg, var(--plate-a, #6C4CF1), var(--plate-b, #3DDBB0))",
                      }}
                    />
                  )}
                  <Icon className="relative z-10 w-5 h-5 stroke-[2.2]" />
                  {isActive && (
                    <span className="relative z-10">{item.label}</span>
                  )}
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

