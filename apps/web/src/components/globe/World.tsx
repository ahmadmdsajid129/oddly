"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CountryPicker } from "./CountryPicker";
import { centres } from "@oddly/shared/atlas";
import { ticketDate, ticketDay } from "@oddly/shared/tickets";
import type { GlobeResponse } from "@oddly/api-client";
import { DeskSketch } from "../ui/DeskSketch";
import { useAuth } from "../providers/AuthProvider";
import { TwinGlobeMap } from "./TwinGlobeMap";
import {
  country,
  rankings,
  palette,
  secret,
  type Atlas,
  type Flight,
  type Point,
  type Trip,
} from "./atlas";
import { Repeat } from "lucide-react";

const tabs = ["Explore", "Answer Map", "Predict", "Passport", "Hunt"] as const;

const btn =
  "inline-flex items-center justify-center text-center gap-1 px-2 py-1 min-w-[44px] min-h-[44px] rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display text-xs font-bold disabled:opacity-60";
const art = ["compass", "foldedMap", "crystalBall", "passport", "ticketHunt"] as const;
const titles = [
  "What if I lived here?",
  "The world thinks",
  "World vs you",
  "Twin passport",
  "The lost ticket",
];
const signs = ["☀", "☾", "♥", "★"];
function Memory({ pattern }: { pattern: number[] }) {
  const [n, set] = useState(-1),
    [miss, wrong] = useState(false);
  if (n === pattern.length)
    return (
      <p role="status" className="font-bold">
        Ticket recovered! A different trail opens next Drop.
      </p>
    );
  return (
    <div className="space-y-3">
      {n < 0 ? (
        <>
          <p>{miss ? "Try again. " : ""}Remember the four marks.</p>
          <p className="text-2xl tracking-widest">{pattern.map((i) => signs[i]).join(" ")}</p>
          <button className={btn + " bg-mint"} onClick={() => set(0)}>
            Hide and play
          </button>
        </>
      ) : (
        <>
          <p>Repeat the marks in order · {n}/4</p>
          <div className="flex flex-wrap gap-2">
            {signs.map((s, i) => (
              <button
                key={i}
                className={btn + " bg-sun"}
                onClick={() => {
                  if (i === pattern[n]) set(n + 1);
                  else {
                    wrong(true);
                    set(-1);
                  }
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function World({ lane, data }: { lane: string; data: GlobeResponse | null }) {
  const auth = useAuth();
  const [tab, mode] = useState(0),
    [qIndex, question] = useState(0),
    [code, choose] = useState(""),
    [focus, aim] = useState<{ coords: Point }>(),
    [flight, fly] = useState<Flight>(),
    [atlas, load] = useState<Atlas>(),
    [err, fail] = useState(false),
    [reload, retry] = useState(0),
    [interactive, support] = useState(false),
    [replayToken, replay] = useState(0),
    [guess, predict] = useState<Record<string, number>>({}),
    [trip, visit] = useState(0),
    [playing, play] = useState(false),
    [found, find] = useState(false),
    [arrival, announce] = useState("");
  const previous = useRef<Map<string, number>>();
  const aside = useRef<HTMLElement>(null);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const fetchPage = () =>
      fetch("/v1/globe/atlas?lane=" + encodeURIComponent(lane), {
        signal: controller.signal,
        cache: "no-store",
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const a = await r.json();
          if (alive) {
            load(a);
            fail(false);
          }
        })
        .catch(() => {
          if (alive) fail(true);
        });
    load(undefined);
    fail(false);
    void fetchPage();
    const refresh = setInterval(() => {
      if (!document.hidden) void fetchPage();
    }, 300000);
    return () => {
      alive = false;
      clearInterval(refresh);
      controller.abort();
    };
  }, [lane, reload, auth.account?.id]);
  const day = atlas?.today ?? ticketDate(ticketDay(Date.now()));
  useEffect(() => {
    find(false);
    predict({});
    visit(0);
    play(false);
    fly(undefined);
  }, [day, auth.account?.id]);
  const hidden = useMemo(() => secret(day), [day]);
  const q = atlas?.questions[qIndex],
    scores = useMemo(() => rankings(atlas?.questions ?? []), [atlas]);
  const trail = atlas?.trail ?? [];
  const stamps = Array.from(new Map(trail.map((t) => [t.code, t])).values());
  const selected = code || (tab === 3 ? trail[trip]?.code : "") || q?.regions[0]?.code || "";
  const region = q?.regions.find((r) => r.code === selected);
  const score = scores.find((r) => r.code === selected);
  const key = [lane, atlas?.date, selected, qIndex].join("/");
  const pick = guess[key];
  const paint = useMemo(() => {
    const map = new Map<string, string>();
    if (tab === 1)
      q?.regions.forEach((r) =>
        map.set(
          r.code,
          r.winners.length === 1 ? (palette[r.winners[0]!] ?? palette[0]!) : palette[4]!
        )
      );
    if (tab === 3) atlas?.trail.forEach((t) => map.set(t.code, palette[1]!));
    if (tab === 0 && selected) map.set(selected, palette[2]!);
    return map;
  }, [q, tab, selected, atlas]);
  const open = useCallback(
    (id: string) => {
      choose(id);
      const coords = centres.get(id);
      if (coords) aim({ coords });
      if (tab === 4) return;
      if (tab > 2) {
        mode(0);
        play(false);
      }
    },
    [tab]
  );
  const discover = useCallback(() => {
    find(true);
    aside.current?.scrollIntoView({ block: "nearest" });
  }, []);
  function showTrip(t: Trip, i: number) {
    visit(i);
    choose(t.code);
    aim({ coords: t.coords });
    if (atlas?.home) fly({ from: atlas.home, to: t.coords, id: "trail" + i + Date.now() });
  }
  useEffect(() => {
    if (!playing) return;
    if (trip >= trail.length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => showTrip(trail[trip + 1]!, trip + 1), 2500);
    return () => clearTimeout(timer);
  }, [playing, trip, atlas]);
  useEffect(() => {
    if (!data || data.mode !== "live") {
      previous.current = undefined;
      return;
    }
    const old = previous.current;
    const id = (a: GlobeResponse["arcs"][number]) => [a.from_region, a.to_region].sort().join("/");
    previous.current = new Map(data.arcs.map((a) => [id(a), a.count]));
    if (!old || playing || tab !== 0) return;
    const fresh = data.arcs.find((a) => a.count > (old.get(id(a)) ?? 0));
    if (fresh) {
      announce("New activity · " + country(fresh.from_region) + " to " + country(fresh.to_region));
      fly({ from: fresh.from_coords, to: fresh.to_coords, id: fresh.id + ":" + fresh.count });
    }
  }, [data, playing, tab]);
  useEffect(() => {
    if (!arrival) return;
    const t = setTimeout(() => announce(""), 7500);
    return () => clearTimeout(t);
  }, [arrival]);
  const questionTabs = (
    <div className="flex flex-wrap gap-2">
      {atlas?.questions.map((a, i) => (
        <button
          key={i}
          className={btn + (qIndex === i ? " bg-sun" : " bg-cream")}
          aria-pressed={i === qIndex}
          onClick={() => {
            question(i);
            if (!a.regions.some((r) => r.code === code)) choose("");
          }}
        >
          Q{a.position}
        </button>
      ))}
    </div>
  );
  const destination = (
    <CountryPicker
      value={selected}
      onPick={open}
      choices={[
        ...(selected ? [selected] : []),
        ...(q?.regions.map((r) => r.code) ?? []),
        ...(tab === 0 ? centres.keys() : []),
      ]}
    />
  );
  const login = (
    <button className={btn + " bg-mint"} onClick={() => auth.openLoginModal()}>
      Sign in for your map
    </button>
  );
  const empty = <p className="text-muted">No shared result here yet. Small groups stay private.</p>;
  return (
    <>
      <div
        className="grid grid-cols-5 gap-1.5 sm:gap-3"
        role="group"
        aria-label="Explore the globe"
      >
        {tabs.map((name, i) => {
          const active = tab === i;
          return (
            <button
              key={name}
              aria-label={name}
              aria-pressed={tab === i}
              className={
                "group sticker-press shadow-sticker flex flex-col md:flex-row min-w-0 min-h-[44px] items-center justify-center gap-0.5 md:gap-2 border-[2.5px] border-ink rounded-m py-1 md:py-2 font-display font-extrabold text-ink " +
                (active ? "bg-sun" : "bg-paper hover:bg-cream")
              }
              onClick={() => {
                mode(i);
                fly(undefined);
                if (aside.current) aside.current.scrollTop = 0;
                play(false);
                if (i === 2) {
                  choose("");
                  question(0);
                }
                if (i === 3 && trail[0]) showTrip(trail[0], 0);
                if (i === 4) {
                  choose("");
                  aim(undefined);
                }
              }}
            >
              <DeskSketch
                kind={art[i]!}
                className={
                  "size-7 min-[375px]:size-8 md:size-9 lg:size-10 motion-safe:transition-transform motion-safe:group-hover:-rotate-6 " +
                  (active ? "-rotate-6" : "")
                }
              />
              <span className="relative pb-1 text-[10px] min-[375px]:text-[11px] md:text-xs xl:text-base leading-tight">
                <span className="hidden md:inline">{name}</span>
                <span className="md:hidden">{i === 1 ? "Map" : name}</span>
                {active && (
                  <svg
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 h-1 w-full"
                    viewBox="0 0 80 6"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 4 Q29 0 78 3 L58 5"
                      stroke="currentColor"
                      fill="none"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(290px,30%)] lg:grid-rows-[minmax(0,1fr)] lg:flex-1 lg:min-h-0">
        <div className="relative h-[clamp(248px,min(100vw,calc(100svh-var(--dock-h)-14rem)),630px)] lg:h-auto lg:min-h-[300px]">
          <TwinGlobeMap
            onSupport={support}
            className="absolute inset-0 h-full min-h-0 aspect-auto"
            arcs={data?.arcs ?? []}
            userOrbits={data?.user_orbits ?? []}
            lane={lane}
            replayToken={replayToken}
            superTwinArcs={data?.super_twin_arcs ?? []}
            antiTwinArc={data?.anti_twin_arc ?? null}
            regionHeat={data?.region_heat ?? []}
            tools={{
              paint,
              focus,
              select: open,
              flight: tab === 3 || tab === 0 ? flight : undefined,
              hidden: tab === 4 && !found ? hidden.coords : undefined,
              find: discover,
            }}
            twinReveal={
              data?.twin_reveal && tab === 0
                ? {
                    alias: data.twin_reveal.alias,
                    similarity: data.twin_reveal.similarity,
                    twinRegion: data.twin_reveal.twin_region,
                    twinCoords: data.twin_reveal.twin_coords,
                    meCoords: data.twin_reveal.me_coords,
                  }
                : undefined
            }
          />
          {interactive && !!data?.arcs.length && tab === 0 && (
            <button
              className={btn + " absolute right-3 top-3 bg-sun"}
              onClick={() => replay((n) => n + 1)}
            >
              <Repeat size={14} /> Tour
            </button>
          )}
          {arrival && (
            <p
              role="status"
              className="absolute inset-x-4 bottom-20 rounded-m bg-paper text-center text-xs p-2"
            >
              {arrival}
            </p>
          )}
        </div>
        <aside
          ref={aside}
          className="relative bg-paper rounded-l border-[2.5px] border-ink shadow-sticker p-4 space-y-3 min-w-0 text-sm break-words lg:overflow-y-auto lg:min-h-0"
        >
          <div className="flex items-center gap-2">
            <DeskSketch kind={art[tab]!} className="size-10" />
            <h2 className="font-display text-xl font-extrabold leading-tight">{titles[tab]}</h2>
          </div>
          <svg
            viewBox="0 0 240 10"
            aria-hidden="true"
            className="w-full h-2 text-coral"
            preserveAspectRatio="none"
          >
            <path
              d="M2 7Q96 0 236 4L188 7"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
          {tab !== 4 && err && (
            <button className={btn} onClick={() => retry((n) => n + 1)}>
              Retry loading the atlas
            </button>
          )}
          {tab < 3 && atlas && (
            <p className="text-xs font-bold text-muted">
              {atlas.date === day ? "Today's picks" : "Yesterday's picks"} · {atlas.date}
            </p>
          )}
          {tab === 0 && (
            <>
              <p>Tap a country to compare your five picks with the people who played there.</p>
              {destination}
              {selected && (
                <p className="font-bold">
                  {country(selected)} ·{" "}
                  {score
                    ? score.score + "% average agreement"
                    : region
                      ? "Shared results available"
                      : "Waiting for more picks"}
                </p>
              )}
              {score && (
                <>
                  <p>Average share who picked the same answers as you.</p>
                  {atlas?.questions.map((a) => (
                    <div key={a.position} className="flex gap-2 items-center">
                      <strong>Q{a.position}</strong>
                      <meter
                        min={0}
                        max={100}
                        className="flex-1 min-w-0"
                        value={a.regions.find((r) => r.code === selected)?.agreement ?? 0}
                      />
                      <span>{a.regions.find((r) => r.code === selected)?.agreement}%</span>
                    </div>
                  ))}
                </>
              )}
              <h3 className="font-display text-lg font-bold">Your parallel universe</h3>
              {scores.length > 0 ? (
                <div className="grid gap-3">
                  {[scores[0]!, ...(scores.length > 1 ? [scores[scores.length - 1]!] : [])].map(
                    (s, i) => (
                      <button
                        key={s.code}
                        className={btn + (i ? " bg-lavender" : " bg-mint")}
                        onClick={() => open(s.code)}
                      >
                        {i ? "Least alike" : "Closest"} · {country(s.code)} · {s.score}%
                      </button>
                    )
                  )}
                </div>
              ) : atlas && !atlas.signed ? (
                login
              ) : (
                <p>Complete a Drop to compare all five answers when enough players have joined.</p>
              )}
              {data && !data.arcs.length && (
                <p className="text-muted">Routes appear once enough Twins connect.</p>
              )}
            </>
          )}
          {(tab === 1 || tab === 2) && (
            <>
              {questionTabs}
              {q ? (
                <>
                  <h3 className="font-bold">{q.prompt}</h3>
                  {tab === 1 && (
                    <div className="space-y-1">
                      {q.labels.map((label, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span
                            className="size-4 shrink-0 rounded-pill border-2 border-ink"
                            style={{ background: palette[i % palette.length] }}
                          />
                          {label} {i === q.mine ? "(you)" : ""}
                        </div>
                      ))}
                    </div>
                  )}
                  {destination}
                  {!region ? (
                    empty
                  ) : tab === 1 ? (
                    <p>
                      {country(region.code)} · {region.winners.map((i) => q.labels[i]).join(" / ")}{" "}
                      ({region.shares[region.winners[0]!]}%)
                    </p>
                  ) : (
                    <>
                      <p>Which answer did most people in {country(selected)} choose?</p>
                      <div className="grid gap-2">
                        {q.labels.map((label, i) => (
                          <button
                            key={i}
                            disabled={pick !== undefined}
                            className={
                              btn +
                              (pick === undefined
                                ? " bg-cream"
                                : region.winners.includes(i)
                                  ? " bg-mint"
                                  : i === pick
                                    ? " bg-sun"
                                    : " bg-paper")
                            }
                            onClick={() => predict({ ...guess, [key]: i })}
                          >
                            {label}
                            {pick !== undefined ? " · " + region.shares[i] + "%" : ""}
                          </button>
                        ))}
                      </div>
                      {pick !== undefined && (
                        <p role="status">
                          {region.winners.includes(pick)
                            ? "You called it!"
                            : "The leading pick was " +
                              region.winners.map((i) => q.labels[i]).join(" / ") +
                              "."}{" "}
                          Try another country or question.
                        </p>
                      )}
                    </>
                  )}
                </>
              ) : (
                empty
              )}
              {atlas?.date !== day && (
                <p className="text-xs text-muted">
                  Today’s answers open after you play this lane while signed in.
                </p>
              )}
            </>
          )}
          {tab === 3 && (
            <>
              {atlas && !atlas.signed ? (
                login
              ) : !trail.length ? (
                <p>Confirmed Twins add stamps here when their region can be shared privately.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-3">
                    {stamps.map((t, i) => (
                      <button
                        className={
                          btn +
                          " flex-col p-2 " +
                          (i % 2 ? " rotate-2 bg-lavender" : " -rotate-2 bg-sun")
                        }
                        key={t.code}
                        onClick={() => {
                          play(false);
                          showTrip(t, trail.indexOf(t));
                        }}
                      >
                        <DeskSketch kind={art[i % 5]!} />
                        {country(t.code)}
                      </button>
                    ))}
                  </div>
                  <h3 className="font-display font-bold text-lg">Twin trails</h3>
                  <p aria-live="polite">
                    {trail[trip]?.date} · {country(trail[trip]?.code ?? "")} · {trip + 1} of{" "}
                    {trail.length}
                  </p>
                  <input
                    className="w-full min-h-[44px]"
                    aria-label="Trail position"
                    type="range"
                    min="0"
                    max={trail.length - 1}
                    value={trip}
                    onChange={(e) => {
                      play(false);
                      const i = +e.target.value;
                      showTrip(trail[i]!, i);
                    }}
                  />
                  <button
                    className={btn + " bg-mint"}
                    onClick={() => {
                      if (!playing) {
                        const i = trip >= trail.length - 1 ? 0 : trip;
                        showTrip(trail[i]!, i);
                      }
                      play(!playing);
                    }}
                  >
                    {playing ? "Pause trail" : "Play trail"}
                  </button>
                </>
              )}
            </>
          )}
          {tab === 4 &&
            (found ? (
              <Memory key={day} pattern={hidden.pattern} />
            ) : (
              <>
                <p>
                  Find a tiny punched ticket near {country(hidden.code)}. Tap it for a memory
                  puzzle.
                </p>
                {interactive ? (
                  <button
                    className={btn + " bg-sun"}
                    onClick={() => aim({ coords: hidden.coords })}
                  >
                    Point me there
                  </button>
                ) : (
                  <button className={btn} onClick={discover}>
                    Open the ticket
                  </button>
                )}
              </>
            ))}
        </aside>
      </div>
    </>
  );
}
