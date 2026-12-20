"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

export type LiveChatEvent = {
  kind: "message" | "change" | "challenge" | "connected" | "degraded" | "qa" | "friend" | "game" | "duo";
  orbitId?: string | null;
  roomId?: string;
  comparisonId?: string;
};
type Listener = (event: LiveChatEvent) => void;
const ChatLive = createContext<{
  connected: boolean;
  subscribe: (listener: Listener) => () => void;
}>({ connected: false, subscribe: () => () => {} });
export const useChatLive = () => useContext(ChatLive);

export function ChatLiveProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const listeners = useRef(new Set<Listener>());
  const [connected, setConnected] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  useEffect(() => {
    if (!auth.account?.id) return;
    let stopped = false,
      attempt = 0;
    let controller: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const dispatch = (event: LiveChatEvent) => {
      if (event.kind === "connected") {
        setConnected(true);
        attempt = 0;
      }
      if (event.kind === "degraded") setConnected(false);
      for (const listener of listeners.current) listener(event);
      if (
        event.kind === "message" &&
        event.orbitId &&
        (location.pathname !== `/orbit/${event.orbitId}` ||
          ["#studio", "#story"].includes(location.hash))
      )
        setNote(event.orbitId);
    };
    async function connect() {
      if (stopped || document.hidden || controller) return;
      const active = new AbortController();
      controller = active;
      let watchdog = setTimeout(() => active.abort(), 20_000);
      try {
        const ticket = await fetch("/v1/chat/live-token", {
          cache: "no-store",
          signal: active.signal,
        });
        if (!ticket.ok) throw Error("Live chat unavailable");
        const { token, url } = await ticket.json();
        if (typeof token !== "string" || typeof url !== "string")
          throw Error("Live chat unavailable");
        const stream = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: active.signal,
        });
        if (!stream.ok || !stream.body) throw Error("Live chat unavailable");
        const reader = stream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!stopped) {
          const part = await reader.read();
          if (part.done) break;
          clearTimeout(watchdog);
          watchdog = setTimeout(() => active.abort(), 45_000);
          buffer += decoder.decode(part.value, { stream: true });
          let newline: number;
          while ((newline = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            if (!line.startsWith("data: ")) continue;
            try {
              const event = JSON.parse(line.slice(6)) as LiveChatEvent;
              if (
                ["connected", "degraded", "message", "change", "challenge", "qa", "friend", "game", "duo"].includes(
                  event.kind
                )
              )
                dispatch(event);
            } catch {
              /* Ignore malformed invalidations. */
            }
          }
          if (buffer.length > 8192) throw Error("Invalid live frame");
        }
      } catch {
        /* Durable messages are reconciled by the conversation view. */
      } finally {
        clearTimeout(watchdog);
        active.abort();
        if (controller === active) controller = undefined;
        if (!stopped) {
          setConnected(false);
          if (!document.hidden)
            retry = setTimeout(
              connect,
              Math.min(30_000, 1000 * 2 ** Math.min(attempt++, 5)) + Math.random() * 500
            );
        }
      }
    }
    const visibility = () => {
      clearTimeout(retry);
      if (document.hidden) {
        controller?.abort();
        setConnected(false);
      } else {
        attempt = 0;
        void connect();
      }
    };
    void connect();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", visibility);
    return () => {
      stopped = true;
      controller?.abort();
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", visibility);
      setConnected(false);
    };
  }, [auth.account?.id]);
  useEffect(() => {
    setNote(null);
  }, [auth.account?.id]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 8000);
    return () => clearTimeout(timer);
  }, [note]);
  return (
    <ChatLive.Provider value={{ connected, subscribe }}>
      {children}
      {note && (
        <aside
          role="status"
          className="fixed z-40 top-3 right-3 left-3 sm:left-auto sm:w-80 border-[2.5px] border-ink rounded-l shadow-sticker bg-paper p-3 flex items-center gap-2"
        >
          <DeskSketch kind="account" className="size-10 shrink-0 -rotate-6" />
          <div className="min-w-0 flex-1">
            <p className="font-display font-extrabold">A note from your Twin</p>
            <a
              href={`/orbit/${note}#conversation`}
              onClick={() => setNote(null)}
              className="min-h-11 inline-flex items-center text-sm font-bold underline"
            >
              Open conversation →
            </a>
          </div>
          <button
            className={deskAction + " !px-2"}
            onClick={() => setNote(null)}
            aria-label="Dismiss chat notification"
          >
            <X size={18} />
          </button>
        </aside>
      )}
    </ChatLive.Provider>
  );
}
