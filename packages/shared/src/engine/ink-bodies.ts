import { HEIGHT, WIDTH, type EngineObject, type InkPoint } from "./schema";

type Polygon = { points: readonly InkPoint[]; radius: number };
type Limits = { left: number; top: number; right: number; bottom: number };
export type InkBody = { points: readonly InkPoint[]; hull: readonly InkPoint[]; radius: number; x: number; y: number; angle: number; vx: number; vy: number; spin: number };

const limits = (points: readonly InkPoint[], radius = 0): Limits => ({
  left: Math.min(...points.map((p) => p.x)) - radius, top: Math.min(...points.map((p) => p.y)) - radius,
  right: Math.max(...points.map((p) => p.x)) + radius, bottom: Math.max(...points.map((p) => p.y)) + radius,
});

function convexOutline(points: readonly InkPoint[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
    .filter((p, i, all) => !i || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y);
  function half(chain: InkPoint[]) {
    const out: InkPoint[] = [];
    for (const p of chain) {
      while (out.length > 1) {
        const a = out[out.length - 2]!, b = out[out.length - 1]!;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

export function createInkBody(points: readonly InkPoint[], thickness: number, spin: number, drift: number): InkBody {
  const { left, top, right, bottom } = limits(points);
  const x = (left + right) / 2, y = (top + bottom) / 2;
  const relative = points.map((p) => ({ x: p.x - x, y: p.y - y }));
  return { points: relative, hull: convexOutline(relative), x, y, radius: thickness / 2, angle: 0, vx: drift, vy: 0, spin };
}

export function inkBodyPoints(body: InkBody, outline = false) {
  const radians = body.angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  return (outline ? body.hull : body.points).map((p) => ({ x: body.x + Math.round(c * p.x - s * p.y), y: body.y + Math.round(s * p.x + c * p.y) }));
}

const polygon = (body: InkBody): Polygon => ({ points: inkBodyPoints(body, true), radius: body.radius });

function rectangle(o: EngineObject): Polygon {
  const w = o.width * o.scale / 200, h = o.height * o.scale / 200;
  return { radius: 0, points: [{ x: o.x - w, y: o.y - h }, { x: o.x + w, y: o.y - h },
    { x: o.x + w, y: o.y + h }, { x: o.x - w, y: o.y + h }] };
}

function intersects(a: Polygon, b: Polygon) {
  const aa = limits(a.points, a.radius), bb = limits(b.points, b.radius);
  if (aa.left >= bb.right || aa.right <= bb.left || aa.top >= bb.bottom || aa.bottom <= bb.top) return false;
  return [a, b].every(({ points }) => points.every((p, i) => {
    const q = points[(i + 1) % points.length]!, dx = p.y - q.y, dy = q.x - p.x;
    const scale = Math.hypot(dx, dy);
    if (!scale) return true;
    const pa = a.points.map((v) => v.x * dx + v.y * dy), pb = b.points.map((v) => v.x * dx + v.y * dy);
    const margin = (a.radius + b.radius) * scale;
    return Math.max(...pa) + margin > Math.min(...pb) && Math.max(...pb) + margin > Math.min(...pa);
  }));
}

export function inkBodyIntersects(body: InkBody, object: EngineObject) {
  return intersects(polygon(body), rectangle(object));
}

export function advanceInkBody(body: InkBody, solids: EngineObject[], others: InkBody[], gravity: number, bounce: number, spend: () => boolean) {
  function blocked() {
    const outline = polygon(body), { left, top, right, bottom } = limits(outline.points, outline.radius);
    return left < 0 || top < 0 || right > WIDTH || bottom > HEIGHT ||
      solids.some((solid) => !spend() || intersects(outline, rectangle(solid))) ||
      others.some((other) => other !== body && (!spend() || intersects(outline, polygon(other))));
  }
  body.vy = Math.max(-18, Math.min(18, body.vy + gravity));
  const steps = Math.max(1, Math.ceil(Math.abs(body.vy) / 4), Math.ceil(Math.abs(body.vx) / 4), Math.ceil(Math.abs(body.spin) / 4));
  const dy = body.vy / steps, dx = body.vx / steps, spin = body.spin / steps;
  for (let i = 0; i < steps && spend(); i++) {
    const { x, y, angle } = body;
    if (dx) {
      body.x = Math.round((body.x + dx) * 1024) / 1024;
      if (blocked()) { body.x = x; body.vx = -Math.trunc(body.vx * bounce / 100); break; }
    }
    body.y = Math.round((body.y + dy) * 1024) / 1024;
    if (blocked()) {
      body.y = y;
      body.vy = -Math.trunc(body.vy * bounce / 100);
      break;
    }
    body.angle = Math.round((body.angle + spin) * 1024) / 1024 % 360;
    if (blocked()) { body.angle = angle; body.spin = -Math.trunc(body.spin * bounce / 100); break; }
  }
}
