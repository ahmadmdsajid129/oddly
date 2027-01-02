"use client";
import Link from "next/link";
import { CUTOUT_ID } from "@oddly/shared/engine";
import { useWorkshopCatalogue } from "@/components/games/WorkshopShelf";
import { CutoutCabinet, WorkshopCover } from "@/components/games/WorkshopCabinet";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
export default function WorkshopGames() {
  const { data, isError } = useWorkshopCatalogue();
  const games = data?.games;
  const cutout = games?.find(({ id }) => id === CUTOUT_ID);
  return (
    <main className="max-w-6xl mx-auto px-4 pt-5 sm:px-8 space-y-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Link className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4" href="/games">← Game desk</Link>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold">Workshop games</h1>
        </div>
        <Link className={deskAction} href="/games/party">Race in a Party →</Link>
      </header>
      {isError ? (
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
        <>
          {cutout && <CutoutCabinet levels={cutout.levels} />}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {games.filter((game) => game.id !== cutout?.id).map((g) => (
            <Link
              key={g.id}
              href={`/games/workshop/${g.id}`}
              className="group min-w-0 bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-2 sticker-press hover:bg-lavender"
            >
              <div className="flex aspect-[5/2] overflow-hidden rounded-m border-2 border-ink bg-cream">
                <WorkshopCover id={g.id} />
              </div>
              <div className="space-y-2 p-2">
              <h2 className="font-display text-lg font-extrabold">{g.name}</h2>
              <p className="text-sm">{g.description}</p>
              {!!g.levels && <p className="text-xs font-bold">{g.levels} levels</p>}
              <span className="font-bold text-sm">
                {g.ranked
                  ? "Play ranked edition"
                  : g.live
                    ? "Play live with a Twin"
                    : g.soloPractice
                      ? "Play solo or with a Twin"
                      : g.mode === "duo"
                        ? "Play with a Twin"
                      : "Play solo"}{" "}
                →
              </span>
              </div>
            </Link>
          ))}
          </div>
        </>
      )}
    </main>
  );
}
