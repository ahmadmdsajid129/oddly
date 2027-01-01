"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { JournalShelf, type MemoryTarget } from "@/components/history/JournalShelf";
import { ArrowLeft, ArrowRight, ChevronDown, X, Share2, Heart } from "lucide-react";
import { offsetDate, todayDropDate } from "@oddly/shared";
import { getSyncedNowMs } from "@/lib/server-clock";
import type { HistoryResponse } from "@oddly/api-client";
import { Page } from "@/components/ui/AppShell";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { TierBadge } from "@/components/ui/Card";
import { Discovery } from "@/components/play/Discovery";
import { useAuth } from "@/components/providers/AuthProvider";
import { api } from "@/lib/api";

type Entry = HistoryResponse["items"][number];
type Lane = "all" | "everyday" | "memes";
const lanes = [
  { id: "all", label: "All lanes", icon: "history" },
  { id: "everyday", label: "Everyday", icon: "everyday" },
  { id: "memes", label: "Memes", icon: "memes" },
] as const;
const frame = "rounded-l border-[2.5px] border-ink bg-paper shadow-sticker";
const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));

function ArchiveEntry({
  item,
  expanded,
  onExpand,
  onCard,
  onPin,
}: {
  item: Entry;
  expanded: boolean;
  onExpand: () => void;
  onCard: (url: string) => void;
  onPin: () => void;
}) {
  const status = item.matchStatus;
  const similarity = status === "locked" ? item.similarity : null;
  const hasScore = typeof similarity === "number" && Number.isFinite(similarity);
  const showOddness = status !== "waiting" && item.oddnessAvailable === true;
  const title =
    status === "locked"
      ? "Twin found"
      : status === "closest"
        ? "Closest so far"
        : status === "waiting"
          ? "Pairing pending"
          : status === "unmatched"
            ? "No mutual Twin this Drop"
            : "Drop played";
  const lane = lanes.find((l) => l.id === item.laneSlug);
  const art = lane?.icon ?? "history";

  return (
    <article className={frame + " overflow-hidden"}>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-cream border-b-2 border-dashed border-ink px-3 sm:px-4 py-2">
        <time className="font-display text-sm font-extrabold" dateTime={item.dropDate}>
          {dateLabel(item.dropDate)}
        </time>
        {lane && (
          <span className="flex items-center gap-1 text-xs font-bold">
            <DeskSketch kind={art} className="size-6" />
            {lane.label}
          </span>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <DeskSketch
            kind={status === "locked" || status === "closest" ? "match" : "history"}
            className="size-10 sm:size-14 -rotate-6"
          />
          <div className="min-w-0">
            <h3 className="font-display font-extrabold text-base sm:text-lg leading-tight">
              {title}
            </h3>
            {hasScore && item.twinCity !== "Hidden" && (
              <p className="text-xs text-muted break-words">{item.twinCity}</p>
            )}
            {showOddness && (
              <p className="text-xs mt-1 font-medium">
                {Math.round(item.sharerPercentile)}% odd <span aria-hidden="true">·</span>{" "}
                {item.sharerTier}
              </p>
            )}
          </div>
        </div>
        {hasScore && (
          <div className="text-center bg-mint px-2 sm:px-3 py-2 border-2 border-ink rounded-m -rotate-2">
            <strong className="font-display text-xl sm:text-2xl leading-none tabular-nums block">
              {Math.round(similarity * 100)}%
            </strong>
            <span className="text-xs font-bold">agreement</span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2 px-3 sm:px-4 pb-4">
        <button
          type="button"
          className={deskAction + " flex-1 justify-between"}
          aria-expanded={expanded}
          onClick={onExpand}
        >
          {expanded ? "Close entry" : "Open entry"}{" "}
          <ChevronDown size={18} className={expanded ? "rotate-180" : ""} />
        </button>
        {status === "locked" && (
          <button type="button" className={deskAction} onClick={onPin}>
            <Heart size={17} /> Pin memory
          </button>
        )}
        {item.shareCardUrl && (
          <button type="button" className={deskAction} onClick={() => onCard(item.shareCardUrl!)}>
            <Share2 size={17} /> Card
          </button>
        )}
      </div>
      {expanded && (
        <div className="border-t-2 border-dashed border-ink p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center font-bold text-xs">
            <span className="bg-cream border-2 border-ink rounded-m px-3 py-2">
              {item.answersCount} answers submitted
            </span>
            {showOddness && <TierBadge tier={item.sharerTier} />}
          </div>
          {status === "waiting" && (
            <p className="text-sm">Come back after the next 7 AM IST Drop for your final result.</p>
          )}
          {status === "unmatched" && (
            <div className="space-y-3">
              <p className="text-sm">Your play still counts toward your streak.</p>
              <Link href="/friends" className={deskAction + " !bg-mint"}>Compare with a friend</Link>
            </div>
          )}
          <Discovery id={item.dropId} />
        </div>
      )}
    </article>
  );
}

export default function HistoryPage() {
  const auth = useAuth();
  const viewer = auth.account?.id ?? "guest";
  const [lane, setLane] = useState<Lane>("all");
  const [target, setTarget] = useState<MemoryTarget | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const journal = useRef<HTMLElement>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const limit = 30;
  const [card, setCard] = useState<string | null>(null);
  const [cardError, setCardError] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const all = useQuery({
    queryKey: ["archive", viewer, "all", 0],
    queryFn: () => api.history.get({ limit }),
    enabled: !auth.isLoading,
    staleTime: 15_000,
    gcTime: 0,
    retry: false,
  });
  const filtered = useQuery({
    queryKey: ["archive-page", viewer, lane, offset, selectedDate],
    queryFn: () =>
      api.history.get({
        limit,
        offset,
        lane: lane === "all" ? undefined : lane,
        date: selectedDate ?? undefined,
      }),
    enabled: (lane !== "all" || offset > 0 || !!selectedDate) && !auth.isLoading,
    staleTime: 60_000,
  });
  const archive = lane === "all" && offset === 0 && !selectedDate ? all : filtered;
  const items = archive.data?.items ?? [];
  const streak = all.data?.streak;
  const today = todayDropDate(new Date(getSyncedNowMs()));
  const days = Array.from({ length: 7 }, (_, i) => offsetDate(today, i - 6));
  const recentDays = new Set(all.data?.items.map((item) => item.dropDate) ?? []);
  const groups = Array.from(new Set(items.map((item) => item.dropDate)));
  const pending = auth.isLoading || archive.isPending;
  function selectLane(id: Lane) {
    setLane(id);
    setOffset(0);
    setEntry(null);
  }
  function scrollJournal() {
    journal.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  function openDay(day: string) {
    setSelectedDate(day);
    setLane("all");
    setOffset(0);
    setEntry(null);
    requestAnimationFrame(scrollJournal);
  }
  function openCard(url: string) {
    setCardError(false);
    setCard(url);
    modal.current?.showModal();
  }
  return (
    <Page variant="bleed">
      <main className="max-w-[1200px] mx-auto px-3 sm:px-5 lg:px-8 py-4 sm:py-6 space-y-6">
        <header className="flex items-start sm:items-center gap-3">
          <Link
            href="/"
            aria-label="Back to home"
            className={deskAction + " !p-0 size-11 shrink-0 justify-center"}
          >
            <ArrowLeft size={19} />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
              <DeskSketch kind="history" className="size-9 sm:size-11" /> Twin Archive
            </h1>
            <p className="text-sm text-muted mt-1">Your Drops, saved one day at a time.</p>
          </div>
          <Link href="/globe" className={deskAction + " hidden sm:flex"}>
            <DeskSketch kind="globe" className="size-8" /> Twin trails
          </Link>
        </header>
        <Link href="/games" className={deskAction + " !bg-sun/40 justify-start"}><DeskSketch kind="match" className="size-8" /> Your game records <ArrowRight size={17} /></Link>
        <Link href="/friends" className={deskAction + " !bg-lavender justify-start"}><DeskSketch kind="match" className="size-8" /> Compare a Drop with a friend <ArrowRight size={17} /></Link>
        <section
          aria-label="Your archive overview"
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(250px,.75fr)] gap-4"
        >
          <div className={frame + " p-3 sm:p-4 relative"}>
            <h2 className="font-display font-extrabold text-lg mb-3 flex items-center gap-2">
              <DeskSketch kind="history" className="size-8" /> Last 7 Drops
            </h2>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {days.map((day) => (
                <div
                  key={day}
                  aria-label={
                    dateLabel(day) +
                    (all.data ? (recentDays.has(day) ? ", played" : ", no entry") : "")
                  }
                  className={
                    "min-w-0 py-2 px-0.5 border-2 border-ink rounded-m text-center " +
                    (all.data && recentDays.has(day) ? "bg-mint" : "bg-cream")
                  }
                >
                  <span className="font-bold text-[10px] sm:text-xs block">
                    {new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
                      weekday: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                  <span className="font-display font-extrabold text-base sm:text-xl block">
                    {Number(day.slice(8))}
                  </span>
                  <span aria-hidden="true" className="block text-xs font-bold">
                    {all.data && recentDays.has(day) ? "✓" : "·"}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted mt-3">
              {all.isError
                ? "Recent days are unavailable."
                : all.data
                  ? days.some((day) => recentDays.has(day))
                    ? "Mint marks a day in your archive."
                    : "Your first played day will be marked here."
                  : "Loading your days…"}
            </p>
          </div>
          <div className={frame + " p-3 sm:p-4"}>
            <h2 className="font-display font-extrabold text-lg flex items-center gap-2 mb-3">
              <DeskSketch kind="streak" className="size-8" /> Your progress
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Current streak", value: streak?.current, colour: "bg-sun" },
                { label: "Best streak", value: streak?.longest, colour: "bg-lavender" },
                { label: "Drops played", value: all.data?.total, colour: "bg-mint" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={stat.colour + " border-2 border-ink rounded-m p-2 min-w-0"}
                >
                  <strong className="block font-display font-extrabold text-2xl tabular-nums">
                    {stat.value ?? "—"}
                  </strong>
                  <span className="block font-bold text-xs leading-tight">{stat.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <JournalShelf
          key={viewer}
          today={today}
          target={target}
          onTarget={setTarget}
          onDate={openDay}
          onJournal={scrollJournal}
        />
        <section ref={journal} aria-label="Drop archive" className="space-y-4 scroll-mt-4">
          {selectedDate && (
            <div className="flex flex-wrap items-center gap-2">
              <strong className="font-display">Revisiting {dateLabel(selectedDate)}</strong>
              <button
                className={deskAction}
                onClick={() => {
                  setSelectedDate(null);
                  setOffset(0);
                  setEntry(null);
                }}
              >
                All dates <X size={18} />
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-extrabold">Your Drop journal</h2>
            <div
              role="group"
              aria-label="Filter by lane"
              className="grid grid-cols-3 gap-2 w-full sm:w-auto"
            >
              {lanes.map((l) => (
                <button
                  key={l.id}
                  className={
                    deskAction +
                    " !px-2 justify-center gap-1 min-w-0 text-xs " +
                    (lane === l.id ? "!bg-sun" : "")
                  }
                  aria-pressed={lane === l.id}
                  onClick={() => selectLane(l.id)}
                >
                  <DeskSketch kind={l.icon} className="size-6" />
                  <span>{l.label}</span>
                </button>
              ))}
            </div>
          </div>
          {pending ? (
            <div role="status" className={frame + " p-5 font-bold"}>
              Opening your archive...
            </div>
          ) : archive.isError || !archive.data?.ok ? (
            <div role="alert" className={frame + " p-5 space-y-3"}>
              <h3 className="font-display font-extrabold text-lg">Could not open the archive</h3>
              <p className="text-sm">Your history may be temporarily unavailable.</p>
              <button className={deskAction} onClick={() => void archive.refetch()}>
                Try again
              </button>
            </div>
          ) : !items.length ? (
            <div className={frame + " p-6 text-center space-y-3"}>
              <DeskSketch kind="history" className="size-16 mx-auto -rotate-6" />
              <h3 className="font-display text-xl font-extrabold">
                {lane === "all" ? "Your journal is waiting" : "Nothing in this lane yet"}
              </h3>
              <p className="text-sm text-muted">Play a Drop to add a page to your archive.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/" className={deskAction + " !bg-mint"}>
                  Play today
                </Link>
                {!auth.isAuthenticated && (
                  <button className={deskAction} onClick={auth.openLoginModal}>
                    Sign in to sync
                  </button>
                )}
                {lane !== "all" && (
                  <button className={deskAction} onClick={() => selectLane("all")}>
                    Show all lanes
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {groups.map((day) => (
                <section key={day} className="space-y-3">
                  <h3 className="font-display text-sm font-extrabold flex items-center gap-2">
                    <span className="size-3 rounded-pill bg-coral border-2 border-ink" />{" "}
                    {dateLabel(day)}{" "}
                    <span className="flex-1 border-t-2 border-dashed border-ink/30" />
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 items-start">
                    {items
                      .filter((item) => item.dropDate === day)
                      .map((item) => (
                        <ArchiveEntry
                          key={item.submissionId}
                          item={item}
                          expanded={entry === item.submissionId}
                          onExpand={() =>
                            setEntry(entry === item.submissionId ? null : item.submissionId)
                          }
                          onCard={openCard}
                          onPin={() =>
                            setTarget({ submission: item.submissionId, date: item.dropDate })
                          }
                        />
                      ))}
                  </div>
                </section>
              ))}
              <div className="flex flex-wrap justify-between gap-3 items-center">
                <button
                  className={deskAction}
                  disabled={!offset}
                  onClick={() => {
                    setOffset((n) => Math.max(0, n - limit));
                    setEntry(null);
                  }}
                >
                  Newer Drops
                </button>
                <span className="text-sm font-bold">
                  {offset + 1} to {offset + items.length} of {archive.data.total}
                </span>
                <button
                  className={deskAction}
                  disabled={offset + items.length >= archive.data.total}
                  onClick={() => {
                    setOffset((n) => n + limit);
                    setEntry(null);
                  }}
                >
                  Older Drops
                </button>
              </div>
            </>
          )}
        </section>
        <Link href="/globe" className={deskAction + " sm:hidden justify-center"}>
          <DeskSketch kind="globe" className="size-8" /> Explore Twin trails
        </Link>
        <dialog
          ref={modal}
          aria-label="Archived share card"
          onClose={() => setCard(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) modal.current?.close();
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-sm max-h-[90dvh] overflow-auto bg-cream text-ink border-[2.5px] border-ink rounded-l shadow-sticker p-3 backdrop:bg-ink/50"
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="font-display font-extrabold">Your archived card</h2>
            <button
              aria-label="Close card"
              className={deskAction + " !p-0 size-11 justify-center"}
              onClick={() => modal.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {cardError ? (
            <p role="alert">This card is unavailable. Your Drop is still saved.</p>
          ) : (
            card && (
              /* eslint-disable-next-line @next/next/no-img-element */ <img
                src={card}
                alt="Archived OmeTwin share card"
                onError={() => setCardError(true)}
                className="w-full h-auto rounded-m"
              />
            )
          )}
        </dialog>
      </main>
    </Page>
  );
}
