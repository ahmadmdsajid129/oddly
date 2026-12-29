"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
type Game = {
  id: string;
  name: string;
  description: string;
  mode: "solo" | "duo";
  live?: boolean;
  ranked?: boolean;
};
export default function WorkshopGames() {
  const [games, setGames] = useState<Game[] | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/v1/engine/games", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (live) setGames(data.games);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 pb-24">
      <Link className={deskAction} href="/games">
        ← Game desk
      </Link>
      <h1 className="font-display text-3xl font-extrabold">Workshop games</h1>
      <p>Fresh little puzzles made in OmeTwin Studio. Play at your own pace.</p>
      {error ? (
        <p role="alert">The workshop is unavailable. Try again soon.</p>
      ) : !games ? (
        <p role="status">Opening the workshop…</p>
      ) : !games.length ? (
        <section className="border-2 border-ink rounded-l bg-paper p-5">
          <DeskSketch kind="ticketHunt" className="size-12" />
          <h2 className="font-bold text-xl">The first games are being made.</h2>
          <p>Come back when a new edition is published.</p>
        </section>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {games.map((g) => (
            <Link
              key={g.id}
              href={`/games/workshop/${g.id}`}
              className="bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-4 space-y-2 sticker-press"
            >
              <DeskSketch kind={g.mode === "duo" ? "orbit" : "ticketHunt"} className="size-12" />
              <h2 className="font-display text-xl font-extrabold">{g.name}</h2>
              <p className="text-sm">{g.description}</p>
              <span className="font-bold text-sm">
                {g.ranked
                  ? "Play ranked edition"
                  : g.live
                    ? "Play live with a Twin"
                    : g.mode === "duo"
                      ? "Play with a Twin"
                      : "Play solo"}{" "}
                →
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
