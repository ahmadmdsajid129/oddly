"use client";

import React, { useState } from "react";
import { SAY_IT_MAX_CHARS, screenSayItText } from "@oddly/shared";
import { Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface SayItComposerProps {
  prompt: string;
  initialValue?: string;
  cooldownActive?: boolean;
  onSubmit: (text: string) => void;
}

/**
 * Tactile 80-character free-text composer (Stage L6 / P10Q.07 / Gate G4).
 * Words are strictly never shown to other players.
 */
export function SayItComposer({
  prompt,
  initialValue = "",
  cooldownActive = false,
  onSubmit,
}: SayItComposerProps) {
  const [text, setText] = useState(initialValue.slice(0, SAY_IT_MAX_CHARS));
  const [notice, setNotice] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value.slice(0, SAY_IT_MAX_CHARS));
    if (notice) setNotice(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownActive) return;
    const screening = screenSayItText(text);
    if (!screening.allowed) {
      setNotice(screening.notice);
      return;
    }
    onSubmit(text.trim());
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="say-it-composer"
      className="w-full max-w-md mx-auto p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-card space-y-4 text-left"
    >
      <h3 className="font-display text-heading-m font-extrabold text-ink">{prompt}</h3>

      <div className="space-y-2">
        <textarea
          value={text}
          onChange={handleChange}
          maxLength={SAY_IT_MAX_CHARS}
          disabled={cooldownActive}
          rows={3}
          placeholder="Say your instinct in 80 characters or less..."
          aria-label="Free-text answer"
          className="w-full p-3 rounded-m bg-cream border-[2px] border-ink font-body text-body-m text-ink focus:outline-none resize-none"
        />

        <div className="flex items-center justify-between text-xs font-mono">
          <span
            data-testid="say-it-privacy-notice"
            className="inline-flex items-center gap-1.5 text-muted font-body"
          >
            <Lock className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span>Matched by meaning only. Never shown to other players.</span>
          </span>
          <span
            data-testid="say-it-char-counter"
            className="font-bold text-ink shrink-0 ml-2"
          >
            {text.length} / {SAY_IT_MAX_CHARS}
          </span>
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          data-testid="say-it-friendly-notice"
          className="p-3 rounded-m bg-sun/40 border-[1.5px] border-ink font-body text-xs text-ink"
        >
          {notice}
        </div>
      )}

      {cooldownActive && (
        <div
          data-testid="say-it-cooldown-notice"
          className="p-3 rounded-m bg-lavender border-[1.5px] border-ink font-body text-xs text-ink"
        >
          Free-text replies are paused for 7 days. Card play remains open!
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="md"
        disabled={cooldownActive || text.trim().length === 0}
        className="w-full flex items-center justify-center gap-2"
      >
        <Send className="w-4 h-4 stroke-[2.5]" />
        <span>Lock Answer</span>
      </Button>
    </form>
  );
}

