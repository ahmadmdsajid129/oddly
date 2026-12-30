import { Suspense } from "react";
import { PartyDesk } from "@/components/games/PartyDesk";

export default function PartyPage() {
  return (
    <Suspense fallback={<p className="p-4">Opening the party table…</p>}>
      <PartyDesk />
    </Suspense>
  );
}
