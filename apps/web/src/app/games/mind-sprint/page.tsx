import { Suspense } from "react";
import { PaperCompetition } from "@/components/games/PaperCompetition";

export default function MindSprintPage() {
  return (
    <Suspense fallback={<p className="p-4">Opening the game desk…</p>}>
      <PaperCompetition kind="sprint" />
    </Suspense>
  );
}
