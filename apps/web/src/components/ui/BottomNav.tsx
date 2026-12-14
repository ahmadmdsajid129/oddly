"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Globe, History, User, Clock } from "lucide-react";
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

function formatNextDropCountdown(nowMs: number): string {
  // Next 07:00 IST = 01:30 UTC
  const now = new Date(nowMs);
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 30, 0));
  if (next.getTime() <= nowMs) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((next.getTime() - nowMs) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function BottomNav() {
  const pathname = usePathname();
  const [countdown, setCountdown] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setCountdown(formatNextDropCountdown(Date.now()));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  // If on a sub-route where bottom nav would obstruct focus (e.g., question screen)
  // or error/not-found, still render if on primary tabs
  const shouldRender =
    pathname === "/" ||
    pathname.startsWith("/globe") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/me") ||
    pathname.startsWith("/orbit");

  if (!shouldRender) {
    return null;
  }

  return (
    <nav
      aria-label="Main Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-paper/95 backdrop-blur-md border-t-[2.5px] border-ink select-none"
    >
      {/* NX-01: Next-Event Strip */}
      {countdown && (
        <div className="bg-lavender border-b border-ink/20 py-1 px-3 text-center text-[11px] font-display font-bold text-ink flex items-center justify-center gap-1.5">
          <Clock className="w-3 h-3 text-violet stroke-[2.5]" />
          <span>Next Drop in {countdown}</span>
        </div>
      )}
      <div className="max-w-md mx-auto px-4 h-16 flex items-center justify-around">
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
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-m flex flex-col items-center justify-center gap-0.5",
                "font-display text-[11px] font-bold transition-all",
                "active:translate-x-[1px] active:translate-y-[1px]",
                "focus-visible:ring-2 focus-visible:ring-violet focus-visible:outline-none",
                isActive
                  ? "text-ink bg-lavender border-[1.5px] border-ink shadow-sticker-flat font-extrabold"
                  : "text-muted hover:text-ink hover:bg-cream"
              )}
            >
              <Icon
                className={cn(
                  "w-5 h-5 stroke-[2.2]",
                  isActive ? "text-violet stroke-[2.5]" : "text-muted"
                )}
              />
              <span className="leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

