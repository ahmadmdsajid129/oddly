"use client";
import { ArrowRight, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useHomeHistory } from "@/lib/use-home-history";
import { extractValidYesterdayTwin } from "@/lib/yesterday-twin";
import { KeepButton } from "@/components/orbit/KeepButton";
import { TwinHello } from "@/components/orbit/TwinHello";
import { Discovery } from "./Discovery";
import { DeskSketch, deskAction } from "../ui/DeskSketch";
import { useState } from "react";
import { FeaturedWorkshopGame } from "@/components/games/WorkshopShelf";

const action = deskAction;
function Yesterday({
  id,
  date,
  day,
  lane,
  owner,
}: {
  id: string;
  date: string;
  day: string;
  lane?: string;
  owner: string;
}) {
  const { data, isError } = useQuery({
    queryKey: ["home-twin", owner, id],
    queryFn: () => api.results.get(id),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  const cache = useQueryClient();
  const twin = extractValidYesterdayTwin(date, day, data?.match);
  if (isError || !data) return null;
  if (data.match_status !== "locked") {
    const unmatched = data.match_status === "unmatched";
    return (
      <article className="flex flex-wrap items-center justify-between gap-3 rounded-l border-2 border-ink bg-paper p-4 shadow-sticker">
        <div>
          <p className="text-xs font-bold uppercase">{lane ?? "Daily Drop"}</p>
          <h3 className="font-display text-lg font-extrabold">
            {unmatched ? "No mutual Twin this Drop" : "Final pairing is underway"}
          </h3>
          <p className="text-sm">{unmatched ? "Your Drop still counts toward your streak." : "Your five are sealed."}</p>
        </div>
        <Link href={unmatched ? "/friends" : "/history"} className={action}>
          {unmatched ? "Compare with a friend" : "View history"} <ArrowRight size={17} />
        </Link>
      </article>
    );
  }
  if (!twin) return null;
  return (
    <article className="bg-paper shadow-sticker rounded-l border-[2.5px] border-ink p-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <DeskSketch kind="match" className="size-16" />
        <div>
          <h3 className="text-xs font-display font-bold uppercase tracking-wider">
            Yesterday&apos;s Twin
          </h3>
          <strong className="font-display text-xl">{twin.count}/5 shared picks</strong>
          <p className="text-sm capitalize">{[lane, twin.region].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <KeepButton
        dropId={id}
        onKeepSuccess={() => {
          void cache.invalidateQueries({ queryKey: ["home-orbits", owner] });
          void cache.invalidateQueries({ queryKey: ["home-incoming", owner] });
        }}
      />
      <TwinHello dropId={id} />
    </article>
  );
}

export function HomeNxCards() {
  const { history, owner, day } = useHomeHistory();
  const [expanded, setExpanded] = useState(false);
  const settings = { enabled: owner !== "guest", retry: false, gcTime: 0, refetchInterval: 60000 };
  const { data: incoming } = useQuery({
    ...settings,
    queryKey: ["home-incoming", owner],
    queryFn: () => api.keeps.getIncoming(),
  });
  const { data: list } = useQuery({
    ...settings,
    queryKey: ["home-orbits", owner],
    queryFn: () => api.orbits.list(),
  });
  const orbit = list?.orbits.find((o) => o.status === "active");
  const { data: doors } = useQuery({
    ...settings,
    enabled: !!orbit,
    queryKey: ["home-doors", owner, orbit?.orbit_id],
    queryFn: () => api.orbits.getDoors(orbit!.orbit_id),
  });
  const latest = history?.items[0];
  const requests = incoming?.incoming.length ?? 0;
  return (
    <section aria-label="Your activity" className="space-y-4 mt-6">
      <FeaturedWorkshopGame />
      {history?.items
        .filter((i) => i.dropDate === day && i.dropId)
        .map((i) => (
          <Yesterday
            key={i.dropId}
            date={i.dropDate}
            day={day}
            id={i.dropId}
            lane={i.laneSlug}
            owner={owner}
          />
        ))}
      <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
        <Link href="/games" className={action + " !bg-lavender justify-start !p-3 gap-3"}><DeskSketch kind="match" className="size-11 shrink-0 -rotate-6"/><span className="min-w-0 flex-1 text-left"><span className="block font-extrabold">The game desk</span><span className="block text-xs font-normal">Race a ghost or test your perception.</span></span><ArrowRight size={18}/></Link>
        <Link href="/friends" className={action + " !bg-sun/40 justify-start !p-3 gap-3"}>
          <DeskSketch kind="match" className="size-11 shrink-0 -rotate-6" />
          <span className="min-w-0 flex-1 text-left"><span className="block font-extrabold">Friend Compare</span><span className="block text-xs font-normal">Send your five picks to a friend.</span></span><ArrowRight size={18} className="shrink-0" />
        </Link>
        {!!requests && (
          <Link className={action} href="/orbit">
            Review Keep requests ({requests})
          </Link>
        )}
        {orbit && <Link href={`/games/duo?orbit=${orbit.orbit_id}`} className={action+" !bg-mint/30 gap-3 justify-start"}><DeskSketch kind="orbit" className="size-10 shrink-0"/><span className="flex-1 text-left"><span className="block font-extrabold">Daily Duo Challenge</span><span className="block text-xs font-normal">One half for you, one for your Twin.</span></span><ArrowRight size={18}/></Link>}
        {orbit && (
          <Link
            className={action + " gap-2 flex-wrap"}
            href={"/orbit/" + orbit.orbit_id + (doors?.can_chat ? "#chat" : "")}
          >
            <DeskSketch kind="match" />
            {doors?.can_chat
              ? "Open sticker chat"
              : doors?.chat_state === "pending_confirm"
                ? "Check chat confirmation"
                : "Continue your Orbit"}{" "}
            · {orbit.co_streak_current} day streak
          </Link>
        )}
        {latest && (
          <button
            className={action}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <DeskSketch kind="passport" />
            {expanded ? "Close" : "Open"} Passport &amp; Wrapped
            <span aria-hidden="true" className="ml-auto text-xl">
              {expanded ? <Minus size={18} /> : <Plus size={18} />}
            </span>
          </button>
        )}
        {latest && (
          <Link className={action} href="/history">
            <DeskSketch kind="history" />
            View history
            <span aria-hidden="true" className="ml-auto text-xl">
              <ArrowRight size={18} />
            </span>
          </Link>
        )}
      </div>
      {expanded && latest && <Discovery key={latest.dropId} id={latest.dropId} passportOnly />}
    </section>
  );
}
