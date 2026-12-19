"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STICKERS } from "./ExpressionTray";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { Flag, ShieldCheck, MessageCircle, Send, Heart } from "lucide-react";
import { ResponsiveDialog } from "@/components/ui/Dialogs";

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
  phrases: Record<string, string>;
  unread: number;
  hasMore: boolean;
  messages: Message[];
};
const errorLabels: Record<string, string> = {
  CHAT_RESTRICTED: "Sending is temporarily restricted.",
  TEXT_LOCKED: "Text conversation is still locked.",
  MESSAGE_REJECTED: "That message cannot be delivered. Try changing it.",
  RATE_LIMITED: "Take a short pause before sending again.",
  ORBIT_UNAVAILABLE: "This Orbit is no longer available.",
};

export function StickerChatCard({ orbitId }: { orbitId: string }) {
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
  const endpoint = "/v1/orbits/" + encodeURIComponent(orbitId) + "/conversation";
  const pending = useRef(false);
  const generation = useRef(0);
  const retrySend = useRef<{kind:string;value:string;requestId:string}|null>(null);
  const load = useCallback(async () => {
    if (pending.current) return;
    const seq = ++generation.current;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if(seq!==generation.current)return;
      if (!response.ok) {
        if (response.status === 404 || response.status === 401) {
          setData(null);
          setOlder([]);
          setClosed(true);
        } else setError("Could not load the conversation. Retry shortly.");
        return;
      }
      const value = await response.json();
      if(seq!==generation.current)return;
      if (!value?.ok || !Array.isArray(value.messages)) {
        setError("Could not load the conversation.");
        return;
      }
      setData(value);
      setClosed(false);
      setError("");
    } catch {
      if(seq===generation.current)setError("Could not load the conversation. Retry shortly.");
    }
  }, [endpoint]);
  useEffect(() => {
    setData(null);
    setOlder([]);
    setHasOlder(true);
    setClosed(false);
    retrySend.current=null;
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 12000);
    return () => clearInterval(timer);
  }, [load]);
  async function act(command: Record<string, unknown>) {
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
    }
  }
  async function send(kind: string, value: string) {
    if(pending.current)return;
    if(retrySend.current?.kind!==kind||retrySend.current.value!==value)retrySend.current={kind,value,requestId:crypto.randomUUID()};
    if (await act({ action: "send", ...retrySend.current })) {
      retrySend.current=null;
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
      setOlder((previous) => [...page.messages, ...previous]);
      setHasOlder(page.hasMore);
    } catch {
      setError("Could not load earlier messages.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  const all = [...older, ...(data?.messages ?? [])].filter(
    (message, index, items) => items.findIndex((m) => m.id === message.id) === index
  );
  return (
    <section
      id="conversation"
      className="scroll-mt-20 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center gap-3">
        <DeskSketch kind="orbit" className="size-10 -rotate-6" />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-extrabold">Between the two of you</h3>
          <p className="text-xs text-muted">A little conversation, at your own pace.</p>
        </div>
        {data && (
          <span className="bg-mint/30 border-2 border-ink rounded-pill px-3 py-1 text-xs font-bold">
            {["First hello", "Familiar", "Conversation"][data.level]}
          </span>
        )}
      </div>
      {closed ? (
        <p className="text-sm text-muted">This conversation is unavailable.</p>
      ) : !data ? (
        <p className="text-sm text-muted">Opening your conversation...</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
            {["Stickers", "Icebreakers", "Free text"].map((label, index) => (
              <div
                key={label}
                className={
                  "border-2 border-ink rounded-m p-2 " +
                  (data.level >= index ? "bg-mint/30" : "bg-cream")
                }
              >
                {label}
                <span className="block text-xs mt-1">
                  {data.level >= index ? "Open" : "Locked"}
                </span>
              </div>
            ))}
          </div>
          <div className="bg-cream border-2 border-dashed border-ink rounded-m p-3 text-xs space-y-1">
            <p className="flex items-center gap-2">
              <Heart size={16} /> Mutual Keep complete
            </p>
            <p>
              {data.shared
                ? "✓ Shared activity completed"
                : "○ Complete one Duo Trial or Orbit Studio activity together"}
            </p>
            <p>
              {data.chatReady
                ? "✓ Both confirmed the Three Doors"
                : "○ Open a Door and both confirm"}
            </p>
            <p>
              {data.qualifying
                ? "✓ Shared days or Sync milestone reached"
                : `○ Reach ${data.targetDays} shared days or the Sync milestone`}
            </p>
            <p>
              {data.released
                ? data.consent && data.peerConsent
                  ? "✓ Both agreed to text"
                  : "○ Both agree to text"
                : "Free text is awaiting safety release."}
            </p>
          </div>
          {!!data.streakStamps?.length && (
            <div className="flex flex-wrap gap-2">
              {data.streakStamps.map((days) => (
                <span
                  key={days}
                  className="border-2 border-ink rounded-m bg-sun/40 p-2 text-xs font-bold"
                >
                  <Heart size={15} className="inline mr-1" />
                  {days}-day Twin stamp
                </span>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold flex gap-1 items-center">
              <MessageCircle size={17} /> {data.unread} unread
            </p>
            {data.unread > 0 && (
              <button
                className={deskAction}
                disabled={busy}
                onClick={() =>
                  all.length && void act({ action: "read", through: all[all.length - 1]!.sequence })
                }
              >
                Mark read
              </button>
            )}
          </div>
          <div
            className="max-h-72 overflow-y-auto rounded-m border-2 border-ink bg-cream p-3 space-y-3"
            aria-label="Conversation messages"
          >
            {(older.length ? hasOlder : data.hasMore) && (
              <button className={deskAction + " mx-auto"} onClick={earlier} disabled={busy}>
                Earlier messages
              </button>
            )}
            {!all.length && (
              <p className="text-sm text-center text-muted py-4">Send a little hello to begin.</p>
            )}
            {all.map((m) => {
              const sticker = CHAT_STICKERS.find((s) => s.key === m.expression_key);
              return (
                <div
                  key={m.id}
                  className={
                    "flex gap-2 items-center " + (m.from_me ? "justify-end" : "justify-start")
                  }
                >
                  <div
                    className={
                      "max-w-[85%] border-2 border-ink rounded-m p-2 text-sm break-words " +
                      (m.from_me ? "bg-lavender" : "bg-paper")
                    }
                  >
                    <span className="block text-xs font-bold">{m.from_me ? "You" : "Twin"}</span>
                    {m.kind === "sticker" ? (
                      <span>
                        {sticker?.emoji} {sticker?.label || m.expression_key}
                      </span>
                    ) : (
                      m.body
                    )}
                    <span className="block text-[10px] text-muted mt-1">
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {m.from_me && m.read ? " ? Read" : ""}
                    </span>
                  </div>
                  {!m.from_me && (
                    <button
                      aria-label="Report message"
                      className="size-11 shrink-0 border-2 border-ink bg-paper rounded-m grid place-items-center"
                      onClick={() => setReport(m.id)}
                    >
                      <Flag size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {CHAT_STICKERS.map((s) => (
              <button
                key={s.key}
                type="button"
                disabled={busy || data.restricted}
                onClick={() => void send("sticker", s.key)}
                className={deskAction + " flex-col px-1 py-2 text-xs min-w-0"}
              >
                <span className="text-xl">{s.emoji}</span>
                {s.label}
              </button>
            ))}
          </div>
          {data.level >= 1 && (
            <div className="space-y-2">
              <h4 className="font-display text-sm font-bold">A little icebreaker</h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(data.phrases).map(([key, label]) => (
                  <button
                    key={key}
                    disabled={busy || data.restricted}
                    className={deskAction + " !bg-lavender text-left whitespace-normal"}
                    onClick={() => void send("phrase", key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {data.released && data.shared && data.qualifying && data.chatReady && (
            <button
              className={deskAction + " w-full justify-center"}
              disabled={busy}
              onClick={() => void act({ action: "consent", enabled: !data.consent })}
            >
              {data.consent ? "Withdraw text consent" : "Agree to free text"}
            </button>
          )}
          {data.level === 2 && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) void send("text", text.trim());
              }}
            >
              <label htmlFor="orbit-message" className="sr-only">
                Message
              </label>
              <input
                id="orbit-message"
                value={text}
                maxLength={80}
                onChange={(e) => setText(e.target.value)}
                className="flex-1 min-w-[140px] min-h-11 border-2 border-ink rounded-m p-2 bg-paper"
                placeholder="Write a little note"
              />
              <button
                className={deskAction + " !bg-mint"}
                disabled={busy || !text.trim() || data.restricted}
              >
                <Send size={16} />
                Send
              </button>
            </form>
          )}
          <div className="flex flex-wrap gap-2 border-t-2 border-dashed border-ink pt-3">
            <button
              className={deskAction}
              disabled={busy}
              onClick={async () => {
                if (await act({ action: "nudge" }))
                  setNotice("Your invitation has been saved for today.");
              }}
            >
              Invite Twin back
            </button>
            <button className={deskAction} onClick={() => setBlock(true)}>
              <ShieldCheck size={16} /> Block Twin
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm border-2 border-ink rounded-m bg-coral/20 p-2">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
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
