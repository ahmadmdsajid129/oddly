"use client";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { api } from "@/lib/api";
import { isAdultConfirmed, setAdultConfirmed } from "@/lib/play-state";
import {
  WIDTH,
  HEIGHT,
  TICK_MS,
  EngineSession,
  InkGesture,
  inkLength,
  sceneTap,
  hasJumpControl,
  type EngineFrame,
  type EngineProject,
  type EngineProof,
  type EngineResult,
  type LiveInput,
} from "@oddly/shared/engine";
import { LiveRoom } from "./LiveRoom";
import { WorkshopReplays, type WorkshopReplaysData } from "./WorkshopReplays";
import {
  paintEngine,
  canvasPoint,
  playEngineSounds,
  PinchTracker,
} from "@oddly/shared/engine-render";

type Published = { id: string; revision: string; document: EngineProject; editionDay?: string };
type Attempt = {
  id: string;
  local?: boolean;
  project: string;
  revision: string;
  document: EngineProject;
  role: number;
  day: string;
  deadlineAt: string;
  result: EngineResult | null;
  shared: null | {
    ready: boolean;
    mineSealed: boolean;
    peerSealed: boolean;
    score: number | null;
    peerScore: number | null;
    bothWon: boolean | null;
    goalMet: boolean | null;
  };
};
const panel =
  "bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-4 sm:p-5 space-y-3 min-w-0";
const directions = ["left", "right", "up", "down", "forward", "back", "jump", "wait"] as const;
async function request(path: string, body?: unknown) {
  const r = await fetch("/v1/engine/" + path, {
    cache: "no-store",
    credentials: "include",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(data.message ?? "Game unavailable."), { status: r.status });
  return data;
}

export default function WorkshopGame({ params }: { params: { id: string } }) {
  const auth = useAuth(),
    [game, setGame] = useState<Published | null>(null),
    [attempt, setAttempt] = useState<Attempt | null>(null),
    [frame, setFrame] = useState<EngineFrame | null>(null),
    [error, setError] = useState(""),
    [rank, setRank] = useState<{ place: number; finishers: number; settled: boolean } | null>(null),
    [busy, setBusy] = useState(false),
    [age, setAge] = useState(false),
    [ageIntent, setAgeIntent] = useState<"practice" | "shared">("shared"),
    [orbit, setOrbit] = useState(""),
    [orbits, setOrbits] = useState<{ orbit_id: string; lane_slug?: string }[]>([]),
    [proof, setProof] = useState<EngineProof | null>(null),
    [replays, setReplays] = useState<WorkshopReplaysData | null>(null),
    [drawing, setDrawing] = useState(false),
    [practicePreset, setPracticePreset] = useState(""),
    [dragObject, setDragObject] = useState<string | null>(null);
  const inkGesture = useRef(new InkGesture());
  const session = useRef<EngineSession | null>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    pointer = useRef<{ x: number; y: number } | null>(null),
    pinch = useRef(new PinchTracker()),
    requestId = useRef<string | null>(null),
    sending = useRef(false),
    dragPoint = useRef<{ x: number; y: number } | null>(null);
  const soundContext = useRef<AudioContext | null>(null),
    [sound, setSound] = useState(false);
  useEffect(
    () => () => {
      void soundContext.current?.close();
    },
    []
  );
  async function toggleSound() {
    if (sound) {
      setSound(false);
      await soundContext.current?.suspend();
      return;
    }
    try {
      soundContext.current ??= new AudioContext();
      await soundContext.current.resume();
      setSound(true);
    } catch {
      setError("Sound unavailable; visual cues still work.");
    }
  }
  const account = auth.account?.id,
    storageKey = `oddly_engine_attempt_${account ?? "guest"}_${params.id}_${orbit}${game?.document.ranked ? "_" + game.editionDay : ""}`;
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("orbit");
    if (id) setOrbit(id);
  }, [params.id]);
  const ownerKey = useRef(storageKey);
  ownerKey.current = storageKey;
  useEffect(() => {
    let valid = true;
    request(`games/${params.id}`)
      .then((d) => {
        if (valid) setGame(d);
      })
      .catch((e) => {
        if (valid) setError(e.message);
      });
    return () => {
      valid = false;
    };
  }, [params.id]);
  useEffect(() => {
    if (!account || game?.document.mode !== "duo") return;
    let active = true;
    api.orbits
      .list()
      .then((d) => {
        if (active) setOrbits(d.orbits.filter((o) => o.status === "active"));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [account, game?.document.mode]);
  useEffect(() => {
    session.current?.pause();
    session.current = null;
    setFrame(null);
    setAttempt(null);
    setProof(null);
    setReplays(null);
    requestId.current = null;
    setDragObject(null);
    if (!account) return;
    let active = true;
    try {
      const id = sessionStorage.getItem(storageKey);
      if (id)
        request(`attempts/${id}`)
          .then((d) => {
            if (active) setAttempt(d);
          })
          .catch(() => {});
    } catch {}
    return () => {
      active = false;
      session.current?.pause();
    };
  }, [account, storageKey]);
  function paint() {
    if (!canvas.current || !frame || !attempt) return;
    paintEngine(canvas.current, attempt.document, frame, { onImage: paint, drawing: inkGesture.current.points });
  }
  useEffect(() => {
    paint();
  }, [frame, attempt]);
  async function submit(a: Attempt, p: EngineProof) {
    if (a.local) {
      const result = session.current?.frame.result;
      if (result) setAttempt({ ...a, result });
      setProof(null);
      return;
    }
    if (sending.current) return;
    sending.current = true;
    const owner = ownerKey.current;
    setBusy(true);
    setError("");
    try {
      const data: Attempt = await request(`attempts/${a.id}/finish`, {
        ticks: p.ticks,
        inputs: p.inputs,
      });
      try {
        sessionStorage.removeItem(`oddly_engine_checkpoint_${a.id}`);
      } catch {}
      if (owner !== ownerKey.current) return;
      setAttempt(data);
      setProof(null);
    } catch (e) {
      if (owner === ownerKey.current) setError((e as Error).message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function play(a: Attempt) {
    session.current?.pause();
    setAttempt(a);
    setProof(null);
    setReplays(null);
    setDrawing(!!a.document.scenes.find((scene) => scene.id === a.document.entry)?.inkBoard?.moving);
    inkGesture.current.cancel();
    if (a.document.live || Date.now() >= Date.parse(a.deadlineAt)) return;
    const checkpointKey = `oddly_engine_checkpoint_${a.id}`;
    let run: EngineSession;
    const make = () =>
      new EngineSession(a.document, a.role, (f) => {
        setFrame(f);
        playEngineSounds(soundContext.current, f.sounds, a.document.assets);
        if (!a.local && (f.tick % 10 === 0 || f.result))
          try {
            sessionStorage.setItem(checkpointKey, JSON.stringify(run.proof()));
          } catch {}
        if (f.result) {
          const p = run.proof();
          setProof(p);
          void submit(a, p);
        }
      });
    run = make();
    try {
      const saved = sessionStorage.getItem(checkpointKey);
      if (saved && !run.restore(JSON.parse(saved))) run = make();
    } catch {
      run = make();
    }
    session.current = run;
    setFrame(run.frame);
    if (run.frame.result) {
      const p = run.proof();
      setProof(p);
      void submit(a, p);
    } else run.play();
  }
  function practice() {
    if (!game?.document.soloPractice) return;
    if (!isAdultConfirmed()) {
      setAgeIntent("practice");
      setAge(true);
      return;
    }
    setError("");
    const difficulty = game.document.difficulty;
    const document = difficulty?.presets.some(({ id }) => id === practicePreset)
      ? { ...game.document, difficulty: { ...difficulty, selected: practicePreset } } : game.document;
    play({
      ...game, document, local: true, project: game.id, role: 0, day: game.editionDay ?? "",
      deadlineAt: new Date(Date.now() + 80000).toISOString(), result: null, shared: null,
    });
  }
  async function loadReplays() {
    if (!attempt || !attempt.shared?.ready) return;
    setBusy(true);
    setError("");
    const owner = ownerKey.current;
    try {
      const result = await request(`attempts/${attempt.id}/replays`);
      if (owner === ownerKey.current) setReplays(result);
    } catch (cause) {
      if (owner === ownerKey.current) setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    if (!auth.account) {
      auth.openLoginModal();
      return;
    }
    if (game?.document.mode === "duo" && !orbit) {
      setError("Choose a Twin first.");
      return;
    }
    setBusy(true);
    setError("");
    const owner = ownerKey.current;
    try {
      requestId.current ??= crypto.randomUUID();
      const a: Attempt = await request(`games/${params.id}/start`, {
        requestId: requestId.current,
        ...(orbit ? { orbit } : {}),
      });
      if (owner !== ownerKey.current) return;
      requestId.current = null;
      try {
        sessionStorage.setItem(storageKey, a.id);
      } catch {}
      if (a.result) setAttempt(a);
      else play(a);
    } catch (e) {
      if (owner !== ownerKey.current) return;
      const err = e as Error & { status?: number };
      if (err.status === 403) {
        setAgeIntent("shared");
        setAge(true);
      }
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!attempt?.shared || !attempt.result || attempt.shared.ready) return;
    let active = true;
    const timer = setInterval(() => {
      if (document.hidden) return;
      request(`attempts/${attempt.id}?status=1`)
        .then((r) => {
          if (active) setAttempt((a) => (a ? { ...a, result: r.result, shared: r.shared } : a));
        })
        .catch(() => {
          if (active) setError("Your Twin's result is unavailable.");
        });
    }, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [attempt?.id, attempt?.result, attempt?.shared?.ready]);
  useEffect(() => {
    setRank(null);
    if (!attempt?.document.ranked || !attempt.result) return;
    let active = true;
    const load = () =>
      request(`attempts/${attempt.id}/rank`)
        .then((r) => {
          if (active) setRank(r);
        })
        .catch(() => {});
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [attempt?.id, attempt?.result, attempt?.document.ranked]);
  const enqueue = (i: LiveInput) => session.current?.enqueue(i);
  const doc = attempt?.document ?? game?.document,
    scene =
      doc?.scenes.find((s) => s.id === frame?.scene) ?? doc?.scenes.find((s) => s.id === doc.entry),
    dragEnabled = scene?.rules.some((r) =>
      ["press", "drag", "release", "hold", "swipe"].includes(r.event)
    );
  function nudge(dx: number, dy: number) {
    if (!dragPoint.current) return;
    const p = {
      x: Math.max(0, Math.min(WIDTH, dragPoint.current.x + dx)),
      y: Math.max(0, Math.min(HEIGHT, dragPoint.current.y + dy)),
    };
    dragPoint.current = p;
    enqueue({ kind: "drag", ...p });
  }
  if (attempt?.document.live)
    return <LiveRoom key={attempt.id} attemptId={attempt.id} project={attempt.document} />;
  return (
    <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 pb-24">
      <header className="flex flex-wrap items-center gap-2">
        <Link href="/games/workshop" className={deskAction}>
          ← Workshop
        </Link>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold break-words">
          {doc?.name ?? "Workshop game"}
        </h1>
      </header>
      {error && (
        <p role="alert" className="bg-coral/20 rounded-m p-3 border-2 border-ink">
          {error}
        </p>
      )}
      {!doc && !error && <p role="status">Opening game…</p>}
      {doc && (
        <>
          <p>{doc.description}</p>
          {doc.mode === "duo" && !frame && !attempt?.result && (
            <section className={panel}>
              <h2 className="font-bold">Choose a Twin</h2>
              {doc.shareReplay && <p className="text-sm">Each person plays on their own time. Both runs become visible to your Twin after you both finish.</p>}
              {!account ? (
                <button className={deskAction} onClick={auth.openLoginModal}>
                  Sign in
                </button>
              ) : orbits.length ? (
                <div className="flex flex-wrap gap-2">
                  {orbits.map((o, i) => (
                    <button
                      key={o.orbit_id}
                      aria-pressed={orbit === o.orbit_id}
                      className={deskAction + " " + (orbit === o.orbit_id ? "!bg-mint" : "")}
                      onClick={() => setOrbit(o.orbit_id)}
                    >
                      Twin {i + 1} · {o.lane_slug ?? "Orbit"}
                    </button>
                  ))}
                </div>
              ) : (
                <p>Keep a Twin to play a shared game.</p>
              )}
            </section>
          )}
          {!frame && !attempt?.result && (
            <section className={panel}>
              <DeskSketch kind="ticketHunt" className="size-12" />
              <h2 className="font-bold text-xl">{scene?.instructions}</h2>
              <p className="text-sm text-muted">
                {doc.ranked
                  ? "Ranked edition · one official attempt for this Drop."
                  : "An unranked Workshop game."}{" "}
                {doc.live
                  ? "Both Twins join the same live board."
                  : doc.mode === "duo"
                    ? "Your Twin can play later."
                    : "Try it in your own time."}
              </p>
              {doc.ranked && attempt && Date.now() >= Date.parse(attempt.deadlineAt) && (
                <p>
                  Your official attempt has expired. A new edition can be played after the next
                  Drop.
                </p>
              )}
              {doc.soloPractice && doc.difficulty && <label className="block text-sm font-bold my-2">Practice difficulty
                <select className="block min-h-11 rounded-m border-2 border-ink bg-paper px-2" value={practicePreset || doc.difficulty.selected}
                  onChange={(event) => setPracticePreset(event.target.value)}>
                  {doc.difficulty.presets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>}
              {doc.soloPractice && (
                <button className={deskAction + " !bg-sun mr-2"} onClick={practice}>Play solo</button>
              )}
              <button
                className={deskAction + " !bg-mint"}
                disabled={
                  busy ||
                  (!!doc.ranked && !!attempt && Date.now() >= Date.parse(attempt.deadlineAt))
                }
                onClick={() =>
                  attempt && !attempt.result && Date.now() < Date.parse(attempt.deadlineAt)
                    ? play(attempt)
                    : void start()
                }
              >
                {account ? (attempt ? "Resume game" : doc.soloPractice ? "Play with my Twin" : "Start game") : "Sign in to play"}
              </button>
            </section>
          )}
          {frame && (
            <section className={panel}>
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  {!!scene?.level && <p className="text-sm font-extrabold">Level {scene.level} · {scene.name}</p>}
                  <h2 className="font-bold">{scene?.instructions}</h2>
                </div>
                <button
                  className={deskAction}
                  aria-pressed={sound}
                  onClick={() => void toggleSound()}
                >
                  {sound ? "Sound on" : "Sound off"}
                </button>
                <span className="text-sm font-bold tabular-nums">
                  {Math.max(0, Math.ceil(((doc.maxTicks - frame.tick) * TICK_MS) / 1000))}s left
                </span>
              </div>
              {frame.ink && !frame.result && (
                <div className="flex flex-wrap items-center gap-3 my-3">
                  <button className={deskAction} aria-pressed={drawing} onClick={() => {
                    inkGesture.current.cancel();
                    setDrawing(!drawing);
                    setError("");
                  }}>{scene?.inkBoard?.moving ? "Draw moving shapes" : "Draw ramps"}</button>
                  <p className="text-sm">{frame.ink.remaining} ink · {frame.ink.strokes.length}/{scene?.inkBoard?.strokes} strokes used</p>
                  {drawing && <p className="w-full text-sm">{scene?.inkBoard?.moving ? "Draw a shape and release to set it in motion." : "Draw on the board. Flat lines and gentle slopes catch falling pieces."}</p>}
                </div>
              )}
              {scene?.scenery && <div className="space-y-1 rounded-m border-2 border-ink bg-lavender px-3 py-2">
                {frame.objects.find((item) => item.id === "clue")?.label && <p className="text-sm font-bold">{frame.objects.find((item) => item.id === "clue")?.label}</p>}
                <p role="status" className="text-sm">{frame.objects.find((item) => item.id === "note")?.label}</p>
              </div>}
              <div className="border-2 border-ink rounded-m overflow-hidden">
                <canvas
                  width={WIDTH}
                  height={HEIGHT}
                  ref={canvas}
                  tabIndex={0}
                  role="img"
                  aria-label={scene?.scenery ? `${scene.name} illustrated room` : "Playable puzzle canvas"}
                  className="w-full h-auto touch-none select-none block"
                  onPointerDown={(e) => {
                    const p = canvasPoint(e.currentTarget, e.clientX, e.clientY);
                    if (drawing && frame.ink) {
                      if (inkGesture.current.start(e.pointerId, p)) e.currentTarget.setPointerCapture(e.pointerId);
                      return;
                    }
                    pointer.current = p;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    if (e.pointerType === "touch" && pinch.current.down(e.pointerId, p)) {
                      enqueue({ kind: "release", ...p });
                      return;
                    }
                    enqueue({ kind: "press", ...p });
                  }}
                  onPointerMove={(e) => {
                    if (drawing && frame.ink) {
                      inkGesture.current.move(e.pointerId, canvasPoint(e.currentTarget, e.clientX, e.clientY));
                      paint();
                      return;
                    }
                    if (pinch.current.active) {
                      const event = pinch.current.move(
                        e.pointerId,
                        canvasPoint(e.currentTarget, e.clientX, e.clientY)
                      );
                      if (event) enqueue(event);
                      return;
                    }
                    if (pointer.current)
                      enqueue({
                        kind: "drag",
                        ...canvasPoint(e.currentTarget, e.clientX, e.clientY),
                      });
                  }}
                  onPointerUp={(e) => {
                    const p = canvasPoint(e.currentTarget, e.clientX, e.clientY),
                      initial = pointer.current;
                    if (drawing && frame.ink) {
                      const points = inkGesture.current.finish(e.pointerId, p);
                      const length = inkLength(points);
                      if (points.some((point) => point.y > (scene?.inkBoard?.ceiling ?? HEIGHT))) setError("Draw above the dotted line.");
                      else if (length >= 16 && length <= frame.ink.remaining && frame.ink.placed < (scene?.inkBoard?.strokes ?? 0)) {
                        enqueue({ kind: "draw", points });
                        setError("");
                      } else if (length >= 16) setError("That stroke exceeds your remaining ink. Restart the checkpoint for a fresh sheet.");
                      paint();
                      return;
                    }
                    pointer.current = null;
                    if (pinch.current.up(e.pointerId)) return;
                    enqueue({ kind: "release", ...p });
                    if (initial && Math.hypot(initial.x - p.x, initial.y - p.y) < 8)
                      enqueue({ kind: "tap", ...p });
                  }}
                  onPointerCancel={() => {
                    if (drawing && frame.ink) {
                      inkGesture.current.cancel();
                      paint();
                      return;
                    }
                    pointer.current = null;
                    pinch.current.reset();
                    enqueue({ kind: "release", x: 0, y: 0 });
                  }}
                  onKeyDown={(e) => {
                    const key = (
                      {
                        ArrowLeft: "left",
                        ArrowRight: "right",
                        ArrowUp: "up",
                        ArrowDown: "down",
                        w: "forward",
                        s: "back",
                        " ": hasJumpControl(scene) ? "jump" : "wait",
                      } as Record<string, (typeof directions)[number]>
                    )[e.key];
                    if (key && (key !== "jump" || !e.repeat)) {
                      e.preventDefault();
                      enqueue({ kind: key });
                    }
                  }}
                />
              </div>
              {frame.objects.filter((item) => item.visible && item.announce && item.label && (!scene?.scenery || !["note", "clue"].includes(item.id))).map((item) => (
                <p key={item.id} className="rounded-m bg-lavender px-3 py-2 text-sm font-semibold" role="status">{item.label}</p>
              ))}
              {frame.checkpoint && !frame.result && <div className="flex flex-wrap items-center gap-2">
                <button className={deskAction} onClick={() => enqueue({ kind: "retry" })}>Restart checkpoint</button>
                {!!frame.checkpoint.retries && <span className="text-sm" role="status">Checkpoint retry {frame.checkpoint.retries}</span>}
              </div>}
              {!frame.result && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {scene?.rules.some((r) => r.event === "pinch") &&
                      [-20, 20].map((delta) => (
                        <button
                          key={delta}
                          className={deskAction}
                          onClick={() =>
                            enqueue({ kind: "pinch", x: WIDTH / 2, y: HEIGHT / 2, delta })
                          }
                        >
                          {delta < 0 ? "Pinch in" : "Pinch out"}
                        </button>
                      ))}
                    {directions.filter((k) => k === "jump" ? hasJumpControl(scene) :
                      scene?.rules.some((rule) => rule.enabled && rule.event === k)).map((k) => (
                      <button className={deskAction} key={k} onClick={() => enqueue({ kind: k })}>
                        {k[0]!.toUpperCase() + k.slice(1)}
                      </button>
                    ))}
                    {frame.objects
                      .filter((o) => o.visible && o.interactive && scene?.rules.some((r) => r.enabled && r.event === "tap" && (!r.target || r.target === o.id)))
                      .map((o) => (
                        <button
                          className={deskAction}
                          key={o.id}
                          onClick={() => enqueue({ kind: "tap", ...sceneTap(o, scene) })}
                        >
                          Tap {o.name}
                        </button>
                      ))}
                  </div>
                  {dragEnabled && (
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label="Object to move"
                        value={dragObject ?? ""}
                        className="min-h-11 border-2 border-ink rounded-m bg-paper px-2"
                        onChange={(e) => {
                          const object = frame.objects.find((o) => o.id === e.target.value);
                          if (dragPoint.current) enqueue({ kind: "release", ...dragPoint.current });
                          setDragObject(object?.id ?? null);
                          dragPoint.current = object ? sceneTap(object, scene) : null;
                          if (dragPoint.current) enqueue({ kind: "press", ...dragPoint.current });
                        }}
                      >
                        <option value="">Pick up object</option>
                        {frame.objects
                          .filter((o) => o.visible && o.interactive)
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                      </select>
                      {(
                        [
                          ["Drag left", -20, 0],
                          ["Drag right", 20, 0],
                          ["Drag up", 0, -20],
                          ["Drag down", 0, 20],
                        ] as const
                      ).map(([label, x, y]) => (
                        <button
                          className={deskAction}
                          key={label}
                          disabled={!dragObject}
                          onClick={() => nudge(x, y)}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        className={deskAction}
                        disabled={!dragObject}
                        onClick={() => {
                          if (dragPoint.current) enqueue({ kind: "release", ...dragPoint.current });
                          setDragObject(null);
                          dragPoint.current = null;
                        }}
                      >
                        Release
                      </button>
                    </div>
                  )}
                </>
              )}
              {proof && !attempt?.result && (
                <p role="status">
                  {busy ? "Verifying your result…" : "Result awaiting verification."}
                </p>
              )}
              {proof && !busy && !attempt?.result && (
                <button
                  className={deskAction}
                  onClick={() => attempt && void submit(attempt, proof)}
                >
                  Retry verification
                </button>
              )}
            </section>
          )}
          {attempt?.result && (
            <section className={panel}>
              <DeskSketch kind="match" className="size-12" />
              <h2 className="font-display text-2xl font-extrabold">
                {attempt.result.win ? "Puzzle solved!" : "Round complete"}
              </h2>
              <p className="text-xl font-bold">{attempt.local ? "Practice score" : "Verified score"} {attempt.result.score}/100</p>
              {attempt.shared && (
                <p>
                  {attempt.shared.ready
                    ? `Shared score ${attempt.shared.score}/100 · ${attempt.shared.goalMet ? "Shared goal achieved!" : "Round complete"}`
                    : "Your half is sealed. Your Twin can finish later."}
                </p>
              )}
              {attempt.shared?.ready && <p>Twin score {attempt.shared.peerScore}/100</p>}
              {attempt.shared?.ready && attempt.document.shareReplay && !replays && (
                <button className={deskAction + " !bg-sun"} disabled={busy} onClick={() => void loadReplays()}>
                  Compare our replays
                </button>
              )}
              {rank && (
                <p className="font-bold" role="status">
                  {rank.settled ? "Final rank" : "Current rank"} #{rank.place} of {rank.finishers}{" "}
                  verified finishers
                </p>
              )}
              {!attempt.shared && !attempt.document.ranked && (
                <button
                  className={deskAction + " !bg-mint"}
                  disabled={busy}
                  onClick={() => {
                    setFrame(null);
                    setAttempt(null);
                    if (attempt.local) practice();
                    else void start();
                  }}
                >
                  Play again
                </button>
              )}
              <Link className={deskAction} href="/games/workshop">
                More games
              </Link>
            </section>
          )}
          {replays && attempt?.shared?.ready && <WorkshopReplays project={doc} data={replays} />}
        </>
      )}
      <AgeGateModal
        open={age}
        onOpenChange={setAge}
        onUnder18={() => setAge(false)}
        confirmLabel="Confirm and play"
        onConfirm={async () => {
          await api.identity.createGuest();
          setAdultConfirmed();
          setAge(false);
          if (ageIntent === "practice") practice();
          else await start();
        }}
      />
    </main>
  );
}
