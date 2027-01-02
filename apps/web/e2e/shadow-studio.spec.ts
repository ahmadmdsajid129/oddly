import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { projectStage, validateProject } from "@oddly/shared/engine";
import { studioDrawer, studioPanel, studioProject } from "./studio-workspace";

// Original low-poly courier with independently rotating arms and antenna.
function courierGlb() {
  const pieces: Buffer[] = [];
  const views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  const accessors: object[] = [];
  let length = 0;
  function accessor(data: Buffer, componentType: number, count: number, type: string, bounds = {}) {
    views.push({ buffer: 0, byteOffset: length, byteLength: data.length });
    const padding = Buffer.alloc((4 - data.length % 4) % 4);
    pieces.push(data, padding);
    length += data.length + padding.length;
    return accessors.push({ bufferView: views.length - 1, componentType, count, type, ...bounds }) - 1;
  }
  const floats = (numbers: number[]) => Buffer.from(new Float32Array(numbers).buffer);
  const positions = accessor(floats([-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1]),
    5126, 8, "VEC3", { min: [-1,-1,-1], max: [1,1,1] });
  const triangles = new Uint16Array([0,2,1, 0,3,2, 4,5,6, 4,6,7, 0,4,7, 0,7,3,
    1,2,6, 1,6,5, 3,7,6, 3,6,2, 0,1,5, 0,5,4]);
  const indices = accessor(Buffer.from(triangles.buffer), 5123, triangles.length, "SCALAR");
  const time = accessor(floats([0, .35, .7, 1.05]), 5126, 4, "SCALAR", { min: [0], max: [1.05] });
  const rotate = (angles: number[]) => accessor(floats(angles.flatMap((angle) =>
    [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)])), 5126, angles.length, "VEC4");
  const nodes = [
    { children: [1, 2, 3, 5, 7, 8, 9] },
    { mesh: 0, translation: [0, 0.12, 0], scale: [.34, .43, .21] },
    { mesh: 0, translation: [0, .72, 0], scale: [.40, .24, .27] },
    { translation: [-.46, .33, 0], children: [4] },
    { mesh: 0, translation: [0, -.20, 0], scale: [.10, .24, .12] },
    { translation: [.46, .33, 0], children: [6] },
    { mesh: 0, translation: [0, -.20, 0], scale: [.10, .24, .12] },
    { mesh: 0, translation: [-.18, -.53, 0], scale: [.12, .26, .19] },
    { mesh: 0, translation: [.18, -.53, 0], scale: [.12, .26, .19] },
    { translation: [0, .93, 0], children: [10] },
    { mesh: 0, translation: [0, .2, 0], scale: [.07, .22, .07] },
  ];
  const clips = [["Patrol", [-.6,.45,-.6,.45]], ["Wave", [.1,1.2,.6,1.2]]] as const;
  const animations = clips.map(([name, angles]) => {
    const samplers = [[...angles], angles.map((a) => -a), [.15,-.18,.15,-.18]]
      .map((track) => ({ input: time, output: rotate(track), interpolation: "LINEAR" }));
    const channels = [3, 5, 9].map((node, sampler) => ({ sampler, target: { node, path: "rotation" } }));
    return { name, samplers, channels };
  });
  const data = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes,
    meshes: [{ primitives: [{ attributes: { POSITION: positions }, indices }] }],
    accessors, bufferViews: views, buffers: [{ byteLength: length }], animations };
  const raw = Buffer.from(JSON.stringify(data));
  const json = Buffer.concat([raw, Buffer.alloc((4 - raw.length % 4) % 4, 32)]);
  const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + json.length + binHeader.length + length, 8);
  header.writeUInt32LE(json.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  binHeader.writeUInt32LE(length); binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, json, binHeader, ...pieces]);
}

async function object(page: Page, name: string, values: number[], fill: string) {
  await page.getByLabel("Object name", { exact: true }).fill(name);
  await page.getByLabel("Object label", { exact: true }).fill(name);
  await page.getByLabel("Fill", { exact: true }).selectOption(fill);
  for (const [i, label] of ["x", "y", "Depth position (Z)", "width", "height", "Object depth"].entries())
    await page.getByLabel(label, { exact: true }).fill(String(values[i]!));
}

test("Studio builds Shadow Post from an imported character and a real shadow", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  test.setTimeout(180_000);
  if (isMobile) await page.setViewportSize({ width: 350, height: 790 });
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) => route.fulfill({ json: { projects: [], today: "2027-01-02" } }));
  await page.goto(process.env.STUDIO_TEST_URL + "/studio/engine");
  await expect(page.getByRole("heading", { name: "Game engine" })).toBeVisible();
  expect(await page.locator(".studio-workbench").evaluate((root) => getComputedStyle(root).colorScheme)).toBe("dark");
  await studioProject(page);
  await page.getByLabel("Game name").fill("Shadow Post");
  await page.getByLabel("Game mode").selectOption("duo");
  await page.getByText("Project settings", { exact: true }).click();
  await page.getByLabel("Game description").fill("A tiny courier has a delivery the terminal will only accept in the light. Find what is stealing the beam.");
  await page.getByLabel("Allow solo practice").check();
  await page.getByLabel("Offer this board as a Workshop Race").check();
  await studioProject(page, false);
  await studioDrawer(page, "tools");
  await page.getByLabel("Scene name").fill("Last collection");
  await page.getByLabel("Level number (0 for unnumbered)").fill("1");
  await page.getByLabel("Scene instructions").fill("Move the courier to the green terminal. If it won't stamp the parcel, tap the violet switch to lift its shadow.");
  await studioPanel(page, "Physics");
  await page.getByRole("button", { name: "Use 3D stage" }).click();
  await studioDrawer(page, "tools");
  await page.getByText("Animated characters", { exact: true }).click();
  await page.getByLabel("Import animated GLB").setInputFiles({ name: "Postbird.glb", mimeType: "model/gltf-binary", buffer: courierGlb() });
  await expect(page.getByText(/Imported Postbird/)).toBeVisible();
  await studioDrawer(page, "inspector");
  await expect(page.getByLabel("Animation clip")).toHaveValue("0");
  await page.getByLabel("Animation clip").selectOption({ label: "Wave" });
  await object(page, "Courier", [160, 330, 145, 78, 102, 53], "sun");
  async function addMesh(mesh: string) {
    await studioDrawer(page, "tools");
    await page.getByRole("button", { name: `+ ${mesh}`, exact: true }).click();
    await studioDrawer(page, "inspector");
  }
  await addMesh("lantern");
  await object(page, "Post lamp", [270, 155, 145, 49, 72, 52], "sun");
  await page.getByLabel("Lamp radius").fill("450");
  await page.getByLabel("Lamp casts real shadows").check();
  await addMesh("box");
  await object(page, "Shutter", [450, 240, 145, 80, 140, 135], "coral");
  await page.getByLabel("Blocks light").check();
  await addMesh("column");
  await object(page, "Terminal", [640, 330, 145, 92, 93, 80], "mint");
  await addMesh("gem");
  await object(page, "Shutter switch", [166, 184, 192, 85, 69, 62], "violet");
  await studioDrawer(page, "tools");
  await page.getByText("Backdrops, lighting and audio", { exact: true }).click();
  await page.getByLabel("Ambient light (%)").fill("34");
  await studioPanel(page, "Physics");
  await page.getByLabel("Mechanic actor").selectOption({ label: "Courier" });
  await page.getByLabel("Step distance").fill("80");
  await page.getByRole("button", { name: "Add six-way movement" }).click();
  await page.getByLabel("Mechanic target").selectOption({ label: "Terminal" });
  await page.getByLabel("Target must be lit").check();
  await page.getByRole("button", { name: "Link overlap" }).click();
  await page.getByLabel("Mechanic actor").selectOption({ label: "Shutter switch" });
  await page.getByLabel("Mechanic target").selectOption({ label: "Shutter" });
  await page.getByRole("button", { name: "Link tap switch" }).click();
  await studioDrawer(page, "none");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const role of ["0", "1"]) {
    await page.getByLabel("Playtest role").selectOption(role);
    await page.getByRole("button", { name: "Start paused", exact: true }).click();
    const canvas = page.getByRole("img", { name: "Game canvas" });
    const initial = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
    for (let step = 0; step < 4; step++) await page.getByRole("button", { name: "Step tick", exact: true }).click();
    expect(await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(initial);
    for (let step = 0; step < 6; step++) {
      await page.getByRole("button", { name: "Right", exact: true }).click();
      await page.getByRole("button", { name: "Step tick", exact: true }).click();
    }
    await expect(page.getByRole("button", { name: "Record winning proof" })).toBeDisabled();
    const points = [540, 575, 600].map((x) => projectStage({ x, y: 392, z: 160 }, "left"));
    const luminance = () => canvas.evaluate((node: HTMLCanvasElement, samples) => samples.map(({ x, y }) => {
      const pixel = node.getContext("2d")!.getImageData(Math.round(x), Math.round(y), 1, 1).data;
      return pixel[0]! + pixel[1]! + pixel[2]!;
    }), points);
    const shadow = await luminance();
    await page.getByRole("button", { name: "Tap Shutter switch", exact: true }).click();
    await page.getByRole("button", { name: "Step tick", exact: true }).click();
    await expect(page.getByText("Win · Score 100 · Stamp 1")).toBeVisible();
    const lit = await luminance();
    expect(lit.some((value, i) => value > shadow[i]! + 14)).toBe(true);
    await page.getByRole("button", { name: "Record winning proof" }).click();
    await page.getByRole("button", { name: "Edit scene", exact: true }).click();
  }
  await studioProject(page);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const download = await pending;
  const { document, proofs } = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(document.assets[0].clips.map(({ name }: { name: string }) => name)).toEqual(["Patrol", "Wave"]);
  expect(new Set(document.assets[0].clips[1].poses).size).toBeGreaterThan(1);
  expect(validateProject(document, proofs).errors).toEqual([]);
  if (!isMobile && process.env.STAGE_EXPORT_DIR) await download.saveAs(join(process.env.STAGE_EXPORT_DIR, "shadow-post.json"));
});

test("Workshop plays Shadow Post with its real light gate", async ({ page, isMobile }) => {
  test.skip(!process.env.ODDLY_E2E_URL, "Start the player application");
  if (isMobile) await page.setViewportSize({ width: 320, height: 800 });
  const id = "b6e6db44-a9b2-4af7-821a-2333ec830008";
  const { document } = JSON.parse(await readFile(join(__dirname, "../../../packages/shared/src/engine/studio-games/shadow-post.json"), "utf8"));
  await page.addInitScript(() => {
    localStorage.setItem("oddly_adult_confirmed", "true");
    localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 }));
  });
  await page.route(`**/v1/engine/games/${id}`, (route) => route.fulfill({ json: { id, revision: id, document } }));
  await page.goto("/games/workshop/" + id);
  await page.getByRole("button", { name: "Play solo", exact: true }).click();
  const right = page.getByRole("button", { name: "Right", exact: true });
  for (let step = 0; step < 6; step++) {
    await right.click();
    await page.waitForTimeout(60);
  }
  await expect(page.getByText("Practice score 100/100")).toHaveCount(0);
  const hit = page.getByRole("button", { name: "Tap Shutter switch", exact: true });
  if (isMobile) await hit.tap(); else await hit.click();
  await expect(page.getByText("Practice score 100/100")).toBeVisible();
  expect(await page.evaluate(() => window.document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
