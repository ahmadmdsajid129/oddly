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
      <p>Daily games to play in your own time.</p>
      <RadarPick />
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
            id: "duo",
            title: "Daily Duo Challenge",
            icon: "orbit" as const,
            desc: "Solve two parts of a daily puzzle together, whenever you are online.",
            fill: "bg-mint/30",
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
