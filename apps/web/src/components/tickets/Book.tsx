import React, { useState } from "react";
import {
  discovery,
  skills,
  gameOf,
  marks,
  monday,
  rarity,
  streak,
  ticketDate,
  type TicketState,
  type TicketPage,
} from "@oddly/shared";
import { button, glyphs } from "./PuzzleBoard";
import { colors, recognition } from "@oddly/ui-tokens";
import s from "./game.module.css";

export function Seal() {
  return (
    <svg
      viewBox="0 0 180 72"
      aria-hidden="true"
      className="w-44 mx-auto"
      stroke={colors.ink}
      strokeWidth="2.5"
    >
      {[0, 1].map((i) => (
        <g key={i}>
          <path
            d={
              i ? "M90 8H158V25A10 10 0 0 0 158 45V64H90Z" : "M90 8H22V25A10 10 0 0 1 22 45V64H90Z"
            }
            fill={i ? colors.coral : colors.violet}
          />
          <path stroke={colors.cream} strokeDasharray="4 4" d={i ? "M138 10V63" : "M42 10V63"} />
        </g>
      ))}
      <path
        d={recognition}
        fill={colors.mint}
        transform="translate(90 36) scale(1.45) translate(-50 -27)"
      />
    </svg>
  );
}
function Week({ days, start }: { days: Set<number>; start: number }) {
  const dots = [
    [16, 54],
    [54, 20],
    [86, 55],
    [120, 18],
    [156, 55],
    [86, 96],
    [16, 54],
  ];
  const full = dots.every((_, i) => days.has(start + i));
  return (
    <div className="bg-lavender rounded-m p-3 text-sm">
      <p className="font-bold">
        {full ? "Sunday Secret · Two halves, one heart" : "Sunday Secret · Solve all seven days"}
      </p>
      <svg viewBox="0 0 172 110" className="w-36 mx-auto" aria-hidden="true">
        {full && (
          <path
            d="M16 54 Q19 -12 86 40 Q150 -16 156 55 L86 100Z"
            fill={colors.coral}
            stroke={colors.ink}
            strokeWidth="3"
          />
        )}
        {dots.map(
          ([x, y], i) =>
            days.has(start + i) && (
              <path
                key={i}
                d={recognition}
                transform={"translate(" + x + " " + y + ") scale(.46) translate(-50 -27)"}
                fill={full ? colors.cream : colors.violet}
              />
            )
        )}
      </svg>
      <div className="flex justify-around">
        {"MTWTFSS".split("").map((letter, i) => (
          <span key={i} className={days.has(start + i) ? "font-bold underline" : ""}>
            {letter}
            {days.has(start + i) ? " ✓" : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
function stamp(p: TicketPage) {
  const tier = rarity(p);
  return tier ? tier.tier + " · " + tier.percent.toFixed(1) + "%" : "Early explorer";
}
export function Book({
  privateRun = false,
  state,
  busy,
  send,
}: {
  privateRun?: boolean;
  state: TicketState;
  busy: boolean;
  send: (data: Record<string, unknown>) => void;
}) {
  const [notice, note] = useState("");
  const [showBook, toggle] = useState(false);
  const p = state.pages[0]!,
    day = p.day;
  const collected = state.pages.filter((r) => r.route !== null);
  const days = collected.map((r) => r.day);
  const run = streak(days, day);
  const best = days.reduce(
    (best, d, i) => Math.max(best, i >= 6 && days[i - 6] === d + 6 ? 7 : 0),
    0
  );
  const passport = Array.from(new Set(skills)).map((skill) => {
    const pages = collected.filter(
      (t) => t.edition === 2 && skills[t.game?.kind ?? gameOf(t.day)] === skill
    );
    return {
      skill,
      count: pages.length,
      times: pages.flatMap((t) => (t.elapsed == null ? [] : [t.elapsed])),
    };
  });
  const achievements = [
    "Curious",
    ...(collected.some((r) => r.paired) ? ["Coincidence"] : []),
    ...(collected.some((r) => r.coincidence) ? ["Impossible Odds"] : []),
    ...(best ? ["Seven Wonders"] : []),
    ...(days.length >= 30 ? ["Collector"] : []),
    ...(collected.some((r) => r.day < day && rarity(r)?.tier === "Mythic")
      ? ["Against the Odds"]
      : []),
    ...(collected.some((r) => r.together) ? ["Better Together"] : []),
  ];
  async function share() {
    const text =
      "I found the hidden ticket on OmeTwin! " +
      ticketDate(day) +
      " · " +
      run +
      " day streak. " +
      location.origin;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        note("Copied!");
      }
    } catch {
      note("Sharing cancelled or unavailable.");
    }
  }
  return (
    <div className="space-y-4 text-sm">
      {p.route !== null && (
        <details className="bg-paper p-2 rounded-m border-2 border-ink">
          <summary className={button}>Thinking Passport</summary>
          <p className="text-xs my-2">Finished pages and personal best times by puzzle type</p>
          {passport.map((t) => (
            <p key={t.skill}>
              {t.skill} &middot; {t.count}{" "}
              {t.times.length > 0 && " / " + Math.min(...t.times) + "s"}
            </p>
          ))}
        </details>
      )}
      {p.route !== null && (
        <>
          <div
            className={
              s.win + " rounded-l bg-paper border-[2.5px] border-ink p-4 shadow-sticker space-y-2"
            }
          >
            <Seal />
            {state.insights && (
              <div className="space-y-1 text-sm">
                <p>Eagle Eye &middot; {state.insights.misses + 1} ticket attempts</p>
                <p>
                  Quick Mind &middot; {state.insights.tries} puzzle attempts{" "}
                  {state.insights.hinted ? "with a hint" : "without hints"}
                </p>
                {state.insights.score != null && (
                  <p>
                    Performance {state.insights.score}/100{" "}
                    {state.insights.percentile != null && (
                      <>
                        {" "}
                        &middot; Top {Math.max(0.1, state.insights.percentile)}%{" "}
                        {
                          [
                            [0.1, 10000, "One in a Thousand"],
                            [1, 1000, "Exceptional"],
                            [5, 200, "Extraordinary"],
                            [10, 100, "Rare"],
                            [25, 100, "Sharp"],
                            [50, 100, "Curious"],
                          ].find(
                            ([limit, min]) =>
                              state.insights!.percentile! <= Number(limit) &&
                              p.solved >= Number(min)
                          )?.[2]
                        }
                      </>
                    )}
                  </p>
                )}
                {state.insights.density != null && (
                  <p>{state.insights.density}% landed within a tenth of the paper width.</p>
                )}
              </div>
            )}
            <div className="flex justify-center gap-3" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <i
                  key={i}
                  className={
                    "size-4 rounded-pill border-2 border-ink " +
                    (i === 2 ? "bg-mint" : i < 2 ? "bg-violet" : "bg-coral")
                  }
                  style={{ animationDelay: i * 110 + "ms" }}
                />
              ))}
            </div>
            <h2 className="text-2xl font-extrabold">You found it!</h2>
            <p>
              {discovery(p)} · {run} day ticket streak
            </p>
            <strong className="inline-block -rotate-3 rounded-m border-[2.5px] border-violet text-violet p-2 text-lg font-display">
              {stamp(p)}
            </strong>
            <p>
              {rarity(p)
                ? "Estimated share of solves like yours. Provisional until 7 AM IST."
                : "Rarity needs 100 solves. Smaller groups keep their Early Explorer stamp."}
            </p>
            {p.elapsed != null && (
              <p>
                {p.elapsed}s from first open{" "}
                {state.timeRank != null
                  ? " / Fastest " + Math.max(0.1, state.timeRank) + "% today (ties split equally)"
                  : " / Speed rank after 100 timed solves"}
              </p>
            )}
            <p className="border-t border-dashed border-ink pt-2 font-bold">
              {p.found} discovered · {p.solved} solved
            </p>
            <p>{privateRun ? "Private QA players" : "Signed-in players today"}</p>
          </div>
          <div className="flex justify-center gap-3">
            {!privateRun && (
              <button className={button} onClick={share}>
                Share ticket
              </button>
            )}
            <button className={button} disabled={busy} onClick={() => send({ action: "open" })}>
              Refresh
            </button>
          </div>
          <p role="status">{notice}</p>
          {p.paired ? (
            <p className="bg-mint rounded-m p-3 font-bold">
              {p.coincidence
                ? "Impossible Odds! Your Daily Twin is also your Hidden Twin."
                : state.insights?.distance != null
                  ? "Your dots were " + state.insights.distance + "% of a page width apart."
                  : "Hidden Twin found! You both chose " + discovery(p) + "."}
            </p>
          ) : state.canPair ? (
            <div className="space-y-2">
              <p>
                Find one anonymous player with a matching discovery. No chat or profile sharing.
                Pairing {privateRun ? "ends on private day advance." : "ends at 7 AM IST."}
              </p>
              <button
                className={button}
                disabled={busy}
                onClick={() => send({ action: "seek", enabled: !state.seeking })}
              >
                {state.seeking ? "Searching · Stop looking" : "Find my Hidden Twin"}
              </button>
            </div>
          ) : (
            <p>Hidden Twin pairing is unavailable for this ticket.</p>
          )}
          {state.coop.map((o, i) => (
            <section key={o.id} className="p-3 rounded-m bg-lavender space-y-2">
              <h3 className="font-bold">The unfinished ticket · Orbit {i + 1}</h3>
              {o.complete ? (
                "Better Together! Both halves are complete."
              ) : !o.sent ? (
                <button
                  disabled={busy}
                  className={button}
                  onClick={() => send({ action: "half", orbit: o.id })}
                >
                  Send my half · {marks[o.clue]}
                </button>
              ) : o.received === null ? (
                "Half sent. Ask your Orbit Twin to solve today's ticket and send theirs."
              ) : o.answered ? (
                "Your half is complete. Waiting for your Twin."
              ) : (
                <>
                  <p>Your Twin sent {marks[o.received]}. Stamp its matching symbol.</p>
                  <div className="flex flex-wrap justify-center gap-1">
                    {marks.map((name, j) => (
                      <button
                        key={name}
                        className={button}
                        aria-label={name}
                        disabled={busy}
                        onClick={() => send({ action: "half", orbit: o.id, answer: j })}
                      >
                        {glyphs[j]}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          ))}
        </>
      )}
      <button
        className={button + " !bg-sun"}
        aria-expanded={showBook}
        onClick={() => toggle(!showBook)}
      >
        Ticket book · {days.length}
      </button>
      {showBook && (
        <div className="space-y-3">
          <p>{achievements.join(" · ")}</p>
          <Week days={new Set(days)} start={monday(day)} />
          {collected.map((r) => (
            <details key={r.day} className="text-left">
              <summary className={button}>
                {ticketDate(r.day)} · {stamp(r)}
              </summary>
              <p className="py-3">
                {discovery(r)} · {r.found} found · {r.solved} solved ·{" "}
                {r.day === day ? "Live" : "Final"}
                {r.paired ? " · Hidden Twin" : ""}
                {r.coincidence ? " · Impossible Odds" : ""}
                {r.together ? " · Better Together" : ""}
              </p>
              {r.day - monday(r.day) === 6 && r.day < monday(day) && (
                <Week days={new Set(days)} start={monday(r.day)} />
              )}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
