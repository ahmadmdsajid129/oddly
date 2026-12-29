import { GameRuntime, type EngineFrame } from "./runtime";
import {
  TICK_MS,
  proofSchema,
  type EngineInput,
  type EngineProject,
  type EngineProof,
} from "./schema";
type WithoutTick<T> = T extends { tick: number } ? Omit<T, "tick"> : never;
export type LiveInput = WithoutTick<EngineInput>;

/** Shared browser controller. Server accepts only the bounded event trace, never the browser score. */
export class EngineSession {
  readonly runtime: GameRuntime;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pending: LiveInput[] = [];
  private inputs: EngineInput[] = [];
  private current: EngineFrame;
  constructor(
    project: EngineProject,
    readonly role: number,
    private readonly changed: (frame: EngineFrame) => void
  ) {
    this.runtime = new GameRuntime(project, role);
    this.current = this.runtime.frame();
  }
  get frame() {
    return this.current;
  }
  enqueue(event: LiveInput) {
    if (this.current.result) return;
    const last = this.pending.at(-1);
    if (event.kind === "drag" && last?.kind === "drag" && last.actor === event.actor)
      this.pending[this.pending.length - 1] = event;
    else if (this.pending.length < 4) this.pending.push(event);
  }
  step() {
    if (this.current.result) return;
    const tick = this.current.tick + 1,
      items = this.pending.map((event) => ({ ...event, tick }) as EngineInput);
    this.pending = [];
    this.inputs.push(...items);
    this.current = this.runtime.step(items);
    this.changed(this.current);
    if (this.current.result) this.pause();
  }
  play() {
    if (!this.timer && !this.current.result) this.timer = setInterval(() => this.step(), TICK_MS);
  }
  pause() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
  proof(): EngineProof {
    return { role: this.role, ticks: this.current.tick, inputs: [...this.inputs] };
  }
  restore(value: unknown): boolean {
    const parsed = proofSchema.safeParse(value);
    if (
      !parsed.success ||
      this.current.tick !== 0 ||
      parsed.data.role !== this.role ||
      parsed.data.ticks > this.runtime.project.maxTicks
    )
      return false;
    const p = parsed.data;
    if (p.inputs.some((i, n) => i.tick > p.ticks || (n > 0 && i.tick < p.inputs[n - 1]!.tick)))
      return false;
    let cursor = 0;
    for (let t = 1; t <= p.ticks; t++) {
      const batch: EngineInput[] = [];
      while (p.inputs[cursor]?.tick === t) batch.push(p.inputs[cursor++]!);
      this.current = this.runtime.step(batch);
      if (this.current.result && t !== p.ticks) return false;
    }
    if (
      cursor !== p.inputs.length ||
      this.current.result?.reason === "invalid" ||
      this.current.result?.reason === "limit"
    )
      return false;
    this.inputs = [...p.inputs];
    return true;
  }
  inspect(tick: number) {
    const replay = new GameRuntime(this.runtime.project, this.role);
    let cursor = 0;
    for (let t = 1; t <= Math.min(tick, this.current.tick); t++) {
      const batch: EngineInput[] = [];
      while (this.inputs[cursor]?.tick === t) batch.push(this.inputs[cursor++]!);
      replay.step(batch);
      if (replay.frame().result) break;
    }
    return replay.frame();
  }
}
