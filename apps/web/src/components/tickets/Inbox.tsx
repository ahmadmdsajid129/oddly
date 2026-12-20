"use client";
import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../providers/AuthProvider";
import { browserSubscription } from "@/lib/push";
import { useChatLive } from "../providers/ChatLiveProvider";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { button } from "./PuzzleBoard";
import s from "./game.module.css";
type Data = {
  items: {
    id: string;
    body: string;
    seen: boolean;
    url: string;
    created: string;
    channel?: "chat" | "drop";
  }[];
  key: string | null;
  enabled: boolean;
  chatEnabled?: boolean;
  dropEnabled?: boolean;
};
export function Inbox() {
  const auth = useAuth();
  return auth.account ? <Letters key={auth.account.id} /> : null;
}
function Letters() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, set] = useState<Data>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [filter, setFilter] = useState<"all" | "chat" | "drop">("all");
  const { subscribe } = useChatLive();
  async function sync(body?: object) {
    const r = await fetch("/v1/inbox", {
      cache: "no-store",
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!r.ok) throw Error();
    set(await r.json());
    fail("");
  }
  useEffect(() => {
    if (new URLSearchParams(location.search).has("inbox")) dialog.current?.showModal();
    const update = () => {
      if (!document.hidden) void sync().catch(() => fail("Could not refresh your inbox."));
    };
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribe((event) => {
      if (event.kind === "message" || event.kind === "challenge" || event.kind === "connected" || event.kind === "friend" || event.kind === "game" || event.kind === "duo") {
        if (!timer)
          timer = setTimeout(() => {
            timer = undefined;
            void sync().catch(() => {});
          }, 250);
      }
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [subscribe]);
  async function alerts(channel: "chat" | "drop") {
    wait(true);
    try {
      if (channel === "chat" ? state?.chatEnabled : (state?.dropEnabled ?? state?.enabled)) {
        await sync({ action: "off", channel });
        return;
      }
      if (!state?.key) throw Error();
      const sub = await browserSubscription(state.key);
      await sync({ ...sub.toJSON(), action: "enable", channel });
    } catch {
      fail("Could not update alerts. Check browser permissions and try again.");
    } finally {
      wait(false);
    }
  }
  const unread = state?.items.filter((i) => !i.seen).length;
  const items =
    state?.items.filter((i) => filter === "all" || (i.channel ?? "drop") === filter) ?? [];
  return (
    <>
      <button
        className={button + " ml-1"}
        onClick={() => {
          dialog.current?.showModal();
          void sync().catch(() => fail("Try reopening your inbox."));
        }}
      >
        Inbox {unread || ""}
      </button>
      <dialog
        ref={dialog}
        className={
          s.modal + " p-4 bg-cream border-[2.5px] border-ink rounded-l shadow-sticker space-y-4"
        }
        aria-label="Your inbox"
      >
        <header className="flex justify-between items-center">
          <div className="flex gap-2 items-center">
            <DeskSketch kind="account" className="size-9 -rotate-6" />
            <div>
              <h2 className="font-display text-xl font-bold">Your inbox</h2>
              <p className="text-xs text-muted">{unread ?? 0} new notes</p>
            </div>
          </div>
          <button className={button} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {state && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {(["chat", "drop"] as const).map((channel) => {
                const on =
                  channel === "chat" ? !!state.chatEnabled : (state.dropEnabled ?? state.enabled);
                return (
                  <button
                    key={channel}
                    aria-pressed={on}
                    className={
                      deskAction + " justify-center text-xs " + (on ? "!bg-mint" : "!bg-paper")
                    }
                    disabled={busy || (!on && !state.key)}
                    onClick={() => void alerts(channel)}
                  >
                    {channel === "chat" ? "Chat alerts" : "Drop alerts"} {on ? "on" : "off"}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2" aria-label="Filter notifications">
              {(["all", "chat", "drop"] as const).map((channel) => (
                <button
                  key={channel}
                  type="button"
                  aria-pressed={filter === channel}
                  onClick={() => setFilter(channel)}
                  className={
                    deskAction +
                    " justify-center text-xs " +
                    (filter === channel ? "!bg-sun" : "!bg-paper")
                  }
                >
                  {channel === "all" ? "All" : channel === "chat" ? "Chat" : "Drops"}
                </button>
              ))}
            </div>
            {!items.length && (
              <p className="text-sm text-muted p-3 border-2 border-dashed border-ink rounded-m">
                No notes here yet.
              </p>
            )}
            {items.map((i) => (
              <a
                className={
                  "flex items-center gap-3 p-3 rounded-m border-2 border-ink shadow-sticker sticker-press min-h-11 " +
                  (!i.seen ? "bg-mint/30" : "bg-paper")
                }
                key={i.id}
                href={i.url}
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    await sync({ action: "read", id: i.id });
                  } finally {
                    location.assign(i.url);
                  }
                }}
              >
                <DeskSketch
                  kind={i.channel === "chat" ? "account" : "match"}
                  className="size-9 shrink-0 -rotate-6"
                />
                <span className="min-w-0 flex-1">
                  <small className="block text-xs text-muted font-bold">
                    {i.channel === "chat" ? "Chat" : "Drop & Twin"} ·{" "}
                    {new Date(i.created).toLocaleDateString()}
                  </small>
                  <span className="font-display font-bold text-sm break-words">{i.body}</span>
                </span>
                {!i.seen && (
                  <span
                    aria-label="Unread"
                    className="size-3 shrink-0 rounded-pill border-2 border-ink bg-sun"
                  />
                )}
              </a>
            ))}
          </>
        )}
      </dialog>
    </>
  );
}
