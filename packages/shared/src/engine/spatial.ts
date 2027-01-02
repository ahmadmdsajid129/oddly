import type { EngineObject, EngineScene } from "./schema";
import { perspectiveTap } from "./stage";

const xScale = 0.75, yScale = 0.7, depthX = 0.36, depthY = 0.30;
export const spatialPoint = (x: number, y: number, z: number) => ({
  x: 46 + x * xScale + z * depthX,
  y: 115 + y * yScale - z * depthY,
});
export const spatialDelta = (x: number, y: number) => ({ x: x / xScale, y: y / yScale });
export const objectDepth = (object: EngineObject) => ((object.depth ?? 48) * object.scale) / 200;

export function spatialFront(object: EngineObject) {
  const z = (object.z ?? 110) - objectDepth(object);
  const halfWidth = object.width * object.scale / 200, halfHeight = object.height * object.scale / 200;
  return {
    near: spatialPoint(object.x - halfWidth, object.y - halfHeight, z),
    far: spatialPoint(object.x + halfWidth, object.y + halfHeight, z),
    delta: { x: depthX * objectDepth(object) * 2, y: -depthY * objectDepth(object) * 2 },
  };
}

export function rankSpatial(a: EngineObject, b: EngineObject) {
  return (b.z ?? 110) - (a.z ?? 110) || a.layer - b.layer;
}

export function spatialTap(object: EngineObject) {
  const { near, far } = spatialFront(object);
  return { x: Math.round((near.x + far.x) / 2), y: Math.round((near.y + far.y) / 2) };
}

export function sceneTap(object: EngineObject, scene?: EngineScene) {
  if (scene?.camera) return perspectiveTap(object, scene.camera);
  return scene?.volume ? spatialTap(object) : { x: object.x, y: object.y };
}

export function hitSpatial(objects: EngineObject[], x: number, y: number, editing = false) {
  return [...objects].sort((a, b) => rankSpatial(b, a)).find((object) => {
    if (!editing && (!object.visible || !object.interactive)) return false;
    const { near, far, delta } = spatialFront(object);
    if (x < near.x || x > far.x + delta.x || y < near.y + delta.y || y > far.y) return false;
    const t = Math.max(0, (x - far.x) / delta.x, (near.y - y) / -delta.y);
    return x - t * delta.x >= near.x && y - t * delta.y <= far.y;
  });
}
