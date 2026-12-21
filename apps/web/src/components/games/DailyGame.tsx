"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { useAuth } from "@/components/providers/AuthProvider";
import { useChatLive } from "@/components/providers/ChatLiveProvider";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { useAnalyticsConsent } from "@/lib/signals";
import { api } from "@/lib/api";
import { setAdultConfirmed } from "@/lib/play-state";
import { GhostRunner } from "./GhostRunner";
import { PerceptionGame } from "./PerceptionGame";
import {
  perceptionBoard,
  replayGhost,
  perceptionScores,
  PERCEPTION_NAMES,
  type DailyLevel,
  type GhostCommand,
  type PerceptionAnswer,
} from "@oddly/shared/daily-games";
export const gamePaper = "bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-4 sm:p-5";
type Game = "ghost" | "perception";
type Saved = {
  day: number;
  first_score: number;
  best_score: number;
  best_input: GhostCommand[] | PerceptionAnswer[];
};
type Data = {
  day: number;
  today: number;
  seed: number;
  hard: boolean;
  level?: DailyLevel;
  levelId?: string | null;
  signed: boolean;
  ageRequired?: boolean;
  mine: Saved | null;
  partner: Saved | null;
  history: Omit<Saved, "best_input">[];
  streak: number;
  rarity: number | null;
  sharing: { mine: boolean; theirs: boolean } | null;
  sync: {
    score: number;
    rows: number[];
    grade: string;
    theirs: number;
    yours: number;
    answers: number[][];
  } | null;
};
type Run = {
  id?: string;
  seed: number;
  hard: boolean;
  level?: DailyLevel;
  levelId?: string | null;
  ghost?: GhostCommand[];
  practice: boolean;
  serial: number;
};
const names = { ghost: "Ghost Twin", perception: "Twin Perception" };
const scoreText = (game: Game, score: number) =>
  game === "ghost" ? `${(score / 60).toFixed(1)}s` : `${score}%`;
const dateLabel = (day: number) =>
  new Date(day * 86400000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
function GameFeedback({ game, mode }: { game: Game; mode: "daily" | "orbit" }) {
  const [rating, setRating] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function rate(value: number) {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/v1/content-engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rating", game, mode, rating: value }),
      });
      if (!response.ok) throw Error("rating");
      setRating(value);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="border-t-2 border-dashed border-ink pt-3 space-y-2">
      <p className="font-bold text-sm">How much did you enjoy this game? (optional)</p>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            className={deskAction + " !px-1 justify-center " + (rating === n ? "!bg-mint" : "")}
            aria-label={`Rate ${n} out of 5`}
            aria-pressed={rating === n}
            disabled={busy}
            onClick={() => void rate(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <p role="status" className="text-xs text-muted">
        {error
          ? "Could not save feedback. Check your analytics preference and try again."
          : rating
            ? "Thanks for the feedback!"
            : "1 = not for me · 5 = loved it"}
      </p>
    </div>
  );
}
export function DailyGame({ game }: { game: Game }) {
  const analyticsConsent = useAnalyticsConsent();
  const params = useSearchParams(),
    orbit = params.get("orbit"),
    day = params.get("day"),
    auth = useAuth(),
    accountId = auth.account?.id,
    { subscribe } = useChatLive();
  const [data, setData] = useState<Data | null>(null),
    [run, setRun] = useState<Run | null>(null),
    [result, setResult] = useState<{
      score: number;
      practice: boolean;
      answers?: PerceptionAnswer[];
      seed: number;
      hard: boolean;
      level?: DailyLevel;
    } | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState<{
      body: object;
      score: number;
      answers?: PerceptionAnswer[];
      run: Run;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [age, setAge] = useState(false),
    [localBest, setLocalBest] = useState<{ score: number; trace: GhostCommand[] } | null>(null),
    [whichGhost, setWhichGhost] = useState<"own" | "twin">("own");
  const endpoint = `/v1/games/${game}${orbit ? `?orbit=${encodeURIComponent(orbit)}` : ""}`;
  const requestGeneration = useRef(0);
  const refresh = useCallback(async () => {
    const generation = ++requestGeneration.current;
    try {
      const response = await fetch(
        endpoint + (day ? `${orbit ? "&" : "?"}day=${encodeURIComponent(day)}` : ""),
        { cache: "no-store" }
      );
      if (!response.ok) throw Error();
      const value = await response.json();
      if (generation === requestGeneration.current) setData(value);
    } catch {
      if (generation === requestGeneration.current)
        setError("The game desk could not be opened. Try again.");
    }
  }, [endpoint, day, orbit]);
  useEffect(() => {
    setResult(null);
    setRun(null);
    setPending(null);
    setData(null);
    void refresh();
  }, [refresh, accountId]);
  useEffect(
    () =>
      subscribe((event) => {
        if (event.kind === "game" && event.orbitId === orbit) void refresh();
      }),
    [subscribe, orbit, refresh]
  );
  useEffect(() => {
    setLocalBest(null);
    if (!data || data.signed || game !== "ghost") return;
    try {
      const saved = JSON.parse(
        localStorage.getItem(
          `ometwin-ghost-${data.day}-${data.seed}${data.levelId ? `-${data.levelId}` : ""}`
        ) ?? "null"
      );
      if (
        saved &&
        replayGhost(
          data.seed,
          saved.trace,
          data.level?.game === "ghost" ? data.level : undefined
        ) === saved.score
      )
        setLocalBest(saved);
    } catch {
      /* A malformed local record can be ignored. */
    }
  }, [data, game]);
  async function send(body: object) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    if (!response.ok) throw Error(value.error ?? "Game could not be saved");
    return value;
  }
  async function start(practice: boolean, archive = false) {
    if (!data || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    setPending(null);
    try {
      const value = practice
        ? {
            seed: archive ? data.seed : crypto.getRandomValues(new Uint32Array(1))[0]!,
            hard: archive ? data.hard : false,
            level: archive ? data.level : undefined,
            levelId: archive ? data.levelId : null,
          }
        : await send({ action: "start" });
      const ghost =
        game === "ghost" && (!practice || archive)
          ? ((whichGhost === "twin"
              ? data.partner?.best_input
              : (data.mine?.best_input ?? localBest?.trace)) as GhostCommand[] | undefined)
          : undefined;
      setRun({ ...value, ghost, practice, serial: Date.now() });
    } catch (e) {
      setError(
        e instanceof Error && e.message === "PRACTICE_BREAK"
          ? "Take a little break. Practice is still available."
          : "Could not start the verified attempt. Try again."
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(item: NonNullable<typeof pending>) {
    setBusy(true);
    try {
      const value = await send(item.body);
      setResult({
        score: value.score,
        practice: false,
        seed: item.run.seed,
        hard: item.run.hard,
        level: item.run.level,
        answers: item.answers,
      });
      setPending(null);
      setError("");
      await refresh();
    } catch (e) {
      if (
        e instanceof Error &&
        ["ATTEMPT_EXPIRED", "ALREADY_SEALED", "INVALID_REPLAY", "INVALID_ANSWERS"].includes(
          e.message
        )
      ) {
        setPending(null);
        setError("This result could not be verified. You can start a new attempt or practice.");
        return;
      }
      setError("Your result is still here. Retry saving it before starting another run.");
      setPending(item);
    } finally {
      setBusy(false);
    }
  }
  function finish(score: number, trace?: GhostCommand[], answers?: PerceptionAnswer[]) {
    if (!run) return;
    const completed = run;
    setRun(null);
    if (completed.practice) {
      if (
        trace &&
        data &&
        !data.signed &&
        completed.seed === data.seed &&
        (completed.levelId ?? null) === (data.levelId ?? null) &&
        (!localBest || score > localBest.score)
      ) {
        const saved = { score, trace };
        setLocalBest(saved);
        try {
          localStorage.setItem(
            `ometwin-ghost-${data.day}-${data.seed}${data.levelId ? `-${data.levelId}` : ""}`,
            JSON.stringify(saved)
          );
        } catch {
          /* Local storage unavailable. */
        }
      }
      setResult({
        score,
        practice: true,
        seed: completed.seed,
        hard: completed.hard,
        level: completed.level,
        answers,
      });
      return;
    }
    const body = trace
      ? { action: "ghost", id: completed.id, trace }
      : { action: "perception", id: completed.id, answers };
    void save({ body, score, answers, run: completed });
  }
  const today = data?.day === data?.today;
  const currentAnswers =
    result?.answers ??
    (data?.mine && game === "perception"
      ? (data.mine.best_input as PerceptionAnswer[])
      : undefined);
  const currentLevel = result ? result.level : data?.level;
  const targetBoard = data
    ? perceptionBoard(
        result?.seed ?? data.seed,
        result?.hard ?? data.hard,
        currentLevel?.game === "perception" ? currentLevel : undefined
      )
    : null;
  const truth =
    currentAnswers && data
      ? perceptionScores(
          perceptionBoard(
            result?.seed ?? data.seed,
            result?.hard ?? data.hard,
            currentLevel?.game === "perception" ? currentLevel : undefined
          ),
          currentAnswers.map((a) => a.values)
        )
      : null;
  return (
    <main className="max-w-3xl mx-auto px-3 sm:px-6 py-5 space-y-5 text-ink pb-24">
      <header className="flex items-center gap-3">
        <Link
          href={orbit ? `/orbit/${orbit}` : "/games"}
          className={deskAction + " !px-3"}
          aria-label="Back"
        >
          <ArrowLeft size={20} />
        </Link>
        <DeskSketch kind={game === "ghost" ? "orbit" : "match"} className="size-12 -rotate-6" />
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{names[game]}</h1>
          <p className="text-sm">
            {game === "ghost" ? "A little farther every time." : "Five ways to see the same world."}
          </p>
        </div>
      </header>
      {error && (
        <div role="alert" className={gamePaper + " !bg-coral/30"}>
          {error}{" "}
          {pending ? (
            <button className={deskAction} disabled={busy} onClick={() => void save(pending)}>
              Retry save
            </button>
          ) : (
            <button
              className={deskAction}
              onClick={() => {
                setError("");
                void refresh();
              }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
      {run ? (
        <section className={gamePaper}>
          {game === "ghost" ? (
            <GhostRunner
              key={run.serial}
              seed={run.seed}
              level={run.level?.game === "ghost" ? run.level : undefined}
              ghost={run.ghost}
              onFinish={(trace, ticks) => finish(ticks, trace)}
              onInterrupt={() => {
                setRun(null);
                setError("Run ended. You can start again whenever you are ready.");
              }}
            />
          ) : (
            <PerceptionGame
              key={run.serial}
              seed={run.seed}
              hard={run.hard}
              level={run.level?.game === "perception" ? run.level : undefined}
              onFinish={(answers) =>
                finish(
                  perceptionScores(
                    perceptionBoard(
                      run.seed,
                      run.hard,
                      run.level?.game === "perception" ? run.level : undefined
                    ),
                    answers.map((a) => a.values)
                  ).score,
                  undefined,
                  answers
                )
              }
              onExit={() => setRun(null)}
            />
          )}
        </section>
      ) : (
        <>
          {!data ? (
            <p role="status">Opening the game desk…</p>
          ) : (
            <>
              <section className={gamePaper + " !bg-lavender space-y-3"}>
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <h2 className="text-xl font-display font-extrabold">
                    {data.level?.title ?? (today ? "Today's challenge" : dateLabel(data.day))}
                  </h2>
                  <span className="rounded-pill border-2 border-ink bg-paper px-3 py-1 text-sm font-bold">
                    {data.hard ? "Hard Friday" : game === "ghost" ? "30 seconds" : "5 tests"}
                  </span>
                </div>
                <p>
                  {game === "ghost"
                    ? "Steer your ink dot through the paper gaps. A real saved trail can race alongside you."
                    : "Estimate balance, symmetry, memory, length and motion. Compare accuracy and how closely your Twin sees things."}
                </p>
                {data.ageRequired ? (
                  <button className={deskAction + " !bg-mint"} onClick={() => setAge(true)}>
                    Confirm age to save progress
                  </button>
                ) : !data.signed ? (
                  <button className={deskAction + " !bg-mint"} onClick={auth.openLoginModal}>
                    Sign in to save progress
                  </button>
                ) : null}
                {game === "ghost" && (data.mine || localBest) && (
                  <p className="font-bold">
                    My best · {scoreText(game, data.mine?.best_score ?? localBest!.score)}
                  </p>
                )}
                {game === "ghost" && data.partner && (
                  <fieldset className="flex flex-wrap gap-3">
                    <legend className="font-bold mb-2">Choose your ghost</legend>
                    <button
                      className={deskAction + (whichGhost === "own" ? " !bg-sun" : "")}
                      onClick={() => setWhichGhost("own")}
                    >
                      My best
                    </button>
                    <button
                      className={deskAction + (whichGhost === "twin" ? " !bg-sun" : "")}
                      onClick={() => setWhichGhost("twin")}
                    >
                      Twin · {scoreText(game, data.partner!.best_score)}
                    </button>
                  </fieldset>
                )}
                <div className="flex flex-wrap gap-3">
                  {data.signed && today && (game === "ghost" || !data.mine) && (
                    <button
                      disabled={busy || !!pending}
                      className={deskAction + " !bg-mint"}
                      onClick={() => void start(false)}
                    >
                      {game === "ghost"
                        ? data.mine
                          ? "Race again"
                          : "Race today"
                        : "Play today's five"}
                      <ArrowRight size={18} />
                    </button>
                  )}
                  {game === "ghost" && (!today || !data.signed) && (
                    <button
                      disabled={busy || !!pending}
                      className={deskAction + " !bg-mint"}
                      onClick={() => void start(true, true)}
                    >
                      Race this course
                    </button>
                  )}
                  <button
                    disabled={busy || !!pending}
                    className={deskAction}
                    onClick={() => void start(true)}
                  >
                    Practice a new seed
                  </button>
                </div>
                {game === "perception" && data.mine && today && (
                  <p className="font-bold">
                    Today&apos;s picks are sealed. Try a fresh practice round anytime.
                  </p>
                )}
              </section>
              {(result || data.mine) && (
                <section className={gamePaper + " space-y-4"}>
                  <div className="flex items-center gap-3">
                    <DeskSketch kind="match" className="size-12" />
                    <div>
                      <p className="font-bold text-sm">
                        {result?.practice
                          ? "Practice result"
                          : game === "ghost"
                            ? "Verified survival"
                            : "Your accuracy"}
                      </p>
                      <p className="font-display text-5xl font-extrabold">
                        {scoreText(game, result?.score ?? data.mine!.best_score)}
                      </p>
                    </div>
                  </div>
                  {data.signed && today && data.mine && !result?.practice && analyticsConsent && (
                    <GameFeedback
                      key={`${game}:${data.day}:${orbit ?? "daily"}`}
                      game={game}
                      mode={orbit ? "orbit" : "daily"}
                    />
                  )}
                  {game === "ghost" && data.mine && !result?.practice && (
                    <p>
                      {data.mine.best_score === 1800
                        ? "Finished the course!"
                        : `Best verified trail: ${scoreText(game, data.mine.best_score)}.`}
                    </p>
                  )}
                  {truth && game === "perception" && (
                    <div className="space-y-2">
                      {truth.rows.map((score, i) => (
                        <div
                          key={i}
                          className="flex justify-between items-center gap-2 border-b border-dashed border-ink pb-2"
                        >
                          <div>
                            <span className="font-bold">{PERCEPTION_NAMES[i]}</span>
                            <p className="text-xs">
                              Your pick: {currentAnswers?.[i]?.values.join(" · ")} · Target:{" "}
                              {targetBoard?.targets[i]?.join(" · ")}
                            </p>
                          </div>
                          <strong>{score}%</strong>
                        </div>
                      ))}
                      <p className="text-sm">
                        Accuracy describes this round. Timing is recorded separately.
                      </p>
                      {currentAnswers && (
                        <p className="text-sm">
                          Time spent ·{" "}
                          {Math.round(currentAnswers.reduce((n, a) => n + a.ms, 0) / 1000)}s
                        </p>
                      )}
                    </div>
                  )}
                  {data.signed && !result?.practice && (
                    <p className="text-sm">
                      {data.rarity !== null
                        ? `First-attempt performance percentile: ${data.rarity}%`
                        : today
                          ? "Daily percentile settles after the next Drop."
                          : "Early Explorer · more verified players needed."}
                    </p>
                  )}
                </section>
              )}
              {data.sharing && (
                <section className={gamePaper + " space-y-3"}>
                  <h2 className="text-xl font-display font-extrabold">Two minds, one Orbit</h2>
                  <label className="flex gap-3 items-center min-h-11 font-bold">
                    <input
                      type="checkbox"
                      className="size-5 accent-violet"
                      checked={data.sharing.mine}
                      disabled={busy}
                      onChange={async (e) => {
                        setBusy(true);
                        try {
                          await send({ action: "share", enabled: e.target.checked });
                          await refresh();
                        } catch {
                          setError("Sharing could not be changed.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                    Share my daily {game === "ghost" ? "best trail" : "perception picks"} with this
                    Twin
                  </label>
                  <p className="text-sm">
                    {!data.sharing.mine
                      ? "Share when you're ready."
                      : !data.sharing.theirs
                        ? "Waiting for your Twin's permission."
                        : game === "ghost" && !data.partner
                          ? "Your Twin hasn't left a trail yet."
                          : game === "perception" && !data.sync
                            ? "Both sets of picks reveal once you finish."
                            : "Your shared result is ready."}
                  </p>
                  {game === "ghost" && data.partner && data.mine && (
                    <p className="font-bold">
                      {data.partner.best_score === 1800 && data.mine.best_score === 1800
                        ? "Shared finish stamp · both finished!"
                        : `Twin's best: ${scoreText(game, data.partner.best_score)} · ${Math.abs(data.mine.best_score - data.partner.best_score) / 60 < 0.1 ? "Almost tied" : `${(Math.abs(data.mine.best_score - data.partner.best_score) / 60).toFixed(1)}s apart`}`}
                    </p>
                  )}
                  {data.sync && (
                    <div className="space-y-2">
                      <p className="font-display text-3xl font-extrabold">
                        {data.sync.score}% Sync · {data.sync.grade}
                      </p>
                      <p>
                        Your accuracy {data.sync.yours}% · Twin&apos;s {data.sync.theirs}% ·{" "}
                        {Math.abs(data.sync.yours - data.sync.theirs)} points apart
                      </p>
                      {data.sync.rows.map((s, i) => (
                        <div
                          key={i}
                          className="flex justify-between gap-3 border-b border-dashed border-ink"
                        >
                          <div>
                            <span className="font-bold">{PERCEPTION_NAMES[i]}</span>
                            <p className="text-xs">
                              You:{" "}
                              {(data.mine?.best_input as PerceptionAnswer[])?.[i]?.values.join(
                                " · "
                              )}{" "}
                              · Twin: {data.sync?.answers[i]?.join(" · ")}
                            </p>
                          </div>
                          <strong>{s}% alike</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {data.signed && (
                <section className={gamePaper + " space-y-3"}>
                  <h2 className="font-display font-extrabold text-xl">
                    Your trail book · {data.streak} day streak
                  </h2>
                  {data.history?.length ? (
                    data.history.slice(0, 14).map((item) => (
                      <Link
                        key={item.day}
                        href={`/games/${game === "ghost" ? "ghost-twin" : "twin-perception"}?day=${item.day}${orbit ? `&orbit=${orbit}` : ""}`}
                        className="flex justify-between border-b border-dashed border-ink py-3 min-h-11 gap-3"
                      >
                        <span>{dateLabel(item.day)}</span>
                        <strong>{scoreText(game, item.best_score)}</strong>
                      </Link>
                    ))
                  ) : (
                    <p>Your verified daily records will collect here.</p>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}
      <AgeGateModal
        open={age}
        onOpenChange={setAge}
        onUnder18={() => setAge(false)}
        onConfirm={async () => {
          await api.identity.createGuest();
          setAdultConfirmed();
          setAge(false);
          await refresh();
        }}
        confirmLabel="Confirm and continue"
      />
    </main>
  );
}
