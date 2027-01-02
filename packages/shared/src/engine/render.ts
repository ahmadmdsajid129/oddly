import { colors } from "@oddly/ui-tokens";
import { WIDTH, HEIGHT, DEPTH, carryScenery, museumScenery, houseScenery, cutoutScenery, houseProps, type EngineAsset, type EngineObject, type EngineProject } from "./schema";
import type { EngineFrame } from "./runtime";
import { rankSpatial, spatialFront, spatialPoint, spatialTap } from "./spatial";
import { paintHouseRoom, paintHouseProp } from "./house-art";
import { paintCarryRoom, paintGallery, paintWorkshopProp } from "./workshop-art";
import { paintCutoutRoom } from "./cutout-art";
import { paintPerspectiveStage } from "./stage-art";
import type { StageView } from "./stage";
import { cover, paintClip, paintLight, playUploadedSound } from "./player-media";

const images = new Map<string, HTMLImageElement>();
const imageCallbacks = new Map<string, () => void>();
function loadImage(data: string, onLoad?: () => void) {
  if (typeof Image === "undefined") return;
  let image = images.get(data);
  if (!image) {
    if (images.size >= 16) {
      const key = images.keys().next().value!;
      images.delete(key);
      imageCallbacks.delete(key);
    }
    image = new Image();
    image.onload = () => {
      imageCallbacks.get(data)?.();
      imageCallbacks.delete(data);
    };
    image.src = data;
    images.set(data, image);
  }
  if (!image.complete && onLoad) imageCallbacks.set(data, onLoad);
  return image;
}
function shape(
  ctx: CanvasRenderingContext2D,
  o: EngineObject,
  project: EngineProject,
  onLoad?: () => void
) {
  const w = o.width / 2,
    h = o.height / 2;
  ctx.beginPath();
  switch (o.shape) {
    case "ellipse":
      ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
      break;
    case "triangle":
      ctx.moveTo(0, -h);
      ctx.lineTo(w, h);
      ctx.lineTo(-w, h);
      ctx.closePath();
      break;
    case "star":
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2,
          k = i % 2 ? 0.46 : 1,
          x = Math.cos(a) * w * k,
          y = Math.sin(a) * h * k;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    case "line":
      ctx.moveTo(-w, -h);
      ctx.lineTo(w, h);
      break;
    case "path": {
      const a = project.assets.find((a) => a.id === o.asset && a.kind === "path");
      if (a?.kind !== "path") return;
      a.points.forEach(([x, y], i) => {
        const px = (x / WIDTH) * o.width - w,
          py = (y / HEIGHT) * o.height - h;
        if (i === 0) ctx.moveTo(px, py);
        else if (a.smooth && i < a.points.length - 1) {
          const [nx, ny] = a.points[i + 1]!;
          ctx.quadraticCurveTo(
            px,
            py,
            (px + (nx / WIDTH) * o.width - w) / 2,
            (py + (ny / HEIGHT) * o.height - h) / 2
          );
        } else ctx.lineTo(px, py);
      });
      if (a.closed) ctx.closePath();
      break;
    }
    case "image": {
      const a = project.assets.find((a) => a.id === o.asset && a.kind === "image");
      if (a?.kind === "image") {
        const image = loadImage(a.data, onLoad);
        if (image?.complete && image.naturalWidth) {
          const c = o.crop ?? { left: 0, top: 0, right: 100, bottom: 100 };
          ctx.drawImage(
            image,
            (image.naturalWidth * c.left) / 100,
            (image.naturalHeight * c.top) / 100,
            (image.naturalWidth * (c.right - c.left)) / 100,
            (image.naturalHeight * (c.bottom - c.top)) / 100,
            -w,
            -h,
            o.width,
            o.height
          );
        } else ctx.strokeRect(-w, -h, o.width, o.height);
      }
      return;
    }
    case "text":
      return;
    default:
      ctx.roundRect(-w, -h, o.width, o.height, o.shape === "button" ? Math.min(14, h) : 3);
  }
  if (o.shape !== "line") ctx.fill();
  ctx.stroke();
}
export function paintEngine(
  canvas: HTMLCanvasElement,
  project: EngineProject,
  frame: Pick<EngineFrame, "scene" | "objects" | "ink"> & Partial<Pick<EngineFrame, "sceneTick" | "poses">>,
  options: { selected?: string; grid?: boolean; editorGuides?: boolean; view?: StageView; onImage?: () => void; drawing?: readonly { x: number; y: number }[] } = {}
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const scene = project.scenes.find((s) => s.id === frame.scene);
  const carry = carryScenery.find((item) => item === scene?.scenery);
  const gallery = museumScenery.find((item) => item === scene?.scenery);
  const cutout = cutoutScenery.find((item) => item === scene?.scenery);
  ctx.fillStyle = colors[scene?.background ?? "cream"];
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (scene?.scenery) {
    const house = houseScenery.find((item) => item === scene.scenery);
    if (carry) paintCarryRoom(ctx, carry);
    else if (gallery) paintGallery(ctx, gallery);
    else if (house) paintHouseRoom(ctx, house);
    else if (cutout) paintCutoutRoom(ctx, cutout);
  }
  const backdrop = scene?.backdrop ? project.assets.find(({ id }) => id === scene.backdrop) : undefined;
  if (backdrop?.kind === "image") {
    const source = loadImage(backdrop.data, options.onImage);
    if (source) cover(ctx, source, source.naturalWidth, source.naturalHeight);
  }
  if (backdrop?.kind === "path") {
    const [first, ...rest] = backdrop.points;
    if (first) {
      ctx.beginPath();
      ctx.moveTo(...first);
      for (const point of rest) ctx.lineTo(...point);
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 3;
      if (backdrop.closed) {
        ctx.closePath();
        ctx.fillStyle = colors.lavender;
        ctx.fill();
      }
      ctx.stroke();
    }
  }
  paintClip(ctx, backdrop?.kind === "video" ? backdrop.data : undefined, frame.sceneTick ?? 0, options.onImage);
  if (scene?.volume) {
    if (scene.camera) paintPerspectiveStage(ctx, frame.objects, options.view ?? scene.camera, options, project.assets, frame.sceneTick ?? 0, frame.poses);
    else paintVolume(ctx, frame.objects, options);
    paintLight(ctx, scene, frame.objects, options.view);
    return;
  }
  if (options.editorGuides) {
    ctx.save();
    ctx.strokeStyle = colors.ink;
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 20; x < WIDTH; x += 20) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, HEIGHT);
    }
    for (let y = 20; y < HEIGHT; y += 20) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(WIDTH, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  } else if (options.grid) {
    ctx.fillStyle = colors.lilac;
    for (let x = 20; x < WIDTH; x += 20)
      for (let y = 20; y < HEIGHT; y += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  if (scene?.inkBoard) {
    ctx.save();
    if (scene.inkBoard.ceiling && scene.inkBoard.ceiling < HEIGHT) {
      ctx.strokeStyle = colors.violet;
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(0, scene.inkBoard.ceiling);
      ctx.lineTo(WIDTH, scene.inkBoard.ceiling);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = scene.inkBoard.thickness;
    ctx.strokeStyle = colors.violet;
    const stroke = (points: readonly { x: number; y: number }[]) => {
      if (points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(points[0]!.x, points[0]!.y);
      for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    };
    for (const points of frame.ink?.strokes ?? []) stroke(points);
    ctx.globalAlpha = 0.55;
    if (options.drawing) stroke(options.drawing);
    ctx.restore();
  }
  for (const o of [...frame.objects].sort((a, b) => a.layer - b.layer)) {
    if (!o.visible && !options.grid) continue;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate((o.rotation * Math.PI) / 180);
    ctx.scale(o.scale / 100, o.scale / 100);
    ctx.globalAlpha = o.visible ? 1 : 0.35;
    ctx.fillStyle = colors[o.fill];
    ctx.strokeStyle = colors[o.stroke];
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (o.shape === "button" && !o.prop) {
      ctx.shadowColor = colors.ink;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
    }
    ctx.save();
    ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
    if (o.mask) {
      ctx.beginPath();
      if (o.mask === "ellipse") ctx.ellipse(0, 0, o.width / 2, o.height / 2, 0, 0, Math.PI * 2);
      else if (o.mask === "triangle") {
        ctx.moveTo(0, -o.height / 2);
        ctx.lineTo(o.width / 2, o.height / 2);
        ctx.lineTo(-o.width / 2, o.height / 2);
        ctx.closePath();
      } else ctx.rect(-o.width / 2, -o.height / 2, o.width, o.height);
      ctx.clip();
    }
    if (o.prop && houseProps.some((prop) => prop === o.prop)) paintHouseProp(ctx, o);
    else if (o.prop) paintWorkshopProp(ctx, o);
    else shape(ctx, o, project, options.onImage);
    ctx.restore();
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    if (o.label) {
      ctx.fillStyle = colors.ink;
      ctx.font = `${o.prop ? "bold 19" : o.shape === "text" ? Math.max(14, Math.min(36, o.height / 2)) : Math.max(14, Math.min(32, o.height / 3))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelY = o.prop ? o.height / 2 + 17 : 0;
      if ((carry || gallery) && o.shape === "text" && ["sign", "clue", "note"].includes(o.id)) {
        const width = Math.min(o.width, ctx.measureText(o.label).width + 28);
        ctx.fillStyle = colors.paper;
        ctx.fillRect(-width / 2, -14, width, 28);
        ctx.strokeRect(-width / 2, -14, width, 28);
        ctx.fillStyle = colors.ink;
      }
      if (o.prop) {
        const width = Math.max(70, ctx.measureText(o.label).width + 20);
        ctx.fillStyle = colors.paper;
        ctx.fillRect(-width / 2, labelY - 13, width, 26);
        ctx.strokeRect(-width / 2, labelY - 13, width, 26);
        ctx.fillStyle = colors.ink;
      }
      ctx.fillText(o.label, 0, labelY, o.prop ? 170 : Math.max(10, o.width - 8));
    }
    if (options.selected === o.id) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = colors.violet;
      ctx.lineWidth = 3;
      ctx.strokeRect(-o.width / 2 - 5, -o.height / 2 - 5, o.width + 10, o.height + 10);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
  if (scene) paintLight(ctx, scene, frame.objects);
}

function paintVolume(ctx: CanvasRenderingContext2D, objects: EngineObject[], options: { grid?: boolean; selected?: string }) {
  if (options.grid) {
    ctx.strokeStyle = colors.lilac;
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 40) trace([spatialPoint(x, HEIGHT, 0), spatialPoint(x, HEIGHT, DEPTH)]);
    for (let z = 0; z <= DEPTH; z += 30) trace([spatialPoint(0, HEIGHT, z), spatialPoint(WIDTH, HEIGHT, z)]);
  }
  for (const object of [...objects].sort(rankSpatial)) {
    if (!options.grid && !object.visible) continue;
    const { near, far, delta } = spatialFront(object);
    const tr = { x: far.x, y: near.y }, br = far;
    const tl = near, bl = { x: near.x, y: far.y };
    const back = (point: { x: number; y: number }) => ({ x: point.x + delta.x, y: point.y + delta.y });
    ctx.save();
    ctx.globalAlpha = object.visible ? 1 : 0.35;
    ctx.strokeStyle = colors[options.selected === object.id ? "violet" : object.stroke];
    ctx.lineWidth = options.selected === object.id ? 4 : 2.5;
    if (object.shape !== "text") {
      ctx.fillStyle = colors.lavender;
      trace([tl, back(tl), back(tr), tr], true);
      ctx.fillStyle = colors.lilac;
      trace([tr, back(tr), back(br), br], true);
      ctx.fillStyle = colors[object.fill];
      trace([tl, tr, br, bl], true);
    }
    if (object.label) {
      const center = spatialTap(object);
      ctx.fillStyle = colors.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(object.label, center.x, center.y, Math.max(1, far.x - near.x - 4));
    }
    ctx.restore();
  }
  function trace(points: { x: number; y: number }[], fill = false) {
    ctx.beginPath();
    ctx.moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    if (fill) { ctx.closePath(); ctx.fill(); }
    ctx.stroke();
  }
}
export function canvasPoint(canvas: HTMLCanvasElement, x: number, y: number) {
  const r = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(WIDTH, Math.round(((x - r.left) * WIDTH) / Math.max(1, r.width)))),
    y: Math.max(0, Math.min(HEIGHT, Math.round(((y - r.top) * HEIGHT) / Math.max(1, r.height)))),
  };
}
/** Optional synthesized local cues; game completion also has visible status feedback. */
export function playEngineSounds(context: AudioContext | null, sounds: readonly string[], assets: readonly EngineAsset[] = []) {
  if (!context || context.state !== "running") return;
  for (const sound of sounds.slice(0, 3)) {
    if (sound.startsWith("asset:")) {
      const asset = assets.find(({ id }) => id === sound.slice(6));
      if (asset?.kind === "audio") playUploadedSound(context, asset);
      continue;
    }
    const oscillator = context.createOscillator(),
      gain = context.createGain(),
      time = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.value = sound === "chime" ? 660 : sound === "pop" ? 300 : 440;
    gain.gain.setValueAtTime(0.035, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.14);
  }
}

/** Normalized two-pointer deltas, independent of device pixels and browser zoom. */
export class PinchTracker {
  private points = new Map<number, { x: number; y: number }>();
  private distance: number | null = null;
  down(id: number, point: { x: number; y: number }) {
    if (this.points.size < 2) this.points.set(id, point);
    if (this.points.size === 2) {
      this.distance = this.measure();
      return true;
    }
    return false;
  }
  private measure() {
    const [a, b] = [...this.points.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  move(id: number, point: { x: number; y: number }) {
    if (!this.points.has(id)) return null;
    this.points.set(id, point);
    if (this.points.size !== 2) return null;
    const distance = this.measure(),
      delta = Math.round(distance - (this.distance ?? distance));
    if (Math.abs(delta) < 4) return null;
    this.distance = distance;
    const [a, b] = [...this.points.values()];
    return {
      kind: "pinch" as const,
      x: Math.round((a!.x + b!.x) / 2),
      y: Math.round((a!.y + b!.y) / 2),
      delta: Math.max(-100, Math.min(100, delta)),
    };
  }
  get active() {
    return this.points.size === 2;
  }
  up(id: number) {
    const active = this.active;
    this.points.delete(id);
    this.distance = null;
    return active;
  }
  reset() {
    this.points.clear();
    this.distance = null;
  }
}
