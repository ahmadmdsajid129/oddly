"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { browserSubscription } from "@/lib/push";
import { PuzzleBoard } from "@/components/tickets/Games";
import { Book } from "@/components/tickets/Book";
import type { TicketState, AnswerPayload } from "@oddly/shared";
import { QuestionScreen, type QuestionData } from "@/components/play/QuestionScreen";
import { ReviewScreen } from "@/components/play/ReviewScreen";
import { useAuth } from "@/components/providers/AuthProvider";
import { useChatLive } from "@/components/providers/ChatLiveProvider";
import { CHAT_STICKERS } from "@/components/orbit/ExpressionTray";
import { Button } from "@/components/ui/Button";
import { FinalCoincidenceCard } from "@/components/orbit/FinalCoincidenceCard";
import type { FinalCoincidence } from "@oddly/shared";
import { AgeGateModal } from "@/components/play/AgeGateModal";
import { api } from "@/lib/api";
import { setAdultConfirmed } from "@/lib/play-state";
import { privateLiveExample } from "@oddly/shared/engine";
import { LiveRoom } from "../../games/workshop/[id]/LiveRoom";
const testProject=privateLiveExample();
type Board = {
  pushKey?: string;
  alerts?: boolean;
  tickets?: TicketState;
  me: string;
  day: number;
  lane: string;
  locked: boolean;
  submitted: boolean;
  questions: QuestionData[];
  result: null | { partner: string; score: number; mutual: boolean; reason: string };
  kept?: boolean;
  orbit?: boolean;
  sixth: string[];
  sixthChoice?: number;
  same: boolean | null;
  trial: { prompt_text: string; option_a: string; option_b: string }[];
  answered: boolean;
  attempts: number;
  mark: number;
  unlocked: boolean;
  confirmed: boolean;
  ready: boolean;
  messages: { from: string; key: string; body?: string }[];
  trustLevel?: number;
  safetyRestriction?: {strikes:number;untilDay:number;permanent:boolean}|null;
  coincidence?: FinalCoincidence;
  partner?: { nickname: string; region: string };
  shared?: boolean;
  qualifying?: boolean;
  textConsent?: boolean;
  peerTextConsent?: boolean;
  phrases?: Record<string, string>;
  wrapped: { days: number; plays: number; pairs: number }[];
  puzzle: string[];
  played: boolean;
  flowers: number;
  capsules: { from: string; choice: number }[];
  sealed: boolean;
  guessed: boolean;
  streak: number;
  sync: number | null;
  accuracy?:number|null;
  syncConfidence?:string;
  rounds: number;
  stamps: string[];
  repeats: number;
};
const paper = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker p-5 space-y-4";
const title = "font-display text-xl font-extrabold";
const wishes = ["A quiet morning", "A new adventure"];
export default function PrivateDrop({ params }: { params: { id: string } }) {
  const auth = useAuth();
  const [liveOpen,setLiveOpen]=useState(false), [liveBusy,setLiveBusy]=useState(false);
  const liveEndpoint="/v1/qa/"+params.id+"/engine";
  const [b, set] = useState<Board>(),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [idx, jump] = useState(-1);
  const [answers, answer] = useState<AnswerPayload[]>([]);
  const [chatText, setChatText] = useState("");
  const [safetyNotice, setSafetyNotice] = useState("");
  const [ageRequired, setAgeRequired] = useState(false);
  const [ageOpen, setAgeOpen] = useState(false);
  const [under18, setUnder18] = useState(false);
  const writing = useRef(false),
    refreshPending = useRef(false),
    seq = useRef(0),
    day = useRef(0);
  const account = auth.account?.id;
  const { connected, subscribe } = useChatLive();
  const call = useCallback(
    async (action = "join", extra = {}): Promise<boolean> => {
      if (!account) return false;
      if (writing.current) {
        if (action === "join") refreshPending.current = true;
        return false;
      }
      const v = ++seq.current;
      if (action !== "join") {
        writing.current = true;
        setBusy(true);
      }
      if (action === "message") setSafetyNotice("");
      try {
        const res = await fetch("/v1/qa/" + params.id, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ day: day.current, action, ...extra }),
          cache: "no-store",
          credentials: "include",
          signal: AbortSignal.timeout(20000),
        });
        const data = await res.json();
        if (v !== seq.current) return false;
        if (!res.ok) {
          if (action === "join") set(undefined);
          setAgeRequired(
            res.status === 403 &&
              (data.code === "AGE_CONFIRMATION_REQUIRED" || /age check/i.test(data.message ?? ""))
          );
          if (action === "message" && data.code === "QA_CHAT_SAFETY") {
            setSafetyNotice(data.message);
            return false;
          }
          throw Error(data.message || "Refresh the private run.");
        }
        if (day.current !== data.day || action === "submit") {
          jump(-1);
          answer([]);
        }
        day.current = data.day;
        set(data);
        setAgeRequired(false);
        fail("");
        return true;
      } catch (e) {
        if (v === seq.current) fail(e instanceof Error ? e.message : "Try again.");
        return false;
      } finally {
        if (action !== "join") {
          writing.current = false;
          setBusy(false);
          if (refreshPending.current) {
            refreshPending.current = false;
            void call();
          }
        }
      }
    },
    [params.id, account]
  );
  useEffect(() => {
    set(undefined);
    setAgeRequired(false);
    setUnder18(false);
    setSafetyNotice("");
    answer([]);

    jump(-1);
    day.current = 0;
    if (!account) return;
    void call();
    return () => {
      ++seq.current;
    };
  }, [call, account]);
  useEffect(() => {
    if (!account) return;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribe((event) => {
      if (event.kind === "connected" || (event.kind === "qa" && event.roomId === params.id)) {
        if (!debounce)
          debounce = setTimeout(() => {
            debounce = undefined;
            void call();
          }, 60);
      }
    });
    return () => {
      stop();
      clearTimeout(debounce);
    };
  }, [call, account, subscribe, params.id]);
  useEffect(() => {
    if (!account) return;
    if (connected) void call();
    const timer = setInterval(
      () => {
        if (!document.hidden) void call();
      },
      connected ? 60_000 : 12_000
    );
    return () => {
      clearInterval(timer);
    };
  }, [call, account, connected]);
  const [testNote, setNote] = useState("");
  const [testingPush, setTestingPush] = useState(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | undefined>();
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.data?.room === "/qa/" + params.id && typeof e.data?.notice === "string") {
        clearTimeout(pushTimer.current);
        setNote("Browser displayed: " + e.data.notice);
      }
    };
    navigator.serviceWorker?.addEventListener("message", receive);
    return () => {
      clearTimeout(pushTimer.current);
      navigator.serviceWorker?.removeEventListener("message", receive);
    };
  }, [params.id]);
  async function testPush() {
    if (!b?.pushKey || testingPush || writing.current) return;
    clearTimeout(pushTimer.current);
    setTestingPush(true);
    try {
      setNote("Preparing a test notification…");
      const sub = await browserSubscription(b.pushKey);
      setNote("Waiting for browser confirmation…");
      pushTimer.current = setTimeout(() => {
        setNote("No browser confirmation yet. Check notification settings, then retry.");
      }, 25000);
      if (!(await call("pushTest", { device: sub.toJSON() }))) {
        clearTimeout(pushTimer.current);
        setNote("The test notification could not be sent. Please retry.");
      }
    } catch {
      clearTimeout(pushTimer.current);
      setNote("Unable to subscribe. Check notification permission in your browser.");
    } finally {
      setTestingPush(false);
    }
  }
  const tickets = b?.tickets;
  const sendTicket = (payload: Record<string, unknown>) =>
    void call("ticket", {
      ticket: payload.action === "open" ? payload : { ...payload, day: tickets?.puzzle.day },
    });
  const page = tickets?.pages[0];
  if(liveOpen&&account)return <LiveRoom project={testProject} attemptId={params.id} qaEndpoint={liveEndpoint} onExit={()=>setLiveOpen(false)}/>;
  const heading = (
    <header className="flex items-center justify-between gap-2 flex-wrap">
      <a href="/" className="font-display font-extrabold min-h-[44px] inline-flex items-center">
        ← Today
      </a>
      <span className="rounded-pill bg-sun text-ink px-3 py-1 font-bold text-sm">
        Private QA {b && " · " + b.me + " · Day " + b.day}
      </span>
      {account && (
        <Button variant="secondary" size="sm" onClick={() => call()}>
          Refresh
        </Button>
      )}
      {account && b && <Button variant="secondary" size="sm" disabled={liveBusy} onClick={async()=>{
        setLiveBusy(true);
        try{
          const r=await fetch(liveEndpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({join:true}),credentials:"include"});
          if(!r.ok)throw Error((await r.json()).message??"Private live game unavailable.");
          setLiveOpen(true);
        }catch(e){fail((e as Error).message);}finally{setLiveBusy(false);}
      }}>Join private live game</Button>}
      {account && b?.pushKey && (
        <div className="basis-full flex flex-wrap gap-2 items-center text-sm">
          <Button variant="secondary" size="sm" disabled={busy || testingPush} onClick={testPush}>
            {b.alerts ? "Send test push" : "Enable QA alerts and test"}
          </Button>
          {b.alerts && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || testingPush}
              onClick={() => {
                clearTimeout(pushTimer.current);
                setNote("");
                void call("pushOff");
              }}
            >
              Stop QA alerts
            </Button>
          )}
          <p role="status">{testNote || "Private alerts expire with this run."}</p>
        </div>
      )}
    </header>
  );
  const warning = error && (
    <p className="p-3 font-bold" role="alert">
      {error}
    </p>
  );
  if (!b || !account)
    return (
      <main className="max-w-xl mx-auto p-5 space-y-5">
        {heading}
        <section className={paper}>
          <h1 className={title}>Your private Drop</h1>
          <p>Only invited Google accounts aged 18 or older can play.</p>
          {!ageRequired && warning}
          {auth.isLoading ? (
            "Checking sign-in…"
          ) : !account ? (
            <Button onClick={() => auth.openLoginModal()}>Sign in with Google</Button>
          ) : ageRequired ? (
            under18 ? (
              <p role="status">OmeTwin is for adults aged 18 or older.</p>
            ) : (
              <Button onClick={() => setAgeOpen(true)}>Confirm your age</Button>
            )
          ) : !error ? (
            "Checking your invitation…"
          ) : null}
        </section>
        <AgeGateModal
          open={ageOpen}
          confirmLabel="Confirm and join private Drop"
          onOpenChange={setAgeOpen}
          onUnder18={() => {
            setAgeOpen(false);
            setUnder18(true);
          }}
          onConfirm={async () => {
            await api.identity.createGuest();
            setAdultConfirmed();
            setAgeOpen(false);
            await call();
          }}
        />
      </main>
    );
  if (!b.submitted && !b.locked && idx >= 0) {
    const q = b.questions[idx];
    return (
      <>
        {warning}
        {q ? (
          <QuestionScreen
            question={q}
            totalQuestions={5}
            currentIndex={idx}
            answers={answers}
            currentAnswer={answers.find((a) => a.question_id === q.id)}
            onAnswer={(a) =>
              answer((prev) => [...prev.filter((x) => x.question_id !== a.question_id), a])
            }
            onNext={() => jump(idx + 1)}
            onBack={() => jump(idx - 1)}
            onExit={() => jump(-1)}
            onJumpToIndex={jump}
          />
        ) : (
          <ReviewScreen
            questions={b.questions}
            answers={answers}
            isSubmitting={busy}
            isOnline
            onJumpToQuestion={jump}
            onSubmit={() => call("submit", { answers })}
            onBack={() => jump(4)}
          />
        )}
      </>
    );
  }
  const options = (list: string[], action: string) => (
    <div className="flex flex-wrap gap-3">
      {list.map((item, choice) => (
        <Button
          key={item}
          disabled={busy}
          variant="secondary"
          onClick={() => call(action, { choice })}
        >
          {item}
        </Button>
      ))}
    </div>
  );
  return (
    <main className="mx-auto max-w-5xl p-5 space-y-5 text-ink">
      {heading}
      {warning}
      <p className="text-sm">
        Private practice · {b.lane} · Test results stay out of public stats and disappear when this
        run ends.
      </p>
      <section className={paper + " text-center max-w-lg mx-auto"}>
        <h2 className={title}>Hidden Twin &middot; Private day {b.day}</h2>
        {!tickets ? (
          <Button disabled={busy} onClick={() => sendTicket({ action: "open" })}>
            Open private tickets
          </Button>
        ) : (
          <>
            {page?.route === null && (
              <PuzzleBoard
                key={b.day}
                board={tickets.puzzle}
                busy={busy}
                storage={"ot:qa:" + params.id + ":" + b.me + ":" + b.day}
                onPlay={(proof) => sendTicket({ action: "move", proof })}
              />
            )}
            {tickets.cooldown && <p>Pause briefly before another move.</p>}
            <Book state={tickets} busy={busy} send={sendTicket} privateRun />
            {page?.route != null && (
              <p className="text-sm">
                Private rooms hold up to 20 testers, so every solve gets Early Explorer. Public
                rarity starts at 100 solves.
              </p>
            )}
          </>
        )}
      </section>
      <div className="grid md:grid-cols-2 gap-5 items-start">
        <section className={paper}>
          <h1 className="font-display font-extrabold text-3xl">
            {!b.submitted
              ? b.locked
                ? "Drop closed"
                : "Play five together"
              : b.result
                ? b.result.mutual
                  ? "Mutual Twin"
                  : "Closest so far"
                : b.locked
                  ? "No eligible pair"
                  : "Waiting for another player"}
          </h1>
          {!b.submitted && !b.locked && <Button onClick={() => jump(0)}>Start private Drop</Button>}
          {b.result && (
            <>
              <p className={title}>
                {b.me} {b.result.mutual ? "↔" : "→"} {b.result.partner} ·{" "}
                {Math.round(b.result.score * 100)}%
              </p>
              {!b.locked ? (
                <p>Ask the admin to lock the run once everyone has played.</p>
              ) : !b.result.mutual ? (
                <p>This match is one-way. Try another private day.</p>
              ) : !b.orbit ? (
                <Button disabled={busy || b.kept} onClick={() => call("keep")}>
                  {b.kept ? "Waiting for their Keep" : "Keep this Twin"}
                </Button>
              ) : (
                <p>Both kept · Your Orbit is open.</p>
              )}
            </>
          )}
          {b.stamps.length > 0 && <p>Passport · {b.stamps.join(" · ")}</p>}
          {b.repeats > 0 && <p>Previous meetings · {b.repeats}</p>}
          {b.wrapped.map((w) => (
            <p key={w.days} className="text-sm">
              {w.days} days · {w.plays} Drops · {w.pairs} mutual pairs
            </p>
          ))}
        </section>
        {b.submitted && (
          <section className={paper}>
            <h2 className={title}>The sixth question</h2>
            <p>{b.sixth[0]}</p>
            {b.sixthChoice === undefined ? (
              options(b.sixth.slice(1), "sixth")
            ) : (
              <p>
                {b.sixth[b.sixthChoice + 1]} ·{" "}
                {b.same === null ? "Sealed" : b.same ? "You agreed" : "Different picks"}
              </p>
            )}
          </section>
        )}
        {b.orbit && (
          <>
            <section className={paper + " md:col-span-2"}>
              <h2 className={title}>{b.partner?.nickname || "Your Twin"}</h2>
              <p className="text-xs text-muted">{b.partner?.region || "Region unavailable"}</p>
              {b.coincidence && (
                <FinalCoincidenceCard
                  challenge={b.coincidence}
                  busy={busy}
                  onSeal={(answer, guessChoice) =>
                    void call("coincidence", { answer, guessChoice, consentEnabled: true })
                  }
                />
              )}
              {!b.ready && (
                <p className="text-sm font-bold">Complete the Final Coincidence to open chat.</p>
              )}
              <div
                className="rounded-m border-2 border-ink bg-cream p-3 space-y-2 max-h-80 overflow-y-auto"
                role="log"
                aria-label="Private chat messages"
              >
                {b.messages.map((m, i) => (
                  <div
                    key={i}
                    className={"flex " + (m.from === b.me ? "justify-end" : "justify-start")}
                  >
                    <p
                      className={
                        "max-w-[85%] border-2 border-ink rounded-m p-3 break-words " +
                        (m.from === b.me ? "bg-lavender" : "bg-paper")
                      }
                    >
                      <span className="text-xs block font-bold">{m.from}</span>
                      {m.body || CHAT_STICKERS.find((s) => s.key === m.key)?.emoji}
                    </p>
                  </div>
                ))}
                {!b.messages.length && (
                  <p className="text-sm text-muted">Send a sticker to say hello.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {CHAT_STICKERS.map((s) => (
                  <Button
                    key={s.key}
                    aria-label={"Send " + s.label}
                    disabled={busy}
                    onClick={() =>
                      void call("message", { messageKind: "sticker", messageValue: s.key })
                    }
                  >
                    {s.emoji}
                  </Button>
                ))}
              </div>
              {b.ready && (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(b.phrases ?? {}).map(([key, label]) => (
                    <Button
                      key={key}
                      disabled={busy}
                      variant="secondary"
                      onClick={() =>
                        void call("message", { messageKind: "phrase", messageValue: key })
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              )}
              {b.safetyRestriction&&(b.safetyRestriction.permanent||b.safetyRestriction.untilDay>b.day)&&<p role="alert" className="text-sm font-bold">Private test restriction · {b.safetyRestriction.permanent?"Permanent":`Until private day ${b.safetyRestriction.untilDay}`} · {b.safetyRestriction.strikes} simulated strikes.</p>}
              {safetyNotice && <p role="alert" className="text-sm font-bold">{safetyNotice}</p>}
              {b.trustLevel === 2 && !b.safetyRestriction?.permanent && !(b.safetyRestriction&&b.safetyRestriction.untilDay>b.day) && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (chatText.trim()) {
                      void call("message", { messageKind: "text", messageValue: chatText.trim() });
                      setChatText("");
                    }
                  }}
                >
                  <label htmlFor="qa-chat" className="sr-only">
                    QA message
                  </label>
                  <input
                    id="qa-chat"
                    value={chatText}
                    maxLength={80}
                    onChange={(e) => setChatText(e.target.value)}
                    className="min-h-11 border-2 border-ink rounded-m px-3 flex-1 min-w-0 bg-paper"
                  />
                  <Button disabled={busy || !chatText.trim()}>Send QA message</Button>
                </form>
              )}
              {b.ready && (
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() => void call("textConsent", { consentEnabled: !b.textConsent })}
                >
                  {b.textConsent ? "Pause QA text chat" : "Resume QA text chat"}
                </Button>
              )}
              <p className="text-sm">
                {b.streak} consecutive days · {b.rounds} predictions ·{" "}
                {b.accuracy!=null?Math.round(b.accuracy*100)+"% personal accuracy · ":""}
                {b.sync === null
                  ? "Shared Sync developing"
                  : Math.round(b.sync * 100) + "% shared Sync"+(b.syncConfidence==="developing"?" · Developing":"")}
              </p>
            </section>
            <section className={paper}>
              <h2 className={title}>Garden · {b.flowers} flowers</h2>
              <p>
                {b.puzzle[1]} · {b.puzzle[2]}
              </p>
              {b.played ? "Pick recorded" : options(b.puzzle.slice(3), "garden")}
              <h3 className={title}>Guess their sixth pick</h3>
              {b.guessed ? "Prediction saved" : options(b.sixth.slice(1), "guess")}
              <h3 className={title}>Open in seven days</h3>
              {b.sealed ? "Capsule sealed" : options(wishes, "capsule")}
              {b.capsules.map((c, i) => (
                <p key={i}>
                  {c.from} · {wishes[c.choice]}
                </p>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
