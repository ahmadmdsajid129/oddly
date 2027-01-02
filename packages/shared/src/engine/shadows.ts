import type { EngineObject } from "./schema";

export const STAGE_FLOOR = 392;
type World = { x: number; y: number; z: number };
export const objectCenter = (object: EngineObject): World => ({ x: object.x, y: object.y, z: object.z ?? 110 });

function extent(object: EngineObject): World {
  const factor = object.scale / 200;
  return { x: object.width * factor, y: object.height * factor, z: (object.depth ?? 48) * factor };
}

export function blocksLight(from: World, to: World, object: EngineObject) {
  const center = objectCenter(object), size = extent(object);
  let entry = 0.001, exit = 0.999;
  for (const axis of ["x", "y", "z"] as const) {
    const start = from[axis], delta = to[axis] - start;
    const min = center[axis] - size[axis], max = center[axis] + size[axis];
    if (!delta) {
      if (start <= min || start >= max) return false;
      continue;
    }
    const a = (min - start) / delta, b = (max - start) / delta;
    entry = Math.max(entry, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (entry >= exit) return false;
  }
  return entry < exit;
}

export function floorShadow(source: World, object: EngineObject): World[] {
  const center = objectCenter(object), size = extent(object);
  if (source.y >= STAGE_FLOOR || center.y - size.y >= STAGE_FLOOR || center.y + size.y <= source.y) return [];
  const points: World[] = [];
  for (const y of [Math.max(source.y + 0.01, center.y - size.y), Math.min(STAGE_FLOOR, center.y + size.y)]) {
    const distance = Math.min(8, (STAGE_FLOOR - source.y) / (y - source.y));
    for (const x of [center.x - size.x, center.x + size.x])
      for (const z of [center.z - size.z, center.z + size.z])
        points.push({ x: source.x + (x - source.x) * distance, y: STAGE_FLOOR, z: source.z + (z - source.z) * distance });
  }
  points.sort((a, b) => a.x - b.x || a.z - b.z);
  function edge(order: World[]) {
    const result: World[] = [];
    for (const point of order) {
      while (result.length > 1) {
        const a = result.at(-2)!, b = result.at(-1)!;
        if ((b.x - a.x) * (point.z - a.z) > (b.z - a.z) * (point.x - a.x)) break;
        result.pop();
      }
      result.push(point);
    }
    return result.slice(0, -1);
  }
  return [...edge(points), ...edge([...points].reverse())];
}
