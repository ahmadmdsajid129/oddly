import { expect, it } from "vitest";
import { studioGames } from "./engine/studio-games";
import { compileProject, GameRuntime, hitStage, newObject, newProject, newRule,
  perspectiveTap, projectStage, stageCameras, stageMeshes, stagePlane, stageSurfaces, validateProject } from "./engine";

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
