import type { ReactNode } from "react";
import Link from "next/link";
import { DeskSketch, deskAction } from "../ui/DeskSketch";

export function DropOutcome({
  status, children, onToday,
}: {
  status: "waiting" | "unmatched";
  children?: ReactNode;
  onToday?: () => void;
}) {
  const unmatched = status === "unmatched";
  return (
    <section className="space-y-4 rounded-l border-2 border-ink bg-paper p-5 shadow-sticker" aria-live="polite">
      <DeskSketch kind={unmatched ? "history" : "match"} className="size-14" />
      <h1 className="font-display text-2xl font-extrabold">
        {unmatched ? "No mutual Twin this Drop" : "Your five are sealed"}
      </h1>
      <p className="text-sm">
        {unmatched
          ? "Your plays still count toward your streak. Compare with a friend or try again in the next Drop."
          : "Final pairing starts at 7 AM IST. Your result will appear here once pairing finishes."}
      </p>
      <div className="flex flex-wrap gap-3">
        {unmatched && (
          <>
            <Link href="/friends" className={deskAction + " !bg-mint"}>Compare with a friend</Link>
            <Link href="/history" className={deskAction}>See my picks in History</Link>
          </>
        )}
        {onToday
          ? <button type="button" onClick={onToday} className={deskAction}>Back to lanes</button>
          : <Link href="/" className={deskAction}>Back to Today</Link>}
      </div>
      {children}
    </section>
  );
}
