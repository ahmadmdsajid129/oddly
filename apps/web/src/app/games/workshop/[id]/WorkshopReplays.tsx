"use client";
import { useEffect, useRef, useState } from "react";
import { deskAction } from "@/components/ui/DeskSketch";
import { GameRuntime, HEIGHT, TICK_MS, WIDTH, type EngineMark, type EngineProject, type EngineProof } from "@oddly/shared/engine";
import { paintEngine } from "@oddly/shared/engine-render";

type Trace = EngineProof & { marks: EngineMark[] };
export type WorkshopReplaysData = { yours: Trace; twin: Trace };

function ReplayBoard({ project, trace, title, run }: { project: EngineProject; trace: Trace; title: string; run: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const runtime = new GameRuntime(project, trace.role);
    let frame = runtime.frame();
    let cursor = 0;
    const draw = () => paintEngine(target, project, frame, { onImage: draw });
    draw();
    if (run === 0) return;
    const timer = window.setInterval(() => {
      const tick = frame.tick + 1;
      const inputs = [];
      while (trace.inputs[cursor]?.tick === tick) inputs.push(trace.inputs[cursor++]!);
      frame = runtime.step(inputs);
      draw();
      if (frame.result || frame.tick >= trace.ticks) window.clearInterval(timer);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [project, run, trace]);
  return (
    <article className="min-w-0 space-y-2">
      <h3 className="font-display font-bold">{title}</h3>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label={title + " replay"}
        className="block h-auto w-full rounded-m border-2 border-ink bg-cream" />
      {trace.marks.length > 0 && (
        <details className="rounded-m border border-ink p-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Replay moments</summary>
          <ol className="space-y-1 text-sm">
            {trace.marks.map((mark, i) => (
              <li key={i}><span className="mr-2 font-mono text-muted">{(mark.tick * TICK_MS / 1000).toFixed(1)}s</span>{mark.label}</li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

export function WorkshopReplays({ project, data }: { project: EngineProject; data: WorkshopReplaysData }) {
  const [run, setRun] = useState(0);
  return (
    <section className="space-y-4 rounded-l border-2 border-ink bg-lavender p-4 shadow-sticker">
      <h2 className="font-display text-xl font-extrabold">Two ways through the same game</h2>
      <button className={deskAction} onClick={() => setRun((value) => value + 1)}>
        {run ? "Play both again" : "Play both replays"}
      </button>
      <div className="grid gap-4 sm:grid-cols-2">
        <ReplayBoard project={project} trace={data.yours} title="Your run" run={run} />
        <ReplayBoard project={project} trace={data.twin} title="Your Twin’s run" run={run} />
      </div>
    </section>
  );
}
