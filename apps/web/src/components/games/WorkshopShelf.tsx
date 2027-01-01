"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

type WorkshopEntry = {
  id: string;
  name: string;
  description: string;
  mode: "solo" | "duo";
  live?: boolean;
  ranked?: boolean;
  soloPractice?: boolean;
  shareReplay?: boolean;
  levels?: number;
};

export function useWorkshopCatalogue() {
  return useQuery({
    queryKey: ["workshop-catalogue"],
    staleTime: 60000,
    retry: false,
    queryFn: async (): Promise<{ games: WorkshopEntry[]; featured?: WorkshopEntry | null }> => {
      const response = await fetch("/v1/engine/games");
      if (!response.ok) throw Error("The workshop is unavailable.");
      const data = await response.json();
      if (!Array.isArray(data.games)) throw Error("The workshop is unavailable.");
      return data;
    },
  });
}

export function FeaturedWorkshopGame() {
  const { data } = useWorkshopCatalogue();
  const game = data?.featured;
  if (!game) return null;
  return (
    <article className="flex flex-wrap items-center gap-3 rounded-l border-2 border-ink bg-lavender p-4 shadow-sticker">
      <DeskSketch kind="ticketHunt" className="size-12 shrink-0 -rotate-6" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-xs font-bold">Today in the Workshop</p>
        <h3 className="font-display text-xl font-extrabold">{game.name}</h3>
        <p className="text-sm">{game.description}</p>
      </div>
      <Link href={`/games/workshop/${game.id}`} className={deskAction}>Play featured game</Link>
    </article>
  );
}

export function OrbitWorkshopGames({ orbitId }: { orbitId: string }) {
  const { data } = useWorkshopCatalogue();
  const games = data?.games.filter((game) => game.mode === "duo" && game.shareReplay) ?? [];
  if (!games.length) return null;
  return (
    <section className="rounded-l border-2 border-ink bg-paper p-4 shadow-sticker space-y-3" aria-label="Workshop challenges">
      <h2 className="font-display text-xl font-extrabold">Workshop challenges</h2>
      <p className="text-sm">Play whenever you’re free. Both replays open once you’ve each finished.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {games.map((game) => (
          <Link key={game.id} href={`/games/workshop/${game.id}?orbit=${encodeURIComponent(orbitId)}`}
            className={deskAction + " w-full justify-between !bg-lavender"}>
            {game.name} <span aria-hidden="true">→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
