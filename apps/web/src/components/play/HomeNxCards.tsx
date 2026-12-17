"use client";
import Link from "next/link";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useHomeHistory } from "@/lib/use-home-history";
import { extractValidYesterdayTwin } from "@/lib/yesterday-twin";
import { KeepButton } from "@/components/orbit/KeepButton";
import { Discovery } from "./Discovery";
import { TwinMark } from "./TwinMark";
import { useState } from "react";

const action =
  "inline-flex items-center justify-center min-h-[44px] font-display font-bold text-sm px-4 rounded-pill border-[2.5px] border-ink bg-paper shadow-sticker sticker-press";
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
  const cache=useQueryClient();
  const twin = extractValidYesterdayTwin(date, day, data?.match);
  if (!twin || isError) return null;
  return (
    <article className="bg-paper rounded-l border-[2.5px] border-ink p-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <TwinMark stage="paired" className="w-20" />
        <div>
          <h3 className="text-xs font-display font-bold uppercase tracking-wider">
            Yesterday&apos;s Twin
          </h3>
          <strong className="font-display text-xl">{twin.count}/5 shared picks</strong>
          <p className="text-sm capitalize">{[lane, twin.region].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <KeepButton dropId={id} onKeepSuccess={()=>{void cache.invalidateQueries({queryKey:["home-orbits",owner]});void cache.invalidateQueries({queryKey:["home-incoming",owner]})}} />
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
      <div className="flex flex-wrap items-center gap-4">
        {!!requests && (
          <Link className={action} href="/orbit">
            Review Keep requests ({requests})
          </Link>
        )}
        {orbit && (
          <Link
            className={action + " gap-2 flex-wrap"}
            href={"/orbit/" + orbit.orbit_id + (doors?.can_chat ? "#chat" : "")}
          >
            <TwinMark stage="orbit" className="w-12" />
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
            {expanded ? "Close" : "Open"} Passport &amp; Wrapped
          </button>
        )}
        {latest && (
          <Link className={action} href="/history">
            View history
          </Link>
        )}
      </div>
      {expanded && latest && <Discovery key={latest.dropId} id={latest.dropId} passportOnly />}
    </section>
  );
}
