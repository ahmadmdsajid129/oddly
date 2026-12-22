import { colors } from "@oddly/ui-tokens";
import { WIDTH, HEIGHT, type EngineObject, type EngineProject } from "./schema";
import type { EngineFrame } from "./runtime";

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
        else ctx.lineTo(px, py);
      });
      if (a.closed) ctx.closePath();
      break;
    }
    case "image": {
      const a = project.assets.find((a) => a.id === o.asset && a.kind === "image");
      if (a?.kind === "image") {
        const image = loadImage(a.data, onLoad);
        if (image?.complete && image.naturalWidth) ctx.drawImage(image, -w, -h, o.width, o.height);
        else ctx.strokeRect(-w, -h, o.width, o.height);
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
  frame: Pick<EngineFrame, "scene" | "objects">,
  options: { selected?: string; grid?: boolean; onImage?: () => void } = {}
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const scene = project.scenes.find((s) => s.id === frame.scene);
  ctx.fillStyle = colors[scene?.background ?? "cream"];
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (options.grid) {
    ctx.fillStyle = colors.lilac;
    for (let x = 20; x < WIDTH; x += 20)
      for (let y = 20; y < HEIGHT; y += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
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
    if (o.shape === "button") {
      ctx.shadowColor = colors.ink;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
    }
    shape(ctx, o, project, options.onImage);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    if (o.label) {
      ctx.fillStyle = colors.ink;
      ctx.font = `${o.shape === "text" ? Math.max(14, Math.min(36, o.height / 2)) : Math.max(14, Math.min(32, o.height / 3))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(o.label, 0, 0, Math.max(10, o.width - 8));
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
}
export function canvasPoint(canvas: HTMLCanvasElement, x: number, y: number) {
  const r = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(WIDTH, Math.round(((x - r.left) * WIDTH) / Math.max(1, r.width)))),
    y: Math.max(0, Math.min(HEIGHT, Math.round(((y - r.top) * HEIGHT) / Math.max(1, r.height)))),
  };
}
/** Optional synthesized local cues; game completion also has visible status feedback. */
export function playEngineSounds(context: AudioContext | null, sounds: readonly string[]) {
  if (!context || context.state !== "running") return;
  for (const sound of sounds.slice(0, 3)) {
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
