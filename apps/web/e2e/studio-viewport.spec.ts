import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { literal, newRule, projectStage, property, type EngineProject } from "@oddly/shared/engine";
import { studioAssets, studioInsert, studioDrawer, studioPanel, studioProject } from "./studio-workspace";

type Point = { x: number; y: number };
const board = (page: Page) => page.getByRole("img", { name: "Game canvas", exact: true });
const image = (page: Page) => board(page).evaluate(async (canvas: HTMLCanvasElement) => {
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
  let digest = 0;
  for (let i = 0; i < pixels.length; i += 28) digest = Math.imul(16777619, digest ^ pixels[i]!);
  return digest;
});
const fixture = join(__dirname, "../../../packages/shared/src/engine/studio-games/shadow-post.json");

async function point(page: Page, world: Point) {
  const rect = (await board(page).boundingBox())!;
  return { x: rect.x + world.x / 800 * rect.width, y: rect.y + world.y / 500 * rect.height };
}

async function drag(page: Page, mobile: boolean, from: Point, to: Point) {
  await dragBetween(page, mobile, await point(page, from), await point(page, to));
}

async function dragBetween(page: Page, mobile: boolean, a: Point, b: Point, duringDrag?: () => Promise<void>) {
  if (!mobile) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await duringDrag?.();
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
  for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove", touchPoints: [{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }],
  });
  await duringDrag?.();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

async function tool(page: Page, name: string) {
  await studioDrawer(page, "none");
  await page.getByRole("group", { name: "Scene tools" }).getByRole("button", { name, exact: true }).click();
}

test("the icon rail and top Insert menu work at both editor sizes", async ({ page, isMobile }, info) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  await studio(page, isMobile);
  const rail = page.getByRole("group", { name: "Drawing tools" });
  const pencil = rail.getByRole("button", { name: "Pencil" });
  await expect(pencil).toHaveText("");
  const icons = await rail.locator("button svg").evaluateAll((icons) => icons.map((icon) => icon.innerHTML));
  expect(new Set(icons).size).toBe(5);
  await expect(pencil).toHaveAttribute("title", "Pencil");
  await pencil.click();
  await expect(pencil).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Active tool")).toContainText("Pencil");
  const insert = page.getByText("Insert", { exact: true });
  for (const [action, field, accept] of [
    ["Image", "Import image object", "image/png"],
    ["Audio", "Import audio file", "audio/wav"],
    ["Video", "Import video file", "video/mp4"],
  ] as const) {
    await insert.click();
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: action, exact: true }).click(),
    ]);
    expect(await chooser.element().getAttribute("aria-label")).toBe(field);
    expect(await chooser.element().getAttribute("accept")).toContain(accept);
  }
  await studioInsert(page, "Ellipse");
  await studioInsert(page, "Star");
  await studioDrawer(page, "tools");
  const rows = page.getByRole("region", { name: "Scene objects" });
  await expect(rows.locator('[data-object-icon="ellipse"]')).toHaveCount(1);
  await expect(rows.locator('[data-object-icon="star"]')).toHaveCount(1);
  const search = page.getByRole("searchbox", { name: "Search scene objects" });
  await search.fill("ellipse");
  await expect(page.getByRole("region", { name: "Scene objects" }).getByRole("button")).toHaveCount(1);
  await search.fill("no matching object");
  await expect(page.getByRole("region", { name: "Scene objects" }).getByRole("button")).toHaveCount(0);
  await search.fill("");
  await studioDrawer(page, "inspector");
  const inspector = page.getByLabel("Inspector workspace", { exact: true });
  for (const group of ["Transform", "Appearance", "Lighting", "Behaviour"]) {
    await expect(inspector.getByRole("heading", { name: group, exact: true })).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath("object-inspector.png") });
  await studioDrawer(page, "none");
  await insert.click();
  const menu = (await page.getByRole("group", { name: "Import media" }).boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  await page.screenshot({ path: info.outputPath("insert-menu.png") });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Import media" })).toBeHidden();
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 800 });
    const review = (await page.locator('summary[aria-label="Review"]').boundingBox())!;
    expect(review.x + review.width).toBeLessThanOrEqual(320);
  }
});

async function studio(page: Page, mobile: boolean) {
  if (mobile) await page.setViewportSize({ width: 360, height: 800 });
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) =>
    route.fulfill({ json: { projects: [], today: "2027-01-02" } }));
  await page.goto(process.env.STUDIO_TEST_URL + "/studio/engine");
  await expect(board(page)).toBeVisible();
}

test("dock dividers resize, collapse and restore all three Studio panels", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  await studio(page, isMobile);
  const sizes: Record<string, number> = {};
  const dragDock = async (name: string, x: number, y: number, panel: string) => {
    const divider = page.getByRole("separator", { name: `Resize ${name}` });
    const dimension = name === "Assets" ? "height" : "width";
    const before = (await page.locator(panel).boundingBox())![dimension];
    const bounds = (await divider.boundingBox())!;
    const start = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    await dragBetween(page, isMobile, start, { x: start.x + x, y: start.y + y }, async () => {
      await expect.poll(async () => (await page.locator(panel).boundingBox())![dimension]).toBeGreaterThan(before);
    });
    await expect(divider).toHaveAttribute("aria-valuenow", String(before + Math.abs(x || y)));
    expect((await page.locator(panel).boundingBox())![dimension]).toBeGreaterThan(before);
    sizes[name] = before + Math.abs(x || y);
    return divider;
  };

  for (const [name, drawer, panel, x] of [
    ["Hierarchy", "tools", ".studio-hierarchy", 16],
    ["Inspector", "inspector", ".studio-inspector", -16],
  ] as const) {
    await studioDrawer(page, drawer);
    const divider = await dragDock(name, x, 0, panel);
    await page.getByRole("button", { name: `Collapse ${name}` }).click();
    await expect(divider).toBeHidden();
    if (isMobile) await studioDrawer(page, drawer);
    else {
      expect((await page.locator(panel).boundingBox())!.width).toBe(44);
      await page.getByRole("button", { name: `Expand ${name}` }).click();
    }
    await expect(divider).toHaveAttribute("aria-valuenow", String(sizes[name]));
  }

  await studioAssets(page);
  const assets = await dragDock("Assets", 0, -40, "#studio-panel-assets");
  if (!isMobile) {
    await assets.press("Home");
    await expect(assets).toHaveAttribute("aria-valuenow", (await assets.getAttribute("aria-valuemin"))!);
    await assets.press("End");
    await expect(assets).toHaveAttribute("aria-valuenow", (await assets.getAttribute("aria-valuemax"))!);
    await assets.dblclick();
    await expect(assets).toHaveAttribute("aria-valuenow", "220");
    sizes.Assets = 220;
  }
  await studioAssets(page, false);
  await expect(assets).toBeHidden();
  if (!isMobile) await page.getByRole("button", { name: "Collapse Hierarchy" }).click();
  await page.reload();
  if (!isMobile) await page.getByRole("button", { name: "Expand Hierarchy" }).click();
  await studioAssets(page);
  await expect(assets).toHaveAttribute("aria-valuenow", String(sizes.Assets));
  await studioAssets(page, false);
  for (const [name, drawer] of [["Hierarchy", "tools"], ["Inspector", "inspector"]] as const) {
    await studioDrawer(page, drawer);
    await expect(page.getByRole("separator", { name: `Resize ${name}` })).toHaveAttribute("aria-valuenow", String(sizes[name]));
  }
  await studioDrawer(page, "none");
  await expect(board(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

test("Game Engine fills the window and edits the stage with camera and transform tools", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  test.setTimeout(90_000);
  await studio(page, isMobile);
  const root = page.locator(".studio-workbench");
  const bounds = (await root.boundingBox())!;
  expect(bounds.x).toBe(0);
  expect(bounds.y).toBe(0);
  expect(bounds.height).toBe(await page.evaluate(() => innerHeight));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
  await expect(page.getByText("Display density", { exact: true })).toHaveCount(0);
  const expand = page.getByRole("button", { name: "Enter browser fullscreen", exact: true });
  if (!isMobile && await expand.isVisible()) {
    await expand.click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains("studio-workbench"))).toBe(true);
    await page.getByRole("button", { name: "Exit browser fullscreen", exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  }
  await studioPanel(page, "Physics");
  await page.getByRole("button", { name: "Use 3D stage", exact: true }).click();
  await studioInsert(page, "Box");
  await studioDrawer(page, "tools");
  await expect(page.getByRole("button", { name: /^box 1\b/ })).toBeVisible();
  await studioDrawer(page, "none");
  const original = await image(page);
  const defaultView = await board(page).getAttribute("data-editor-view");
  expect(defaultView).toBeTruthy();
  await tool(page, "Orbit view");
  await drag(page, isMobile, { x: 420, y: 240 }, { x: 490, y: 280 });
  await expect.poll(() => image(page)).not.toBe(original);
  const orbited = await image(page);
  await tool(page, "Pan view");
  await drag(page, isMobile, { x: 410, y: 265 }, { x: 470, y: 270 });
  await expect.poll(() => image(page)).not.toBe(orbited);
  const panned = await image(page);
  await tool(page, "Zoom in");
  await expect.poll(() => image(page)).not.toBe(panned);
  await tool(page, "Reset camera view");
  await expect(board(page)).toHaveAttribute("data-editor-view", defaultView!);
  await expect(page.getByLabel("Viewport zoom")).toHaveText("100%");
  const reset = await image(page);
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    const p = await point(page, { x: 300, y: 250 }), q = await point(page, { x: 500, y: 250 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...p, id: 1 }, { ...q, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
      touchPoints: [{ ...p, x: p.x - 28, id: 1 }, { ...q, x: q.x + 28, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    const p = await point(page, { x: 400, y: 250 });
    await page.mouse.move(p.x, p.y);
    await page.mouse.wheel(0, -160);
  }
  await expect.poll(() => image(page)).not.toBe(reset);
  await tool(page, "Reset camera view");
  await tool(page, "Move gizmo");
  const actor = { x: 400, y: 250, z: 150 };
  async function xHandle() {
    const a = projectStage(actor, "left"), b = projectStage({ ...actor, x: actor.x + 65 }, "left");
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
    await drag(page, isMobile, { x: a.x + 65 * dx, y: a.y + 65 * dy }, { x: a.x + 103 * dx, y: a.y + 103 * dy });
  }
  await xHandle();
  await studioDrawer(page, "inspector");
  actor.x = Number(await page.getByLabel("x", { exact: true }).inputValue());
  expect(actor.x).toBeGreaterThan(400);
  await tool(page, "Scale gizmo");
  await xHandle();
  await studioDrawer(page, "inspector");
  expect(Number(await page.getByLabel("width", { exact: true }).inputValue())).toBeGreaterThan(70);
  await tool(page, "Rotate gizmo");
  const origin = projectStage(actor, "left");
  const spans = (["x", "y"] as const).map((axis) => projectStage({ ...actor, [axis]: actor[axis] + 65 }, "left"))
    .map((p) => Math.hypot(p.x - origin.x, p.y - origin.y));
  const radius = 68 * 65 / Math.min(110, Math.max(...spans, 26));
  const ring = (theta: number) => projectStage({ ...actor, x: actor.x + Math.cos(theta) * radius,
    y: actor.y + Math.sin(theta) * radius }, "left");
  await drag(page, isMobile, ring(6 * Math.PI / 24), ring(14 * Math.PI / 24));
  await studioDrawer(page, "inspector");
  const rotation = await Promise.all(["rotation", "Tilt around X", "Turn around Y"].map((label) =>
    page.getByLabel(label, { exact: true }).inputValue()));
  expect(rotation.some((value) => Number(value) !== 0)).toBe(true);
});

test("Studio assigns idle, walk and jump clips without rules or code", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  await studio(page, isMobile);
  await studioProject(page);
  await page.getByRole("region", { name: "Project setup" }).locator('input[accept=".json"]').setInputFiles(fixture);
  await expect(page.getByLabel("Game name")).toHaveValue("Shadow Post");
  await studioProject(page, false);
  await studioDrawer(page, "tools");
  await page.getByRole("button", { name: /^Courier\b/ }).click();
  await studioDrawer(page, "inspector");
  await page.getByLabel("Idle clip").selectOption({ label: "Patrol" });
  await page.getByLabel("Walk clip").selectOption({ label: "Wave" });
  await page.getByLabel("Jump clip").selectOption({ label: "Wave" });
  await page.getByLabel("Enable Jump control").check();
  await expect(page.getByLabel("Jump height")).toHaveValue("68");
  await studioDrawer(page, "none");
  await page.getByRole("button", { name: "Start paused", exact: true }).click();
  await page.getByText("Replay and diagnostics", { exact: true }).click();
  await expect(page.getByText(/Courier.*Clip 1/)).toBeVisible();
  await page.getByRole("button", { name: "Right", exact: true }).click();
  await page.getByRole("button", { name: "Step tick", exact: true }).click();
  await expect(page.getByText(/Courier.*Clip 2/)).toBeVisible();
  await page.getByRole("button", { name: "Jump", exact: true }).click();
  await page.getByRole("button", { name: "Step tick", exact: true }).click();
  await expect(page.getByText(/Courier · 240,309,145.*Clip 2/)).toBeVisible();
});

test("Workshop exposes the configured Jump control on desktop and touch", async ({ page, isMobile }) => {
  const { document } = JSON.parse(await readFile(fixture, "utf8")) as { document: EngineProject };
  const scene = document.scenes[0]!;
  const courier = scene.objects.find(({ characterClip }) => characterClip !== undefined)!;
  courier.animations = { idle: 0, walk: 1, jump: 1 };
  courier.jumpHeight = 68;
  scene.rules = [...scene.rules, { ...newRule("jump_goal", "tick"), conditions: [
    { kind: "compare", left: property(courier.id, "y"), op: "lt", right: literal(courier.y) },
  ] }];
  const id = "b6e6db44-a9b2-4af7-821a-2333ec830008";
  await page.addInitScript(() => {
    localStorage.setItem("oddly_adult_confirmed", "true");
    localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 }));
  });
  await page.route(`**/v1/engine/games/${id}`, (route) => route.fulfill({ json: { id, revision: id, document } }));
  await page.goto("/games/workshop/" + id);
  await page.getByRole("button", { name: "Play solo", exact: true }).click();
  const jump = page.getByRole("button", { name: "Jump", exact: true });
  await expect(jump).toBeVisible();
  if (isMobile) await jump.tap();
  else await page.getByRole("img", { name: "Playable puzzle canvas" }).press("Space");
  await expect(page.getByText("Practice score 100/100")).toBeVisible();
});
