"use client";
import React, { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { DeskSketch, deskAction } from "../ui/DeskSketch";
import { useToast } from "../ui/Toast";
import { useAuth } from "../providers/AuthProvider";

export const stamps = [
  { id: "spark", name: "A little spark", art: "match" },
  { id: "same-page", name: "Same page", art: "passport" },
  { id: "surprise", name: "Unexpected Twin", art: "crystalBall" },
  { id: "remember", name: "Worth remembering", art: "history" },
] as const;
type Stamp = (typeof stamps)[number]["id"];
type Saved = {
  submission_id: string;
  date: string;
  drop_id: string;
  lane: string;
  similarity: number;
  stamp: Stamp;
  saved_at: string;
};
type Overview = {
  calendar: { date: string; lane: string; count: number }[];
  firstDay: string | null;
  milestones: { id: string; title: string; description: string; value: number; target: number }[];
  scrapbook: Saved[];
  flashbacks: { date: string; label: string }[];
  today: string;
  signed: boolean;
};
type Answers = {
  entries: {
    date: string;
    dropId: string;
    lane: string;
    answers: { prompt: string; answer: string }[];
  }[];
  comparisons: {
    date: string;
    beforeDate: string;
    lane: string;
    prompt: string;
    before: string;
    after: string;
    changed: boolean;
  }[];
};
export type MemoryTarget = { submission: string; date: string };
const tabs = [
  { id: "scrapbook", label: "Scrapbook", art: "passport" },
  { id: "calendar", label: "Calendar", art: "history" },
  { id: "milestones", label: "Milestones", art: "streak" },
  { id: "answers", label: "My picks", art: "everyday" },
  { id: "flashback", label: "Flashbacks", art: "match" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const paper = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker";
const control = deskAction + " disabled:opacity-50 !min-h-11";
const dateText = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const monthText = (month: string) =>
  new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const moveMonth = (month: string, change: number) => {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + change);
  return d.toISOString().slice(0, 7);
};
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: "include" });
  if (!response.ok) throw Error("Could not load the journal.");
  return response.json();
}

export function JournalShelf({
  today,
  target,
  onTarget,
  onDate,
  onJournal,
}: {
  today: string;
  target: MemoryTarget | null;
  onTarget: (target: MemoryTarget | null) => void;
  onDate: (date: string) => void;
  onJournal: () => void;
}) {
  const auth = useAuth(),
    owner = auth.account?.id ?? "guest",
    cache = useQueryClient();
  const [tab, choose] = useState<Tab>("scrapbook"),
    [month, setMonth] = useState(today.slice(0, 7)),
    [answerIndex, setAnswer] = useState(0),
    [memoryCount, setMemoryCount] = useState(6);
  const dialog = useRef<HTMLDialogElement>(null);
  const shelf = useRef<HTMLElement>(null);
  const toast = useToast();
  const overview = useQuery({
    queryKey: ["journal", owner, month],
    queryFn: () => request<Overview>("/v1/history/journal?month=" + month),
    enabled: !auth.isLoading,
    staleTime: 30000,
    retry: false,
    gcTime: 0,
  });
  const answers = useQuery({
    queryKey: ["journal-answers", owner, month],
    queryFn: () => request<Answers>("/v1/history/answers?month=" + month),
    enabled: tab === "answers" && !auth.isLoading,
    staleTime: 60000,
    retry: false,
    gcTime: 0,
  });
  const data = overview.data;
  const existing = data?.scrapbook?.find(
    (s) => s.submission_id === target?.submission && s.date === target?.date
  );
  const mutation = useMutation({
    mutationFn: (stamp: Stamp | null) =>
      request<{ ok: boolean }>("/v1/history/scrapbook", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, stamp }),
      }),
    onSuccess: async (_, stamp) => {
      await cache.invalidateQueries({ queryKey: ["journal", owner] });
      choose("scrapbook");
      onTarget(null);
      dialog.current?.close();
      toast.success(stamp ? "Memory pinned to your scrapbook." : "Memory removed.");
      requestAnimationFrame(() =>
        shelf.current?.scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        })
      );
    },
  });
  useEffect(() => {
    if (target) {
      mutation.reset();
      if (auth.isAuthenticated) dialog.current?.showModal();
      else {
        onTarget(null);
        auth.openLoginModal();
      }
    } else if (dialog.current?.open) dialog.current.close();
  }, [target, auth.isAuthenticated]);
  const monthDays = Array.from(
    {
      length: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(),
    },
    (_, i) => month + "-" + String(i + 1).padStart(2, "0")
  );
  const startWeekday = (new Date(month + "-01T00:00:00Z").getUTCDay() + 6) % 7;
  const activeAnswer = answers.data?.entries[answerIndex];
  const [comparisonCount, moreComparisons] = useState(4);
  const displayedComparisons = answers.data?.comparisons.slice(0, comparisonCount) ?? [];
  function changeMonth(n: number) {
    setMonth((m) => moveMonth(m, n));
    setAnswer(0);
    moreComparisons(4);
  }
  const monthNav = (
    <div className="flex items-center justify-between gap-2">
      <button
        className={control + " !p-0 justify-center size-11"}
        aria-label="Previous month"
        disabled={!data?.firstDay || month <= data.firstDay.slice(0, 7)}
        onClick={() => changeMonth(-1)}
      >
        <ArrowLeft size={18} />
      </button>
      <h3 className="font-display font-extrabold text-base text-center">{monthText(month)}</h3>
      <button
        className={control + " !p-0 justify-center size-11"}
        aria-label="Next month"
        disabled={month >= today.slice(0, 7)}
        onClick={() => changeMonth(1)}
      >
        <ArrowRight size={18} />
      </button>
    </div>
  );
  return (
    <section ref={shelf} className="space-y-3 scroll-mt-4" aria-label="Your memory desk">
      <div className="flex items-center gap-2">
        <DeskSketch kind="passport" className="size-9 -rotate-6" />
        <h2 className="font-display text-xl font-extrabold">Your memory desk</h2>
      </div>
      <div
        role="group"
        aria-label="Journal activities"
        className="grid grid-cols-5 gap-1.5 sm:gap-3"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            aria-label={t.label}
            aria-pressed={tab === t.id}
            onClick={() => choose(t.id)}
            className={
              "sticker-press shadow-sticker rounded-m min-w-0 min-h-[48px] border-[2.5px] border-ink flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-0.5 py-2 font-display font-extrabold " +
              (tab === t.id ? "bg-sun" : "bg-paper hover:bg-lavender")
            }
          >
            <DeskSketch
              kind={t.art}
              className={"size-7 min-[390px]:size-8 sm:size-9 " + (tab === t.id ? "-rotate-6" : "")}
            />
            <span className="text-[10px] min-[390px]:text-xs lg:text-sm">
              <span className="hidden min-[390px]:inline">{t.label}</span>
              <span className="min-[390px]:hidden">
                {t.id === "scrapbook"
                  ? "Pins"
                  : t.id === "milestones"
                    ? "Stamps"
                    : t.id === "flashback"
                      ? "Revisit"
                      : t.label}
              </span>
            </span>
          </button>
        ))}
      </div>
      <div
        className={paper + " p-3 sm:p-5 space-y-4"}
        role="region"
        aria-label={tabs.find((t) => t.id === tab)?.label}
      >
        {overview.isPending ? (
          <p role="status">Opening your memories...</p>
        ) : overview.isError ? (
          <div className="space-y-2">
            <p role="alert">Your memory desk could not load.</p>
            <button className={control} onClick={() => void overview.refetch()}>
              Retry memory desk
            </button>
          </div>
        ) : (
          data && (
            <>
              {tab === "scrapbook" && (
                <>
                  <div className="flex items-center gap-3">
                    <DeskSketch kind="passport" className="size-12 -rotate-6" />
                    <div>
                      <h3 className="font-display text-lg font-extrabold">
                        The Twins you want to remember
                      </h3>
                      <p className="text-sm text-muted">
                        Pin a confirmed Twin from your Drop journal.
                      </p>
                    </div>
                  </div>
                  {!data.signed ? (
                    <button className={control + " !bg-mint"} onClick={auth.openLoginModal}>
                      Sign in and keep memories
                    </button>
                  ) : data.scrapbook.length === 0 ? (
                    <button className={control + " !bg-mint"} onClick={onJournal}>
                      Find a Twin to pin
                    </button>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {data.scrapbook.slice(0, memoryCount).map((s) => {
                          const stamp = stamps.find((t) => t.id === s.stamp)!;
                          return (
                            <article
                              key={s.submission_id + ":" + s.date}
                              className="bg-cream rounded-m border-2 border-ink p-3 space-y-3"
                            >
                              <div className="flex items-center gap-3">
                                <DeskSketch kind={stamp.art} className="size-12 -rotate-6" />
                                <div>
                                  <h4 className="font-display font-extrabold">{stamp.name}</h4>
                                  <p className="text-xs font-bold">
                                    {dateText(s.date)} · {s.lane}
                                  </p>
                                </div>
                              </div>
                              <strong className="block text-xl font-display font-extrabold">
                                {Math.round(s.similarity * 100)}% agreement
                              </strong>
                              <div className="flex gap-2 flex-wrap">
                                <button
                                  className={control + " flex-1 justify-center"}
                                  onClick={() => onDate(s.date)}
                                >
                                  Revisit
                                </button>
                                <button
                                  className={control}
                                  onClick={() =>
                                    onTarget({ submission: s.submission_id, date: s.date })
                                  }
                                >
                                  Edit pin
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                      {memoryCount < data.scrapbook.length && (
                        <button className={control} onClick={() => setMemoryCount((n) => n + 6)}>
                          More memories
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
              {tab === "calendar" && (
                <>
                  {monthNav}
                  <div className="hidden min-[420px]:grid grid-cols-7 text-center font-bold text-xs">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 min-[420px]:grid-cols-7 gap-2">
                    {Array.from({ length: startWeekday }, (_, i) => (
                      <div
                        key={"blank" + i}
                        aria-hidden="true"
                        className="hidden min-[420px]:block"
                      />
                    ))}
                    {monthDays.map((day) => {
                      const plays = data.calendar.filter((d) => d.date === day),
                        count = plays.reduce((n, d) => n + d.count, 0);
                      const content = (
                        <>
                          <span className="text-[10px] font-bold min-[420px]:hidden">
                            {new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
                              weekday: "short",
                              timeZone: "UTC",
                            })}
                          </span>
                          <strong className="font-display text-base">{Number(day.slice(8))}</strong>
                          {count > 0 && (
                            <span className="text-[10px] font-bold">
                              {count} {count === 1 ? "Drop" : "Drops"}
                            </span>
                          )}
                        </>
                      );
                      return count ? (
                        <button
                          key={day}
                          className="rounded-m border-2 border-ink bg-mint shadow-sticker sticker-press min-h-[48px] flex flex-col justify-center items-center"
                          onClick={() => onDate(day)}
                          aria-label={dateText(day) + ", " + count + " played Drops"}
                        >
                          {content}
                        </button>
                      ) : (
                        <div
                          key={day}
                          className={
                            "rounded-m border border-ink/30 min-h-[48px] flex flex-col justify-center items-center " +
                            (day === today ? "bg-sun" : "bg-cream text-muted")
                          }
                        >
                          {content}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted">
                    Tap a mint date to reopen your Drops. Dates use the daily 7 AM IST reset.
                  </p>
                </>
              )}
              {tab === "milestones" && (
                <>
                  <h3 className="font-display text-lg font-extrabold">
                    {data.milestones.filter((m) => m.value >= m.target).length} of{" "}
                    {data.milestones.length} stamps earned
                  </h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {data.milestones.map((m, i) => {
                      const complete = m.value >= m.target;
                      return (
                        <article
                          key={m.id}
                          className={
                            "p-3 border-2 border-ink rounded-m space-y-2 " +
                            (complete ? "bg-lavender" : "bg-cream")
                          }
                        >
                          <div className="flex items-center gap-2">
                            <DeskSketch
                              kind={
                                i === 3
                                  ? "orbit"
                                  : i === 2
                                    ? "match"
                                    : i === 0
                                      ? "history"
                                      : "passport"
                              }
                              className="size-10 -rotate-6"
                            />
                            <div className="flex-1">
                              <h4 className="font-display font-extrabold">{m.title}</h4>
                              <span className="text-xs font-bold">
                                {complete
                                  ? "Earned"
                                  : Math.min(m.value, m.target) + " / " + m.target}
                              </span>
                            </div>
                            {complete && <Check size={20} />}
                          </div>
                          <p className="text-sm">{m.description}</p>
                          <div
                            role="progressbar"
                            aria-label={m.title + " progress"}
                            aria-valuemin={0}
                            aria-valuemax={m.target}
                            aria-valuenow={Math.min(m.value, m.target)}
                            className="w-full h-4 rounded-pill border-2 border-ink overflow-hidden bg-paper"
                          >
                            <div
                              className={"h-full " + (complete ? "bg-mint" : "bg-sun")}
                              style={{
                                width: (100 * Math.min(m.value, m.target)) / m.target + "%",
                              }}
                            />
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
              {tab === "answers" && (
                <>
                  {monthNav}
                  {answers.isPending ? (
                    <p role="status">Opening your saved answers...</p>
                  ) : answers.isError ? (
                    <button className={control} onClick={() => void answers.refetch()}>
                      Retry answer journal
                    </button>
                  ) : (
                    <>
                      {displayedComparisons.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="font-display font-extrabold">Then and now</h3>
                          <p className="text-sm text-muted">
                            The same questions, answered on different days.
                          </p>
                          {displayedComparisons.map((c, i) => (
                            <article
                              key={c.date + c.lane + c.prompt + i}
                              className="border-2 border-ink rounded-m p-3 space-y-2"
                            >
                              <h4 className="font-bold text-sm">{c.prompt}</h4>
                              <div className="grid grid-cols-2 gap-2">
                                <div className="rounded-m border border-ink bg-lavender p-2 break-words">
                                  <span className="block text-xs font-bold">
                                    {dateText(c.beforeDate)}
                                  </span>
                                  {c.before}
                                </div>
                                <div className="rounded-m border border-ink bg-mint p-2 break-words">
                                  <span className="block text-xs font-bold">
                                    {dateText(c.date)}
                                  </span>
                                  {c.after}
                                </div>
                              </div>
                              <span className="text-xs font-bold">
                                {c.changed ? "A different pick" : "Still your pick"}
                              </span>
                            </article>
                          ))}
                          {comparisonCount < (answers.data?.comparisons.length ?? 0) && (
                            <button
                              className={control}
                              onClick={() => moreComparisons((n) => n + 4)}
                            >
                              More comparisons
                            </button>
                          )}
                        </div>
                      )}
                      {activeAnswer ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              className={control + " !p-0 size-11 justify-center"}
                              aria-label="Previous answer sheet"
                              disabled={!answerIndex}
                              onClick={() => setAnswer((i) => i - 1)}
                            >
                              <ArrowLeft size={18} />
                            </button>
                            <div className="text-center">
                              <h3 className="font-display font-extrabold">
                                {dateText(activeAnswer.date)}
                              </h3>
                              <p className="text-xs">
                                {activeAnswer.lane} · {answerIndex + 1} of{" "}
                                {answers.data!.entries.length}
                              </p>
                            </div>
                            <button
                              className={control + " !p-0 size-11 justify-center"}
                              aria-label="Next answer sheet"
                              disabled={answerIndex >= answers.data!.entries.length - 1}
                              onClick={() => setAnswer((i) => i + 1)}
                            >
                              <ArrowRight size={18} />
                            </button>
                          </div>
                          <div className="bg-cream rounded-m border-2 border-ink divide-y-2 divide-dashed divide-ink/30">
                            {activeAnswer.answers.map((a, i) => (
                              <div key={i} className="p-3 break-words">
                                <p className="text-sm font-bold">{a.prompt}</p>
                                <p className="flex items-center gap-2 mt-1">
                                  <Check size={17} className="shrink-0" />
                                  {a.answer}
                                </p>
                              </div>
                            ))}
                          </div>
                          {!displayedComparisons.length && (
                            <p className="text-xs text-muted">
                              When a question returns, you can compare your earlier pick here.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm">Your played Drops will fill this answer journal.</p>
                      )}
                    </>
                  )}
                </>
              )}
              {tab === "flashback" && (
                <>
                  <div className="flex items-center gap-3">
                    <DeskSketch kind="history" className="size-12 -rotate-6" />
                    <div>
                      <h3 className="font-display text-lg font-extrabold">This day in history</h3>
                      <p className="text-sm text-muted">
                        Revisit real memories from this date, a month ago or a week ago.
                      </p>
                    </div>
                  </div>
                  {data.flashbacks.length ? (
                    data.flashbacks.map((f) => (
                      <button
                        key={f.date}
                        className={control + " w-full justify-between !bg-cream"}
                        onClick={() => onDate(f.date)}
                      >
                        <span>
                          <strong className="block">{f.label}</strong>
                          <span className="text-xs">{dateText(f.date)}</span>
                        </span>
                        <ArrowRight size={18} />
                      </button>
                    ))
                  ) : (
                    <div className="bg-lavender p-4 border-2 border-ink rounded-m">
                      <p className="font-bold">Your next memory is waiting to happen.</p>
                      <p className="text-sm mt-1">
                        Play today, and revisit this Drop when its first anniversary arrives.
                      </p>
                    </div>
                  )}
                </>
              )}
            </>
          )
        )}
      </div>
      <dialog
        ref={dialog}
        aria-label="Pin a Twin memory"
        onClose={() => onTarget(null)}
        onCancel={(e) => {
          if (mutation.isPending) e.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-auto p-4 bg-cream text-ink rounded-l border-[2.5px] border-ink shadow-sticker backdrop:bg-ink/50"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-xl font-extrabold">Pin this Twin</h3>
          <button
            className={control + " !p-0 size-11 justify-center"}
            aria-label="Close memory picker"
            disabled={mutation.isPending}
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <p className="text-sm mb-4">Choose a stamp for your private scrapbook.</p>
        <div className="grid grid-cols-2 gap-3">
          {stamps.map((stamp) => (
            <button
              key={stamp.id}
              className={
                control +
                " flex-col text-center justify-center " +
                (existing?.stamp === stamp.id ? "!bg-mint" : "")
              }
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(stamp.id)}
            >
              <DeskSketch kind={stamp.art} className="size-12 -rotate-6" />
              {stamp.name}
            </button>
          ))}
        </div>
        {existing && (
          <button
            className={control + " mt-4 w-full justify-center"}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(null)}
          >
            Remove from scrapbook
          </button>
        )}
        {mutation.isPending && (
          <p role="status" className="mt-3">
            Saving...
          </p>
        )}
        {mutation.isError && (
          <p role="alert" className="mt-3">
            Could not save this memory. Please try again.
          </p>
        )}
      </dialog>
    </section>
  );
}
