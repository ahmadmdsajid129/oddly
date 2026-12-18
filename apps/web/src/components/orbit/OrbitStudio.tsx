"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Undo2, Heart } from "lucide-react";
import { useAuth } from "../providers/AuthProvider";
import { colors as c } from "@oddly/ui-tokens";
import { DeskSketch, deskAction } from "../ui/DeskSketch";

type Kind = "postcard" | "handshake" | "comic" | "weekly";
type Result = { left: string[]; right: string[]; score?: number; treasure?: string };
type Round = {
  kind: Kind;
  date: string;
  prompt: string;
  options: string[];
  mine: number | null;
  partnerReady: boolean;
  complete: boolean;
  pinned: boolean;
  result: Result | null;
  completed: string | null;
};
type Studio = {
  today: string;
  week: string;
  side: number;
  current: Round[];
  pending: Round[];
  memories: Round[];
  total: number;
  started: string;
  bestStreak: number;
};
type Command =
  | { action: "play"; kind: Kind; date: string; choice: number }
  | { action: "pin"; kind: Kind; date: string; pinned: boolean };
const activities = [
  { id: "postcard", label: "Postcards", art: "passport" },
  { id: "handshake", label: "Handshake", art: "match" },
  { id: "comic", label: "Comic strip", art: "memes" },
  { id: "weekly", label: "Mystery", art: "ticketHunt" },
  { id: "book", label: "Memory book", art: "history" },
] as const;
type Tab = (typeof activities)[number]["id"];
const card = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker";
const action = deskAction + " disabled:opacity-50";
const format = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const title = (kind: Kind) => activities.find((a) => a.id === kind)!.label;
const symbols = ["Sun", "Moon", "Heart", "Star", "Wave"];
function SymbolMark({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="size-8 sm:size-9 shrink-0"
      stroke={c.ink}
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "Sun" ? (
        <>
          <circle cx="24" cy="24" r="12" fill={c.sun} />
          <path d="M24 3v5m0 32v5M3 24h5m32 0h5M8 8l4 4m24 24 4 4M8 40l4-4m24-24 4-4" />
        </>
      ) : name === "Moon" ? (
        <path d="M26 5a19 19 0 1 0 17 27Q19 38 26 5Z" fill={c.lilac} />
      ) : name === "Heart" ? (
        <path d="M24 41C8 29 3 22 8 14Q15 2 24 15Q33 1 41 14C46 23 35 34 24 41Z" fill={c.coral} />
      ) : name === "Star" ? (
        <path d="M24 3l6 13 14 3-10 10 2 15-12-7-13 7 3-15L3 19l14-3Z" fill={c.sun} />
      ) : (
        <path d="M4 30q8-13 16-4t16-1l8-8v19q-6 2-14-5t-15 3Q7 39 4 30Z" fill={c.mint} />
      )}
    </svg>
  );
}
function PostcardArt({ place }: { place: string }) {
  const interior = /bookshop|arcade|cafe|cinema|library|cabin/.test(place.toLowerCase());
  const sky = /moon|night|dusk|planet|floating/.test(place.toLowerCase());
  const water = /seaside|lighthouse|riverboat|train/.test(place.toLowerCase());
  return (
    <svg
      viewBox="0 0 240 110"
      aria-hidden="true"
      className="w-full max-h-36 text-ink"
      stroke={c.ink}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path fill={c.lavender} d="M6 6h228v98H6z" />
      {interior ? (
        <>
          <path fill={c.paper} d="M22 17h78v69H22z" />
          <path d="M61 17v69M22 52h78" />
          <circle cx="144" cy="34" r="16" fill={c.sun} />
          <path fill={c.coral} d="M115 75h98v13h-98zM125 88v16m77-16v16" />
          <path fill={c.mint} d="M152 52h20v23h-20z" />
          <path d="M172 56q14-2 11 9h-11M30 73l20-14 33 23" />
        </>
      ) : sky ? (
        <>
          <path fill={c.sun} d="M173 12q-13 30 23 31a24 24 0 1 1-23-31z" />
          <path stroke={c.ink} d="M46 21h15m-8-7v15m61 8h13m-6-7v14m86 6h10m-5-5v10" />
          <path fill={c.violet} d="M6 86l45-27 36 25 44-43 44 39 59-20v44H6z" />
        </>
      ) : water ? (
        <>
          <circle cx="182" cy="27" r="17" fill={c.sun} />
          <path fill={c.mint} d="M6 65q57-12 111 0t117-1v40H6z" />
          <path fill={c.paper} d="M76 71h62l-9 16H87zM106 32v38m0-38 26 30h-26z" />
          <path d="M19 90q22-5 40 0m99-7q27-6 44 1" />
        </>
      ) : (
        <>
          <circle cx="182" cy="29" r="18" fill={c.sun} />
          <path fill={c.mint} d="M6 75 55 32 112 80 148 48 234 88v16H6Z" />
          <path fill={c.paper} d="M6 85q50-17 91 4t137-3v18H6z" />
          <path fill={c.coral} d="M54 16l44 13-23 22-4-13-17 1 9-8z" />
          <path d="M63 31l35-2M125 20l7 3 7-3M23 92l18-3m51 9 15 1" />
        </>
      )}
    </svg>
  );
}
function ComicArt({ line, second = false }: { line: string; second?: boolean }) {
  const creature = /cat|fox|frog|owl|snail|bird/.test(line);
  const moon = /moon|cloud|star/.test(line);
  const food = /tea|sandwich|flower|bakery/.test(line);
  return (
    <svg
      viewBox="0 0 108 96"
      aria-hidden="true"
      className="w-full h-24"
      stroke={c.ink}
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 8l96-2-2 82-94 2z" fill={second ? c.mint : c.lavender} />
      <path d="M17 75q16-12 29-1m33 0 15-4" fill="none" />
      {creature ? (
        <>
          <path d="M27 63V37l8-16 11 11 18-1 11-11 7 18v27q-26 16-55-2z" fill={c.coral} />
          <path d="M41 45v3m27-3v3m-14 8 5 4m-5-4-4 4M20 49l12 6m-12 7 13-2m46-5 12-6m-12 13 13 2" />
        </>
      ) : moon ? (
        <>
          <path fill={c.sun} d="M57 13q-15 34 22 40A29 29 0 1 1 57 13z" />
          <path d="M35 45v4m10 11q6 6 13 0M77 14v15m-7-8h15" />
        </>
      ) : food ? (
        <>
          <path fill={c.paper} d="M26 35h57l-9 31q-18 12-39 0z" />
          <path d="M83 40q19-4 12 10-2 9-15 8M44 24q-5-7 1-12m16 12q-5-7 1-12" />
          <path fill={c.coral} d="M42 45q10-10 17 1 10-10 17-1-6 12-17 17-12-5-17-17z" />
        </>
      ) : second ? (
        <>
          <path d="M20 25l65-7-14 30-16-12-13 11-1-17z" fill={c.paper} />
          <circle cx="76" cy="62" r="13" fill={c.sun} />
          <path d="M71 62v1m9 0v1m-10 4q6 4 10 0" />
        </>
      ) : (
        <>
          <path fill={c.violet} d="M25 28h58v43H25zM54 28V15m-6 0h12" />
          <circle cx="41" cy="44" r="5" fill={c.paper} />
          <circle cx="67" cy="44" r="5" fill={c.paper} />
          <path d="M44 59h20M25 45l-10 8m68-8 10 8" />
        </>
      )}
    </svg>
  );
}
function Artifact({ round }: { round: Round }) {
  const r = round.result;
  if (!r) return null;
  if (round.kind === "postcard")
    return (
      <div className="bg-cream border-2 border-ink rounded-m p-3 space-y-2">
        <PostcardArt place={r.left[0]!} />
        <div className="border-t-2 border-dashed border-ink pt-3 flex items-start gap-2">
          <DeskSketch kind="passport" className="size-10 -rotate-6" />
          <div className="min-w-0">
            <strong className="font-display text-lg block">{r.left[0]}</strong>
            <p className="text-sm font-bold">{r.right[0]}</p>
          </div>
        </div>
      </div>
    );
  if (round.kind === "handshake")
    return (
      <div className="space-y-2">
        <p className="font-display font-extrabold">{r.score} of 3 marks in the same position</p>
        {[r.left, r.right].map((sequence, i) => (
          <div key={i} className="grid grid-cols-[72px_repeat(3,minmax(0,1fr))] items-center gap-1">
            <span className="text-xs font-bold">Twin {i + 1}</span>
            {sequence.map((name, j) => (
              <div
                key={j}
                className={
                  "flex justify-center rounded-m border-2 border-ink py-1 " +
                  (r.left[j] === r.right[j] ? "bg-mint" : "bg-lavender")
                }
              >
                <SymbolMark name={name} />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  if (round.kind === "comic")
    return (
      <div className="grid grid-cols-2 gap-3">
        {[r.left[0], r.right[0]].map((line, i) => (
          <div key={i} className="border-2 border-ink rounded-m p-2 text-center bg-cream">
            <ComicArt line={line!} second={i === 1} />
            <p className="font-display font-extrabold text-sm">{line}</p>
          </div>
        ))}
      </div>
    );
  return (
    <div className="p-4 bg-sun border-2 border-ink rounded-m flex items-center gap-3">
      <DeskSketch kind="ticketHunt" className="size-16 -rotate-6" />
      <div>
        <h4 className="font-display text-lg font-extrabold">{r.treasure}</h4>
        <p className="text-sm font-bold">
          Both clues solved. {r.left[0]} + {r.right[0]}.
        </p>
      </div>
    </div>
  );
}

async function call(orbitId: string, offset: number, cmd?: Command): Promise<Studio> {
  const r = await fetch(
    "/v1/orbits/" + encodeURIComponent(orbitId) + "/studio?offset=" + offset,
    cmd
      ? {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cmd),
        }
      : { credentials: "include" }
  );
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw Error(
      body.error === "TRY_AGAIN"
        ? "Try another answer. The clue is still open."
        : body.error === "ALREADY_LOCKED"
          ? "Your earlier choice is already sealed."
          : "The activity could not load. Try again."
    );
  }
  const data = await r.json();
  if (
    !Array.isArray(data?.current) ||
    !Array.isArray(data?.pending) ||
    !Array.isArray(data?.memories)
  )
    throw Error("The activity is unavailable.");
  return data;
}
export function OrbitStudio({ orbitId }: { orbitId: string }) {
  const cache = useQueryClient();
  const auth = useAuth(),
    owner = auth.account?.id ?? "guest";
  const [tab, setTab] = useState<Tab>("postcard"),
    [offset, setOffset] = useState(0),
    [older, setOlder] = useState<string | null>(null),
    [sequence, setSequence] = useState<number[]>([]),
    [pendingCount, setPendingCount] = useState(4);
  const query = useQuery({
    queryKey: ["orbit-studio", owner, orbitId, offset],
    queryFn: () => call(orbitId, offset),
    enabled: auth.isAuthenticated && !auth.isLoading,
    staleTime: 15000,
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
  });
  const data = query.data;
  React.useEffect(() => {
    if (location.hash === "#studio")
      requestAnimationFrame(() =>
        document.getElementById("studio")?.scrollIntoView({ block: "start" })
      );
  }, [orbitId]);
  const mutation = useMutation({
    mutationFn: (cmd: Command) => call(orbitId, offset, cmd),
    onSuccess: (fresh, cmd) => {
      cache.setQueryData(["orbit-studio", owner, orbitId, offset], fresh);
      setSequence([]);
      if (cmd.action === "play" && older) {
        setTab("book");
        setOlder(null);
        setOffset(0);
      }
      void cache.invalidateQueries({ queryKey: ["orbit-studio", owner, orbitId] });
    },
  });
  if (!auth.isLoading && !auth.isAuthenticated)
    return (
      <section className={card + " p-4 space-y-2"}>
        <h2 className="font-display font-extrabold">Together, apart</h2>
        <button className={action} onClick={auth.openLoginModal}>
          Sign in to play together
        </button>
      </section>
    );
  const current = data?.current.find((r) => r.kind === tab);
  const selected = older
    ? (data?.pending.find((r) => r.kind === tab && r.date === older) ??
      data?.memories.find((r) => r.kind === tab && r.date === older))
    : current;
  function select(next: Tab, date: string | null = null) {
    setTab(next);
    setOlder(date);
    setSequence([]);
    mutation.reset();
  }
  function play(r: Round, choice: number) {
    mutation.mutate({ action: "play", kind: r.kind, date: r.date, choice });
  }
  function pin(r: Round) {
    mutation.mutate({ action: "pin", kind: r.kind, date: r.date, pinned: !r.pinned });
  }
  return (
    <section
      id="studio"
      aria-label="Orbit creative studio"
      className={card + " p-3 sm:p-4 space-y-4 scroll-mt-4"}
    >
      <header className="flex gap-3 items-center">
        <DeskSketch kind="orbit" className="size-11 -rotate-6" />
        <div>
          <h2 className="font-display text-xl font-extrabold">Together, apart</h2>
          <p className="text-sm text-muted">
            Make something together, whenever you both have a moment.
          </p>
        </div>
      </header>
      <div
        role="group"
        aria-label="Orbit studio activities"
        className="grid grid-cols-[repeat(auto-fit,minmax(56px,1fr))] gap-2"
      >
        {activities.map((a) => (
          <button
            key={a.id}
            aria-label={
              a.id === "handshake"
                ? "Marks - Secret handshake"
                : a.id === "book"
                  ? "Book - Memory book"
                  : a.id === "postcard"
                    ? "Cards - Postcards"
                    : a.label
            }
            aria-pressed={tab === a.id}
            onClick={() => select(a.id)}
            disabled={mutation.isPending}
            className={
              "min-w-0 min-h-[48px] flex flex-col items-center justify-center px-0.5 py-1.5 gap-1 border-2 border-ink rounded-m sticker-press shadow-sticker font-display font-extrabold text-[10px] " +
              (a.id === tab ? "bg-sun" : "bg-cream")
            }
          >
            <DeskSketch kind={a.art} className="size-7 sm:size-9" />
            <span className="text-center leading-tight">
              {a.id === "handshake"
                ? "Marks"
                : a.id === "postcard"
                  ? "Cards"
                  : a.id === "comic"
                    ? "Comic"
                    : a.id === "weekly"
                      ? "Mystery"
                      : "Book"}
            </span>
          </button>
        ))}
      </div>
      {query.isPending ? (
        <p role="status">Opening your studio...</p>
      ) : query.isError ? (
        <div role="alert" className="space-y-2">
          <p>Could not open your studio.</p>
          <button className={action} onClick={() => void query.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        data && (
          <>
            {data.pending.length > 0 && (
              <details className="rounded-m border-2 border-ink bg-lavender p-3">
                <summary className="min-h-11 cursor-pointer font-display font-extrabold flex items-center gap-2">
                  <span>
                    {data.pending.length} unfinished {data.pending.length === 1 ? "page" : "pages"}
                  </span>
                </summary>
                <div className="grid gap-2 pt-2">
                  {data.pending.slice(0, pendingCount).map((r) => (
                    <button
                      className={action + " justify-between text-xs"}
                      key={r.kind + r.date}
                      disabled={mutation.isPending}
                      onClick={() => select(r.kind, r.date)}
                    >
                      <span>
                        {title(r.kind)} · {format(r.date)}
                        <span className="block text-muted text-xs">
                          {r.mine !== null ? "Waiting for your Twin" : "Your Twin left a half"}
                        </span>
                      </span>
                      <ArrowRight size={16} />
                    </button>
                  ))}
                  {data.pending.length > pendingCount && (
                    <button className={action} onClick={() => setPendingCount((n) => n + 4)}>
                      More unfinished pages
                    </button>
                  )}
                </div>
              </details>
            )}
            {tab === "book" ? (
              <div className="space-y-3">
                <div className="rounded-m bg-lavender border-2 border-ink p-3 flex items-center gap-3">
                  <DeskSketch kind="history" className="size-11" />
                  <div>
                    <h3 className="font-display font-extrabold">Your shared memory book</h3>
                    <p className="text-xs">
                      Connected {format(data.started)} · Best streak {data.bestStreak} days
                    </p>
                  </div>
                </div>
                {!data.memories.length ? (
                  <p className="text-sm text-muted">
                    Complete an activity together to make your first memory.
                  </p>
                ) : (
                  data.memories.map((r) => (
                    <article
                      key={r.kind + r.date}
                      className="space-y-2 border-2 border-ink rounded-m p-3"
                    >
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <h4 className="font-display font-extrabold">
                          {title(r.kind)} · {format(r.date)}
                        </h4>
                        <button
                          className={action + " !min-h-11 !p-2"}
                          aria-pressed={r.pinned}
                          aria-label={r.pinned ? "Pinned - Unpin memory" : "Pin memory"}
                          disabled={mutation.isPending}
                          onClick={() => pin(r)}
                        >
                          <Heart size={17} fill={r.pinned ? c.coral : "none"} />
                          {r.pinned ? "Pinned" : "Pin"}
                        </button>
                      </div>
                      <Artifact round={r} />
                    </article>
                  ))
                )}
                {data.total > 12 && (
                  <div className="flex justify-between items-center gap-2">
                    <button
                      className={action}
                      aria-label="Newer memories"
                      disabled={!offset}
                      onClick={() => setOffset((n) => Math.max(0, n - 12))}
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <span className="text-xs font-bold">
                      {offset + 1} to {offset + data.memories.length} of {data.total}
                    </span>
                    <button
                      className={action}
                      aria-label="Older memories"
                      disabled={offset + data.memories.length >= data.total}
                      onClick={() => setOffset((n) => n + 12)}
                    >
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            ) : older && !selected ? (
              <div className="space-y-2">
                <p>This earlier page is in your memory book.</p>
                <button
                  className={action}
                  onClick={() => {
                    setOffset(0);
                    select("book");
                  }}
                >
                  Open memory book
                </button>
              </div>
            ) : (
              selected && (
                <article className="bg-cream border-2 border-ink rounded-m p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-extrabold">{title(selected.kind)}</h3>
                    <span className="text-xs font-bold">{format(selected.date)}</span>
                  </div>
                  {older && (
                    <button className={action} onClick={() => select(tab)}>
                      Today&apos;s page
                    </button>
                  )}
                  {selected.complete ? (
                    <>
                      <Artifact round={selected} />
                      <p role="status" className="font-bold text-sm">
                        Both halves complete. Saved in your memory book.
                      </p>
                      <button className={action + " !bg-mint"} onClick={() => select("book")}>
                        Open memory book
                      </button>
                    </>
                  ) : selected.mine !== null ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Check size={20} />
                        <strong className="font-display">Your half is sealed</strong>
                      </div>
                      <p className="text-sm">
                        Come back when your Twin finishes. This page stays open across Drops.
                      </p>
                      {selected.kind === "handshake" ? (
                        <div className="flex gap-2">
                          {[
                            Math.floor(selected.mine / 25),
                            Math.floor(selected.mine / 5) % 5,
                            selected.mine % 5,
                          ].map((n, i) => (
                            <SymbolMark key={i} name={symbols[n]!} />
                          ))}
                        </div>
                      ) : (
                        <p className="font-bold text-sm">{selected.options[selected.mine]}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      {selected.partnerReady && (
                        <span className="inline-flex border-2 border-ink bg-mint px-2 py-1 rounded-m text-xs font-bold">
                          Your Twin has left their half
                        </span>
                      )}
                      <p className="font-bold text-sm">{selected.prompt}</p>
                      {selected.kind === "handshake" ? (
                        <>
                          <div className="flex justify-center gap-2">
                            {Array.from({ length: 3 }, (_, i) => (
                              <div
                                key={i}
                                className="size-12 border-2 border-dashed border-ink rounded-m bg-paper grid place-items-center"
                              >
                                {sequence[i] !== undefined ? (
                                  <SymbolMark name={symbols[sequence[i]!]!} />
                                ) : (
                                  <span className="text-muted font-bold">{i + 1}</span>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 min-[420px]:grid-cols-5 gap-1.5">
                            {selected.options.map((s, i) => (
                              <button
                                key={s}
                                type="button"
                                aria-label={s}
                                disabled={sequence.length === 3 || mutation.isPending}
                                className="min-h-[44px] min-w-0 rounded-m border-2 border-ink bg-paper flex justify-center items-center sticker-press shadow-sticker disabled:opacity-50"
                                onClick={() => setSequence((v) => [...v, i])}
                              >
                                <SymbolMark name={s} />
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              className={action}
                              disabled={!sequence.length || mutation.isPending}
                              onClick={() => setSequence((v) => v.slice(0, -1))}
                            >
                              <Undo2 size={17} /> Undo
                            </button>
                            <button
                              className={action + " !bg-mint flex-1 justify-center"}
                              disabled={sequence.length !== 3 || mutation.isPending}
                              onClick={() =>
                                play(selected, sequence[0]! * 25 + sequence[1]! * 5 + sequence[2]!)
                              }
                            >
                              Seal handshake
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selected.options.map((o, i) => (
                            <button
                              key={i}
                              className={action + " justify-center text-center"}
                              disabled={mutation.isPending}
                              onClick={() => play(selected, i)}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </article>
              )
            )}
            {mutation.isPending && (
              <p role="status" className="text-sm font-bold">
                Saving your half...
              </p>
            )}
            {mutation.isError && (
              <p role="alert" className="text-sm font-bold">
                {mutation.error.message}
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}
