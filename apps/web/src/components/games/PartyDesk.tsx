"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown } from "lucide-react";
import {
  PARTY_PHRASES,
  PARTY_STICKERS,
  partyHourGames,
  type PartyGame,
  type PartyMove,
} from "@oddly/shared/party";
import { colors } from "@oddly/ui-tokens";
import { useAuth } from "@/components/providers/AuthProvider";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { api } from "@/lib/api";
import { setAdultConfirmed } from "@/lib/play-state";
import type { EngineProject } from "@oddly/shared/engine";
import { PartyRaceBoard } from "./PartyRaceBoard";

type Kind = "friends" | "twins";
type Phase = "lobby" | "play" | "reveal" | "finished";
type Score = { seat: number; points: number; rounds: number; fastest: number | null };
type Card = { match: number; rounds: number; scores: Score[] };
type Live = {
  role: number;
  x: number;
  y: number;
  gate: number;
  bumps: number;
  ping: PartyMove | null;
  walls: [number, number][];
  gates: [number, number][];
  beats: number[][];
  beatTimes: number[];
};
type Round = {
  game: PartyGame;
  match: number;
  round: number;
  opens: number;
  closes: number;
  status: "open" | "sealed" | "skipped";
  eligible: boolean;
  submitted: boolean;
  sealed: number;
  players: number;
  name: string;
  prompt: string | null;
  options: string[];
  flash: string | null;
  predicts: string | null;
  live: Live | null;
  finishers?: { seat: number; ms: number; place: number }[];
  result: null | {
    shared: number | null;
    played: number;
    scores: { seat: number; points: number | null; ms: number | null; place?: number }[];
    unfinished?: number[];
    counts?: number[];
    solution?: string;
  };
};
type Room = {
  id: string;
  kind: Kind;
  capacity: number;
  expires: number;
  now: number;
  host: boolean;
  phase: Phase;
  seat: number;
  match: number;
  next: number;
  edition: number | null;
  sharing: boolean;
  rematch: boolean;
  shareReady: boolean;
  members: { seat: number; name: string; host: boolean; ready: boolean; online: boolean }[];
  waitingSeats: number[];
  current: Round | null;
  marks: { seat: number; mark: string; id: string }[];
  scorecard: Card | null;
  archives: Card[];
};
type Pending = { id: string; waiting: true; expires: number };
type Lobby = {
  rooms: { id: string; kind: Kind; phase: Phase; expires: string; status: string }[];
  capacity: number;
  hour: number;
  reminder: boolean;
};
const names = { friends: "Friends Room", twins: "Twin Party" };
const games: Record<PartyGame, { name: string; tip: string }> = {
  cohesion: { name: "Same Page", tip: "See how closely your table answers a quick question." },
  crowd: { name: "Crowd Guess", tip: "Predict how the others will split their votes." },
  odd: { name: "Odd Pick", tip: "Guess which option the others will choose least." },
  prediction: { name: "Mind Reader", tip: "Guess the next seat’s answer." },
  visual: { name: "Visual Sprint", tip: "Find the answer and see the quickest correct time." },
  memory: { name: "Flash Memory", tip: "Remember what appears before making your pick." },
  axis: { name: "Crossed Pencils", tip: "Two players move one pencil, one axis each." },
  navigator: { name: "Paper Navigator", tip: "One player reads the map. The other moves." },
  echo: { name: "Echo Beat", tip: "Two players catch alternating visual beats." },
  race: { name: "Workshop Race", tip: "Everyone gets the same board. The first verified finish wins." },
};
const sheet = "rounded-l border-[2.5px] border-ink bg-paper p-4 shadow-sticker sm:p-6";
const field = "min-h-11 min-w-0 rounded-m border-2 border-ink bg-paper px-3 py-2 text-ink";
const seat = (number: number) => `Seat ${number}`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const raceTime = (ms: number) => `${(ms / 1000).toFixed(3)} s`;
const directions = { left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown };
const presets: Record<string, string> = { ...PARTY_STICKERS, ...PARTY_PHRASES };

async function request<T>(path = "", payload?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/v1/parties${path}`, {
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(9000)])
      : AbortSignal.timeout(9000),
    ...(payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(Error(body.message ?? "The party table is unavailable."), {
      status: response.status,
    });
  return body;
}
function nextHour(hour: number, now: number) {
  const ist = new Date(now + 19_800_000);
  ist.setUTCHours(hour, 0, 0, 0);
  const start = ist.getTime() - 19_800_000;
  return {
    open: now >= start && now < start + 1_200_000,
    due: now < start ? start : start + 86_400_000,
  };
}
function timeLeft(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 60000));
  return total >= 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${total}m`;
}
function saveCard(card: Card) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 360 + card.scores.length * 52;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = colors.cream;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = colors.ink;
  ctx.fillRect(46, 46, 820, canvas.height - 82);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(36, 36, 820, canvas.height - 82);
  ctx.fillStyle = colors.sun;
  ctx.fillRect(40, 40, 812, 122);
  ctx.fillStyle = colors.ink;
  ctx.textAlign = "center";
  ctx.font = "bold 32px system-ui";
  ctx.fillText("OMETWIN · PRIVATE PARTY", 450, 111);
  ctx.font = "bold 38px system-ui";
  ctx.fillText(`${card.rounds} completed rounds`, 450, 225);
  ctx.font = "26px system-ui";
  card.scores.forEach(({ seat: number, points }, i) =>
    ctx.fillText(`${seat(number)} · ${points} points`, 450, 290 + i * 52)
  );
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = "ometwin-party.png";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}
function Results({ card }: { card: Card }) {
  return (
    <div className="space-y-2">
      <p>
        {card.rounds} scored {card.rounds === 1 ? "round" : "rounds"}
      </p>
      {!card.scores.length ? (
        <p>No scores yet.</p>
      ) : (
        <ol className="space-y-2">
          {card.scores.map((score) => (
            <li
              key={score.seat}
              className="flex flex-wrap justify-between gap-2 rounded-m border-2 border-ink bg-lavender p-3"
            >
              <strong>{seat(score.seat)}</strong>
              <span>
                {score.points} points
                {score.fastest !== null ? ` · ${seconds(score.fastest)} best sprint` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Cooperative({
  round,
  clockOffset,
  busy,
  move,
}: {
  round: Round;
  clockOffset: number;
  busy: boolean;
  move: (command: PartyMove) => void;
}) {
  const live = round.live!;
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    if (round.game !== "echo") return;
    const timer = window.setInterval(() => setClock(Date.now()), 60);
    return () => window.clearInterval(timer);
  }, [round.game]);
  if (live.role < 0)
    return <p role="status">Two seats are playing. Your table can watch their progress.</p>;
  if (round.game === "echo") {
    const elapsed = clock + clockOffset - round.opens;
    const cue = live.beatTimes.findIndex((time) => Math.abs(elapsed - time) <= 240);
    const beat = live.beats[live.role]?.length ?? 0;
    return (
      <div className="space-y-3">
        <p role="status">
          {cue >= 0 ? "Tap now" : "Watch for your cue"} · {beat}/4 hits
        </p>
        <div aria-hidden="true" className="flex gap-3">
          {live.beatTimes.map((_, i) => (
            <span
              key={i}
              className={`size-8 rounded-full border-2 border-ink ${cue === i ? "bg-sun" : live.beats[live.role]?.includes(i) ? "bg-mint" : "bg-lavender"}`}
            />
          ))}
        </div>
        <button className={deskAction + " w-full !bg-mint"} onClick={() => move("beat")}>
          Tap the beat
        </button>
      </div>
    );
  }
  const allowed =
    round.game === "axis"
      ? live.role === 0
        ? ["left", "right"]
        : ["up", "down"]
      : ["up", "left", "down", "right"];
  return (
    <div
      className="space-y-3"
      tabIndex={0}
      aria-label="Cooperative board and arrow key controls"
      onKeyDown={(event) => {
        const input = event.key.replace(/^Arrow/, "").toLowerCase();
        if (event.key.startsWith("Arrow") && !event.repeat && !busy && allowed.includes(input)) {
          event.preventDefault();
          move(input as PartyMove);
        }
      }}
    >
      <p>
        {round.game === "axis"
          ? live.role === 0
            ? "You move left and right."
            : "You move up and down."
          : live.role === 0
            ? "Navigator · use the arrows to send a direction."
            : "Pilot · move the pencil using the arrows."}
      </p>
      <div
        className="grid max-w-64 grid-cols-5 gap-1"
        role="img"
        aria-label={`Pencil at column ${live.x + 1}, row ${live.y + 1}. ${live.gate} stamps collected.`}
      >
        {Array.from({ length: 25 }, (_, i) => {
          const x = i % 5,
            y = Math.floor(i / 5),
            here = x === live.x && y === live.y;
          const wall = live.walls.some((p) => p[0] === x && p[1] === y);
          const mark = live.gates.findIndex((p) => p[0] === x && p[1] === y);
          return (
            <span
              key={i}
              className={`grid aspect-square place-items-center rounded-m border-2 border-ink ${wall ? "bg-coral/30" : mark >= 0 ? "bg-sun/40" : "bg-lavender"}`}
              aria-hidden="true"
            >
              {here ? "✎" : wall ? "×" : mark >= 0 ? (mark < live.gate ? "✓" : "✧") : ""}
            </span>
          );
        })}
      </div>
      {live.ping && <p role="status">Navigator points {live.ping}.</p>}
      <div className="flex flex-wrap gap-2">
        {allowed.map((name) => {
          const Icon = directions[name as keyof typeof directions];
          return (
            <button
              key={name}
              disabled={busy}
              className={deskAction}
              onClick={() => move(name as PartyMove)}
              aria-label={name}
            >
              <Icon size={18} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
function PickControls({
  round,
  busy,
  submit,
}: {
  round: Round;
  busy: boolean;
  submit: (data: object) => void;
}) {
  const [choice, setChoice] = useState<number>();
  const [guess, setGuess] = useState<number>();
  const [distribution, setDistribution] = useState<number[]>(() => round.options.map(() => 0));
  const second = round.game === "odd" || round.game === "prediction";
  const crowd = round.game === "crowd";
  const total = distribution.reduce((n, i) => n + i, 0);
  const valid =
    choice !== undefined && (!second || guess !== undefined) && (!crowd || total === 100);
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {round.options.map((option, i) => (
          <button
            key={i}
            className={deskAction + (choice === i ? " !bg-sun" : "")}
            aria-pressed={choice === i}
            onClick={() => setChoice(i)}
          >
            {option}
          </button>
        ))}
      </div>
      {second && (
        <label className="grid gap-2">
          {round.game === "odd"
            ? "Your guess for least chosen"
            : `Your guess for ${round.predicts ?? "the next seat"}`}
          <select
            className={field}
            value={guess ?? ""}
            onChange={(e) => setGuess(Number(e.target.value))}
          >
            <option disabled value="">
              Choose a prediction
            </option>
            {round.options.map((o, i) => (
              <option key={i} value={i}>
                {o}
              </option>
            ))}
          </select>
        </label>
      )}
      {crowd && (
        <fieldset className="space-y-2">
          <legend>Split 100% across the other players&apos; answers</legend>
          {round.options.map((o, i) => (
            <label key={i} className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2">
              {o}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                className={field}
                value={distribution[i] ?? 0}
                onChange={(e) =>
                  setDistribution((d) =>
                    d.map((n, j) =>
                      i === j
                        ? Math.trunc(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                        : n
                    )
                  )
                }
              />
            </label>
          ))}
          <p role="status">{total}% assigned</p>
        </fieldset>
      )}
      <button
        className={deskAction + " !bg-mint"}
        disabled={busy || !valid}
        onClick={() =>
          submit({ choice, ...(second ? { guess } : {}), ...(crowd ? { distribution } : {}) })
        }
      >
        Seal my pick
      </button>
    </div>
  );
}

export function PartyDesk() {
  const auth = useAuth(),
    router = useRouter(),
    search = useSearchParams(),
    roomId = search.get("room");
  const [lobby, setLobby] = useState<Lobby>(),
    [state, setState] = useState<Room | Pending>();
  const [authNeeded, setAuthNeeded] = useState(false),
    [age, setAge] = useState(false);
  const [join, setJoin] = useState(""),
    [invite, setInvite] = useState("");
  const [game, setGame] = useState<PartyGame>("cohesion"),
    [partial, setPartial] = useState(false);
  const [raceOptions, setRaceOptions] = useState<{ id: string; name: string }[]>([]);
  const [raceProject, setRaceProject] = useState("");
  const [raceBoard, setRaceBoard] = useState<{ document: EngineProject; key: string }>();
  const [raceError, setRaceError] = useState("");
  const [raceRetry, setRaceRetry] = useState(0);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [clock, setClock] = useState(Date.now()),
    [offset, setOffset] = useState(0);
  const working = useRef(false),
    serial = useRef(0);
  const room = state && !("waiting" in state) ? state : undefined;
  const round = room?.current;
  const live = Boolean(round?.live);
  const schedule = room?.edition != null ? partyHourGames(room.edition) : null;
  const scheduledGame = schedule?.[(room?.next ?? 1) - 1];
  const raceKey = room?.phase === "play" && round?.game === "race" ? `${roomId}:${room.seat}:${round.match}:${round.round}` : "";
  const canLoadRace = !!raceKey && !!round?.eligible && !round.submitted && clock + offset >= round.opens && clock + offset < round.closes;
  const chooseRace = !!room?.host && room.phase === "lobby" && game === "race" && !scheduledGame;
  useEffect(() => {
    if (!chooseRace) return;
    const controller = new AbortController();
    void request<{ games: { id: string; name: string }[] }>("/races", undefined, controller.signal).then(({ games }) => {
      if (controller.signal.aborted) return;
      setRaceOptions(games);
      setRaceProject((old) => games.some((item) => item.id === old) ? old : games[0]?.id ?? "");
    }).catch(() => { if (!controller.signal.aborted) setRaceOptions([]); });
    return () => controller.abort();
  }, [chooseRace]);
  useEffect(() => {
    if (!canLoadRace || !roomId) return;
    const controller = new AbortController();
    setRaceError("");
    let timer: number | undefined;
    const load = (retry: boolean) => {
      void request<{ document: EngineProject; match: number; round: number }>(`/${roomId}/race`, undefined, controller.signal).then(({ document, match, round }) => {
        if (!controller.signal.aborted && raceKey.endsWith(`:${match}:${round}`)) setRaceBoard({ document, key: raceKey });
      }).catch((error) => {
        if (controller.signal.aborted) return;
        if (retry && error.status === 409) timer = window.setTimeout(() => load(false), 300);
        else setRaceError(error.message);
      });
    };
    load(true);
    return () => { controller.abort(); if (timer !== undefined) window.clearTimeout(timer); };
  }, [canLoadRace, raceKey, roomId, raceRetry]);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const marker = ++serial.current;
      if (roomId) {
        const before = Date.now(),
          result = await request<Room | Pending>(`/${roomId}`, undefined, signal);
        if (serial.current !== marker || signal?.aborted) return;
        const after = Date.now();
        if ("now" in result) {
          setOffset(result.now - (before + after) / 2);
          setClock(after);
        }
        setState(result);
      } else {
        const result = await request<Lobby>("", undefined, signal);
        if (serial.current !== marker || signal?.aborted) return;
        setLobby(result);
      }
      setAuthNeeded(false);
    },
    [roomId]
  );
  useEffect(() => {
    if (!roomId) {
      const readInvite = () => {
        const link = new URLSearchParams(location.hash.slice(1)).get("invite");
        if (link && /^[\w-]{32}$/.test(link)) setJoin(link);
      };
      readInvite();
      window.addEventListener("hashchange", readInvite);
      return () => window.removeEventListener("hashchange", readInvite);
    }
  }, [roomId]);
  useEffect(() => {
    try {
      setInvite(roomId ? (sessionStorage.getItem(`party-invite:${roomId}`) ?? "") : "");
    } catch {}
    const controller = new AbortController();
    setState(undefined);
    setError("");
    setNotice("");
    void refresh(controller.signal).catch((e) => {
      if (controller.signal.aborted) return;
      if (e.status === 401) setAuthNeeded(true);
      else setError(e.message);
    });
    return () => controller.abort();
  }, [auth.isAuthenticated, refresh, roomId]);
  const inPlay = room?.phase === "play",
    alive = !!state;
  useEffect(() => {
    if (!roomId || !alive) return;
    const controller = new AbortController();
    let pending = false;
    const sync = async () => {
      if (document.hidden || working.current || pending) return;
      pending = true;
      try {
        await refresh(controller.signal);
      } catch (e) {
        if (!controller.signal.aborted && e instanceof Error) {
          setError(e.message);
          if ((e as Error & { status?: number }).status === 404) setState(undefined);
        }
      } finally {
        pending = false;
      }
    };
    // Waiting and idle rooms need fewer requests. One in-flight read per tab.
    const timer = window.setInterval(() => void sync(), live ? 700 : raceKey ? 1750 : inPlay ? 1250 : 4000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [alive, roomId, inPlay, live, raceKey, refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), inPlay ? 250 : 2500);
    return () => window.clearInterval(timer);
  }, [inPlay]);
  async function run(fn: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    serial.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  function remember(id: string, value: string) {
    try {
      sessionStorage.setItem(`party-invite:${id}`, value);
    } catch {}
    setInvite(value);
  }
  function action(payload: object) {
    if (!roomId) return;
    void run(async () => {
      const before = Date.now();
      const result = await request<Room | { token: string } | { left: true }>(
        `/${roomId}`,
        payload
      );
      if ("left" in result) {
        router.replace("/games/party");
        return;
      }
      if ("token" in result) {
        remember(roomId, result.token);
        setNotice("Invitation replaced.");
        await refresh();
        return;
      }
      setState(result);
      setOffset(result.now - (before + Date.now()) / 2);
      setClock(Date.now());
    });
  }
  function begin(payload: object) {
    void run(async () => {
      const result = await request<{ id: string; token?: string }>("", payload);
      if (result.token) remember(result.id, result.token);
      router.replace(`/games/party?room=${result.id}`);
    });
  }
  const inviteLink =
    invite && typeof location !== "undefined"
      ? `${location.origin}/games/party#invite=${invite}`
      : "";
  const hour = lobby ? nextHour(lobby.hour, clock) : null;
  const now = clock + offset;
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-4 pb-28 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Link href={roomId ? "/games/party" : "/games"} className={deskAction} aria-label="Back">
          <ArrowLeft size={18} />
        </Link>
        <DeskSketch kind="orbit" className="size-12 -rotate-6" />
        <div>
          <h1 className="font-display text-3xl font-extrabold">
            {room ? names[room.kind] : "Private parties"}
          </h1>
          <p>
            {room
              ? `You’re ${seat(room.seat)} · Game ${room.match}`
              : "Set a table for people you invite."}
          </p>
        </div>
      </header>
      {error && (
        <p role="alert" className={sheet + " bg-coral/20"}>
          {error}{" "}
          <button className={deskAction} onClick={() => void run(refresh)}>
            Retry
          </button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {authNeeded && (
        <section className={sheet + " space-y-3"}>
          <h2 className="font-display text-xl font-extrabold">
            {auth.isAuthenticated ? "Confirm your age to play" : "Sign in to play"}
          </h2>
          <button
            className={deskAction}
            onClick={() => (auth.isAuthenticated ? setAge(true) : auth.openLoginModal())}
          >
            {auth.isAuthenticated ? "Confirm age" : "Sign in"}
          </button>
        </section>
      )}
      {!roomId && lobby && !authNeeded && (
        <>
          <section className={sheet + " bg-lavender space-y-3"}>
            <h2 className="font-display text-xl font-extrabold">Open a private table</h2>
            <p>
              Twin Parties seat up to four from your Orbit circle. Friends Rooms seat up to{" "}
              {lobby.capacity} with an invitation and host approval.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                className={deskAction + " !bg-sun"}
                disabled={busy}
                onClick={() => begin({ action: "create", kind: "friends" })}
              >
                Create Friends Room
              </button>
              <button
                className={deskAction}
                disabled={busy}
                onClick={() => begin({ action: "create", kind: "twins" })}
              >
                Create Twin Party
              </button>
            </div>
            <label className="grid gap-1 font-bold">
              Invitation code or link
              <input
                className={field + " w-full"}
                value={join}
                onChange={(e) => setJoin(e.target.value)}
                maxLength={200}
                autoComplete="off"
              />
            </label>
            <button
              className={deskAction}
              disabled={busy || !join.trim()}
              onClick={() => {
                const code = join.trim().match(/(?:^|#invite=)([\w-]{32})$/)?.[1];
                if (!code) {
                  setError("Enter a valid party code or invitation link.");
                  return;
                }
                begin({ action: "join", token: code });
              }}
            >
              Request a seat
            </button>
          </section>
          {lobby.rooms.length > 0 && (
            <section className={sheet + " space-y-3"}>
              <h2 className="font-display text-xl font-extrabold">Your tables</h2>
              <div className="flex flex-wrap gap-2">
                {lobby.rooms.map((r) => (
                  <Link className={deskAction} key={r.id} href={`/games/party?room=${r.id}`}>
                    {names[r.kind]} · {r.status === "waiting" ? "requested" : r.phase}
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section className={sheet + " space-y-3"}>
            <h2 className="font-display text-xl font-extrabold">Party Hour</h2>
            <p>
              {String(lobby.hour).padStart(2, "0")}:00 IST ·{" "}
              {hour?.open ? "Open now" : `Next in ${timeLeft((hour?.due ?? clock) - clock)}`}
            </p>
            {hour?.open && (
              <div className="flex flex-wrap gap-3">
                <button
                  className={deskAction + " !bg-sun"}
                  disabled={busy}
                  onClick={() => begin({ action: "create", kind: "friends", edition: true })}
                >
                  Host the edition with friends
                </button>
                <button
                  className={deskAction}
                  disabled={busy}
                  onClick={() => begin({ action: "create", kind: "twins", edition: true })}
                >
                  Host the edition with Twins
                </button>
              </div>
            )}
            <p>
              Get a reminder in your inbox. Browser delivery uses your existing game alerts
              preference.
            </p>
            <button
              className={deskAction}
              disabled={busy}
              aria-pressed={lobby.reminder}
              onClick={() =>
                void run(async () => {
                  const result = await request<{ reminder: boolean }>("", {
                    action: "reminder",
                    enabled: !lobby.reminder,
                  });
                  setLobby({ ...lobby, reminder: result.reminder });
                })
              }
            >
              {lobby.reminder ? "Turn off Party Hour reminders" : "Remind me about Party Hour"}
            </button>
          </section>
        </>
      )}
      {state && "waiting" in state && (
        <section className={sheet + " space-y-3"}>
          <h2 className="font-display text-xl font-extrabold">Waiting for a seat</h2>
          <p>Your request is with the host.</p>
          <button
            className={deskAction}
            disabled={busy}
            onClick={() => action({ action: "leave" })}
          >
            Withdraw request
          </button>
        </section>
      )}
      {room && (
        <>
          <section className={sheet + " space-y-4"}>
            <div className="flex flex-wrap justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold">Around the table</h2>
              <p>
                {room.members.length}/{room.capacity} seats
              </p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {room.members.map((m) => (
                <li key={m.seat} className="rounded-m border-2 border-ink bg-lavender p-3">
                  <strong>
                    {m.name}
                    {m.seat === room.seat ? " · You" : ""}
                    {m.host ? " · Host" : ""}
                  </strong>
                  <p>{m.online ? (m.ready ? "Ready" : "Here") : "Away"}</p>
                  {m.seat !== room.seat && (
                    <details>
                      <summary className="min-h-11 cursor-pointer pt-2">Seat options</summary>
                      <div className="space-y-2">
                        {room.host && (
                          <button
                            className={deskAction}
                            disabled={busy}
                            onClick={() => action({ action: "transfer", seat: m.seat })}
                          >
                            Transfer host
                          </button>
                        )}
                        <p className="text-sm">
                          Blocking removes this seat and ends eligible links across OmeTwin.
                        </p>
                        <button
                          className={deskAction}
                          disabled={busy}
                          onClick={() => action({ action: "block", seat: m.seat })}
                        >
                          Block {m.name}
                        </button>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {room.host && room.phase !== "finished" && (
              <div className="space-y-2">
                {inviteLink && (
                  <label className="grid gap-1 font-bold">
                    Private invitation link
                    <input
                      className={field + " w-full"}
                      value={inviteLink}
                      readOnly
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  {inviteLink && (
                    <button
                      className={deskAction}
                      onClick={() =>
                        void run(async () => {
                          await navigator.clipboard.writeText(inviteLink);
                          setNotice("Invitation copied.");
                        })
                      }
                    >
                      Copy invite
                    </button>
                  )}
                  <button
                    className={deskAction}
                    disabled={busy}
                    onClick={() => action({ action: "rotate" })}
                  >
                    {inviteLink ? "Replace invite" : "Generate invite"}
                  </button>
                </div>
                {room.waitingSeats.map((number) => (
                  <div key={number} className="flex flex-wrap items-center gap-2">
                    <strong>{seat(number)} requests a seat</strong>
                    <button
                      className={deskAction + " !bg-mint"}
                      disabled={busy || room.phase !== "lobby"}
                      onClick={() => action({ action: "approve", seat: number })}
                      aria-label={`Approve ${seat(number)}`}
                    >
                      Approve
                    </button>
                    <button
                      className={deskAction}
                      disabled={busy}
                      onClick={() => action({ action: "deny", seat: number })}
                      aria-label={`Decline ${seat(number)}`}
                    >
                      Decline
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          {room.phase === "lobby" && (
            <section className={sheet + " bg-lavender space-y-4"}>
              <h2 className="font-display text-xl font-extrabold">Ready for round {room.next}?</h2>
              {room.host && (
                <>
                  {scheduledGame ? (
                    <p>
                      <strong>Party Hour · {games[scheduledGame].name}</strong> ·{" "}
                      {games[scheduledGame].tip}
                    </p>
                  ) : (
                    <>
                      <label className="grid gap-1 font-bold">
                        Game to play
                        <select
                          className={field}
                          value={game}
                          onChange={(e) => setGame(e.target.value as PartyGame)}
                        >
                          {Object.entries(games).map(([id, g]) => (
                            <option key={id} value={id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p>{games[game].tip}</p>
                      {game === "race" && (
                        <label className="grid gap-1 font-bold">Workshop course
                          <select className={field} value={raceProject} onChange={(e) => setRaceProject(e.target.value)}>
                            {!raceOptions.length && <option value="">No published race courses</option>}
                            {raceOptions.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  {(scheduledGame ?? game) === "navigator" && (
                    <label className="flex min-h-11 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={partial}
                        onChange={(e) => setPartial(e.target.checked)}
                      />{" "}
                      Show nearby obstacles to the pilot
                    </label>
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  className={deskAction}
                  disabled={busy}
                  aria-pressed={room.members.find((m) => m.seat === room.seat)?.ready ?? false}
                  onClick={() =>
                    action({
                      action: "ready",
                      enabled: !room.members.find((m) => m.seat === room.seat)?.ready,
                    })
                  }
                >
                  {room.members.find((m) => m.seat === room.seat)?.ready
                    ? "I’m ready ✓"
                    : "Mark ready"}
                </button>
                {room.host && (
                  <button
                    className={deskAction + " !bg-sun"}
                    disabled={
                      busy ||
                      (!scheduledGame && game === "race" && !raceProject) ||
                      room.members.length < 2 ||
                      room.members.some((m) => !m.ready || !m.online)
                    }
                    onClick={() => action({ action: "start", game, partial, ...(!scheduledGame && game === "race" ? { project: raceProject } : {}) })}
                  >
                    Start round
                  </button>
                )}
              </div>
            </section>
          )}
          {room.phase === "play" && round && (
            <section className={sheet + " space-y-4"} aria-labelledby="party-round">
              <div className="flex flex-wrap justify-between gap-2">
                <h2 id="party-round" className="font-display text-2xl font-extrabold">
                  {round.game === "race" ? round.name : games[round.game].name}
                </h2>
                <p>
                  {now < round.opens
                    ? `Starts in ${seconds(Math.max(0, round.opens - now))}`
                    : `${Math.ceil(Math.max(0, round.closes - now) / 1000)} s left`}
                </p>
              </div>
              {round.flash ? (
                <p
                  role="status"
                  className="rounded-m border-2 border-ink bg-sun p-5 text-center text-3xl"
                >
                  {round.flash}
                </p>
              ) : round.prompt ? (
                <p className="whitespace-pre-line font-bold">{round.prompt}</p>
              ) : (
                <p role="status">Get ready…</p>
              )}
              {round.live && (
                <Cooperative
                  round={round}
                  clockOffset={offset}
                  busy={busy}
                  move={(move) =>
                    action({
                      action: "move",
                      match: round.match,
                      round: round.round,
                      id: crypto.randomUUID(),
                      move,
                    })
                  }
                />
              )}
              {round.game === "race" && !!round.finishers?.length && (
                <ol aria-label="Race standings" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
                  {round.finishers.map((finish) => <li key={finish.seat}>#{finish.place} {seat(finish.seat)} · {raceTime(finish.ms)}</li>)}
                </ol>
              )}
              {canLoadRace && (raceBoard?.key === raceKey ? (
                <PartyRaceBoard key={raceKey} document={raceBoard.document} raceKey={raceKey} busy={busy}
                  submit={({ ticks, inputs }) => action({ action: "finish-race", match: round.match, round: round.round, ticks, inputs })} />
              ) : raceError ? (
                <div><p role="status">{raceError}</p><button className={deskAction} onClick={() => setRaceRetry((value) => value + 1)}>Retry course</button></div>
              ) : <p role="status">Opening the course…</p>)}
              {round.submitted ? (
                <p role="status">{round.game === "race" ? "Finish verified. The clock is still running for the other seats." : "Pick sealed. Waiting for your table."}</p>
              ) : (
                !round.live &&
                round.eligible &&
                round.options.length > 0 &&
                now < round.closes && (
                  <PickControls
                    key={`${round.match}:${round.round}`}
                    round={round}
                    busy={busy}
                    submit={(data) =>
                      action({ action: "answer", match: round.match, round: round.round, ...data })
                    }
                  />
                )
              )}
              {room.host && (
                <button
                  className={deskAction}
                  disabled={busy || !!round.finishers?.length}
                  onClick={() => action({ action: "skip" })}
                >
                  Skip without scoring
                </button>
              )}
            </section>
          )}
          {room.phase === "reveal" && round && (
            <section className={sheet + " space-y-3"} aria-live="polite">
              <h2 className="font-display text-xl font-extrabold">
                {round.status === "skipped" ? "Round skipped" : "The reveal"}
              </h2>
              {round.result?.shared !== null && round.result?.shared !== undefined && (
                <p>
                  Table score <strong>{round.result.shared}/100</strong>
                </p>
              )}
              {round.result?.solution && <p>Solution · {round.result.solution}</p>}
              <ul className="space-y-1">
                {round.result?.scores.map((s) => (
                  <li key={s.seat}>
                    {s.place !== undefined ? `#${s.place} ` : ""}{seat(s.seat)} · {s.points === null ? "No comparison" : `${s.points} points`}
                    {s.ms !== null ? ` · ${s.place === undefined ? seconds(s.ms) : raceTime(s.ms)}` : ""}
                  </li>
                ))}
                {round.result?.unfinished?.map((id) => <li key={id}>{seat(id)} · Did not finish</li>)}
              </ul>
              {room.host && room.next <= (schedule?.length ?? 8) && (
                <button
                  className={deskAction + " !bg-mint"}
                  disabled={busy}
                  onClick={() => action({ action: "next" })}
                >
                  Next round
                </button>
              )}
            </section>
          )}
          {room.phase === "finished" && room.scorecard && (
            <section className={sheet + " space-y-3"}>
              <h2 className="font-display text-xl font-extrabold">Party scorecard</h2>
              <Results card={room.scorecard} />
              <div className="flex flex-wrap gap-2">
                <button
                  className={deskAction}
                  disabled={busy}
                  aria-pressed={room.sharing}
                  onClick={() => action({ action: "share", enabled: !room.sharing })}
                >
                  {room.sharing ? "Withdraw card consent" : "Allow anonymous scorecard"}
                </button>
                {room.shareReady && (
                  <button
                    className={deskAction + " !bg-mint"}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const current = await request<Room>(`/${room.id}`);
                        if (current.shareReady && current.scorecard) saveCard(current.scorecard);
                        else setError("The room no longer shares this card.");
                      })
                    }
                  >
                    Download scorecard
                  </button>
                )}
                {room.match < 4 && (
                  <button
                    className={deskAction}
                    disabled={busy}
                    aria-pressed={room.rematch}
                    onClick={() => action({ action: "rematch", enabled: !room.rematch })}
                  >
                    {room.rematch ? "Withdraw rematch vote" : "Vote for a rematch"}
                  </button>
                )}
              </div>
              {room.archives.map((card) => (
                <details key={card.match} className={sheet}>
                  <summary className="min-h-11 cursor-pointer font-bold">
                    Game {card.match} scorecard
                  </summary>
                  <Results card={card} />
                </details>
              ))}
            </section>
          )}
          {room.phase !== "finished" && (
            <section className={sheet + " space-y-3"}>
              <h2 className="font-display text-lg font-extrabold">Table notes</h2>
              <div className="flex flex-wrap gap-2">
                {Object.entries(presets).map(([key, value]) => (
                  <button
                    key={key}
                    disabled={busy}
                    aria-label={
                      Object.hasOwn(PARTY_STICKERS, key)
                        ? `Send ${key.replaceAll("_", " ")} sticker`
                        : value
                    }
                    className={deskAction}
                    onClick={() => action({ action: "mark", mark: key })}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <ul aria-live="polite" className="space-y-1">
                {room.marks.map((mark) => (
                  <li key={mark.id}>
                    {seat(mark.seat)} · {presets[mark.mark]}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            {room.host && room.phase !== "finished" && (
              <button
                className={deskAction}
                disabled={busy || (room.phase === "play" && !!round?.finishers?.length)}
                onClick={() => action({ action: "finish" })}
              >
                Finish game
              </button>
            )}
            <button
              className={deskAction}
              disabled={busy}
              onClick={() => action({ action: "leave" })}
            >
              Leave table
            </button>
          </div>
        </>
      )}
      <AgeGateModal
        open={age}
        onOpenChange={setAge}
        onUnder18={() => setError("OmeTwin is for adults aged 18 or older.")}
        confirmLabel="Confirm and continue"
        onConfirm={async () => {
          await api.identity.createGuest();
          setAdultConfirmed();
          setAge(false);
          await refresh();
        }}
      />
    </main>
  );
}
