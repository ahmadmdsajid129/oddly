"use client";
import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../providers/AuthProvider";
import { registerServiceWorker, urlBase64ToUint8Array } from "@/lib/push";
import { button } from "./PuzzleBoard";
import s from "./game.module.css";
type Data = {
  items: { id: string; body: string; seen: boolean; url: string; created: string }[];
  key: string | null;
  enabled: boolean;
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
  async function alerts() {
    wait(true);
    try {
      if (state?.enabled) {
        await sync({ action: "off" });
        return;
      }
      if (
        !state?.key ||
        !window.Notification ||
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error();
      const reg = await registerServiceWorker();
      if (!reg) throw Error();
      await navigator.serviceWorker.ready;
      const key = urlBase64ToUint8Array(state.key);
      let sub = await reg.pushManager.getSubscription();
      if (
        sub &&
        String(new Uint8Array(sub.options.applicationServerKey ?? new ArrayBuffer(0))) !==
          String(key)
      ) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key as BufferSource,
      });
      await sync({ ...sub.toJSON(), action: "enable" });
    } catch {
      fail("Could not update alerts. Check browser permissions and try again.");
    } finally {
      wait(false);
    }
  }
  const unread = state?.items.filter((i) => !i.seen).length;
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
          <h2 className="font-display text-xl font-bold">Your inbox</h2>
          <button className={button} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {state && (
          <>
            {(state.key || state.enabled) && (
              <button className={button} disabled={busy} onClick={alerts}>
                {state.enabled ? "Turn off alerts" : "Send alerts to this browser"}
              </button>
            )}
            {!state.items.length && <p>Your Twin and ticket notes will appear here.</p>}
            {state.items.map((i) => (
              <a
                className={button + " block " + (!i.seen ? "!bg-mint" : "")}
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
                <small>
                  {i.seen ? "Read" : "New"} · {new Date(i.created).toLocaleDateString()}
                </small>
                <br />
                {i.body}
              </a>
            ))}
          </>
        )}
      </dialog>
    </>
  );
}
