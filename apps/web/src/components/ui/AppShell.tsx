"use client";
import { DeskSketch } from "./DeskSketch";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { TicketPaper } from "./TicketPaper";
import { BrandMark } from "@/components/icons";
import { OmeTwinWordmark } from "@/components/icons/OmeTwinWordmark";
import { StreakFlame } from "@/components/ui/StreakFlame";
import { AppNav, formatNextDropCountdown, shouldShowAppNav } from "@/components/ui/AppNav";
import { useAuth } from "@/components/providers/AuthProvider";
import { getSyncedNowMs, syncServerClock } from "@/lib/server-clock";
import { useRealtimeEvents } from "@/lib/use-realtime-events";
import { ReconnectingChip } from "@/components/ui/ReconnectingChip";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export function TopBar({
  streak, longestStreak,
  rightSlot,
}: {
  streak?: number; longestStreak?:number;
  rightSlot?: React.ReactNode;
}) {
  const router = useRouter();
  const auth = useAuth();
  const [countdown, setCountdown] = useState<string | null>(null);
  const { isReconnecting } = useRealtimeEvents("everyday");

  useEffect(() => {
    void syncServerClock().then(() => setCountdown(formatNextDropCountdown(getSyncedNowMs())));
    const update = () => setCountdown(formatNextDropCountdown(getSyncedNowMs()));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-30 h-16 bg-cream border-b border-ink/10 flex items-center justify-between gap-1 px-1.5 sm:px-6">
      <Link
        href="/"
        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center shrink-0"
        aria-label="OmeTwin home" data-brand-home
      >
        <BrandMark size={28} className="shrink-0" />
        <OmeTwinWordmark className="w-[65px] min-[390px]:w-[86px] sm:w-[112px] text-ink ml-1" />
      </Link>

      {/* Countdown moved into Top Bar (replaces old Next Drop strip) */}
      {countdown && (
        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-pill bg-lavender/80 text-ink font-display text-xs font-bold tabular-nums">
          <Clock className="w-3.5 h-3.5 text-violet shrink-0" />
          <span>Next Drop in {countdown}</span>
        </div>
      )}

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <span className="absolute right-2 top-full mt-1 sm:static sm:mt-0"><ReconnectingChip visible={isReconnecting} /></span>
        {countdown && (
          <div aria-label={"Next Drop in "+countdown} className="sm:hidden inline-flex items-center gap-1 px-1.5 py-1 rounded-pill bg-lavender/80 text-ink font-display text-[11px] font-bold tabular-nums">
            <Clock className="w-3 h-3 text-violet shrink-0" />
            <span>{countdown}</span>
          </div>
        )}
        {streak!=null&&<StreakFlame
          streak={streak}
          longestStreak={longestStreak??streak}
          onFlameClick={() => router.push("/history")}
        />}
        {rightSlot}
        <button
          type="button"
          onClick={() =>
            auth.isAuthenticated ? router.push("/me") : auth.openLoginModal()
          }
          aria-label={auth.isAuthenticated ? "Settings and profile" : "Sign in"}
          className="min-w-[44px] min-h-[44px] px-2 rounded-m bg-mint border-[2.5px] border-ink shadow-sticker sticker-press inline-flex items-center justify-center gap-1.5 font-display text-xs font-bold text-ink cursor-pointer"
        >
          <DeskSketch kind="account" className="size-7"/>
          <span className="hidden sm:inline max-w-[96px] truncate">
            {auth.isAuthenticated ? auth.account?.displayName || "Me" : "Sign in"}
          </span>
        </button>
      </div>
    </header>
  );
}

export function Page({
  variant = "fluid",
  lane,
  rightRail,
  className,
  children,
}: {
  variant?: "fluid" | "focus" | "bleed";
  lane?: string;
  rightRail?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-lane={lane || "everyday"}
      className={cn(
        "relative z-10 w-full mx-auto",
        variant === "fluid" && "max-w-[1440px] px-[clamp(16px,4vw,56px)] py-5",
        variant === "focus" && "max-w-[1160px] px-[clamp(16px,4vw,40px)] py-5",
        variant === "bleed" && "w-full p-0",
        className
      )}
    >
      {rightRail ? (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
          <div className="min-w-0">{children}</div>
          <aside className="space-y-4 min-w-0">{rightRail}</aside>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hasNav = shouldShowAppNav(pathname);

  return (
    <div
      className={cn(
        "relative isolate min-h-screen flex flex-col",
        hasNav && "md:pl-[88px] xl:pl-[248px]"
      )}
      style={
        hasNav && !pathname.startsWith("/orbit/")
          ? { paddingBottom: "var(--dock-h, calc(80px + env(safe-area-inset-bottom, 0px)))" }
          : undefined
      }
    >
      <TicketPaper hasNav={hasNav} />
      <div className="flex-1 min-w-0">{children}</div>
      <AppNav />
    </div>
  );
}

