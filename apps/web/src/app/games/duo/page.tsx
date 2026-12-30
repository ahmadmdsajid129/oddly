"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, RefreshCw, Clock } from "lucide-react";
import {
  DUO_LABELS,
  duoKind,
  validDuoInput,
  type DuoKind,
  type DuoPart,
  type DuoResult,
  type DuoInput,
} from "@oddly/shared/duo";
import { useAuth } from "@/components/providers/AuthProvider";
import { useChatLive } from "@/components/providers/ChatLiveProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { api } from "@/lib/api";
import type { OrbitListItem } from "@oddly/api-client";
import { DuoPuzzleCard, DuoReveal, initialDuo, validDraft } from "@/components/games/DuoPuzzle";
const sheet = "border-[2.5px] border-ink rounded-l shadow-sticker bg-paper p-4 sm:p-5";
type History = {
  day: number;
  round: number;
  kind: DuoKind;
  score: number | null;
  on_time: boolean;
  mineReady: boolean;
  partnerReady: boolean;
};
type Challenge = {
  id: string;
  day: number;
  round: number;
  today: number;
  earliest: number;
  kind: DuoKind;
  side: number;
  part: DuoPart;
  mine: DuoInput | null;
  partnerReady: boolean;
  result: DuoResult | null;
  completedAt: string | null;
  onTime: boolean;
  history: History[];
  streak: number;
  dailyFinishes: number;
  feedback?: number|null;
  rematch: {
    available: boolean;
    mine: boolean;
    theirs: boolean;
    ready: boolean;
    expires: string;
  } | null;
};
const descriptions: Record<DuoKind, string> = {
  circuit:
    "Two halves of a paper circuit. Trace a route around the obstacles and connect with your Twin.",
  mirror:
    "Two different clues to the same picture. Build your half and reveal the mirror together.",
  rule: "Two sections of a number puzzle. Find the missing rule and join your deductions.",
  words: "Five little prompts. Pick the words that come to mind and discover your coincidences.",
};
const dateLabel = (day: number) =>
  new Date(day * 86400000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const isoDay = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
const errors: Record<string, string> = {
  SIGN_IN_REQUIRED: "Sign in to join your Orbit challenge.",
  ORBIT_UNAVAILABLE: "This Orbit is no longer available.",
  CHALLENGE_UNAVAILABLE: "This challenge is outside your Orbit's archive.",
  INVALID_PICKS: "Finish your puzzle before sealing it.",
  REMATCH_EXPIRED: "The rematch invitation has expired.",
};
async function gameRequest(url: string, body?: object) {
  const response = await fetch(url, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(errors[data.error] ?? "The challenge could not be opened. Try again.");
  return data as Challenge;
}
function OrbitPicker() {
  const auth = useAuth(),
    [loaded, setLoaded] = useState<{
      account: string;
      items: OrbitListItem[];
      error: boolean;
    } | null>(null);
  const accountId = auth.account?.id;
  const items = loaded?.account === accountId ? (loaded?.items ?? null) : null;
  const error = loaded?.account === accountId && loaded?.error;
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    api.orbits
      .list()
      .then((data) => {
        if (live)
          setLoaded({
            account: accountId,
            items: data.orbits.filter((o) => o.status === "active"),
            error: false,
          });
      })
      .catch(() => {
        if (live) setLoaded({ account: accountId, items: [], error: true });
      });
    return () => {
      live = false;
    };
  }, [accountId]);
  return (
    <section className={sheet + " space-y-4"}>
      <h2 className="font-display text-xl font-extrabold">Choose a Twin</h2>
      <p>
        Daily Duo Challenges live inside a mutual Orbit. You can play your half whenever you like.
      </p>
      {auth.isLoading ? (
        <p role="status">Finding your Orbits…</p>
      ) : !auth.account ? (
        <button className={deskAction + " !bg-mint"} onClick={auth.openLoginModal}>
          Sign in
        </button>
      ) : error ? (
        <Link href="/orbit" className={deskAction}>
          Open My Orbits
        </Link>
      ) : items === null ? (
        <p role="status">Finding your Orbits…</p>
      ) : items.length ? (
        items.map((orbit, i) => (
          <Link
            key={orbit.orbit_id}
            href={`/games/duo?orbit=${orbit.orbit_id}`}
            className={deskAction + " w-full !bg-lavender justify-between"}
          >
            <span>
              <span className="block">
                Orbit {i + 1}
                {orbit.lane_slug ? ` · ${orbit.lane_slug}` : ""}
                {orbit.partner?.region ? ` · ${orbit.partner.region}` : ""}
              </span>
              <span className="block text-xs font-normal">Since {orbit.started_on}</span>
            </span>
            <ArrowRight size={18} />
          </Link>
        ))
      ) : (
        <>
          <p>You can start once you and a Twin both choose Keep.</p>
          <Link href="/" className={deskAction + " !bg-mint"}>
            Play the Daily Drop
          </Link>
        </>
      )}
    </section>
  );
}
function DuoInner() {
  const params = useSearchParams(),
    router = useRouter(),
    orbit = params.get("orbit"),
    day = params.get("day"),
    round = params.get("round") ?? "0",
    auth = useAuth(),
    account = auth.account?.id,
    { subscribe } = useChatLive();
  const [data, setData] = useState<Challenge | null>(null),
    [draft, setDraft] = useState<DuoInput>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [archive, setArchive] = useState(false);
  const generation = useRef(0),
    draftKey = useRef<string | null>(null),
    active = useRef("");
  const endpoint = orbit ? `/v1/orbits/${encodeURIComponent(orbit)}/duo` : "";
  const routeKey = `${account ?? "guest"}:${orbit}:${day ?? "today"}:${round}`;
  function key(value: Challenge) {
    return `ometwin-duo:${account}:${value.id}`;
  }
  const install = useCallback(
    (value: Challenge) => {
      const storageKey = `ometwin-duo:${account}:${value.id}`;
      setData(value);
      if (value.mine !== null) {
        setDraft(value.mine);
        draftKey.current = storageKey;
        try {
          localStorage.removeItem(storageKey);
        } catch {}
        return;
      }
      if (draftKey.current === storageKey) return;
      draftKey.current = storageKey;
      let next = initialDuo(value.part);
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (saved && validDraft(value.part, saved)) next = saved;
      } catch {}
      setDraft(next);
    },
    [account, orbit]
  );
  const refresh = useCallback(async () => {
    if (!account || !orbit) return;
    const seq = ++generation.current;
    try {
      const qs = new URLSearchParams({ round });
      if (day) qs.set("day", day);
      const value = await gameRequest(`${endpoint}?${qs}`);
      if (seq === generation.current) {
        install(value);
        setError("");
      }
    } catch (e) {
      if (seq === generation.current) {
        setData(null);
        setError(e instanceof Error ? e.message : "Try again.");
      }
    }
  }, [account, orbit, day, round, endpoint, install]);
  useEffect(() => {
    active.current = routeKey;
    draftKey.current = null;
    setDraft([]);
    setData(null);
    setError("");
    setBusy(false);
    void refresh();
    return () => {
      generation.current++;
    };
  }, [routeKey, refresh]);
  useEffect(
    () =>
      subscribe((event) => {
        if ((event.kind === "duo" && event.orbitId === orbit) || event.kind === "connected")
          void refresh();
      }),
    [subscribe, orbit, refresh]
  );
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  function update(input: DuoInput) {
    setDraft(input);
    if (data && account)
      try {
        localStorage.setItem(key(data), JSON.stringify(input));
      } catch {}
  }
  async function action(payload: object) {
    if (!data || busy) return;
    const scope = routeKey;
    setBusy(true);
    setError("");
    try {
      const value = await gameRequest(endpoint, payload);
      if (active.current !== scope) return;
      generation.current++;
      install(value);
      if (value.round !== data.round) {
        router.replace(`/games/duo?orbit=${orbit}&day=${value.day}&round=${value.round}`);
      }
    } catch (e) {
      if (active.current === scope) setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      if (active.current === scope) setBusy(false);
    }
  }
  const href = (d: number, r = 0) => `/games/duo?orbit=${orbit}&day=${d}&round=${r}`;
  return (
    <main className="max-w-3xl mx-auto px-3 sm:px-6 py-5 pb-24 space-y-5 text-ink">
      <header className="flex items-center gap-3">
        <Link
          href={orbit ? `/orbit/${orbit}` : "/games"}
          aria-label="Back"
          className={deskAction + " !px-3"}
        >
          <ArrowLeft size={20} />
        </Link>
        <DeskSketch kind="orbit" className="size-12 -rotate-6 shrink-0" />
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl">Daily Duo Challenge</h1>
          <p className="text-sm">Two halves. One little adventure.</p>
        </div>
      </header>
      {!orbit ? (
        <OrbitPicker />
      ) : !auth.account && !auth.isLoading ? (
        <section className={sheet + " space-y-3"}>
          <p>Sign in to open this private challenge.</p>
          <button className={deskAction + " !bg-mint"} onClick={auth.openLoginModal}>
            Sign in
          </button>
        </section>
      ) : (
        <>
          {error && (
            <div role="alert" className={sheet + " !bg-coral/20 space-y-2"}>
              <p>{error}</p>
              <button className={deskAction} onClick={() => void refresh()}>
                Try again
              </button>
            </div>
          )}
          {!data || active.current !== routeKey ? (
            <p role="status">{error ? "Challenge not available." : "Opening your twin desk…"}</p>
          ) : (
            <>
              <section
                className={
                  sheet + " !bg-lavender flex flex-wrap gap-3 items-center justify-between"
                }
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">
                    {data.round
                      ? "Private rematch"
                      : data.day === data.today
                        ? "Today's shared challenge"
                        : `Archive · ${dateLabel(data.day)}`}
                  </p>
                  <h2 className="font-display text-2xl font-extrabold">{DUO_LABELS[data.kind]}</h2>
                  <p className="text-sm mt-1">{descriptions[data.kind]}</p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <span className="rounded-pill border-2 border-ink bg-paper px-3 py-1 text-sm font-bold">
                    {data.streak} day streak
                  </span>
                  <span className="rounded-pill border-2 border-ink bg-sun px-3 py-1 text-sm font-bold">
                    {data.dailyFinishes} daily stamps
                  </span>
                </div>
              </section>
              <section className={sheet + " space-y-3"}>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    className={`border-2 border-ink rounded-m p-3 ${data.mine !== null ? "bg-mint/40" : "bg-cream"}`}
                  >
                    <p className="font-display font-extrabold">Your half</p>
                    <p className="text-sm">{data.mine !== null ? "Sealed ✓" : "Your turn"}</p>
                  </div>
                  <div
                    className={`border-2 border-ink rounded-m p-3 ${data.partnerReady ? "bg-mint/40" : "bg-cream"}`}
                  >
                    <p className="font-display font-extrabold">Twin’s half</p>
                    <p className="text-sm">{data.partnerReady ? "Sealed ✓" : "Still open"}</p>
                  </div>
                </div>
                {data.result ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <DeskSketch kind="match" className="size-16 -rotate-6" />
                      <div>
                        <p className="font-display text-4xl font-extrabold">{data.result.score}%</p>
                        <p className="text-sm font-bold">
                          {data.result.score === 100 ? "Perfect together!" : "A shared finish"}
                          {data.onTime
                            ? " · Daily stamp earned"
                            : data.round
                              ? " · Rematch complete"
                              : " · Archive memory"}
                        </p>
                      </div>
                    </div>
                    <DuoReveal result={data.result} side={data.side} />
                    {data.round===0&&<fieldset className="flex flex-wrap items-center gap-2">
                      <legend className="mb-2 font-bold">Rate this challenge privately</legend>
                      {[1,2,3,4,5].map(rating=><button key={rating} disabled={busy} aria-label={`Rate Duo ${rating} out of 5`} aria-pressed={data.feedback===rating}
                        className={deskAction+(data.feedback===rating?" !bg-sun":"")}
                        onClick={()=>void action({action:"feedback",day:data.day,rating:data.feedback===rating?null:rating})}>{rating}</button>)}
                    </fieldset>}
                  </div>
                ) : data.mine !== null ? (
                  <div className="text-center space-y-3 py-5">
                    <DeskSketch kind="ticketHunt" className="size-16 mx-auto -rotate-6" />
                    <h3 className="font-display text-xl font-extrabold">Your half is sealed.</h3>
                    <p>
                      You can leave and come back later. The result appears when your Twin finishes
                      their part.
                    </p>
                    <button className={deskAction + " mx-auto"} onClick={() => void refresh()}>
                      <RefreshCw size={17} /> Check for result
                    </button>
                  </div>
                ) : (
                  <>
                    <DuoPuzzleCard
                      key={`${routeKey}:${data.day}:${data.round}`}
                      part={data.part}
                      input={draft.length ? draft : initialDuo(data.part)}
                      onChange={update}
                      locked={busy}
                    />
                    <button
                      className={deskAction + " !bg-mint w-full justify-center"}
                      disabled={busy || !validDuoInput(data.part, draft)}
                      onClick={() =>
                        void action({
                          action: "submit",
                          day: data.day,
                          round: data.round,
                          input: draft,
                        })
                      }
                    >
                      <Check size={18} />
                      {busy ? "Sealing…" : "Seal my half"}
                    </button>
                    <p className="text-xs text-center">
                      Your picks are private until both halves are sealed.
                    </p>
                  </>
                )}
              </section>
              {data.result && data.rematch && (
                <section className={sheet + " space-y-3"}>
                  <h3 className="font-display font-extrabold text-xl">One more round?</h3>
                  <p>
                    Agree to a fresh version of this puzzle together. Rematches do not award daily
                    stamps.
                  </p>
                  {data.rematch.ready ? (
                    <Link href={href(data.day, 1)} className={deskAction + " !bg-mint"}>
                      Open private rematch <ArrowRight size={16} />
                    </Link>
                  ) : data.rematch.available ? (
                    <div className="space-y-2">
                      <button
                        className={deskAction + " !bg-lavender"}
                        disabled={busy}
                        onClick={() =>
                          void action({
                            action: "rematch",
                            day: data.day,
                            enabled: !data.rematch!.mine,
                          })
                        }
                      >
                        {data.rematch.mine
                          ? "Cancel rematch request"
                          : data.rematch.theirs
                            ? "Accept rematch"
                            : "Invite Twin to rematch"}
                      </button>
                      <p className="text-sm">
                        {data.rematch.mine
                          ? "Waiting for your Twin."
                          : data.rematch.theirs
                            ? "Your Twin invited you."
                            : "Invitation available for 48 hours after completing the challenge."}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm">The rematch window is closed.</p>
                  )}
                </section>
              )}
              <section className={sheet + " space-y-3"}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-extrabold">Shared challenge journal</h3>
                  {data.day !== data.today || data.round !== 0 ? (
                    <Link href={href(data.today)} className={deskAction}>
                      Today <ArrowRight size={16} />
                    </Link>
                  ) : null}
                </div>
                <p className="text-sm">
                  Daily stamps count when both finish in the same Drop cycle. Past challenges can
                  still be played as memories.
                </p>
                {data.history
                  .filter((h) => h.mineReady || h.partnerReady)
                  .slice(0, 14)
                  .map((h) => (
                    <Link
                      href={href(h.day, h.round)}
                      key={`${h.day}:${h.round}`}
                      className="flex flex-wrap items-center gap-2 justify-between min-h-11 border-b-2 border-dashed border-ink py-2"
                    >
                      <span>
                        <strong>{DUO_LABELS[h.kind]}</strong>
                        <span className="block text-xs">
                          {dateLabel(h.day)} {h.round ? "· Rematch" : ""}
                        </span>
                      </span>
                      <span className="font-bold text-sm">
                        {h.score !== null
                          ? `${h.score}% ${h.on_time ? "· Stamp" : ""}`
                          : h.mineReady
                            ? "Waiting for Twin"
                            : "Twin sealed"}
                        <ArrowRight className="inline ml-1" size={16} />
                      </span>
                    </Link>
                  ))}
                <button
                  className={deskAction}
                  aria-expanded={archive}
                  onClick={() => setArchive(!archive)}
                >
                  <Clock size={16} /> {archive ? "Close archive" : "Play a previous challenge"}
                </button>
                {archive && (
                  <div className="space-y-2">
                    <label className="block text-sm font-bold">
                      Pick a past date
                      <input
                        type="date"
                        min={isoDay(data.earliest)}
                        max={isoDay(data.today)}
                        value={isoDay(data.day)}
                        className="block mt-1 min-h-11 w-full border-2 border-ink rounded-m bg-cream p-2"
                        onChange={(e) => {
                          const selected = Date.parse(e.target.value);
                          if (Number.isFinite(selected)) {
                            const date = Math.floor(selected / 86400000);
                            if (date >= data.earliest && date <= data.today)
                              router.push(href(date));
                          }
                        }}
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {Array.from(
                        { length: Math.min(7, data.today - data.earliest) },
                        (_, i) => data.today - i - 1
                      ).map((d) => (
                        <Link key={d} className={deskAction + " text-xs flex-wrap"} href={href(d)}>
                          {dateLabel(d)} · {DUO_LABELS[duoKind(d)]}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}
export default function DuoPage() {
  return (
    <Suspense fallback={<p className="p-4">Opening Duo Challenges…</p>}>
      <DuoInner />
    </Suspense>
  );
}
