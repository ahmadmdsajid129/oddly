"use client";
import { useRef, useState, useId } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { DeskSketch } from "../ui/DeskSketch";
import { country } from "./atlas";

const sticker =
  "flex items-center min-h-[44px] min-w-[44px] rounded-m border-[2.5px] border-ink shadow-sticker sticker-press font-display font-bold";
const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function CountryPicker({
  value,
  choices,
  onPick,
}: {
  value: string;
  choices: Iterable<string>;
  onPick: (code: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [search, query] = useState("");
  const [opened, show] = useState(false);
  const term = normalize(search);
  const results = opened
    ? [...new Set(choices)]
        .filter((code) => normalize(country(code)).includes(term) || code.toLowerCase() === term)
        .sort(
          (a, b) =>
            Number(b.toLowerCase() === term) - Number(a.toLowerCase() === term) ||
            country(a).localeCompare(country(b))
        )
    : [];
  function pick(code: string) {
    dialog.current?.close();
    onPick(code);
  }
  return (
    <>
      <button
        type="button"
        aria-label={"Country or region: " + (value ? country(value) : "Choose a country")}
        aria-haspopup="dialog"
        aria-expanded={opened}
        className={sticker + " w-full bg-cream text-left gap-3 py-2 px-3 hover:bg-lavender"}
        onClick={() => {
          query("");
          show(true);
          dialog.current?.showModal();
          if (window.matchMedia("(pointer:fine)").matches) input.current?.focus();
        }}
      >
        <DeskSketch kind="passport" className="size-10 shrink-0 -rotate-6" />
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] uppercase tracking-widest text-muted">
            Destination
          </span>
          <span className="block text-base leading-tight break-words">
            {value ? country(value) : "Choose a country"}
          </span>
        </span>
        <span className="border-l-2 border-dashed border-ink/40 pl-2 py-2">
          <ChevronDown size={19} />
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        onClose={() => show(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] rounded-l p-0 border-[2.5px] border-ink shadow-sticker bg-cream text-ink backdrop:bg-ink/50"
      >
        <div className="flex flex-col max-h-[88dvh]">
          <div className="flex gap-3 items-center p-3 bg-sun border-b-2 border-dashed border-ink">
            <DeskSketch kind="globe" className="size-10 shrink-0" />
            <h2 id={id} className="flex-1 font-display text-xl font-extrabold leading-tight">
              Where to?
            </h2>
            <button
              type="button"
              aria-label="Close destinations"
              className={sticker + " bg-paper justify-center"}
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
          </div>
          <label className="block p-4 text-xs font-bold">
            Country or region
            <span className="relative block mt-2">
              <Search size={18} className="absolute top-4 left-3 text-muted" />
              <input
                type="search"
                ref={input}
                value={search}
                placeholder="Search by name or code"
                autoComplete="off"
                className="w-full h-12 pl-10 pr-2 rounded-m bg-paper border-[2.5px] border-ink text-base font-medium focus:ring-2 focus:ring-violet focus:ring-offset-2"
                onChange={(e) => {
                  query(e.target.value);
                  list.current?.scrollTo(0, 0);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    list.current?.querySelector("button")?.focus();
                  }
                  if (e.key === "Enter" && results[0]) {
                    e.preventDefault();
                    pick(results[0]);
                  }
                }}
              />
            </span>
          </label>
          <div
            ref={list}
            className="overflow-y-auto overscroll-contain max-h-[48dvh] space-y-3 px-4 pt-1 pb-5"
            onKeyDown={(e) => {
              const el = e.target as HTMLElement;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next =
                  e.key === "ArrowDown" ? el.nextElementSibling : el.previousElementSibling;
                if (next instanceof HTMLElement) next.focus();
                else if (e.key === "ArrowUp") input.current?.focus();
              }
            }}
          >
            {results.map((code) => (
              <button
                type="button"
                key={code}
                aria-pressed={code === value}
                onClick={() => pick(code)}
                className={
                  sticker +
                  " w-full gap-3 px-3 py-2 text-left text-sm " +
                  (code === value ? "bg-mint" : "bg-paper hover:bg-lavender")
                }
              >
                <span className="border-2 border-current rounded-pill px-2 py-1 -rotate-6 text-xs tracking-widest">
                  {code}
                </span>
                <span className="flex-1">{country(code)}</span>
                {code === value && <Check size={18} />}
              </button>
            ))}
            {!results.length && (
              <p role="status" className="text-sm font-bold">
                {term ? "No matches. Try another name or code." : "No destinations available yet."}
              </p>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
