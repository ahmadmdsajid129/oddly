"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CUTOUT_ID, catchTheCutout, EngineSession, GameRuntime, HEIGHT, InkGesture, inkLength, literal, WIDTH, workshopCollection } from "@oddly/shared/engine";
import { canvasPoint, paintEngine } from "@oddly/shared/engine-render";
import { studioGames } from "@oddly/shared/studio-games";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

const course = catchTheCutout();
const first = course.scenes[0]!;
const sample = {
  ...course,
  scenes: [{
    ...first,
    rules: first.rules.map((rule) => ({
      ...rule,
      actions: rule.actions.map((action) => action.kind === "scene" ?
        { kind: "finish" as const, win: true, score: literal(100), outcome: literal(0) } : action),
    })),
  }],
};

export function WorkshopCover({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = workshopCollection.find((item) => item.id === id);
  const studio = studioGames.find((item) => item.id === id);
  useEffect(() => {
    if (!canvas.current) return;
    const document = studio?.document ?? game?.create();
    if (!document) return;
    paintEngine(canvas.current, document, new GameRuntime(document).frame());
  }, [game, studio]);
  return game || studio ?
    <canvas ref={canvas} width={400} height={250} aria-hidden="true" className="h-full w-full object-cover" /> :
    <DeskSketch kind="ticketHunt" className="m-auto size-14 -rotate-6" />;
}

export function CutoutCabinet({ levels }: { levels?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ink = useRef(new InkGesture());
  const session = useRef<EngineSession>();
  const stop = useRef(0);
  const [round, setRound] = useState(0);
  const [notice, setNotice] = useState("");
  const [solved, setSolved] = useState(false);

  function paint() {
    if (canvas.current && session.current) {
      paintEngine(canvas.current, sample, session.current.frame, { drawing: ink.current.points });
    }
  }

  useEffect(() => {
    const demo = new EngineSession(sample, 0, (frame) => {
      paint();
      if (frame.result?.win) {
        setSolved(true);
        setNotice("In the chute! The factory gets weirder after this room.");
      } else if (frame.tick >= stop.current) {
        demo.pause();
        setNotice(frame.ink?.placed === first.inkBoard?.strokes ?
          "Out of scraps. Shake the board to try again." : "Missed the chute. Try drawing closer to its opening.");
      }
    });
    session.current = demo;
    paint();
    return () => demo.pause();
  }, [round]);

  return (
    <section className="grid items-center gap-5 rounded-l border-[2.5px] border-ink bg-lavender p-4 shadow-sticker sm:p-6 lg:grid-cols-[3fr_2fr]">
      <div className="min-w-0 space-y-2">
        <canvas ref={canvas} width={WIDTH} height={HEIGHT}
          aria-label="Draw a small shape above the dashed line to drop it into the mint chute"
          className="block h-auto w-full touch-none select-none rounded-m border-2 border-ink bg-paper"
          onPointerDown={(event) => {
            if (solved) return;
            const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
            if (ink.current.start(event.pointerId, point)) event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            ink.current.move(event.pointerId, canvasPoint(event.currentTarget, event.clientX, event.clientY));
            if (ink.current.points.length) paint();
          }}
          onPointerUp={(event) => {
            const demo = session.current;
            const points = ink.current.finish(event.pointerId, canvasPoint(event.currentTarget, event.clientX, event.clientY));
            paint();
            const length = inkLength(points);
            if (length < 16 || !demo || solved) return;
            if (points.some(({ y }) => y > first.inkBoard!.ceiling!)) {
              setNotice("Start and finish above the dashed line.");
              return;
            }
            if (!demo.frame.ink || length > demo.frame.ink.remaining || demo.frame.ink.placed >= first.inkBoard!.strokes) {
              setNotice("Out of ink for that shape. Shake the board to try again.");
              return;
            }
            setNotice("Watch where it lands…");
            demo.enqueue({ kind: "draw", points });
            stop.current = demo.frame.tick + 36;
            demo.step();
            demo.play();
          }}
          onPointerCancel={() => { ink.current.cancel(); paint(); }}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" className="min-h-11 px-1 text-sm font-bold underline underline-offset-4" onClick={() => {
            ink.current.cancel(); setSolved(false); setNotice(""); setRound((value) => value + 1);
          }}>Shake the board</button>
          <p className="text-sm" role="status">{notice}</p>
        </div>
      </div>
      <div className="min-w-0 space-y-3 lg:-order-1">
        <p className="text-sm font-bold">Try the first room here</p>
        <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Catch the Cutout</h2>
        <p>Draw a small shape above the dashed line. Release it and see if it drops into the mint chute.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/games/workshop/${CUTOUT_ID}`} className={`${deskAction} !bg-mint`}>Play the full course →</Link>
          {!!levels && <span className="text-sm font-bold">{levels} levels</span>}
        </div>
      </div>
    </section>
  );
}
