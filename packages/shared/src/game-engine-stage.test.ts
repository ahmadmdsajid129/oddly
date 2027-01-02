import { expect, it } from "vitest";
import { studioGames } from "./engine/studio-games";
import { compileProject, createStageView, GameRuntime, hitStage, newObject, newProject, newRule, panStageView,
  perspectiveTap, projectStage, stageCameras, stageMeshes, stagePlane, stageSurfaces, validateProject } from "./engine";
import { blocksLight, floorShadow, objectCenter, STAGE_FLOOR } from "./engine/shadows";

it("projects all meshes, selects the nearest visible face and inverts editor planes", () => {
  const point = { x: 420, y: 240, z: 155 };
  for (const camera of stageCameras) {
    const projection = projectStage(point, camera);
    for (const axis of ["y", "z"] as const) {
      const back = stagePlane(projection, camera, axis, point[axis])!;
      expect(back.x).toBeCloseTo(point.x);
      expect(back.y).toBeCloseTo(point.y);
      expect(back.z).toBeCloseTo(point.z);
    }
    for (const mesh of stageMeshes) {
      const object = { ...newObject("shape"), ...point, mesh, yaw: 12 };
      expect(stageSurfaces([object], camera).length).toBeGreaterThan(0);
      expect(hitStage([object], perspectiveTap(object, camera), camera, false)?.id).toBe("shape");
    }
  }
  const wall = { ...newObject("wall"), x: 400, y: 260, z: 65, depth: 22, height: 165, width: 200, solid: true, interactive: false };
  const switch3d = { ...newObject("switch"), x: 400, y: 255, z: 150, width: 25, height: 25 };
  const touch = perspectiveTap(switch3d, "front");
  expect(hitStage([switch3d, wall], touch, "front", false)).toBeUndefined();
  expect(hitStage([switch3d, { ...wall, visible: 0 }], touch, "front", false)?.id).toBe("switch");
});

it("uses 3D lamp range in the replay and validates media references", () => {
  const game = newProject();
  const scene = game.scenes[0]!;
  scene.volume = true;
  scene.camera = "left";
  scene.ambient = 15;
  scene.objects = [
    { ...newObject("target"), x: 200, y: 200, z: 190 },
    { ...newObject("lamp"), x: 200, y: 200, z: 80, lamp: { radius: 80, strength: 100 } },
  ];
  scene.rules = [{ ...newRule("finish", "tick"), conditions: [{ kind: "lit", object: "target", expected: true }] }];
  expect(new GameRuntime(game).step().result).toBeNull();
  scene.objects[1]!.z = 125;
  expect(new GameRuntime(game).step().result?.win).toBe(true);
  scene.objects[1]!.visible = 0;
  expect(new GameRuntime(game).step().result).toBeNull();
  scene.backdrop = "missing";
  scene.rules[0]!.actions.unshift({ kind: "sound", sound: "asset:missing" });
  expect(compileProject(game).errors).toEqual(expect.arrayContaining([
    expect.stringContaining("video backdrop"), expect.stringContaining("missing sound asset"),
  ]));
});

it("casts a world-space floor shadow and lets a second lamp reach an occluded target", () => {
  const game = newProject();
  const scene = game.scenes[0]!;
  scene.volume = true;
  scene.camera = "left";
  const target = { ...newObject("target"), x: 640, y: 330, z: 145 };
  const lamp = { ...newObject("lamp"), x: 270, y: 155, z: 145, lamp: { radius: 450, strength: 100, shadows: true } };
  const wall = { ...newObject("wall"), x: 450, y: 240, z: 145, width: 80, height: 140, depth: 135, castsShadow: true };
  scene.objects = [target, lamp, wall];
  scene.rules = [{ ...newRule("goal", "tick"), conditions: [{ kind: "lit", object: "target", expected: true }] }];
  expect(blocksLight(objectCenter(lamp), objectCenter(target), wall)).toBe(true);
  expect(floorShadow(objectCenter(lamp), wall).every((vertex) => vertex.y === STAGE_FLOOR)).toBe(true);
  expect(floorShadow(objectCenter(lamp), wall).length).toBeGreaterThan(2);
  expect(new GameRuntime(game).step().result).toBeNull();
  scene.objects.push({ ...lamp, id: "spare", x: 650 });
  expect(new GameRuntime(game).step().result?.win).toBe(true);
  scene.objects.pop();
  wall.visible = 0;
  expect(new GameRuntime(game).step().result?.win).toBe(true);
});

it("replays the Studio exports for both seats, with a real camera change in Moon Mail", () => {
  for (const { document, proofs } of studioGames) {
    expect(document.partyRace).toBe(true);
    expect(document.scenes.every((scene) => scene.volume && scene.camera)).toBe(true);
    const result = validateProject(document, proofs);
    expect(result.errors).toEqual([]);
    expect(result.results).toHaveLength(2);
    expect(result.results.every((round) => round.win)).toBe(true);
  }
  expect(new Set(studioGames[0]!.document.scenes.map((scene) => scene.camera)).size).toBe(2);
});

it("rejects malformed baked meshes and draws distinct imported poses in the same 3D room", () => {
  const game = structuredClone(studioGames.find(({ document }) => document.name === "Shadow Post")!.document);
  const scene = game.scenes[0]!;
  const actor = scene.objects.find(({ characterClip }) => characterClip !== undefined)!;
  const draw = (tick: number) => stageSurfaces([actor], scene.camera!, false, game.assets, tick).map(({ polygon }) => polygon);
  expect(draw(0).length).toBeGreaterThan(6);
  expect(draw(3)).not.toEqual(draw(0));
  const imported = game.assets.find((asset) => asset.kind === "character")!;
  imported.triangles = "////////";
  expect(compileProject(game).errors).toContain("An animated character has invalid pose data or triangle indices.");
});

it("pans and zooms the editor without changing world coordinates", () => {
  const camera = createStageView("left");
  const panned = panStageView(camera, 80, -26);
  const target = projectStage(camera.target, panned);
  expect(target.x).toBeCloseTo(480);
  expect(target.y).toBeCloseTo(224);
  const point = { x: 580, y: 280, z: 190 };
  const orbit = { ...panned, yaw: camera.yaw + .45, pitch: .72 };
  const zoom = { ...orbit, zoom: 1.8 };
  const normal = projectStage(point, orbit);
  const close = projectStage(point, zoom);
  expect(close.x - 400).toBeCloseTo((normal.x - 400) * 1.8);
  expect(stagePlane(close, zoom, "z", point.z)?.x).toBeCloseTo(point.x);
});

it("transitions between idle, walk and jump from deterministic movement", () => {
  const document = structuredClone(studioGames.find((game) => game.document.name === "Shadow Post")!.document);
  const character = document.assets.find((asset) => asset.kind === "character")!;
  character.clips.push({ ...character.clips[1]!, name: "Leap" });
  const courier = document.scenes[0]!.objects.find((object) => object.characterClip !== undefined)!;
  courier.animations = { idle: 0, walk: 1, jump: 2 };
  courier.jumpHeight = 68;
  const floor = courier.y;
  expect(compileProject(document).errors).toEqual([]);
  const runtime = new GameRuntime(document);
  expect(runtime.frame().poses?.[courier.id]).toEqual({ clip: 0, tick: 0, once: false });
  expect(runtime.step([{ tick: 1, kind: "right" }]).poses?.[courier.id]?.clip).toBe(1);
  const jumping = runtime.step([{ tick: 2, kind: "jump" }]);
  expect(jumping.poses?.[courier.id]).toEqual({ clip: 2, tick: 0, once: true });
  expect(jumping.objects.find((object) => object.id === courier.id)?.y).toBeLessThan(floor);
  for (let tick = 3; tick <= 20; tick++) runtime.step(tick === 3 ? [{ tick, kind: "jump" }] : []);
  expect(runtime.frame().objects.find((object) => object.id === courier.id)?.y).toBe(floor);
  expect(runtime.frame().poses?.[courier.id]?.clip).toBe(0);
});
