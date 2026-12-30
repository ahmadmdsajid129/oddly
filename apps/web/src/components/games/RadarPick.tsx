"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { deskAction } from "@/components/ui/DeskSketch";

const games = {
  sprint: { path: "/games/mind-sprint", label: "Try Mind Sprint" },
  perception: { path: "/games/perception-daily", label: "Try Twin Perception" },
} as const;

export function RadarPick() {
  const { isAuthenticated } = useAuth();
  const [pick, setPick] = useState<keyof typeof games | null>(null);
  useEffect(() => {
    if (!isAuthenticated) {
      setPick(null);
      return;
    }
    const controller = new AbortController();
    void fetch("/v1/content-engagement/discover", { cache: "no-store", signal: controller.signal })
      .then(async (response): Promise<{ game?: string }> => (response.ok ? response.json() : {}))
      .then((data) => {
        if (!controller.signal.aborted && (data.game === "sprint" || data.game === "perception"))
          setPick(data.game);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isAuthenticated]);
  if (!pick) return null;
  return (
    <aside className="flex flex-wrap items-center gap-3 rounded-l border-[2.5px] border-ink bg-lavender p-4 shadow-sticker">
      <p className="font-bold">A game to try</p>
      <Link className={deskAction} href={games[pick].path}>
        {games[pick].label}
      </Link>
    </aside>
  );
}
