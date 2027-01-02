import { colors } from "@oddly/ui-tokens";
import { DEPTH, HEIGHT, WIDTH, projectStage, stagePlane, type EngineObject, type StageProjection } from "@oddly/shared/engine";

type Point = { x: number; y: number };
type Axis = "x" | "y" | "z";
type Position = Record<Axis, number>;
export type TransformTool = "move" | "rotate" | "scale";
export type GizmoDrag = { object: EngineObject; camera: StageProjection; tool: TransformTool;
  axis: Axis; start: Point; direction: Point; pixels: number };
const axes = ["x", "y", "z"] as const;
const color = { x: colors.coral, y: colors.mint, z: colors.lilac };
const size = { x: "width", y: "height", z: "depth" } as const;
const rotation = { x: "pitch", y: "yaw", z: "rotation" } as const;
const bounds = { x: WIDTH, y: HEIGHT, z: DEPTH };
const center = (object: EngineObject): Position => ({ x: object.x, y: object.y, z: object.z ?? 110 });

function handles(object: EngineObject, camera: StageProjection, tool: TransformTool) {
  const world = center(object), origin = projectStage(world, camera);
  return axes.flatMap((axis) => {
    const next = projectStage({ ...world, [axis]: world[axis] + 65 }, camera);
    const dx = next.x - origin.x, dy = next.y - origin.y, length = Math.hypot(dx, dy);
    if (tool !== "rotate" && length < 6) return [];
    const direction = { x: dx / Math.max(1, length), y: dy / Math.max(1, length) };
    const endpoint = { x: origin.x + direction.x * 65, y: origin.y + direction.y * 65 };
    const [u, v] = axes.filter((other) => axis !== other) as [Axis, Axis];
    const span = [u, v].map((key) => projectStage({ ...world, [key]: world[key] + 65 }, camera))
      .map((p) => Math.hypot(p.x - origin.x, p.y - origin.y));
    const radius = 68 * 65 / Math.min(110, Math.max(...span, 26));
    const ring = tool === "rotate" ? Array.from({ length: 49 }, (_, i) => {
      const angle = i * Math.PI / 24;
      return projectStage({ ...world, [u]: world[u] + Math.cos(angle) * radius, [v]: world[v] + Math.sin(angle) * radius }, camera);
    }) : [];
    return [{ axis, origin, endpoint, direction, pixels: length / 65, ring }];
  });
}

function segmentDistance(p: Point, a: Point, b: Point) {
  const x = b.x - a.x, y = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t);
}

export function grabGizmo(object: EngineObject, camera: StageProjection, tool: TransformTool, start: Point, tolerance: number): GizmoDrag | undefined {
  const hit = handles(object, camera, tool).map((handle) => ({
    ...handle, distance: tool === "rotate" ? Math.min(...handle.ring.slice(1).map((p, i) =>
      segmentDistance(start, handle.ring[i]!, p))) : Math.min(
        segmentDistance(start, { x: handle.origin.x + handle.direction.x * 23,
          y: handle.origin.y + handle.direction.y * 23 }, handle.endpoint),
        Math.hypot(start.x - handle.endpoint.x, start.y - handle.endpoint.y)),
  })).sort((a, b) => a.distance - b.distance)[0];
  if (hit && hit.distance <= tolerance) return { object, camera, tool, start, axis: hit.axis,
    direction: hit.direction, pixels: hit.pixels };
  return undefined;
}

export function transformGizmo(drag: GizmoDrag, point: Point, snap: boolean): Partial<EngineObject> {
  const { camera, tool, axis, object, start, direction } = drag;
  const change = ((point.x - start.x) * direction.x + (point.y - start.y) * direction.y) / (drag.pixels || 1);
  const limit = (value: number, unit: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(value / (snap ? unit : 1)) * (snap ? unit : 1)));
  if (tool === "move") return { [axis]: limit(center(object)[axis] + change, 10, 0, bounds[axis]) };
  if (tool === "scale") {
    const key = size[axis];
    return { [key]: limit((object[key] ?? 48) + change * 2, 10, 4, bounds[axis]) };
  }
  const world = center(object);
  const a = stagePlane(start, camera, axis, world[axis]), b = stagePlane(point, camera, axis, world[axis]);
  const [u, v] = axis === "y" ? ["z", "x"] as const : axes.filter((other) => axis !== other) as [Axis, Axis];
  if (!a || !b) return {};
  const angle = Math.atan2(b[v] - world[v], b[u] - world[u]) - Math.atan2(a[v] - world[v], a[u] - world[u]);
  const degrees = Math.atan2(Math.sin(angle), Math.cos(angle)) * 180 / Math.PI;
  const key = rotation[axis];
  return { [key]: limit((object[key] ?? 0) + degrees, 15, -360, 360) };
}

export function paintGizmos(ctx: CanvasRenderingContext2D, object: EngineObject, camera: StageProjection, tool: TransformTool) {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.font = "bold 13px sans-serif";
  for (const { axis, origin, endpoint, direction, ring } of handles(object, camera, tool)) {
    ctx.strokeStyle = ctx.fillStyle = color[axis];
    ctx.beginPath();
    if (tool === "rotate") {
      ring.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
      ctx.stroke();
      continue;
    }
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(endpoint.x, endpoint.y);
    ctx.stroke();
    if (tool === "scale") ctx.fillRect(endpoint.x - 5, endpoint.y - 5, 10, 10);
    else {
      const x = endpoint.x - 12 * direction.x, y = endpoint.y - 12 * direction.y;
      ctx.beginPath();
      ctx.moveTo(endpoint.x, endpoint.y);
      ctx.lineTo(x + 5 * direction.y, y - 5 * direction.x);
      ctx.lineTo(x - 5 * direction.y, y + 5 * direction.x);
      ctx.fill();
    }
    ctx.fillText(axis.toUpperCase(), endpoint.x + direction.x * 10 - 4, endpoint.y + direction.y * 10 + 4);
  }
  ctx.restore();
}
