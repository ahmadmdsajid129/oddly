import { colors } from "@oddly/ui-tokens";
import { DEPTH, HEIGHT, TICK_MS, WIDTH, type EngineAsset, type EngineObject, type EngineScene } from "./schema";
import { spatialPoint } from "./spatial";
import { projectStage, type StageView } from "./stage";
import { floorShadow, STAGE_FLOOR } from "./shadows";

const masks = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const beams = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const clips = new WeakMap<HTMLCanvasElement, { video: HTMLVideoElement; still: HTMLCanvasElement }>();

export function paintLight(ctx: CanvasRenderingContext2D, scene: EngineScene, objects: EngineObject[], view?: StageView) {
  const ambient = scene.ambient ?? 100;
  if (ambient >= 100) return;
  let mask = masks.get(ctx.canvas);
  if (!mask) {
    mask = document.createElement("canvas");
    mask.width = WIDTH;
    mask.height = HEIGHT;
    masks.set(ctx.canvas, mask);
  }
  const light = mask.getContext("2d");
  if (!light) return;
  light.clearRect(0, 0, WIDTH, HEIGHT);
  light.fillStyle = colors.ink;
  light.globalAlpha = 1 - ambient / 100;
  light.fillRect(0, 0, WIDTH, HEIGHT);
  light.globalAlpha = 1;
  light.globalCompositeOperation = "destination-out";
  for (const source of objects) {
    if (!source.visible || !source.lamp) continue;
    const world = { x: source.x, y: source.y, z: source.z ?? 110 };
    const project = (point: typeof world) => scene.camera ? projectStage(point, view ?? scene.camera) :
      scene.volume ? spatialPoint(point.x, point.y, point.z) : point;
    const center = project(world);
    const edge = project({ ...world, x: world.x + source.lamp.radius });
    const radius = Math.max(1, Math.hypot(edge.x - center.x, edge.y - center.y));
    const blend = light.createRadialGradient(center.x, center.y, radius * 0.32, center.x, center.y, radius);
    blend.addColorStop(0, colors.paper);
    blend.addColorStop(1, "transparent");
    light.globalAlpha = source.lamp.strength / 100;
    const blockers = scene.camera && source.lamp.shadows ? objects.filter((item) =>
      item !== source && item.visible && item.castsShadow) : [];
    if (!blockers.length || !scene.camera) {
      light.fillStyle = blend;
      light.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2);
      continue;
    }
    let beam = beams.get(ctx.canvas);
    if (!beam) {
      beam = document.createElement("canvas");
      beam.width = WIDTH;
      beam.height = HEIGHT;
      beams.set(ctx.canvas, beam);
    }
    const beamCtx = beam.getContext("2d");
    if (!beamCtx) continue;
    beamCtx.clearRect(0, 0, WIDTH, HEIGHT);
    beamCtx.fillStyle = blend;
    beamCtx.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2);
    beamCtx.save();
    const floor = (x: number, z: number) => project({ x, y: STAGE_FLOOR, z });
    function polygon(points: { x: number; y: number }[]) {
      beamCtx!.beginPath();
      points.forEach((p, i) => i ? beamCtx!.lineTo(p.x, p.y) : beamCtx!.moveTo(p.x, p.y));
      beamCtx!.closePath();
    }
    polygon([floor(0, 0), floor(WIDTH, 0), floor(WIDTH, DEPTH), floor(0, DEPTH)]);
    beamCtx.clip();
    beamCtx.globalCompositeOperation = "destination-out";
    beamCtx.fillStyle = colors.ink;
    for (const blocker of blockers) {
      const shadow = floorShadow(world, blocker);
      if (shadow.length > 2) {
        polygon(shadow.map(project));
        beamCtx.fill();
      }
    }
    beamCtx.restore();
    light.drawImage(beam, 0, 0);
  }
  light.globalCompositeOperation = "source-over";
  light.globalAlpha = 1;
  ctx.drawImage(mask, 0, 0);
}

export function cover(ctx: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) return;
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  ctx.drawImage(source, (WIDTH - width * scale) / 2, (HEIGHT - height * scale) / 2, width * scale, height * scale);
}

export function paintClip(ctx: CanvasRenderingContext2D, data: string | undefined, tick: number, paint?: () => void) {
  let stored = clips.get(ctx.canvas);
  if (stored && stored.video.src !== data) {
    stored.video.onloadeddata = stored.video.onseeked = null;
    stored.video.removeAttribute("src");
    stored.video.load();
    clips.delete(ctx.canvas);
    stored = undefined;
  }
  if (!data) return;
  if (!stored) {
    const clip = document.createElement("video");
    clip.muted = true;
    clip.playsInline = true;
    clip.preload = "auto";
    clip.src = data;
    const still = document.createElement("canvas");
    still.width = WIDTH;
    still.height = HEIGHT;
    stored = { video: clip, still };
    clips.set(ctx.canvas, stored);
  }
  const { video: clip, still } = stored;
  clip.onloadeddata = clip.onseeked = paint ?? null;
  if (!clip.seeking && clip.readyState >= 2 && clip.duration > 0 &&
      clip.videoWidth <= 1024 && clip.videoHeight <= 1024) {
    const target = still.getContext("2d");
    if (target) cover(target, clip, clip.videoWidth, clip.videoHeight);
    const end = Number.isFinite(clip.duration) ? clip.duration :
      clip.seekable.length ? clip.seekable.end(clip.seekable.length - 1) : 0;
    if (Number.isFinite(end) && end > 0) {
      const time = (tick * TICK_MS / 1000) % Math.min(end, 12);
      if (Math.abs(time - clip.currentTime) > 0.11) clip.currentTime = time;
    }
  }
  ctx.drawImage(still, 0, 0);
}

const samples = new WeakMap<AudioContext, Map<string, Promise<AudioBuffer>>>();
const lastCue = new WeakMap<AudioContext, number>();
export function playUploadedSound(context: AudioContext, asset: Extract<EngineAsset, { kind: "audio" }>) {
  if (context.currentTime - (lastCue.get(context) ?? -1) < 0.2) return;
  lastCue.set(context, context.currentTime);
  const cache = samples.get(context) ?? new Map<string, Promise<AudioBuffer>>();
  samples.set(context, cache);
  let sample = cache.get(asset.data);
  if (!sample) {
    if (cache.size >= 12) cache.delete(cache.keys().next().value!);
    const bytes = Uint8Array.from(atob(asset.data.split(",")[1]!), (character) => character.charCodeAt(0));
    sample = context.decodeAudioData(bytes.buffer);
    cache.set(asset.data, sample);
  }
  void sample.then((buffer) => {
    if (context.state !== "running") return;
    const voice = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0.35;
    voice.buffer = buffer;
    voice.connect(gain);
    gain.connect(context.destination);
    voice.start(0, 0, Math.min(buffer.duration, 4));
  }).catch(() => {});
}
