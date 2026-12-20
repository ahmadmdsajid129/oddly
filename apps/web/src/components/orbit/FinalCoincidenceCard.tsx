"use client";

import { useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { Check, Lock, Sparkles } from "lucide-react";
import type { FinalCoincidence } from "@oddly/shared";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

type Props = {
  challenge: FinalCoincidence;
  busy: boolean;
  onSeal: (answer: number, guess: number) => void;
};

export function FinalCoincidenceCard({ challenge, busy, onSeal }: Props) {
  const [answer, setAnswer] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  if (challenge.complete && challenge.mine && challenge.theirs) {
    const title = ["A Little Unexpected", "Half a Thought Apart", "Mind Readers!"][
      challenge.hits ?? 0
    ];
    return (
      <details open className="border-2 border-ink bg-sun/40 rounded-m p-3">
        <summary className="cursor-pointer min-h-11 flex items-center gap-2 font-display font-extrabold">
          <DeskSketch kind="match" className="size-8 shrink-0" />
          <span className="flex-1">{title}</span>
          <span className="text-xs font-bold">{challenge.hits}/2 predictions</span>
        </summary>
        <m.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3 pt-2"
        >
          <p className="text-sm font-bold">{challenge.question}</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {[
              { who: "You", pick: challenge.mine, tone: "bg-lavender" },
              { who: "Your Twin", pick: challenge.theirs, tone: "bg-mint/30" },
            ].map(({ who, pick, tone }) => (
              <m.div
                key={who}
                initial={reduceMotion ? false : { x: who === "You" ? -18 : 18, rotate: who === "You" ? -4 : 4 }}
                animate={{ x: 0, rotate: 0 }}
                className={"border-2 border-ink border-dashed rounded-m p-2 min-w-0 " + tone}
              >
                <p className="font-bold">{who}</p>
                <p>{challenge.options[pick.answer]}</p>
                <p className="text-xs mt-2">Predicted {challenge.options[pick.guess]}</p>
              </m.div>
            ))}
          </div>
        </m.div>
      </details>
    );
  }

  return (
    <section className="mx-auto w-full max-w-lg space-y-4 border-2 border-ink bg-paper rounded-l p-4 sm:p-5 shadow-sticker">
      <div className="flex items-center gap-3 border-b-2 border-dashed border-ink pb-3">
        <m.div
          initial={reduceMotion ? false : { rotate: -14, x: -10, opacity: 0 }}
          animate={{ rotate: -5, x: 0, opacity: 1 }}
        >
          <DeskSketch kind="match" className="size-12 shrink-0" />
        </m.div>
        <div>
          <h2 className="font-display text-xl font-extrabold">The Final Coincidence</h2>
          <p className="text-sm text-muted">Two picks from each of you. One new conversation.</p>
        </div>
      </div>
      {challenge.mine ? (
        <div className="border-2 border-dashed border-ink rounded-m bg-lavender p-4 text-center space-y-2">
          <Lock className="mx-auto" size={26} />
          <p className="font-display font-extrabold">Your ticket is sealed!</p>
          <p className="text-sm">
            Your Twin can finish whenever they&apos;re ready. We&apos;ll reveal both tickets and open your
            chat.
          </p>
        </div>
      ) : (
        <>
          {challenge.peerSubmitted && (
            <p className="text-xs font-bold flex items-center gap-2">
              <Lock size={16} /> Your Twin&apos;s ticket is sealed.
            </p>
          )}
          <p className="font-display font-extrabold text-lg">{challenge.question}</p>
          {[
            { label: "What would you choose?", value: answer, select: setAnswer },
            { label: "What will your Twin choose?", value: guess, select: setGuess },
          ].map(({ label, value, select }) => (
            <fieldset key={label} className="space-y-2">
              <legend className="font-display font-bold text-sm">{label}</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {challenge.options.map((option, index) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={value === index}
                    disabled={busy}
                    onClick={() => select(index)}
                    className={
                      deskAction +
                      " justify-between text-left whitespace-normal " +
                      (value === index ? "!bg-sun" : "!bg-cream")
                    }
                  >
                    {option}
                    {value === index && <Check size={17} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            disabled={busy || answer === null || guess === null}
            className={deskAction + " w-full justify-center !bg-mint disabled:opacity-50"}
            onClick={() => {
              if (answer !== null && guess !== null) onSeal(answer, guess);
            }}
          >
            <Sparkles size={18} /> Seal picks & agree to chat
          </button>
          <p className="text-xs text-center text-muted">
            Every outcome opens chat once both of you agree. You can pause text whenever you want.
          </p>
        </>
      )}
    </section>
  );
}
