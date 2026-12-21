"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useAuth } from "../providers/AuthProvider";
import { useToast } from "../ui/Toast";
import { DeskSketch, deskAction } from "../ui/DeskSketch";
import { ProceduralAvatar } from "../orbit/ProceduralAvatar";
import { colors } from "@oddly/ui-tokens";
import { Check, ChevronLeft, ChevronRight, Lock, Trash2 } from "lucide-react";

type Palette = "violet" | "mint" | "coral" | "sun" | "lilac";
type Face = "wink" | "smile" | "wonder";
type Accessory = "none" | "pin" | "crown" | "spark" | "star" | "clock";
type Avatar = { palette: Palette; face: Face; accessory: Accessory };
type Capsule = {
  date: string;
  opens: string;
  opened: boolean;
  ready: boolean;
  mood?: string;
  note?: string;
};
type Board = {
  today: string;
  week: string;
  avatar: Avatar;
  palettes: Palette[];
  faces: Face[];
  accessories: { id: Accessory; unlocked: boolean }[];
  achievements: {
    id: string;
    title: string | null;
    hint: string;
    earned: string | null;
    reward: Accessory | null;
  }[];
  replay: {
    date: string;
    prompt: string;
    options: string[];
    guess: number | null;
    answer: number | null;
  } | null;
  sealedToday: boolean;
  totalCapsules: number;
  capsules: Capsule[];
};
type Action =
  | { action: "avatar"; avatar: Avatar }
  | { action: "guess"; week: string; choice: number }
  | { action: "seal"; mood: string; note: string }
  | { action: "open" | "remove"; date: string };
const paper =
  "min-w-0 rounded-l border-[2.5px] border-ink shadow-sticker bg-paper p-4 sm:p-5 space-y-4";
const action = deskAction + " disabled:opacity-50 disabled:cursor-not-allowed";
const names: Record<Accessory, string> = {
  none: "No extra",
  pin: "Mint pin",
  crown: "Paper crown",
  spark: "Memory spark",
  star: "Week star",
  clock: "Time charm",
};
const moods = ["Curious", "Calm", "Excited", "Reflective", "Hopeful"];
const tabs = [
  { id: "avatar", label: "Avatar", art: "account" },
  { id: "replay", label: "Past self", art: "history" },
  { id: "secrets", label: "Secrets", art: "starChart" },
  { id: "capsules", label: "Capsules", art: "ticketHunt" },
] as const;
const formatDate = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

function AvatarArt({ value, size = 120 }: { value: Avatar; size?: number }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={value.palette + " " + value.face + " avatar with " + names[value.accessory]}
      className="shrink-0"
      stroke={colors.ink}
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        fill={colors.paper}
        d="M50 4Q88 3 95 43Q101 81 69 94Q30 103 11 75Q-1 50 12 24Q26 5 50 4Z"
      />
      <path
        fill={colors[value.palette]}
        d="M49 13Q79 10 85 40Q94 70 67 85Q38 95 20 72Q7 46 23 25Q33 13 49 13Z"
      />
      <path d="M26 30q8-8 17-9" stroke={colors.paper} strokeWidth="4" fill="none" />
      <circle cx="35" cy="48" r="4" fill={colors.ink} stroke="none" />
      {value.face === "wink" ? (
        <path d="M60 49q6-7 11 0" fill="none" />
      ) : (
        <circle cx="65" cy="48" r="4" fill={colors.ink} stroke="none" />
      )}
      {value.face === "wonder" ? (
        <ellipse cx="50" cy="65" rx="7" ry="9" fill={colors.paper} />
      ) : (
        <path d="M37 61q13 19 26 0Z" fill={colors.paper} />
      )}
      {value.accessory === "pin" && <path fill={colors.mint} d="M76 16l8 8-7 8-7-7Z" />}
      {value.accessory === "crown" && (
        <path fill={colors.sun} d="M28 24l-6-16 14 6L49 2l13 13 15-8-6 18Z" />
      )}
      {value.accessory === "spark" && (
        <path fill={colors.mint} d="M78 4q2 14 15 15-13 2-15 16-3-14-16-16 13-1 16-15Z" />
      )}
      {value.accessory === "star" && (
        <path fill={colors.sun} d="M79 3l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" />
      )}
      {value.accessory === "clock" && (
        <g>
          <circle cx="78" cy="25" r="15" fill={colors.sun} />
          <path d="M78 15v10l7 5" fill="none" />
        </g>
      )}
    </svg>
  );
}

async function workshop(offset: number, body?: Action): Promise<Board> {
  const response = await fetch("/v1/me/workshop?offset=" + offset, {
    credentials: "include",
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.error || "WORKSHOP_UNAVAILABLE");
  }
  const data = await response.json();
  if (!data.avatar || !Array.isArray(data.achievements) || !Array.isArray(data.capsules))
    throw Error("WORKSHOP_UNAVAILABLE");
  return data;
}
function useWorkshop(offset = 0) {
  const auth = useAuth();
  return useQuery({
    queryKey: ["personal-workshop", auth.account?.id, offset],
    queryFn: () => workshop(offset),
    enabled: !!auth.account,
    retry: false,
    staleTime: 20000,
    gcTime: 0,
  });
}
export function WorkshopProfileAvatar() {
  const auth = useAuth();
  const query = useQuery({
    queryKey: ["profile-avatar", auth.account?.id],
    enabled: !!auth.account,
    queryFn: async () => {
      const response = await fetch("/v1/me/avatar", { credentials: "include", cache: "no-store" });
      if (!response.ok) throw Error("Avatar unavailable");
      const data = await response.json();
      if (!data.avatar) throw Error("Avatar unavailable");
      return data.avatar as Avatar;
    },
    retry: false,
  });
  return query.data ? (
    <AvatarArt value={query.data} size={66} />
  ) : (
    <ProceduralAvatar
      size={66}
      seed={auth.account?.displayName || "ometwin-guest"}
      className="-rotate-3"
    />
  );
}
export function MeWorkshop({
  selectedTab,
  onSelectTab,
}: {
  selectedTab?: (typeof tabs)[number]["id"];
  onSelectTab?: (tab: (typeof tabs)[number]["id"]) => void;
}) {
  const auth = useAuth();
  const cache = useQueryClient();
  const { toast } = useToast();
  const [internalTab, setInternalTab] = useState<(typeof tabs)[number]["id"]>("avatar");
  const tab = selectedTab ?? internalTab;
  const setTab = onSelectTab ?? setInternalTab;
  const [offset, setOffset] = useState(0);
  const [draft, setDraft] = useState<Avatar | null>(null),
    [mood, setMood] = useState(moods[0]!),
    [note, setNote] = useState(""),
    [remove, setRemove] = useState<string | null>(null);
  const query = useWorkshop(offset),
    data = query.data;
  const savedAvatar = data?.avatar;
  useEffect(() => {
    if (savedAvatar) setDraft((previous) => previous ?? savedAvatar);
  }, [savedAvatar]);
  const mutation = useMutation({
    mutationFn: (cmd: Action) => workshop(offset, cmd),
    onSuccess: (fresh, cmd) => {
      cache.setQueryData(["personal-workshop", auth.account?.id, offset], fresh);
      void cache.invalidateQueries({ queryKey: ["personal-workshop", auth.account?.id] });
      void cache.invalidateQueries({ queryKey: ["me-receipt", auth.account?.id] });
      if (cmd.action === "seal") {
        setNote("");
        setOffset(0);
        toast("Sealed for your future self", "success");
      }
      if (cmd.action === "avatar") {
        setDraft(fresh.avatar);
        cache.setQueryData(["profile-avatar", auth.account?.id], fresh.avatar);
        toast("Your new avatar is ready", "success");
      }
      if (cmd.action === "remove") {
        setRemove(null);
        setOffset(0);
      }
    },
    onError: () => toast("Could not save that change. Please try again.", "error"),
  });
  function play(cmd: Action) {
    mutation.mutate(cmd);
  }
  return (
    <section id="personal-workshop" aria-label="Personal workshop" className={paper}>
      <header className="flex gap-3 items-center">
        <DeskSketch kind="account" className="size-11 -rotate-6" />
        <div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold">My workshop</h2>
          <p className="text-xs text-muted">Make a little something just for you.</p>
        </div>
      </header>
      {!auth.account ? (
        <button className={action + " !bg-mint w-full"} onClick={auth.openLoginModal}>
          Sign in to personalise your desk
        </button>
      ) : query.isPending ? (
        <p role="status">Opening your workshop…</p>
      ) : query.isError ? (
        <button className={action} onClick={() => void query.refetch()}>
          Retry workshop
        </button>
      ) : (
        data && (
          <>
            <div
              role="group"
              aria-label="Workshop activities"
              className="grid grid-cols-2 min-[440px]:grid-cols-4 gap-2"
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  className={
                    action +
                    " flex-col justify-center !gap-1 !px-2 " +
                    (tab === t.id ? "!bg-sun" : "!bg-cream")
                  }
                  aria-pressed={tab === t.id}
                  disabled={mutation.isPending}
                  onClick={() => {
                    setTab(t.id);
                    setRemove(null);
                    setOffset(0);
                  }}
                >
                  <DeskSketch kind={t.art} className="size-8" />
                  <span className="text-xs">{t.label}</span>
                </button>
              ))}
            </div>
            {tab === "avatar" && draft && (
              <div className="space-y-4">
                <div className="rounded-m border-2 border-dashed border-ink bg-cream p-4 grid place-items-center">
                  <AvatarArt value={draft} size={136} />
                  <span className="text-xs font-bold mt-2">Your sticker preview</span>
                </div>
                <div className="space-y-2">
                  <h3 className="font-display font-bold">Ink colour</h3>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {data.palettes.map((p) => (
                      <button
                        type="button"
                        key={p}
                        className={
                          action + " flex-col !p-2 " + (p === draft.palette ? "!bg-sun" : "")
                        }
                        onClick={() => setDraft({ ...draft, palette: p })}
                        aria-pressed={p === draft.palette}
                        disabled={mutation.isPending}
                      >
                        <span
                          className="size-6 rounded-pill border-2 border-ink"
                          style={{ backgroundColor: colors[p] }}
                        />
                        <span className="capitalize text-xs">{p}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="font-display font-bold">Expression</h3>
                  <div className="grid grid-cols-3 gap-2">
                    {data.faces.map((f) => (
                      <button
                        key={f}
                        className={action + " flex-col !p-2 " + (f === draft.face ? "!bg-sun" : "")}
                        aria-pressed={f === draft.face}
                        disabled={mutation.isPending}
                        onClick={() => setDraft({ ...draft, face: f })}
                      >
                        <AvatarArt value={{ ...draft, face: f, accessory: "none" }} size={42} />
                        <span className="capitalize text-xs">{f}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="font-display font-bold">Accessory drawer</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {data.accessories.map((a) => (
                      <button
                        key={a.id}
                        className={
                          action + " flex-col !p-2 " + (a.id === draft.accessory ? "!bg-sun" : "")
                        }
                        disabled={!a.unlocked || mutation.isPending}
                        aria-label={names[a.id] + (a.unlocked ? "" : " (locked)")}
                        aria-pressed={a.id === draft.accessory}
                        onClick={() => setDraft({ ...draft, accessory: a.id })}
                      >
                        <span className="relative">
                          <AvatarArt value={{ ...draft, accessory: a.id }} size={44} />
                          {!a.unlocked && (
                            <Lock
                              className="absolute bottom-0 right-0 bg-paper rounded-m p-0.5"
                              size={20}
                            />
                          )}
                        </span>
                        <span className="text-xs text-center">{names[a.id]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted">
                    Unlock extras by completing secret achievements.
                  </p>
                </div>
                <button
                  className={action + " w-full justify-center !bg-mint"}
                  disabled={
                    mutation.isPending || JSON.stringify(draft) === JSON.stringify(data.avatar)
                  }
                  onClick={() => play({ action: "avatar", avatar: draft })}
                >
                  {" "}
                  <Check size={17} /> Save my avatar
                </button>
              </div>
            )}
            {tab === "replay" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <DeskSketch kind="history" />
                  <h3 className="font-display font-extrabold">Would you remember?</h3>
                </div>
                {!data.replay ? (
                  <div className="p-3 rounded-m bg-cream border-2 border-dashed border-ink">
                    <p>
                      Play more Drops. Your next weekly memory will come from your own past answer.
                    </p>
                    <Link className={action + " mt-3"} href="/">
                      Play a Drop
                    </Link>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-muted">
                      From {formatDate(data.replay.date)} · One memory each week
                    </p>
                    <div className="rounded-m border-2 border-ink bg-lavender p-4 space-y-3">
                      <h4 className="font-display font-bold">{data.replay.prompt}</h4>
                      <p className="text-xs">Which answer did you choose?</p>
                      {data.replay.options.map((option, i) => (
                        <button
                          key={i}
                          disabled={data.replay!.guess !== null || mutation.isPending}
                          className={
                            action +
                            " w-full " +
                            (i === data.replay!.answer
                              ? "!bg-mint !opacity-100"
                              : i === data.replay!.guess
                                ? "!bg-sun !opacity-100"
                                : "")
                          }
                          onClick={() => play({ action: "guess", week: data.week, choice: i })}
                        >
                          {option}
                          {data.replay!.answer === i && <Check size={18} />}
                        </button>
                      ))}
                    </div>
                    {data.replay.guess !== null && (
                      <div
                        className="rounded-m p-3 border-2 border-ink bg-cream font-bold text-sm"
                        role="status"
                      >
                        {data.replay.guess === data.replay.answer
                          ? "You remembered!"
                          : "A little surprise!"}{" "}
                        Your earlier answer was {data.replay.options[data.replay.answer!]}.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {tab === "secrets" && (
              <div className="space-y-3">
                <h3 className="font-display font-extrabold">Secret sticker collection</h3>
                <p className="text-xs text-muted">
                  Discover rewards as you play. {data.achievements.filter((a) => a.earned).length}/
                  {data.achievements.length} uncovered.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {data.achievements.map((a) => (
                    <article
                      key={a.id}
                      className={
                        "p-3 rounded-m border-2 border-dashed border-ink " +
                        (a.earned ? "bg-cream" : "bg-lavender")
                      }
                    >
                      <div className="flex items-center gap-2">
                        {a.earned ? (
                          <DeskSketch kind="starChart" className="size-9 -rotate-6" />
                        ) : (
                          <Lock size={24} />
                        )}
                        <strong className="font-display text-sm">
                          {a.title || "Hidden sticker"}
                        </strong>
                      </div>
                      <p className="text-xs mt-2">{a.hint}</p>
                      {a.earned && (
                        <p className="text-xs font-bold mt-2">
                          Earned {formatDate(a.earned)}
                          {a.reward ? " · " + names[a.reward] : ""}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            )}
            {tab === "capsules" && (
              <div className="space-y-4">
                <h3 className="font-display font-extrabold">Letter to future me</h3>
                {data.sealedToday ? (
                  <p className="text-sm p-3 rounded-m border-2 border-ink bg-mint">
                    Today&apos;s capsule is sealed. It will open in 30 days.
                  </p>
                ) : (
                  <form
                    className="space-y-3 border-2 border-dashed border-ink rounded-m bg-cream p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      play({ action: "seal", mood, note: note.trim() });
                    }}
                  >
                    <p className="text-sm">Save a private thought and open it in 30 days.</p>
                    <div role="group" aria-label="Today's feeling" className="flex flex-wrap gap-2">
                      {moods.map((m) => (
                        <button
                          type="button"
                          className={action + " !min-h-11 " + (mood === m ? "!bg-sun" : "")}
                          key={m}
                          aria-pressed={mood === m}
                          onClick={() => setMood(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <label className="block font-display font-bold text-sm" htmlFor="future-note">
                      What do you want to remember?
                    </label>
                    <textarea
                      id="future-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={240}
                      rows={4}
                      className="block w-full rounded-m bg-paper border-2 border-ink p-3 text-sm resize-y"
                      placeholder="A tiny moment from today…"
                    />
                    <p className="text-xs text-muted text-right">{note.length}/240</p>
                    <button
                      type="submit"
                      className={action + " w-full justify-center !bg-mint"}
                      disabled={!note.trim() || mutation.isPending}
                    >
                      Seal my capsule
                    </button>
                  </form>
                )}
                {data.capsules.map((c) => (
                  <article
                    key={c.date}
                    className="border-2 border-ink rounded-m p-3 space-y-2 bg-paper"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-display font-bold">{formatDate(c.date)}</h4>
                        <p className="text-xs text-muted">
                          {c.opened
                            ? "Opened"
                            : c.ready
                              ? "Ready to open"
                              : "Opens " + formatDate(c.opens)}
                        </p>
                      </div>
                      {!c.opened && <Lock size={21} />}
                    </div>
                    {c.opened ? (
                      <div className="p-3 bg-cream rounded-m border border-ink">
                        <p className="font-bold text-xs">{c.mood}</p>
                        <p className="whitespace-pre-wrap break-words text-sm mt-1">{c.note}</p>
                      </div>
                    ) : (
                      c.ready && (
                        <button
                          className={action + " !bg-mint w-full justify-center"}
                          disabled={mutation.isPending}
                          onClick={() => play({ action: "open", date: c.date })}
                        >
                          Open my capsule
                        </button>
                      )
                    )}
                    {remove === c.date ? (
                      <div className="space-y-2">
                        <p className="text-xs font-bold">Permanently remove this capsule?</p>
                        <div className="flex flex-wrap gap-2">
                          <button className={action} onClick={() => setRemove(null)}>
                            Cancel
                          </button>
                          <button
                            className={action + " !bg-coral"}
                            disabled={mutation.isPending}
                            onClick={() => play({ action: "remove", date: c.date })}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        className="min-h-11 inline-flex items-center gap-2 text-xs underline font-bold"
                        disabled={mutation.isPending}
                        onClick={() => setRemove(c.date)}
                      >
                        <Trash2 size={15} /> Remove capsule
                      </button>
                    )}
                  </article>
                ))}
                {data.totalCapsules > 8 && (
                  <div className="flex justify-between gap-2">
                    <button
                      className={action}
                      disabled={offset === 0}
                      onClick={() => setOffset(Math.max(0, offset - 8))}
                    >
                      <ChevronLeft size={17} /> Newer
                    </button>
                    <button
                      className={action}
                      disabled={offset + 8 >= data.totalCapsules}
                      onClick={() => setOffset(offset + 8)}
                    >
                      Older <ChevronRight size={17} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
