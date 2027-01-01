"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, Lock, Share2, Download, Sparkles } from "lucide-react";
import type { AnswerPayload } from "@oddly/shared";
import { colors } from "@oddly/ui-tokens";
import { useAuth } from "@/components/providers/AuthProvider";
import { useChatLive } from "@/components/providers/ChatLiveProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { QuestionScreen, type QuestionData } from "@/components/play/QuestionScreen";
import { ReviewScreen } from "@/components/play/ReviewScreen";
import { api } from "@/lib/api";
import { setAdultConfirmed } from "@/lib/play-state";

type Drop = { id: string; date: string; lane: string };
type Summary = Drop & {
  role: "owner" | "guest";
  status: string;
  score: number | null;
  expires: string;
};
type Detail = Omit<Summary, "score"> & {
  questions: QuestionData[];
  saved: boolean;
  replay_after?: string | null;
  result: null | {
    score: number;
    exact: number;
    rows: { question: string; yours: string; theirs: string; similarity: number }[];
  };
};
type Invite = { id: string; status: "invited"; lane: string; date: string; expires: string };
const paper = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker p-4 sm:p-5";
const errors: Record<string, string> = {
  AGE_CONFIRMATION_REQUIRED: "Confirm your age to join a private comparison.",
  SIGN_IN_REQUIRED: "Sign in to compare with a friend.",
  INVITE_UNAVAILABLE: "This invitation is unavailable, expired or no longer private to you.",
  SELF_INVITE: "This is your own invitation. Share it with a friend.",
  INVITE_LIMIT: "Your invitation tray is full. Revoke an unused link or try another day.",
  DROP_UNAVAILABLE: "This Drop is no longer available for private comparison.",
  COMPLETE_DROP_FIRST: "Finish a valid Drop first.",
  DROP_STILL_OPEN: "The private replay opens after this Drop closes at 7 AM IST.",
  USE_SAVED_PICKS: "You already played this Drop. Use your saved picks.",
  INVALID_PICKS: "Please choose one valid answer for every question.",
  INVITE_EXPIRED: "This invitation has expired.",
};
class FriendError extends Error {
  constructor(readonly code: string) {
    super(errors[code] ?? "That action could not be completed. Try again.");
  }
}
async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/v1/friends${path}`, {
    cache: "no-store",
    credentials: "include",
    signal: AbortSignal.timeout(20000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new FriendError(result.error ?? "FAILED");
  return result;
}
function laneName(lane: string) {
  return lane.charAt(0).toUpperCase() + lane.slice(1);
}
function dayName(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
const statusText: Record<string, string> = {
  waiting: "Waiting for a friend",
  playing: "Picks are sealed until both finish",
  complete: "Ready to reveal",
  expired: "Link expired",
  revoked: "Invitation closed",
};

function ResultCard({ result }: { result: NonNullable<Detail["result"]> }) {
  const [notice, setNotice] = useState("");
  const headline =
    result.exact === 5
      ? "Two minds, five coincidences!"
      : result.score >= 65
        ? "You read the same page."
        : "Two different takes. One friendship.";
  const shareText = `${result.score}% alike on OmeTwin! ${result.exact} of five picks matched. Try Friend Compare at ${location.origin}/friends`;
  async function share() {
    try {
      if (navigator.share) await navigator.share({ text: shareText });
      else {
        await navigator.clipboard.writeText(shareText);
        setNotice("Score copied.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setNotice("Could not share. Try again.");
    }
  }
  function download() {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = colors.cream;
    ctx.fillRect(0, 0, 720, 720);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(50, 52, 632, 632);
    ctx.fillStyle = colors.paper;
    ctx.fillRect(42, 44, 632, 632);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 5;
    ctx.strokeRect(42, 44, 632, 632);
    ctx.fillStyle = colors.ink;
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OmeTwin · Friend Compare", 360, 118);
    ctx.fillStyle = colors.lavender;
    ctx.fillRect(100, 166, 520, 240);
    ctx.strokeRect(100, 166, 520, 240);
    ctx.fillStyle = colors.ink;
    ctx.font = "bold 116px sans-serif";
    ctx.fillText(`${result.score}%`, 360, 322);
    ctx.font = "bold 25px sans-serif";
    ctx.fillText("SAME PAGE SCORE", 360, 371);
    ctx.font = "bold 35px sans-serif";
    ctx.fillText(`${result.exact} of 5 shared picks`, 360, 475);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < result.exact ? colors.mint : colors.sun;
      ctx.fillRect(235 + i * 50, 520, 35, 35);
      ctx.strokeRect(235 + i * 50, 520, 35, 35);
    }
    ctx.font = "22px sans-serif";
    ctx.fillStyle = colors.ink;
    ctx.fillText("Somewhere, someone thinks like you.", 360, 618);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ometwin-friend-score.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }
  return (
    <div className="space-y-4">
      <section className={paper + " !bg-sun/40 text-center space-y-3"}>
        <div className="flex justify-center gap-2">
          <DeskSketch kind="match" className="size-14 -rotate-6" />
          <DeskSketch kind="match" className="size-14 rotate-6" />
        </div>
        <h2 className="font-display font-extrabold text-2xl">{headline}</h2>
        <div className="inline-block rounded-l border-2 border-ink bg-paper shadow-sticker px-8 py-4">
          <p className="font-display font-extrabold text-6xl tabular-nums">{result.score}%</p>
          <p className="font-bold text-sm">Same page score</p>
        </div>
        <div
          className="flex justify-center gap-2"
          aria-label={`${result.exact} of 5 exact matches`}
        >
          {result.rows.map((row, i) => (
            <span
              key={i}
              className={
                "size-9 border-2 border-ink rounded-m grid place-items-center font-extrabold " +
                (row.similarity === 100
                  ? "bg-mint"
                  : row.similarity > 0
                    ? "bg-lavender"
                    : "bg-paper")
              }
            >
              {row.similarity === 100 ? <Check size={19} /> : i + 1}
            </span>
          ))}
        </div>
        <p className="font-bold">
          {result.exact} of five identical picks. Every difference is a conversation starter.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button onClick={share} className={deskAction + " !bg-mint"}>
            <Share2 size={17} /> Share score
          </button>
          <button onClick={download} className={deskAction}>
            <Download size={17} /> Save score card
          </button>
        </div>
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
      </section>
      <section className={paper + " space-y-3"}>
        <h2 className="font-display text-xl font-extrabold">The five little differences</h2>
        {result.rows.map((row, i) => (
          <article key={i} className="rounded-m bg-cream border-2 border-ink p-3 space-y-2">
            <div className="flex items-start gap-2">
              <span className="shrink-0 font-display font-bold">{i + 1}.</span>
              <h3 className="font-display font-bold flex-1 min-w-0">{row.question}</h3>
              <span
                className={
                  "shrink-0 rounded-pill border border-ink px-2 py-1 text-xs font-bold " +
                  (row.similarity === 100
                    ? "bg-mint"
                    : row.similarity > 0
                      ? "bg-lavender"
                      : "bg-paper")
                }
              >
                {row.similarity === 100 ? "Matched" : row.similarity > 0 ? "Overlap" : "Different"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="p-2 rounded-m bg-paper border-2 border-dashed border-ink min-w-0 break-words">
                <p className="text-xs font-bold text-muted">You</p>
                {row.yours}
              </div>
              <div className="p-2 rounded-m bg-paper border-2 border-dashed border-ink min-w-0 break-words">
                <p className="text-xs font-bold text-muted">Your friend</p>
                {row.theirs}
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

function FriendsInner() {
  const auth = useAuth(),
    router = useRouter(),
    params = useSearchParams();
  const id = params.get("id");
  const accountId = auth.account?.id;
  const { subscribe } = useChatLive();
  const [token, setToken] = useState(""),
    [preview, setPreview] = useState<Invite | null>(null),
    [data, setData] = useState<{ drops: Drop[]; comparisons: Summary[] } | null>(null),
    [detail, setDetail] = useState<Detail | null>(null),
    [link, setLink] = useState(""),
    [linkId, setLinkId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [age, setAge] = useState(false),
    [ageOpen, setAgeOpen] = useState(false),
    [revoke, setRevoke] = useState(false);
  const [index, setIndex] = useState(-1),
    [answers, setAnswers] = useState<AnswerPayload[]>([]);
  const generation = useRef(0);
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    setToken(hash.get("invite") ?? "");
  }, []);
  const handleError = useCallback((e: unknown) => {
    if (e instanceof FriendError && e.code === "AGE_CONFIRMATION_REQUIRED") setAge(true);
    else setError(e instanceof Error ? e.message : "Please try again.");
  }, []);
  const refresh = useCallback(async () => {
    if (!accountId) return;
    const seq = ++generation.current;
    try {
      if (token) {
        const opened = await request<Invite | Detail>("/open", { token, accept: false });
        if (seq !== generation.current) return;
        if (opened.status === "invited") {
          setPreview(opened as Invite);
          setDetail(null);
        } else {
          setToken("");
          router.replace(`/friends?id=${opened.id}`);
          setDetail(opened as Detail);
        }
      } else if (id) {
        const value = await request<Detail>(`/${id}`);
        if (seq !== generation.current) return;
        setDetail(value);
      } else {
        const list = await request<{ drops: Drop[]; comparisons: Summary[] }>("");
        if (seq !== generation.current) return;
        setData(list);
      }
      setAge(false);
      setError("");
    } catch (e) {
      if (seq === generation.current) {
        setDetail(null);
        setPreview(null);
        handleError(e);
      }
    }
  }, [accountId, id, token, router, handleError]);
  useEffect(() => {
    if (!detail?.replay_after) return;
    const delay = Math.max(0, Date.parse(detail.replay_after) - Date.now());
    const timer = window.setTimeout(() => void refresh(), delay + 1000);
    return () => window.clearTimeout(timer);
  }, [detail?.replay_after, refresh]);

  useEffect(() => {
    setDetail(null);
    setPreview(null);
    setIndex(-1);
    setAnswers([]);
    setError("");
    void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh]);
  useEffect(
    () =>
      subscribe((event) => {
        if (event.kind === "friend" && (!id || event.comparisonId === id)) void refresh();
      }),
    [subscribe, id, refresh]
  );
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  const action = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };
  const activeLink = linkId === detail?.id ? link : "";
  const newLink = (value: { id: string; token: string }) => {
    setLinkId(value.id);
    setLink(`${location.origin}/friends#invite=${value.token}`);
    setNotice("Invitation ready to share.");
    router.replace(`/friends?id=${value.id}`);
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(activeLink);
      setNotice("Private invitation copied.");
    } catch {
      setNotice("Select and copy the link below.");
    }
  };
  const shareLink = async () => {
    try {
      if (navigator.share)
        await navigator.share({
          title: "OmeTwin Friend Compare",
          text: "Think we answer alike? Try my five picks.",
          url: activeLink,
        });
      else await copyLink();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setNotice("Couldn't share. Use Copy link.");
    }
  };
  const submit = () =>
    void action(async () => {
      if (!detail) return;
      const next = await request<Detail>(`/${detail.id}`, { action: "submit", answers });
      setDetail(next);
      setIndex(-1);
      setAnswers([]);
    });
  if (detail && index >= 0 && index < detail.questions.length) {
    const q = detail.questions[index]!;
    return (
      <QuestionScreen
        key={q.id}
        question={q}
        totalQuestions={5}
        currentIndex={index}
        currentAnswer={answers.find((a) => a.question_id === q.id)}
        answers={answers}
        onAnswer={(a) =>
          setAnswers((previous) => [...previous.filter((p) => p.question_id !== a.question_id), a])
        }
        onNext={() => setIndex((i) => Math.min(5, i + 1))}
        onBack={() => setIndex((i) => Math.max(0, i - 1))}
        onExit={() => setIndex(-1)}
        onJumpToIndex={setIndex}
      />
    );
  }
  if (detail && index === 5)
    return (
      <>
        <ReviewScreen
          friendCompare
          questions={detail.questions}
          answers={answers}
          isSubmitting={busy}
          isOnline
          onJumpToQuestion={setIndex}
          onSubmit={submit}
          onBack={() => setIndex(4)}
        />
        {error && (
          <p
            role="alert"
            className="fixed bottom-4 left-4 right-4 z-50 rounded-m border-2 border-ink bg-paper p-3 text-ink"
          >
            {error}
          </p>
        )}
      </>
    );
  return (
    <main className="max-w-3xl mx-auto p-3 sm:p-6 space-y-5 text-ink min-h-screen">
      <header className="flex gap-3 items-center">
        <Link
          href={id || token ? "/friends" : "/"}
          onClick={() => {
            setToken("");
            setLink("");
          }}
          aria-label="Back"
          className={deskAction + " !px-3"}
        >
          <ArrowLeft size={20} />
        </Link>
        <DeskSketch kind="match" className="size-11 -rotate-6" />
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Friend Compare</h1>
          <p className="text-sm text-muted">Five picks. Two familiar minds.</p>
        </div>
      </header>
      <Link href="/games/mind-sprint" className={deskAction + " !bg-sun"}>
        Race a friend in Mind Sprint <ArrowRight size={18} />
      </Link>
      <Link href="/games/party" className={deskAction + " !bg-lavender"}>
        Open a Friends Room <ArrowRight size={18} />
      </Link>
      {error && (
        <div role="alert" className={paper + " !bg-coral/20 text-sm font-bold"}>
          {error}
          <button className={deskAction + " mt-2"} onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}
      {auth.isLoading ? (
        <p role="status">Opening your comparison…</p>
      ) : !auth.account ? (
        <section className={paper + " text-center space-y-4"}>
          <DeskSketch kind="match" className="size-16 mx-auto -rotate-6" />
          <h2 className="text-xl font-display font-extrabold">Do you think alike?</h2>
          <p>
            Sign in to open a private invitation or challenge a friend. Your answers stay sealed
            until both of you finish.
          </p>
          <button className={deskAction + " !bg-mint mx-auto"} onClick={auth.openLoginModal}>
            Sign in with Google
          </button>
        </section>
      ) : age ? (
        <section className={paper + " space-y-3"}>
          <h2 className="font-display font-extrabold">An adults-only game</h2>
          <button className={deskAction + " !bg-mint"} onClick={() => setAgeOpen(true)}>
            Confirm your age
          </button>
        </section>
      ) : preview ? (
        <section className={paper + " !bg-lavender space-y-4 text-center"}>
          <DeskSketch kind="match" className="size-16 mx-auto" />
          <h2 className="font-display text-2xl font-extrabold">
            A friend sealed five picks for you.
          </h2>
          <p>
            {laneName(preview.lane)} · {dayName(preview.date)}
          </p>
          <p>
            Your own answers will be revealed to this friend only after you both finish. You can
            close the comparison at any time.
          </p>
          <button
            className={deskAction + " !bg-mint mx-auto"}
            disabled={busy}
            onClick={() =>
              void action(async () => {
                const value = await request<Detail>("/open", { token, accept: true });
                setPreview(null);
                setToken("");
                router.replace(`/friends?id=${value.id}`);
                setDetail(value);
              })
            }
          >
            Accept private invitation <ArrowRight size={18} />
          </button>
        </section>
      ) : detail ? (
        <>
          <section className={paper + " flex flex-wrap items-center justify-between gap-3"}>
            <div>
              <p className="font-bold text-sm">
                {laneName(detail.lane)} · {dayName(detail.date)}
              </p>
              <p className="text-xs text-muted">
                {statusText[detail.status] ?? "Private comparison"}
              </p>
            </div>
            {detail.status !== "revoked" && (
              <button
                className={deskAction + " text-xs"}
                disabled={busy}
                onClick={() => setRevoke(true)}
              >
                Close comparison
              </button>
            )}
          </section>
          {detail.result ? (
            <ResultCard result={detail.result} />
          ) : detail.status === "expired" ? (
            <section className={paper}>
              <p>That invitation has expired.</p>
            </section>
          ) : detail.role === "owner" ? (
            <section className={paper + " space-y-4"}>
              <div className="flex gap-3 items-center">
                <DeskSketch kind="match" className="size-14 -rotate-6" />
                <div>
                  <h2 className="font-display font-extrabold text-xl">Your five are sealed.</h2>
                  <p className="text-sm text-muted">
                    {detail.status === "waiting"
                      ? "Send this one-use invitation to a friend."
                      : "Your friend has joined. You’ll see the result when their picks are in."}
                  </p>
                </div>
              </div>
              {detail.status === "waiting" &&
                (activeLink ? (
                  <>
                    <input
                      readOnly
                      value={activeLink}
                      aria-label="Private invitation link"
                      className="w-full min-h-11 border-2 border-ink rounded-m bg-cream px-3"
                      onFocus={(e) => e.target.select()}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button className={deskAction + " !bg-mint"} onClick={copyLink}>
                        <Copy size={17} />
                        Copy invite
                      </button>
                      <button className={deskAction} onClick={shareLink}>
                        <Share2 size={17} />
                        Share invite
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    className={deskAction}
                    disabled={busy}
                    onClick={() =>
                      void action(async () =>
                        newLink(await request(`/${detail.id}`, { action: "rotate" }))
                      )
                    }
                  >
                    Replace invitation link
                  </button>
                ))}
              <p className="text-xs text-muted flex gap-2">
                <Lock size={16} /> Only the first eligible signed-in friend can join. Your answers
                stay hidden.
              </p>
            </section>
          ) : detail.replay_after ? (
            <section className={paper + " space-y-4 text-center"}>
              <Lock className="mx-auto" size={28} />
              <h2 className="font-display text-xl font-extrabold">This Drop is still open</h2>
              <p>Play the public Drop to use your sealed picks, or come back after 7 AM IST for the private replay.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href={`/?lane=${encodeURIComponent(detail.lane)}`} className={deskAction + " !bg-mint"}>Play the Daily Drop</Link>
                <button className={deskAction} onClick={() => void refresh()}>Check again</button>
              </div>
            </section>
          ) : (
            <section className={paper + " space-y-4 text-center"}>
              <DeskSketch kind="match" className="size-14 mx-auto -rotate-6" />
              <h2 className="font-display font-extrabold text-xl">Make your five picks.</h2>
              <p>Play at your own pace. Your friend has already finished.</p>
              {detail.saved ? (
                <button
                  className={deskAction + " !bg-mint mx-auto"}
                  disabled={busy}
                  onClick={() =>
                    void action(async () =>
                      setDetail(await request(`/${detail.id}`, { action: "saved" }))
                    )
                  }
                >
                  Reveal using my saved picks <Sparkles size={17} />
                </button>
              ) : (
                <button
                  className={deskAction + " !bg-mint mx-auto"}
                  disabled={busy}
                  onClick={() => {
                    setIndex(0);
                    setAnswers([]);
                  }}
                >
                  Play the private five <ArrowRight size={17} />
                </button>
              )}
              <p className="text-xs text-muted">
                This is a private comparison. No public match, streak or rarity score changes.
              </p>
            </section>
          )}
          <Link
            href="/friends"
            onClick={() => {
              setLink("");
            }}
            className={deskAction}
          >
            Compare another Drop
          </Link>
        </>
      ) : data ? (
        <>
          <section className={paper + " !bg-sun/40 flex gap-3 items-center"}>
            <DeskSketch kind="match" className="size-16 -rotate-6 shrink-0" />
            <div>
              <h2 className="font-display text-xl font-extrabold">
                How well do you really know each other?
              </h2>
              <p className="text-sm">
                Choose a Drop you&apos;ve completed. Your friend can answer it in their own time.
              </p>
            </div>
          </section>
          <section className={paper + " space-y-3"}>
            <h2 className="font-display text-xl font-extrabold">Send a private invitation</h2>
            {data.drops.length ? (
              data.drops.map((drop) => (
                <div
                  key={drop.id}
                  className="flex flex-wrap items-center gap-2 border-b-2 border-dashed border-ink pb-3 last:border-0 last:pb-0"
                >
                  <DeskSketch
                    kind={drop.lane === "memes" ? "memes" : "everyday"}
                    className="size-10 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-bold">{laneName(drop.lane)}</p>
                    <p className="text-xs text-muted">{dayName(drop.date)}</p>
                  </div>
                  <button
                    className={deskAction + " text-sm !bg-mint"}
                    disabled={busy}
                    onClick={() =>
                      void action(async () => newLink(await request("", { dropId: drop.id })))
                    }
                  >
                    Invite friend <ArrowRight size={16} />
                  </button>
                </div>
              ))
            ) : (
              <div className="space-y-3">
                <p>Play one Daily Drop to start your first comparison.</p>
                <Link href="/" className={deskAction + " !bg-mint"}>
                  Play today&apos;s five
                </Link>
              </div>
            )}
          </section>
          <section className={paper + " space-y-3"}>
            <h2 className="font-display font-extrabold text-xl">Shared memories</h2>
            {data.comparisons.length ? (
              data.comparisons.map((c) => (
                <Link
                  href={`/friends?id=${c.id}`}
                  key={c.id}
                  className={
                    "flex items-center gap-3 p-3 border-2 border-ink rounded-m sticker-press min-h-11 " +
                    (c.status === "complete" ? "bg-mint/30" : "bg-cream")
                  }
                >
                  <DeskSketch kind="history" className="size-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold">
                      {laneName(c.lane)} · {dayName(c.date)}
                    </p>
                    <p className="text-xs text-muted">
                      {statusText[c.status]} ·{" "}
                      {c.role === "owner" ? "You invited" : "Friend invited you"}
                    </p>
                  </div>
                  {c.score != null && <span className="font-extrabold">{c.score}%</span>}
                  <ArrowRight size={18} />
                </Link>
              ))
            ) : (
              <p className="text-sm text-muted">Your comparisons will collect here.</p>
            )}
          </section>
        </>
      ) : (
        <p role="status">Opening your friend desk…</p>
      )}
      {notice && (
        <p role="status" className={paper + " text-sm font-bold"}>
          {notice}
        </p>
      )}
      <AgeGateModal
        open={ageOpen}
        onOpenChange={setAgeOpen}
        onUnder18={() => {
          setAgeOpen(false);
          setError("OmeTwin is for adults aged 18 or older.");
        }}
        onConfirm={async () => {
          await api.identity.createGuest();
          setAdultConfirmed();
          setAgeOpen(false);
          await refresh();
        }}
        confirmLabel="Confirm and continue"
      />
      <ResponsiveDialog
        open={revoke}
        onOpenChange={setRevoke}
        title="Close this comparison?"
        deskArt="match"
      >
        <p className="text-sm mb-4">
          The invitation and shared results will no longer be available to either of you.
        </p>
        <button
          disabled={busy}
          className={deskAction + " !bg-coral w-full justify-center"}
          onClick={() =>
            void action(async () => {
              if (!detail) return;
              await request(`/${detail.id}`, { action: "revoke" });
              setRevoke(false);
              setDetail(null);
              setLink("");
              router.replace("/friends");
            })
          }
        >
          Close comparison
        </button>
      </ResponsiveDialog>
    </main>
  );
}

export default function FriendsPage() {
  return (
    <Suspense fallback={<p className="p-5">Opening Friend Compare…</p>}>
      <FriendsInner />
    </Suspense>
  );
}
