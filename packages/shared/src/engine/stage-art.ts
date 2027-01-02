import { colors } from "@oddly/ui-tokens";
import { DEPTH, WIDTH, type EngineAsset, type EngineObject } from "./schema";
import { faceCenter, projectStage, stageSurfaces, type StageProjection } from "./stage";
import { STAGE_FLOOR } from "./shadows";
import type { EnginePose } from "./runtime";

export function paintPerspectiveStage(
  ctx: CanvasRenderingContext2D, objects: EngineObject[], camera: StageProjection,
  options: { selected?: string; grid?: boolean; editorGuides?: boolean }, assets: readonly EngineAsset[], tick: number,
  poses?: Record<string, EnginePose>,
) {
  function path(points: { x: number; y: number }[], closed: boolean) {
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    if (closed) ctx.closePath();
  }
  const floor = (x: number, z: number) => projectStage({ x, y: STAGE_FLOOR, z }, camera);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.fillStyle = colors.paper;
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 2;
  path([floor(0, 0), floor(WIDTH, 0), floor(WIDTH, DEPTH), floor(0, DEPTH)], true);
  ctx.fill();
  ctx.stroke();
  if (options.editorGuides) {
    ctx.fillStyle = colors.ink;
    ctx.globalAlpha = 0.13;
    ctx.fill();
  }
  ctx.strokeStyle = options.editorGuides ? colors.ink : colors.lilac;
  ctx.globalAlpha = options.editorGuides ? 0.22 : 1;
  ctx.lineWidth = 1;
  for (let x = 80; x < WIDTH; x += options.editorGuides ? 40 : 80) {
    path([floor(x, 0), floor(x, DEPTH)], false);
    ctx.stroke();
  }
  for (let z = 50; z < DEPTH; z += options.editorGuides ? 25 : 50) {
    path([floor(0, z), floor(WIDTH, z)], false);
    ctx.stroke();
  }
  if (options.editorGuides) {
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = colors.coral;
    path([floor(0, DEPTH / 2), floor(WIDTH, DEPTH / 2)], false);
    ctx.stroke();
    ctx.strokeStyle = colors.violet;
    path([floor(WIDTH / 2, 0), floor(WIDTH / 2, DEPTH)], false);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const object of objects) {
    if (!object.physics || !object.visible) continue;
    const anchor = floor(object.x, object.z ?? 110);
    const side = floor(object.x + object.width * object.scale / 200, object.z ?? 110);
    const radius = Math.max(2, Math.hypot(side.x - anchor.x, side.y - anchor.y));
    ctx.beginPath();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = colors.ink;
    ctx.ellipse(anchor.x, anchor.y, radius, radius / 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const captions = new Map<string, { x: number; y: number }>();
  for (const { object, polygon, shade } of stageSurfaces(objects, camera, options.grid, assets, tick, poses)) {
    if (object.label) captions.set(object.id, faceCenter(polygon));
    const opacity = object.visible ? 1 : 0.3;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = colors[object.fill];
    ctx.strokeStyle = colors[options.selected === object.id ? "violet" : object.stroke];
    ctx.lineWidth = options.selected === object.id ? 3.5 : object.characterClip === undefined ? 1.65 : 0.5;
    path(polygon, true);
    ctx.fill();
    ctx.globalAlpha = Math.abs(shade) * opacity;
    ctx.fillStyle = shade < 0 ? colors.paper : colors.ink;
    ctx.fill();
    ctx.globalAlpha = opacity;
    ctx.stroke();
  }
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (const object of objects) {
    if (!object.label || (!object.visible && !options.grid)) continue;
    const text = captions.get(object.id) ?? projectStage({ x: object.x, y: object.y, z: object.z ?? 110 }, camera);
    ctx.globalAlpha = object.visible ? 1 : 0.3;
    ctx.strokeStyle = colors.paper;
    ctx.lineWidth = 4;
    ctx.strokeText(object.label, text.x, text.y, 225);
    ctx.fillStyle = colors.ink;
    ctx.fillText(object.label, text.x, text.y, 225);
  }
  ctx.restore();
}
