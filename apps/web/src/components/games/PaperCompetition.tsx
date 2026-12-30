"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { HEIGHT, WIDTH, newProject, type EditionKind, type PaperItem } from "@oddly/shared/engine";
import { paintEngine } from "@oddly/shared/engine-render";
import { colors } from "@oddly/ui-tokens";
import { useAuth } from "@/components/providers/AuthProvider";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { api } from "@/lib/api";
import { setAdultConfirmed } from "@/lib/play-state";

type Mode = "async" | "live" | "calm" | "predict";
type Sync = { common: number; score: number | null };
type Score = { score: number; elapsed: number | null };
type Run = {
  id: string;
  index?: number;
  count: number;
  complete: boolean;
  room?: string;
  now?: number;
  starts?: number;
  opens?: number;
  deadline?: number;
  expires?: number;
  question?:
    null | (Pick<PaperItem, "name" | "prompt" | "art"> & { options?: string[]; flash?: string });
  score?: number;
  rank?: null | { place: number; settled: boolean };
};
type Room = {
  id: string;
  kind: EditionKind;
  mode: Mode;
  host: boolean;
  joined: boolean;
  ready: boolean;
  peerReady: boolean;
  closed: boolean;
  mine: Run | null;
  prediction?: Omit<PaperItem, "correct">[] | null;
  result: null | { mine: Score; peer: Score; winner: 0 | 1 | null; sync: Sync | null };
  share: boolean;
  shareReady: boolean;
  rematchRequested: boolean;
  rematch: string | null;
  connect: boolean;
  canConnect: boolean;
  friendOrbit: string | null;
};
type Desk = {
  today: string;
  rooms: Pick<Room, "id" | "kind" | "mode">[];
  history: { id: string; day: string; kind: EditionKind; score: number }[];
  editions: { id: string; name: string; kind: EditionKind }[];
};
type Comparison = { mine: boolean; result: null | { yours: number; theirs: number; sync: Sync } };

const names = { sprint: "Mind Sprint", perception: "Twin Perception" };
const modes: Record<Mode, string> = {
  async: "Race on your own time",
  live: "Race live",
  calm: "Accuracy only",
  predict: "Predict your Twin",
};
const panel = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker p-4 sm:p-6";
const formatScore = (kind: EditionKind, score: number) =>
  kind === "sprint" ? `${score}/5 correct` : `${score}% accuracy`;
const seconds = (elapsed: number) => `${(elapsed / 1000).toFixed(1)} s`;
const scoreLine = (kind: EditionKind, score: Score, mode: Mode) =>
  `${mode === "predict" ? `${score.score}/5 predictions` : formatScore(kind, score.score)}${score.elapsed === null ? "" : ` · ${seconds(score.elapsed)}`}`;

async function request<T>(path = "", body?: object): Promise<T> {
  const response = await fetch(`/v1/paper${path}`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.message ?? "The game desk is unavailable. Try again.");
  return data;
}
function Artwork({ art, label }: { art: NonNullable<PaperItem["art"]>; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const p = newProject();
    p.scenes[0]!.background = art.background;
    p.assets = art.assets;
    const draw = () => {
      if (alive && canvas.current)
        paintEngine(canvas.current, p, { scene: p.entry, objects: art.objects }, { onImage: draw });
    };
    draw();
    return () => {
      alive = false;
    };
  }, [art]);
  return (
    <canvas
      ref={canvas}
      width={WIDTH}
      height={HEIGHT}
      role="img"
      aria-label={label}
      className="h-auto w-full rounded-m border-2 border-ink"
    />
  );
}

function resultTitle(room: Room) {
  if (room.kind === "perception") return "Two ways to see it";
  return room.result?.winner === null
    ? "A tie!"
    : room.result?.winner === 0
      ? "You won!"
      : "Your opponent won!";
}

function downloadCard(room: Room) {
  if (!room.result || !room.shareReady) return;
  const card = document.createElement("canvas");
  card.width = 900;
  card.height = 520;
  const ctx = card.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = colors.cream;
  ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = colors.ink;
  ctx.fillRect(48, 48, 816, 436);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(36, 36, 816, 436);
  ctx.fillStyle = colors.sun;
  ctx.fillRect(40, 40, 808, 118);
  ctx.fillStyle = colors.ink;
  ctx.textAlign = "center";
  ctx.font = "bold 26px system-ui";
  ctx.fillText("OMETWIN", 450, 84);
  ctx.font = "bold 40px system-ui";
  ctx.fillText(names[room.kind], 450, 134);
  ctx.font = "bold 46px system-ui";
  ctx.fillText(resultTitle(room), 450, 238);
  ctx.font = "bold 25px system-ui";
  ctx.fillText("YOU", 242, 327);
  ctx.fillText("OPPONENT", 660, 327);
  ctx.font = "27px system-ui";
  ctx.fillText(scoreLine(room.kind, room.result.mine, room.mode), 242, 382);
  ctx.fillText(scoreLine(room.kind, room.result.peer, room.mode), 660, 382);
  card.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "OmeTwin-result.png";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

export function PaperCompetition({ kind }: { kind: EditionKind }) {
  const search = useSearchParams(),
    router = useRouter(),
    auth = useAuth();
  const roomId = search.get("room"),
    orbit = search.get("orbit");
  const path = kind === "sprint" ? "/games/mind-sprint" : "/games/perception-daily";
  const roundHeading = useId();
  const [desk, setDesk] = useState<Desk>();
  const [room, setRoom] = useState<Room>();
  const [run, setRun] = useState<Run>();
  const [invite, setInvite] = useState("");
  const [incoming, setIncoming] = useState("");
  const [mode, setMode] = useState<Mode>(kind === "perception" ? "calm" : "async");
  const [edition, setEdition] = useState("");
  const [guesses, setGuesses] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [age, setAge] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ratedRun, setRatedRun] = useState<string>();
  const [comparison, setComparison] = useState<Comparison>();
  const [compareDay, setCompareDay] = useState("");
  const acting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const active = roomId ? (room?.mine ?? undefined) : run;

  const acceptRun = useCallback((data: Run | undefined) => {
    if (data?.now !== undefined) {
      const now = Date.now();
      setOffset(data.now - now);
      setClock(now);
    }
  }, []);
  const load = useCallback(async () => {
    const data = await request<Desk>(`?catalog=${kind}`);
    setDesk(data);
    setAuthRequired(false);
  }, [kind]);
  const readRoom = useCallback(
    async (id: string, signal?: AbortSignal) => {
      const r = await request<Room>(`/rooms/${id}`);
      if (signal?.aborted) return;
      setRoom(r);
      acceptRun(r.mine ?? undefined);
    },
    [acceptRun]
  );

  useEffect(() => {
    let incoming = new URLSearchParams(window.location.hash.slice(1)).get("invite");
    try {
      if (incoming) sessionStorage.setItem(`paper-invite:${kind}`, incoming);
      else if (!roomId) incoming = sessionStorage.getItem(`paper-invite:${kind}`);
    } catch {}
    if (incoming && !roomId) setIncoming(incoming);
  }, [kind, roomId]);
  useEffect(() => {
    const cancel = new AbortController();
    setRoom(undefined);
    setRun(undefined);
    setGuesses({});
    setError("");
    load()
      .then(() => {
        if (roomId && !cancel.signal.aborted) return readRoom(roomId, cancel.signal);
      })
      .catch((e: Error) => {
        if (cancel.signal.aborted) return;
        if (e.message.includes("confirm your age")) setAuthRequired(true);
        else setError(e.message);
      });
    return () => cancel.abort();
  }, [auth.isAuthenticated, load, readRoom, roomId]);

  const waiting = !!room && (
    room.rematchRequested ||
    (!room.closed && (
      !room.joined ||
      (room.mode === "live" && room.ready && !room.mine) ||
      (room.mine?.complete && !room.result && !room.prediction) ||
      (room.share && !room.shareReady) ||
      (room.connect && !room.friendOrbit)
    ))
  );
  const resultReady = !!room?.result;
  useEffect(() => {
    if (!roomId || !waiting || room?.rematch) return;
    const cancel = new AbortController();
    const timer = window.setInterval(
      () => {
        if (!document.hidden && !acting.current)
          void readRoom(roomId, cancel.signal).catch(() => {});
      },
      room?.mode === "live" || resultReady ? 2500 : 6000
    );
    return () => {
      cancel.abort();
      window.clearInterval(timer);
    };
  }, [readRoom, roomId, room?.mode, room?.rematch, resultReady, waiting]);
  const activeId = active?.id;
  const activeComplete = active?.complete;
  const activeIndex = active?.index;
  const hasOptions = !!active?.question?.options;
  useEffect(() => {
    if (!activeId || activeComplete) return;
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [activeId, activeComplete]);

  const showAt = !active?.question
    ? active?.starts
    : active.question.flash
      ? active.opens
      : undefined;
  useEffect(() => {
    if (!activeId || !showAt || activeComplete) return;
    const timer = window.setTimeout(
      () => {
        if (roomId) void readRoom(roomId).catch((e: Error) => setError(e.message));
        else
          void request<Run>(`/runs/${activeId}`)
            .then((data) => {
              acceptRun(data);
              setRun(data);
            })
            .catch((e: Error) => setError(e.message));
      },
      Math.max(50, showAt - (Date.now() + offset) + 120)
    );
    return () => window.clearTimeout(timer);
  }, [activeId, activeComplete, activeIndex, showAt, offset, roomId, readRoom, acceptRun]);
  useEffect(() => {
    if (hasOptions) heading.current?.focus();
  }, [activeId, activeIndex, hasOptions]);

  async function act(work: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }

  function openRoom(id: string) {
    const query = new URLSearchParams({ room: id });
    if (orbit) query.set("orbit", orbit);
    router.replace(`${path}?${query}`);
  }

  const now = clock + offset;
  const expired = !!active?.expires && now >= active.expires;
  const timedOut = !!active?.deadline && now >= active.deadline;
  const flashing = !!active?.question?.flash && now < (active.opens ?? 0);
  const compareDate = compareDay || desk?.today;
  const refresh = () =>
    act(async () => {
      if (roomId) await readRoom(roomId);
      else if (active) {
        const data = await request<Run>(`/runs/${active.id}`);
        acceptRun(data);
        setRun(data);
      } else await load();
    });

  function submit(option: number | null) {
    if (!active || active.index === undefined) return;
    void act(async () => {
      const data = await request<Run>(`/runs/${active.id}`, { index: active.index, option });
      if (roomId) {
        if (data.complete) await readRoom(roomId);
        else {
          acceptRun(data);
          setRoom((r) => (r ? { ...r, mine: data } : r));
        }
      } else {
        acceptRun(data);
        setRun(data);
      }
    });
  }

  function roomAction(action: string, enabled = true) {
    if (!roomId) return;
    void act(async () => {
      const data = await request<Room & { revoked?: boolean }>(`/rooms/${roomId}`, {
        action,
        enabled,
      });
      if (data.revoked) {
        setInvite("");
        router.replace(path);
      } else {
        setRoom(data);
        acceptRun(data.mine ?? undefined);
      }
    });
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 pb-28 pt-5 sm:px-6">
      <header className="flex flex-wrap items-center gap-3">
        <Link
          href={orbit ? `/orbit/${encodeURIComponent(orbit)}` : "/games"}
          className={deskAction}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </Link>
        <DeskSketch
          kind={kind === "sprint" ? "ticketHunt" : "passport"}
          className="size-12 -rotate-6"
        />
        <h1 className="font-display text-3xl font-extrabold">{names[kind]}</h1>
      </header>
      {error && (
        <p role="alert" className={panel + " !bg-coral/20"}>
          {error}{" "}
          <button className={deskAction} onClick={() => void refresh()} disabled={busy}>
            Retry
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="break-all">
          {notice}
        </p>
      )}
      {authRequired && (
        <section className={panel + " space-y-3"}>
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
      {!authRequired && incoming && !roomId && (
        <section className={panel + " space-y-3"}>
          <h2 className="font-display text-xl font-extrabold">You have a private challenge</h2>
          <button
            disabled={busy}
            className={deskAction + " !bg-mint"}
            onClick={() =>
              void act(async () => {
                const data = await request<{ id: string }>("/join", { token: incoming });
                try {
                  sessionStorage.removeItem(`paper-invite:${kind}`);
                } catch {}
                setIncoming("");
                openRoom(data.id);
              })
            }
          >
            Accept challenge
          </button>
        </section>
      )}
      {!roomId && !active && desk && !incoming && !authRequired && (
        <>
          <section className={panel + " space-y-4"}>
            <h2 className="font-display text-2xl font-extrabold">Today&apos;s five</h2>
            <p>
              {kind === "sprint"
                ? "Spot patterns, remember clues and take a shot at a logic puzzle."
                : "See how you read patterns, space and quick changes."}{" "}
              Everyone gets the same daily set. Practice has its own puzzles.
            </p>
            <div className="flex flex-wrap gap-3">
              {(["daily", "practice"] as const).map((choice) => (
                <button
                  disabled={busy}
                  key={choice}
                  className={deskAction + (choice === "daily" ? " !bg-sun" : "")}
                  onClick={() =>
                    void act(async () => {
                      const data = await request<Run>("/start", { kind, mode: choice });
                      const result = data.complete ? await request<Run>(`/runs/${data.id}`) : data;
                      acceptRun(result);
                      setRun(result);
                    })
                  }
                >
                  {choice === "daily" ? "Play or resume ranked daily" : "Practice"}
                </button>
              ))}
            </div>
          </section>
          <section className={panel + " space-y-4"}>
            <h2 className="font-display text-2xl font-extrabold">
              {orbit ? "Challenge your Twin" : "Challenge a friend"}
            </h2>
            <p>
              {kind === "sprint"
                ? "Most correct answers wins. Time breaks a tie in timed races."
                : "Compare accuracy and see how often you read a puzzle the same way."}
            </p>
            <label className="grid gap-1 font-bold">
              Play mode
              <select
                className={deskAction + " w-full justify-start"}
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
              >
                {Object.entries(modes)
                  .filter(([id]) => id !== "predict" || (orbit && kind === "sprint"))
                  .map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
            {desk.editions.some((puzzle) => puzzle.kind === kind) && (
              <label className="grid gap-1 font-bold">
                Puzzle set
                <select
                  className={deskAction + " w-full justify-start"}
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                >
                  <option value="">Fresh set</option>
                  {desk.editions
                    .filter((puzzle) => puzzle.kind === kind)
                    .map((puzzle) => (
                      <option key={puzzle.id} value={puzzle.id}>
                        {puzzle.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <button
              disabled={busy}
              className={deskAction + " !bg-mint"}
              onClick={() =>
                void act(async () => {
                  const data = await request<{ id: string; token: string | null }>("/rooms", {
                    kind,
                    mode,
                    ...(orbit ? { orbit } : {}),
                    ...(edition ? { edition } : {}),
                  });
                  if (data.token) setInvite(`${location.origin}${path}#invite=${data.token}`);
                  openRoom(data.id);
                })
              }
            >
              {orbit ? "Send private challenge" : "Create invite link"}
            </button>
          </section>
          {kind === "perception" && orbit && compareDate && (
            <section className={panel + " space-y-3"}>
              <h2 className="font-display text-xl font-extrabold">Compare a daily edition</h2>
              <p>Both Twins must finish the same edition and agree to compare.</p>
              <label className="grid gap-1 font-bold">
                Edition date
                <select
                  className={deskAction + " w-full justify-start"}
                  value={compareDate}
                  onChange={(e) => {
                    setCompareDay(e.target.value);
                    setComparison(undefined);
                  }}
                >
                  {[
                    ...new Set([
                      desk.today,
                      ...desk.history.filter((r) => r.kind === kind).map((r) => r.day),
                    ]),
                  ].map((day) => (
                    <option key={day}>{day}</option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  className={deskAction}
                  disabled={busy}
                  onClick={() =>
                    void act(async () =>
                      setComparison(
                        await request("/compare", {
                          orbit,
                          day: compareDate,
                          enabled: !comparison?.mine,
                        })
                      )
                    )
                  }
                >
                  {comparison?.mine ? "Stop sharing" : "Agree to compare"}
                </button>
                <button
                  className={deskAction}
                  disabled={busy}
                  onClick={() =>
                    void act(async () =>
                      setComparison(await request("/compare", { orbit, day: compareDate }))
                    )
                  }
                >
                  Check comparison
                </button>
              </div>
              {comparison?.result && (
                <p>
                  You {comparison.result.yours}% · Twin {comparison.result.theirs}% ·{" "}
                  {comparison.result.sync.score ?? "—"}% Sync across {comparison.result.sync.common}{" "}
                  shared rounds
                </p>
              )}
              {comparison && !comparison.result && (
                <p role="status">Waiting for two completed runs and mutual consent.</p>
              )}
            </section>
          )}
          {desk.rooms.some((r) => r.kind === kind) && (
            <section className={panel + " space-y-3"}>
              <h2 className="font-display text-xl font-extrabold">Private challenges</h2>
              {desk.rooms
                .filter((r) => r.kind === kind)
                .map((r) => (
                  <Link className={deskAction + " mr-2"} key={r.id} href={`${path}?room=${r.id}`}>
                    {modes[r.mode]}
                  </Link>
                ))}
            </section>
          )}
          {desk.history.some((r) => r.kind === kind) && (
            <section className={panel + " space-y-3"}>
              <h2 className="font-display text-xl font-extrabold">Your daily results</h2>
              <ul className="space-y-2">
                {desk.history
                  .filter((r) => r.kind === kind)
                  .map((r) => (
                    <li key={r.day} className="flex flex-wrap justify-between gap-2">
                      <time dateTime={r.day}>{r.day}</time>
                      <button
                        className={deskAction}
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            setRun(await request<Run>(`/runs/${r.id}`));
                          })
                        }
                      >
                        {formatScore(kind, r.score)}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}

      {room && (
        <section className={panel + " space-y-3"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-extrabold">Private challenge</h2>
            <button className={deskAction} disabled={busy} onClick={() => void refresh()}>
              Refresh
            </button>
          </div>
          <p>
            {modes[room.mode]} ·{" "}
            {room.joined ? "Both invited players joined" : "Waiting for your friend"}
          </p>
          {invite && (
            <div className="flex flex-wrap gap-3">
              <input
                aria-label="Private invitation link"
                readOnly
                value={invite}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 min-h-11 rounded-m border-2 border-ink px-3"
              />
              <button
                className={deskAction}
                onClick={() =>
                  void act(async () => {
                    await navigator.clipboard.writeText(invite);
                    setNotice("Invitation copied.");
                  })
                }
              >
                Copy invite
              </button>
            </div>
          )}
          {!active && !room.closed && (
            <button
              className={deskAction + " !bg-sun"}
              disabled={busy || (room.mode === "live" && (!room.joined || room.ready))}
              onClick={() => roomAction("start")}
            >
              {room.mode !== "live"
                ? "Start my run"
                : room.ready
                  ? "Waiting for your opponent"
                  : "I'm ready"}
            </button>
          )}
          {room.closed && (
            <p role="status">
              The race window ended before both players finished. No result was declared.
            </p>
          )}
          {room.host && !room.result && (
            <button className={deskAction} disabled={busy} onClick={() => roomAction("revoke")}>
              Cancel challenge
            </button>
          )}
        </section>
      )}

      {active && !active.complete && !room?.closed && (
        <section className={panel + " space-y-4"} aria-labelledby={roundHeading}>
          <div className="flex flex-wrap justify-between gap-2 text-sm font-bold">
            <p>
              Round {(active.index ?? 0) + 1} of {active.count}
            </p>
            {room && ["async", "live"].includes(room.mode) && active.question && (
              <p>{seconds(Math.max(0, (active.deadline ?? now) - now))} left</p>
            )}
          </div>
          {expired ? (
            <p role="status">This attempt expired.</p>
          ) : !active.question ? (
            <h2
              id={roundHeading}
              className="font-display text-xl font-extrabold"
              aria-live="polite"
            >
              Get ready
              {active.starts && active.starts > now
                ? ` · ${Math.ceil((active.starts - now) / 1000)}`
                : ""}
            </h2>
          ) : flashing ? (
            <>
              <h2 id={roundHeading} className="font-display text-xl font-extrabold">
                Remember this
              </h2>
              <p className="whitespace-pre-line text-center text-xl sm:text-3xl" role="status">
                {active.question.flash}
              </p>
            </>
          ) : timedOut && room ? (
            <button className={deskAction} disabled={busy} onClick={() => submit(null)}>
              Time&apos;s up · Next round
            </button>
          ) : (
            <>
              <h2
                id={roundHeading}
                ref={heading}
                tabIndex={-1}
                className="whitespace-pre-line font-display text-xl font-extrabold outline-none"
              >
                {active.question.prompt}
              </h2>
              {active.question.art && (
                <Artwork art={active.question.art} label={active.question.name} />
              )}
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                {active.question.options?.map((option, i) => (
                  <button
                    key={i}
                    disabled={busy}
                    className={deskAction + " min-w-0 break-words !bg-lavender"}
                    onClick={() => submit(i)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {active?.complete && !room && (
        <section className={panel + " space-y-3"} aria-live="polite">
          <h2 className="font-display text-2xl font-extrabold">Your result</h2>
          {active.score !== undefined && <p>{formatScore(kind, active.score)}</p>}
          {active.rank && (
            <p>
              {active.rank.settled ? "Final" : "Current"} private rank · #{active.rank.place}
            </p>
          )}
          {active.rank && !active.rank.settled && ratedRun!==active.id && (
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-2 font-bold">How much did you enjoy it?</legend>
              {[1,2,3,4,5].map((rating)=><button key={rating} disabled={busy} className={deskAction}
                aria-label={`Rate ${rating} out of 5`} onClick={()=>void act(async()=>{
                  const response=await fetch("/v1/content-engagement",{method:"POST",headers:{"Content-Type":"application/json"},
                    body:JSON.stringify({action:"paper-rating",game:kind,rating})});
                  setRatedRun(active.id);
                  setNotice(response.ok ? "Rating saved." : "This rating could not be recorded.");
                })}>{rating}</button>)}
            </fieldset>
          )}
          <button
            className={deskAction}
            onClick={() => {
              setRun(undefined);
              void load().catch(() => {});
            }}
          >
            Back to game desk
          </button>
        </section>
      )}
      {room?.prediction && !room.closed && (
        <section className={panel + " space-y-4"}>
          <h2 className="font-display text-2xl font-extrabold">What did your Twin pick?</h2>
          <p>Pick one answer for each round. Both predictions stay sealed until you finish.</p>
          {room.prediction.map((item, i) => (
            <div key={i} className="grid gap-2">
              {item.art && <Artwork art={item.art} label={item.name} />}
              <label className="grid gap-1 font-bold">
                {i + 1}. {item.prompt}
                {item.flash ? ` · ${item.flash}` : ""}
                <select
                  className={deskAction + " w-full justify-start"}
                  value={guesses[i] ?? ""}
                  onChange={(e) => {
                    if (e.target.value !== "")
                      setGuesses({ ...guesses, [i]: Number(e.target.value) });
                  }}
                >
                  <option disabled value="">
                    Choose a prediction
                  </option>
                  {item.options.map((option, j) => (
                    <option key={j} value={j}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
          <button
            className={deskAction + " !bg-mint"}
            disabled={busy || Object.keys(guesses).length !== room.prediction.length}
            onClick={() =>
              void act(async () => {
                const result = await request<Room>(`/rooms/${room.id}/predict`, {
                  guesses: room.prediction!.map((_, i) => guesses[i]),
                });
                setRoom(result);
              })
            }
          >
            Seal predictions
          </button>
        </section>
      )}
      {active?.complete && room && !room.result && !room.closed && !room.prediction && (
        <p className={panel} role="status">
          Your run is sealed. You&apos;ll see the result when your opponent finishes.
        </p>
      )}
      {room && (room.result || room.closed) && (
        <section className={panel + " space-y-4"}>
          {room.result && (
            <>
              <h2 className="font-display text-2xl font-extrabold">{resultTitle(room)}</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <p className="rounded-m border-2 border-ink bg-lavender p-3">
                  <strong>You</strong>
                  <br />
                  {scoreLine(kind, room.result.mine, room.mode)}
                </p>
                <p className="rounded-m border-2 border-ink bg-sun/40 p-3">
                  <strong>Opponent</strong>
                  <br />
                  {scoreLine(kind, room.result.peer, room.mode)}
                </p>
              </div>
              {room.result.sync && (
                <p>
                  {room.result.sync.score ?? "—"}% Perception Sync · {room.result.sync.common}{" "}
                  shared rounds
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  disabled={busy}
                  className={deskAction}
                  onClick={() => roomAction("share", !room.share)}
                >
                  {room.share ? "Withdraw sharing permission" : "Allow anonymous result card"}
                </button>
                {room.shareReady && (
                  <button
                    disabled={busy}
                    className={deskAction}
                    onClick={() =>
                      void act(async () => {
                        const latest = await request<Room>(`/rooms/${room.id}`);
                        setRoom(latest);
                        downloadCard(latest);
                      })
                    }
                  >
                    Download result card
                  </button>
                )}
              </div>
              {room.canConnect && !room.friendOrbit && (
                <button
                  disabled={busy}
                  className={deskAction}
                  onClick={() => roomAction("connect", !room.connect)}
                >
                  {room.connect ? "Withdraw Friend Orbit request" : "Offer a Friend Orbit"}
                </button>
              )}
              {room.friendOrbit && (
                <Link className={deskAction} href={`/orbit/${room.friendOrbit}`}>
                  Open Friend Orbit
                </Link>
              )}
            </>
          )}
          {room.rematch ? (
            <Link className={deskAction + " !bg-mint"} href={`${path}?room=${room.rematch}`}>
              Open rematch
            </Link>
          ) : (
            <button
              disabled={busy}
              className={deskAction}
              onClick={() => roomAction("rematch", !room.rematchRequested)}
            >
              {room.rematchRequested ? "Withdraw rematch request" : "Request rematch"}
            </button>
          )}
        </section>
      )}
      {(roomId || active) && (
        <Link
          href={orbit ? `${path}?orbit=${encodeURIComponent(orbit)}` : path}
          className={deskAction}
          onClick={() => {
            setRun(undefined);
            setInvite("");
          }}
        >
          More ways to play
        </Link>
      )}
      <AgeGateModal
        open={age}
        onOpenChange={setAge}
        onUnder18={() => setError("OmeTwin is for adults aged 18 or older.")}
        onConfirm={async () => {
          await api.identity.createGuest();
          setAdultConfirmed();
          setAge(false);
          await load();
          if (roomId) await readRoom(roomId);
        }}
      />
    </main>
  );
}
