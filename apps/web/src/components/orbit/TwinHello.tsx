"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { deskAction } from "@/components/ui/DeskSketch";
import { CHAT_STICKERS } from "./ExpressionTray";

export function TwinHello({ dropId }: { dropId: string }) {
  const { isAuthenticated, account } = useAuth();
  const [data, setData] = useState<{ mine: string | null; theirs: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endpoint = "/v1/matches/" + encodeURIComponent(dropId) + "/hello";
  useEffect(() => {
    setData(null);
    if (!isAuthenticated) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const value = res.ok ? await res.json() : null;
        if (alive)
          setData(
            value && Object.hasOwn(value, "mine") && Object.hasOwn(value, "theirs") ? value : null
          );
      } catch {
        /* next poll can retry */
      }
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [endpoint, isAuthenticated, account?.id]);
  if (!data) return null;
  const sticker = (key: string | null) => CHAT_STICKERS.find((s) => s.key === key);
  async function send(key: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sticker: key }),
      });
      if (!res.ok) throw Error();
      setData(await res.json());
    } catch {
      setError("Could not send your sticker.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="w-full rounded-m border-2 border-dashed border-ink p-3 bg-cream space-y-2">
      <p className="font-display text-sm font-bold">A first hello</p>
      {data.theirs && (
        <p className="text-sm">
          Your Twin sent {sticker(data.theirs)?.emoji} {sticker(data.theirs)?.label}
        </p>
      )}
      {data.mine ? (
        <p className="text-sm">
          You sent {sticker(data.mine)?.emoji} {sticker(data.mine)?.label}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {CHAT_STICKERS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-label={"Send " + s.label}
              onClick={() => void send(s.key)}
              disabled={busy}
              className={deskAction + " !bg-paper size-11 justify-center p-1"}
            >
              {s.emoji}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
