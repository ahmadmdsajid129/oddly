import Link from "next/link";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { RadarPick } from "@/components/games/RadarPick";
export default function GamesPage() {
  return (
    <main className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 pb-24">
      <header className="flex gap-3 items-center">
        <Link href="/" className={deskAction} aria-label="Back">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-display text-3xl font-extrabold">The game desk</h1>
      </header>
      <p>Daily games, private challenges and puzzles to share.</p>
      <RadarPick />
      <section className="rounded-l border-[2.5px] border-ink bg-lavender p-5 shadow-sticker">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <DeskSketch kind="orbit" className="size-14 -rotate-6" />
            <div>
              <h2 className="font-display text-2xl font-extrabold">Play together</h2>
              <p>Invite your circle, seal your picks and see how the table thinks.</p>
            </div>
          </div>
          <Link href="/games/party" className={deskAction + " !bg-sun"}>
            Open a private party <ArrowRight size={18} />
          </Link>
        </div>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Shared games">
          <Link href="/games/duo" className={deskAction}>Daily Duo Challenge</Link>
          <Link href="/friends" className={deskAction}>Friend Compare</Link>
          <Link href="/games/rankings" className={deskAction}>Rankings & seasons</Link>
        </nav>
      </section>
      <h2 className="font-display text-xl font-extrabold">Daily games and practice</h2>
      <div className="grid sm:grid-cols-2 gap-5">
        {[
          {
            id: "mind-sprint",
            title: "Mind Sprint",
            icon: "ticketHunt" as const,
            desc: "Five quick puzzles. Race a friend live or each play whenever you're free.",
            fill: "bg-coral/20",
          },
          {
            id: "workshop",
            title: "Workshop games",
            icon: "ticketHunt" as const,
            desc: "Discover new authored puzzles, solo or with your Twin.",
            fill: "bg-coral/20",
          },
          {
            id: "ghost-twin",
            title: "Ghost Twin",
            icon: "match" as const,
            desc: "Race a real saved trail through a 30-second paper maze.",
            fill: "bg-lavender",
          },
          {
            id: "perception-daily",
            title: "Twin Perception",
            icon: "passport" as const,
            desc: "Five quick tests of how you see the world.",
            fill: "bg-sun/40",
          },
        ].map((game) => (
          <Link
            key={game.id}
            href={`/games/${game.id}`}
            className={`border-[2.5px] border-ink rounded-l shadow-sticker sticker-press p-5 space-y-3 ${game.fill}`}
          >
            <DeskSketch kind={game.icon} className="size-16 -rotate-6" />
            <h2 className="font-display font-extrabold text-2xl">{game.title}</h2>
            <p>{game.desc}</p>
            <span className={deskAction + " !bg-paper"}>
              Open game <ArrowRight size={18} />
            </span>
          </Link>
        ))}
      </div>
    </main>
  );
}
