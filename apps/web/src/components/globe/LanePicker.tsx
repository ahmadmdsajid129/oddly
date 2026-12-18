"use client";

import { useId, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { DeskSketch } from "../ui/DeskSketch";

const sticker =
  "flex items-center min-h-[44px] min-w-[44px] rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display font-bold";
function sketch(slug: string) {
  return slug === "memes" || slug === "everyday" ? slug : "globe";
}

export function LanePicker({
  lanes,
  value,
  onPick,
}: {
  lanes: { slug: string; label: string }[];
  value: string;
  onPick: (slug: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const label = lanes.find((l) => l.slug === value)?.label ?? "Pick lane";
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-label={"Globe lane: " + label}
        className={
          sticker +
          " max-w-[38vw] sm:max-w-xs bg-cream hover:bg-lavender gap-1 sm:gap-3 px-1.5 sm:px-3 py-1 sm:py-2 text-left"
        }
        onClick={() => {
          dialog.current?.showModal();
          setOpened(true);
          dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
        }}
      >
        <DeskSketch kind={sketch(value)} className="size-6 sm:size-9 shrink-0 -rotate-6" />
        <span className="min-w-0">
          <span className="block uppercase text-[10px] leading-tight tracking-widest text-muted">
            Lane
          </span>
          <span className="block truncate text-xs sm:text-base leading-tight">{label}</span>
        </span>
        <span className="shrink-0 border-l-2 border-dashed border-ink/40 pl-1 sm:pl-2 py-2">
          <ChevronDown className="size-4 sm:size-5" />
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onClose={() => setOpened(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm max-h-[90dvh] rounded-l p-0 border-[2.5px] border-ink shadow-sticker bg-cream text-ink backdrop:bg-ink/50"
      >
        <div className="flex flex-col max-h-[88dvh]">
          <div className="flex items-center gap-3 bg-sun p-3 border-b-2 border-dashed border-ink">
            <DeskSketch kind="globe" className="size-10 shrink-0" />
            <h2 id={title} className="flex-1 font-display font-extrabold text-xl leading-tight">
              Pick a lane
            </h2>
            <button
              type="button"
              aria-label="Close lane picker"
              className={sticker + " justify-center bg-paper"}
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
          </div>
          <div className="p-4 pb-5 space-y-3 overflow-y-auto overscroll-contain">
            {lanes.map(({ slug, label }) => (
              <button
                key={slug}
                type="button"
                aria-pressed={slug === value}
                className={
                  sticker +
                  " w-full text-left px-3 py-2 gap-3 " +
                  (slug === value ? "bg-mint" : "bg-paper hover:bg-lavender")
                }
                onClick={() => {
                  dialog.current?.close();
                  onPick(slug);
                }}
              >
                <DeskSketch kind={sketch(slug)} className="size-11 shrink-0 -rotate-6" />
                <span className="flex-1 min-w-0 break-words">{label}</span>
                <span className="border-l-2 border-dashed border-ink/40 pl-3 py-2">
                  {slug === value ? (
                    <Check size={20} />
                  ) : (
                    <ChevronDown className="-rotate-90" size={20} />
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
