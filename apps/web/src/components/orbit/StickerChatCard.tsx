"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHAT_STICKERS } from "./ExpressionTray";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { Flag, ShieldCheck, Send, MapPin, MoreHorizontal, Smile, CheckCheck } from "lucide-react";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { ProceduralAvatar } from "./ProceduralAvatar";
import { FinalCoincidenceCard } from "./FinalCoincidenceCard";
import { useChatLive } from "@/components/providers/ChatLiveProvider";
import type { FinalCoincidence } from "@oddly/shared";

type Message = {
  id: string;
  sequence: string;
  from_me: boolean;
  expression_key: string;
  kind: string;
  body: string | null;
  created_at: string;
  read: boolean;
};
type Conversation = {
  level: number;
  coincidence?: FinalCoincidence | null;
  shortageAccepted?:boolean;
  questionId?:string|null;
  partner?: { nickname: string; region: string };
  shared: boolean;
  qualifying: boolean;
  chatReady: boolean;
  released: boolean;
  consent: boolean;
  peerConsent: boolean;
  coStreak: number;
  bestStreak: number;
  targetDays: number;
  streakStamps?: number[];
  restricted: boolean;
  restriction?: {strikes:number;muted_until:string|null;banned:boolean}|null;
  phrases: Record<string, string>;
  unread: number;
  hasMore: boolean;
  messages: Message[];
};
const errorLabels: Record<string, string> = {
  CHAT_RESTRICTED: "Sending is temporarily restricted.",
  TEXT_LOCKED: "Text conversation is still locked.",
  MESSAGE_REJECTED: "Message rejected for safety. Your account may be restricted.",
  SCREENING_UNAVAILABLE:"Text safety screening is temporarily unavailable. Try a sticker or preset message.",
  MESSAGE_HELD:"This message needs a safety review and was not delivered. You can send another message or a sticker.",
  LANGUAGE_REVIEW_REQUIRED:"This writing system needs review. You can use English, Hindi, Hinglish, or a sticker.",
  COINCIDENCE_CHANGED:"A new Final Coincidence is available. Refresh to see it.",
  RATE_LIMITED: "Take a short pause before sending again.",
  ORBIT_UNAVAILABLE: "This Orbit is no longer available.",
};

export function StickerChatCard({
  orbitId,
  partner,
}: {
  orbitId: string;
  partner: { nickname?: string; region: string };
}) {
  const [data, setData] = useState<Conversation | null>(null);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [report, setReport] = useState<string | null>(null);
  const [reason, setReason] = useState("harassment");
  const [block, setBlock] = useState(false);
  const [notice, setNotice] = useState("");
  const [closed, setClosed] = useState(false);
  const [tray, setTray] = useState(false);
  const [tools, setTools] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const wasReady = useRef(false);
  const readThrough = useRef("");
  const endpoint = "/v1/orbits/" + encodeURIComponent(orbitId) + "/conversation";
  const pending = useRef(false);
  const reading = useRef(false);
  const needsLoad = useRef(false);
  const mounted = useRef(true);
  const { connected, subscribe } = useChatLive();
  const generation = useRef(0);
  const retrySend = useRef<{ kind: string; value: string; requestId: string } | null>(null);
  const load = useCallback(async (): Promise<void> => {
    if (!mounted.current) return;
    if (pending.current || reading.current) {
      needsLoad.current = true;
      return;
    }
    reading.current = true;
    needsLoad.current = false;
    const seq = ++generation.current;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (seq !== generation.current) return;
      if (!response.ok) {
        if (response.status === 404 || response.status === 401) {
          setData(null);
          setOlder([]);
          setClosed(true);
        } else setError("Could not load the conversation. Retry shortly.");
        return;
      }
      const value = await response.json();
      if (seq !== generation.current) return;
      if (!value?.ok || !Array.isArray(value.messages)) {
        setError("Could not load the conversation.");
        return;
      }
      setData(value);
      setClosed(false);
      setError("");
    } catch {
      if (seq === generation.current) setError("Could not load the conversation. Retry shortly.");
    } finally {
      reading.current = false;
      if (needsLoad.current && !pending.current) void load();
    }
  }, [endpoint]);
  useEffect(() => {
    mounted.current = true;
    setData(null);
    setOlder([]);
    setHasOlder(true);
    setClosed(false);
    retrySend.current = null;
    void load();
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, [load]);
  useEffect(() => {
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribe((event) => {
      if (
        event.kind !== "qa" && event.kind !== "friend" && event.kind !== "game" && event.kind !== "duo" &&
        (event.kind === "connected" || event.orbitId === null || event.orbitId === orbitId)
      ) {
        if (!debounce)
          debounce = setTimeout(() => {
            debounce = undefined;
            void load();
          }, 60);
      }
    });
    return () => {
      clearTimeout(debounce);
      unsubscribe();
    };
  }, [load, subscribe, orbitId]);
  useEffect(() => {
    if (connected) void load();
    const timer = setInterval(
      () => {
        if (!document.hidden) void load();
      },
      connected ? 60_000 : 12_000
    );
    const resume = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load, connected]);
  const act = useCallback(
    async (command: Record<string, unknown>) => {
      if (pending.current) return false;
      generation.current++;
      pending.current = true;
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        });
        const result = await res.json();
        if (!res.ok) {
          setError(errorLabels[result.error] || "That action could not be completed.");
          if (["MESSAGE_REJECTED","CHAT_RESTRICTED","COINCIDENCE_CHANGED"].includes(result.error)) needsLoad.current=true;
          if (res.status === 404) {
            setData(null);
            setOlder([]);
            setClosed(true);
          }
          return false;
        }
        if (result.blocked) {
          setData(null);
          setOlder([]);
          setClosed(true);
          return true;
        }
        setData(result);
        return true;
      } catch {
        setError("Connection interrupted. Please try again.");
        return false;
      } finally {
        pending.current = false;
        setBusy(false);
        if (needsLoad.current) void load();
      }
    },
    [endpoint, load]
  );
  async function send(kind: string, value: string) {
    if (pending.current) return;
    if (retrySend.current?.kind !== kind || retrySend.current.value !== value)
      retrySend.current = { kind, value, requestId: crypto.randomUUID() };
    if (await act({ action: "send", ...retrySend.current })) {
      retrySend.current = null;
      follow.current = true;
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
      if (kind === "text") setText("");
    }
  }
  async function earlier() {
    const first = older[0] || data?.messages[0];
    if (!first || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch(endpoint + "?before=" + first.sequence, { cache: "no-store" });
      if (!response.ok) throw Error();
      const page = (await response.json()) as Conversation;
      const previousHeight = log.current?.scrollHeight ?? 0;
      const previousTop = log.current?.scrollTop ?? 0;
      follow.current = false;
      setOlder((previous) => [...page.messages, ...previous]);
      setHasOlder(page.hasMore);
      requestAnimationFrame(() => {
        if (log.current)
          log.current.scrollTop = previousTop + log.current.scrollHeight - previousHeight;
      });
    } catch {
      setError("Could not load earlier messages.");
    } finally {
      setBusy(false);
      pending.current = false;
      if (needsLoad.current) void load();
    }
  }
  const all = useMemo(() => {
    const unique = new Map(older.map((message) => [message.id, message]));
    for (const message of data?.messages ?? []) unique.set(message.id, message);
    return Array.from(unique.values());
  }, [older, data?.messages]);
  const latest = all[all.length - 1]?.sequence;
  useEffect(() => {
    if (log.current && data?.chatReady && !wasReady.current) log.current.scrollTop = 0;
    else if (log.current && follow.current) log.current.scrollTop = log.current.scrollHeight;
    wasReady.current = !!data?.chatReady;
  }, [latest, data?.chatReady]);
  useEffect(() => {
    if (
      !latest ||
      !data?.unread ||
      busy ||
      !follow.current ||
      document.hidden ||
      readThrough.current === latest
    )
      return;
    readThrough.current = latest;
    void act({ action: "read", through: latest });
  }, [latest, data?.unread, busy, act]);
  const nickname = data?.partner?.nickname || partner.nickname || "Your Twin";
  const regionCode = data?.partner?.region || partner.region;
  const region = /^[A-Z]{2}$/.test(regionCode)
    ? new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }).of(regionCode) ||
      regionCode
    : regionCode;
  return (
    <section
      id="conversation"
      className="scroll-mt-16 flex flex-col min-h-0 h-[calc(100dvh-148px)] sm:h-[calc(100dvh-180px)] min-h-[320px] rounded-l border-[2.5px] border-ink bg-paper shadow-sticker overflow-hidden"
    >
      <header className="relative z-10 flex items-center gap-3 p-3 sm:px-5 border-b-2 border-ink bg-paper">
        <ProceduralAvatar seed={orbitId} size={46} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display font-extrabold text-lg leading-tight truncate">{nickname}</h2>
          <p className="flex items-center gap-1 text-xs text-muted truncate">
            <MapPin size={14} className="shrink-0" /> {region || "Region unavailable"}
          </p>
        </div>
        <span
          className="text-[11px] font-bold flex items-center gap-1"
          aria-label={connected ? "Live updates connected" : "Messages syncing"}
        >
          <span
            className={
              "size-2 rounded-pill border border-ink " + (connected ? "bg-mint" : "bg-sun")
            }
          />
          {connected ? "Live" : "Syncing"}
        </span>
        <button
          type="button"
          aria-label="Conversation options"
          aria-expanded={tools}
          className={deskAction + " !px-2"}
          onClick={() => setTools(!tools)}
        >
          <MoreHorizontal size={22} />
        </button>
        {tools && data && (
          <div className="absolute top-full right-2 mt-2 z-20 max-w-[calc(100%-16px)] w-64 border-2 border-ink bg-paper rounded-m shadow-sticker p-2 space-y-2">
            <button
              className={deskAction + " w-full justify-start"}
              disabled={busy}
              onClick={async () => {
                if (await act({ action: "nudge" })) setNotice("Invitation sent to your Twin.");
                setTools(false);
              }}
            >
              Invite Twin back
            </button>
            {data.chatReady && data.released && (
              <button
                className={deskAction + " w-full justify-start"}
                disabled={busy}
                onClick={() => {
                  void act({ action: "consent", enabled: !data.consent });
                  setTools(false);
                }}
              >
                {data.consent ? "Pause text chat" : "Resume text chat"}
              </button>
            )}
            <button
              className={deskAction + " w-full justify-start"}
              onClick={() => {
                setTools(false);
                setBlock(true);
              }}
            >
              <ShieldCheck size={17} /> Block Twin
            </button>
          </div>
        )}
      </header>
      {closed ? (
        <p className="p-5 text-sm text-muted">This conversation is unavailable.</p>
      ) : !data ? (
        <div className="p-5 space-y-3">
          <p role="status">Opening your conversation…</p>
          {error && (
            <button type="button" className={deskAction} onClick={load}>
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          <div
            ref={log}
            role="log"
            aria-label="Conversation messages"
            aria-live="polite"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-cream px-3 sm:px-6 py-4 space-y-3"
            onScroll={() => {
              const el = log.current;
              if (el) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
            }}
          >
            {data.coincidence && !data.chatReady && data.released && (
              <FinalCoincidenceCard
                key={data.questionId??"legacy"}
                challenge={data.coincidence}
                busy={busy}
                onSeal={(answer, guess) =>
                  void act({ action: "coincidence", answer, guess, consent: true, questionId:data.questionId??undefined })
                }
              />
            )}
            {data.coincidence?.complete && (
              <FinalCoincidenceCard challenge={data.coincidence} busy={busy} onSeal={() => {}} />
            )}
            {!data.coincidence && !data.chatReady && data.released && (
              <section className="border-2 border-ink rounded-m bg-paper p-4 space-y-3">
                <p role="status" className="font-bold text-sm">{data.shortageAccepted?"Your agreement is saved. Waiting for your Twin.":"A fresh Final Coincidence is unavailable today. You can both agree to open chat now."}</p>
                {!data.shortageAccepted&&<button className={deskAction+" !bg-mint"} disabled={busy||data.restricted} onClick={()=>void act({action:"coincidence_shortage",consent:true})}>Agree to chat</button>}
              </section>
            )}
            {!data.released && (
              <p className="text-sm font-bold text-center">Text chat is temporarily unavailable.</p>
            )}
            {data.restricted&&<p role="alert" className="border-2 border-ink rounded-m bg-cream p-3 text-sm font-bold">{data.restriction?.banned?"Your account is permanently restricted from chatting.":data.restriction?.muted_until?`Chat restricted until ${new Date(data.restriction.muted_until).toLocaleString()}.`:"Your account is restricted from chatting."} Use Report an issue in Me to request a review.</p>}
            {data.chatReady && !data.coincidence?.complete && (
              <p className="text-center text-sm font-bold">You found each other. Say hello!</p>
            )}
            {(older.length ? hasOlder : data.hasMore) && (
              <button className={deskAction + " mx-auto"} onClick={earlier} disabled={busy}>
                Earlier messages
              </button>
            )}
            {data.chatReady && !all.length && (
              <div className="flex flex-col items-center text-center py-5 gap-2">
                <DeskSketch kind="match" className="size-14 -rotate-6" />
                <p className="font-display font-extrabold">Your first little note starts here.</p>
              </div>
            )}
            {all.map((message, index) => {
              const sticker = CHAT_STICKERS.find((s) => s.key === message.expression_key);
              const date = new Date(message.created_at).toLocaleDateString([], {
                day: "numeric",
                month: "short",
              });
              const previousDate = index
                ? new Date(all[index - 1]!.created_at).toLocaleDateString([], {
                    day: "numeric",
                    month: "short",
                  })
                : null;
              return (
                <React.Fragment key={message.id}>
                  {date !== previousDate && (
                    <div className="flex justify-center">
                      <span className="px-3 py-1 rounded-pill border border-ink bg-paper text-xs font-bold">
                        {date}
                      </span>
                    </div>
                  )}
                  <div
                    className={
                      "flex items-end gap-2 " + (message.from_me ? "justify-end" : "justify-start")
                    }
                  >
                    {!message.from_me && (
                      <button
                        type="button"
                        aria-label="Report message"
                        className="size-11 shrink-0 rounded-m border-2 border-ink bg-paper grid place-items-center sticker-press"
                        onClick={() => setReport(message.id)}
                      >
                        <Flag size={15} />
                      </button>
                    )}
                    <div
                      className={
                        "max-w-[80%] min-w-0 border-2 border-ink rounded-l p-3 text-sm break-words shadow-sticker " +
                        (message.from_me ? "bg-lavender rounded-br-s" : "bg-paper rounded-bl-s")
                      }
                    >
                      {message.kind === "sticker" ? (
                        <span
                          className="text-3xl"
                          aria-label={sticker?.label || message.expression_key}
                        >
                          {sticker?.emoji || "✦"}
                        </span>
                      ) : (
                        <p className="whitespace-pre-wrap">{message.body}</p>
                      )}
                      <div className="flex justify-end items-center gap-1 text-[11px] text-muted mt-1">
                        <time dateTime={message.created_at}>
                          {new Date(message.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                        {message.from_me && (
                          <span aria-label={message.read ? "Read" : "Sent"}>
                            {message.read ? <CheckCheck size={14} /> : "Sent"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            {data.unread > 0 && (
              <button
                className={deskAction + " mx-auto"}
                disabled={busy}
                onClick={() => latest && void act({ action: "read", through: latest })}
              >
                Mark read
              </button>
            )}
          </div>
          <div className="shrink-0 bg-paper border-t-2 border-ink p-2 sm:p-3 space-y-2">
            {data.chatReady && data.level < 2 && data.released && (
              <p className="text-sm font-bold text-center">
                {data.consent
                  ? "Waiting for your Twin to resume text chat."
                  : "Text chat is paused."}
              </p>
            )}
            {data.chatReady && !data.consent && data.released && (
              <button
                className={deskAction + " w-full justify-center"}
                disabled={busy}
                onClick={() => void act({ action: "consent", enabled: true })}
              >
                Resume text chat
              </button>
            )}
            {tray && (
              <div className="space-y-2 max-h-36 overflow-y-auto p-1">
                <div className="flex flex-wrap gap-2">
                  {CHAT_STICKERS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-label={s.label}
                      disabled={busy || data.restricted}
                      onClick={() => {
                        void send("sticker", s.key);
                        setTray(false);
                      }}
                      className={deskAction + " !px-2 text-xl"}
                    >
                      {s.emoji}
                    </button>
                  ))}
                </div>
                {data.level >= 1 && (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(data.phrases).map(([key, label]) => (
                      <button
                        key={key}
                        disabled={busy || data.restricted}
                        className={deskAction + " text-xs whitespace-normal !bg-cream"}
                        onClick={() => {
                          void send("phrase", key);
                          setTray(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <form
              className="flex gap-2 items-center"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim() && data.level === 2) void send("text", text.trim());
              }}
            >
              <button
                type="button"
                aria-label="Stickers and conversation starters"
                aria-expanded={tray}
                className={deskAction + " !px-2"}
                onClick={() => setTray(!tray)}
              >
                <Smile size={22} />
              </button>
              <label htmlFor="orbit-message" className="sr-only">
                Message
              </label>
              <input
                id="orbit-message"
                value={text}
                maxLength={80}
                onChange={(e) => setText(e.target.value)}
                disabled={data.level !== 2 || data.restricted}
                placeholder={
                  data.level === 2 ? "Write a little note…" : "Complete Final Coincidence to chat"
                }
                className="flex-1 min-w-0 min-h-11 border-2 border-ink rounded-m px-3 py-2 text-base bg-cream disabled:opacity-65"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={busy || !text.trim() || data.level !== 2 || data.restricted}
                className={deskAction + " !bg-mint !px-3"}
              >
                <Send size={20} />
              </button>
            </form>
            {data.level === 2 && <p className="text-xs text-right text-muted">{text.length}/80</p>}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm border-t-2 border-ink bg-coral/20 px-3 py-2">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm px-3 py-2">
          {notice}
        </p>
      )}
      <ResponsiveDialog
        open={!!report}
        onOpenChange={(open) => {
          if (!open) setReport(null);
        }}
        title="Report a message"
        deskArt="account"
      >
        <div className="space-y-3">
          <label htmlFor="report-reason" className="text-sm font-bold">
            What happened?
          </label>
          <select
            id="report-reason"
            className="w-full min-h-11 border-2 border-ink rounded-m bg-paper p-2"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            <option value="harassment">Harassment</option>
            <option value="contact_attempt">Contact request</option>
            <option value="underage_suspected">Possible underage player</option>
            <option value="other">Something else</option>
          </select>
          <button
            className={deskAction + " w-full justify-center !bg-coral"}
            disabled={busy}
            onClick={async () => {
              if (report && (await act({ action: "report", messageId: report, reason }))) {
                setReport(null);
                setNotice("Report submitted.");
              }
            }}
          >
            Send report
          </button>
        </div>
      </ResponsiveDialog>
      <ResponsiveDialog
        open={block}
        onOpenChange={setBlock}
        title="Block this Twin?"
        deskArt="account"
      >
        <p className="text-sm mb-4">
          Your conversations and shared Orbits with this account will end immediately.
        </p>
        <button
          className={deskAction + " w-full justify-center !bg-coral"}
          disabled={busy}
          onClick={async () => {
            if (await act({ action: "block" })) setBlock(false);
          }}
        >
          Confirm block
        </button>
      </ResponsiveDialog>
    </section>
  );
}
