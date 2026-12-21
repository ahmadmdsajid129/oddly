"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

interface PassportData {
  ok: boolean;
  regions: { region: string; count: number }[];
  quests: { id: string; title: string; progress: number; target: number; completed: boolean }[];
}
const questNames: Record<string, string> = {
  q_3_drops: "Play 3 Drops",
  q_3_regions: "Meet Twins from 3 regions",
  q_first_keep: "Send your first Keep",
};
function regionName(code: string) {
  try {
    return /^[A-Z]{2}$/.test(code)
      ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code
      : code;
  } catch {
    return code;
  }
}
const paper =
  "rounded-l border-[2.5px] border-ink shadow-sticker bg-paper p-4 sm:p-5 space-y-3 min-w-0";
export function MeNxSection({ compact = false }: { compact?: boolean }) {
  const auth = useAuth();
  const query = useQuery({
    queryKey: ["me-passport", auth.account?.id ?? "guest"],
    queryFn: async () => {
      const response = await fetch("/v1/me/passport", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw Error("Could not load passport");
      const data: PassportData = await response.json();
      if (!data.ok || !Array.isArray(data.regions) || !Array.isArray(data.quests))
        throw Error("Invalid passport");
      return data;
    },
    retry: false,
    gcTime: 0,
  });
  return (
    <div className="space-y-5">
      {!compact && (
        <section aria-label="Twin passport" className={paper}>
          <header className="flex items-center gap-3">
            <DeskSketch kind="passport" className="size-11 -rotate-6" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold">Twin passport</h2>
              <p className="text-xs text-muted">A private map of your confirmed connections.</p>
            </div>
          </header>
          {query.isPending ? (
            <p role="status" className="text-sm text-muted">
              Opening your passport…
            </p>
          ) : query.isError ? (
            <button type="button" className={deskAction} onClick={() => void query.refetch()}>
              Retry passport
            </button>
          ) : query.data.regions.length ? (
            <ul className="grid grid-cols-2 gap-3">
              {query.data.regions.map((region, i) => (
                <li
                  key={region.region}
                  className={
                    "p-3 rounded-m border-2 border-dashed border-ink min-w-0 " +
                    (i % 2 ? "bg-lavender" : "bg-cream")
                  }
                >
                  <span className="block font-display text-xs font-bold tracking-wide">
                    {region.region}
                  </span>
                  <strong className="block font-display text-lg font-extrabold break-words">
                    {regionName(region.region)}
                  </strong>
                  <p className="text-xs">
                    {region.count} {region.count === 1 ? "connection" : "connections"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-m bg-cream border-2 border-dashed border-ink p-3 flex gap-3 items-center">
              <DeskSketch kind="foldedMap" className="size-10" />
              <p className="text-sm">
                Your first eligible region will become a stamp once your Twin is confirmed.
              </p>
            </div>
          )}
          <Link href="/globe" className={deskAction + " justify-between"}>
            Explore Twin Globe <ArrowRight size={16} />
          </Link>
        </section>
      )}
      {query.data && query.data.quests.length > 0 && (
        <section aria-label="Personal quests" className={paper}>
          <header className="flex items-center gap-3">
            <DeskSketch kind="ticketHunt" className="size-10 -rotate-3" />
            <div>
              <h2 className="font-display text-lg font-extrabold">Little missions</h2>
              <p className="text-xs text-muted">Go at your own pace.</p>
            </div>
          </header>
          <ul className="space-y-3">
            {(compact
              ? [query.data.quests.find((q) => !q.completed) ?? query.data.quests[0]!]
              : query.data.quests
            ).map((quest) => {
              const pct = Math.max(
                0,
                Math.min(100, Math.round((100 * quest.progress) / Math.max(1, quest.target)))
              );
              const title = questNames[quest.id] || quest.title;
              return (
                <li key={quest.id} className="p-3 rounded-m border-2 border-ink bg-cream space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display font-bold text-sm">{title}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold">
                      {quest.completed && <Check size={15} aria-label="Complete" />}
                      {quest.progress}/{quest.target}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={title}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="h-3 rounded-pill border border-ink bg-paper overflow-hidden"
                  >
                    <div
                      className={"h-full " + (quest.completed ? "bg-mint" : "bg-violet")}
                      style={{ width: pct + "%" }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
