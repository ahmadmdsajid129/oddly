"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CHAT_STICKERS } from "./ExpressionTray";
import { Sparkles, ShieldCheck } from "lucide-react";

interface ChatMessage {
  id: string;
  from_me: boolean;
  expression_key: string;
  created_at: string;
}

export function StickerChatCard({ orbitId }: { orbitId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadChat = useCallback(async () => {
    try {
      const res = await fetch(`/v1/orbits/${encodeURIComponent(orbitId)}/chat`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) setMessages(data.messages || []);
      }
    } catch {
      // ignore transient error
    }
  }, [orbitId]);

  useEffect(() => {
    void loadChat();
    const timer = setInterval(() => { if (!document.hidden) void loadChat(); }, 10000);
    return () => clearInterval(timer);
  }, [loadChat]);

  const sendSticker = async (expressionKey: string) => {
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/v1/orbits/${encodeURIComponent(orbitId)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ expression_key: expressionKey }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.message || "Could not send sticker.");
      } else if (data.message) {
        setMessages((prev) => prev.some(m => m.id === data.message.id) ? prev : [...prev, data.message]);
      }
    } catch {
      setErrorMsg("Network error sending sticker.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-card space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet stroke-[2.5]" />
          <h3 className="font-display text-sm font-extrabold text-ink">
            Sticker Chat Unlocked
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill bg-mint/30 border border-ink text-[10px] font-display font-bold text-ink">
          <ShieldCheck className="w-3 h-3 stroke-[2.5]" />
          <span>Sticker-Only</span>
        </span>
      </div>

      <div className="max-h-48 overflow-y-auto space-y-2 p-3 rounded-m bg-cream border-[1.5px] border-ink">
        {messages.length === 0 ? (
          <p className="text-xs font-body text-muted text-center py-4">
            Send the first sticker to say hello!
          </p>
        ) : (
          messages.map((m) => {
            const sticker = CHAT_STICKERS.find((e) => e.key === m.expression_key);
            return (
              <div
                key={m.id}
                className={`flex ${m.from_me ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`px-3 py-1.5 rounded-pill border-[1.5px] border-ink text-sm flex items-center gap-1.5 ${
                    m.from_me ? "bg-lavender" : "bg-paper"
                  }`}
                >
                  <span>{sticker?.emoji || "✨"}</span>
                  <span className="font-display text-xs font-bold text-ink">
                    {sticker?.label || m.expression_key}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {errorMsg && (
        <p className="text-xs font-display font-bold text-coral">{errorMsg}</p>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {CHAT_STICKERS.map((exp) => (
          <button
            key={exp.key}
            type="button"
            disabled={sending}
            onClick={() => sendSticker(exp.key)}
            className="min-h-[44px] px-2 py-2 rounded-m bg-cream hover:bg-lavender border-[2px] border-ink shadow-sticker-flat flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50"
          >
            <span className="text-lg leading-none">{exp.emoji}</span>
            <span className="text-[10px] font-display font-bold text-ink">{exp.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

