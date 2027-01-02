import { expect, test } from "@playwright/test";
import { studioDrawer, studioPanel, studioProject } from "./studio-workspace";
import {
  validateProject,
  delayedMirror,
  splitControl,
  liveFrame,
  type EngineInput,
  replayProject,
  type EngineProject,
  type EngineProof,
} from "@oddly/shared/engine";

test("author a delayed-mirror game using visual rules, record a proof and publish", async ({
  page,
  isMobile,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  test.setTimeout(120000);
  let head: any = null,
    document: EngineProject | null = null,
    proofs: EngineProof[] = [];
  const id = "qa-engine-project",
    today = "2026-12-22",
    root = process.env.STUDIO_TEST_URL!;
  await page.route("**/v1/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname,
      method = route.request().method();
    if (path === "/v1/admin/studio/engine/validate") {
      const b = route.request().postDataJSON();
      return route.fulfill({ json: validateProject(b.document, b.proofs) });
    }
    if (path === "/v1/admin/studio/engine" && method === "GET")
      return route.fulfill({
        json: { today, projects: head ? [{ id, name: document!.name, action: head.action }] : [] },
      });
    if (path === "/v1/admin/studio/engine" && method === "POST") {
      const b = route.request().postDataJSON();
      document = b.document;
      proofs = b.proofs;
      head = { id: "draft-rev", action: "draft", document, proofs };
      return route.fulfill({ json: { id, head: head.id } });
    }
    if (path === `/v1/admin/studio/engine/${id}` && method === "GET")
      return route.fulfill({
        json: {
          id,
          head,
          history: [],
          publications:
            head?.action === "publish" ? [{ day: today, revision_id: head.id, active: true }] : [],
          today,
        },
      });
    if (path === `/v1/admin/studio/engine/${id}` && method === "POST") {
      const b = route.request().postDataJSON();
      const result = validateProject(document!, proofs);
      expect(result.errors).toEqual([]);
      head = { ...head, id: b.action + "-rev", action: b.action };
      return route.fulfill({ json: { id, head: head.id } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(root + "/studio/engine");
  await expect(page.getByRole("heading", { name: "Game engine", exact: true })).toBeVisible();
  await studioProject(page);
  if (isMobile) {
    await page.getByRole("button", { name: "Delayed mirror", exact: true }).click();
    await page.getByLabel("Game name", { exact: true }).fill("Mobile mirror workshop");
    await studioProject(page, false);
    await page.getByRole("button", { name: "Toggle mobile preview", exact: true }).click();
  } else {
    await page.getByLabel("Game name", { exact: true }).fill("Mirror built by hand");
    await studioProject(page, false);
    for (const [name, shape, x] of [
      ["Sun", "ellipse", 200],
      ["Moon", "ellipse", 600],
      ["Sun target", "rectangle", 300],
      ["Moon target", "rectangle", 500],
      ["Barrier", "rectangle", 400],
    ] as const) {
      await page.getByRole("button", { name: `+ ${shape}`, exact: true }).click();
      await page.getByLabel("Object name", { exact: true }).fill(name);
      await page.getByLabel("x", { exact: true }).fill(String(x));
    }
    await studioPanel(page, "Logic");
    const add = () => page.getByRole("button", { name: "+ Add rule", exact: true }).click();
    await add();
    await page.getByLabel("Event", { exact: true }).selectOption("right");
    await page.getByLabel("Action", { exact: true }).selectOption("set");
    await page.getByLabel("Write to", { exact: true }).selectOption({ label: "Sun · x" });
    await page.getByLabel("Formula", { exact: true }).selectOption("add");
    await page.getByLabel("Value A", { exact: true }).selectOption({ label: "Sun · x" });
    await page.getByLabel("Value B value", { exact: true }).fill("100");
    await add();
    await page.getByLabel("Event", { exact: true }).selectOption("right");
    await page.getByLabel("Delay ticks (50ms each)").fill("4");
    await page.getByLabel("Action", { exact: true }).selectOption("set");
    await page.getByLabel("Write to", { exact: true }).selectOption({ label: "Moon · x" });
    await page.getByLabel("Formula", { exact: true }).selectOption("reflect");
    await page.getByLabel("Value A", { exact: true }).selectOption({ label: "Sun · x" });
    await page.getByLabel("Value B value", { exact: true }).fill("800");
    await add();
    await page.getByLabel("Event", { exact: true }).selectOption("tick");
    await page.getByRole("button", { name: "+ Condition", exact: true }).click();
    await page.getByLabel("Condition", { exact: true }).selectOption("overlap");
    await page.getByLabel("Object A", { exact: true }).selectOption({ label: "Sun" });
    await page.getByLabel("Object B", { exact: true }).selectOption({ label: "Barrier" });
    await page.getByLabel("Result", { exact: true }).selectOption("loss");
    await add();
    await page.getByLabel("Event", { exact: true }).selectOption("tick");
    for (const [i, a, b] of [
      [0, "Sun", "Sun target"],
      [1, "Moon", "Moon target"],
    ] as const) {
      await page.getByRole("button", { name: "+ Condition", exact: true }).click();
      await page.getByLabel("Condition", { exact: true }).nth(i).selectOption("overlap");
      await page.getByLabel("Object A", { exact: true }).nth(i).selectOption({ label: a });
      await page.getByLabel("Object B", { exact: true }).nth(i).selectOption({ label: b });
    }
  }
  await page.getByRole("button", { name: "Start paused", exact: true }).click();
  await page.getByRole("button", { name: "Right", exact: true }).click();
  for (let i = 0; i < 5; i++)
    await page.getByRole("button", { name: "Step tick", exact: true }).click();
  await expect(page.getByText(/Win · Score/)).toBeVisible();
  await page.getByRole("button", { name: "Record winning proof", exact: true }).click();
  await expect(page.getByText("Winning proofs 1/1")).toBeVisible();
  await page.getByRole("button", { name: "Validate on server", exact: true }).click();
  await expect(page.getByText(/Server validated 1 winning replay/)).toBeVisible();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("draft saved.", { exact: false })).toBeVisible();
  await studioPanel(page, "Versions");
  await page.getByRole("button", { name: "Approve draft", exact: true }).click();
  await expect(page.getByText("approve saved.")).toBeVisible();
  await page.getByRole("button", { name: "Publish edition", exact: true }).click();
  await expect(page.getByText(`Published for ${today}.`)).toBeVisible();
  expect(head.action).toBe("publish");
  if (isMobile) await page.setViewportSize({ width: 320, height: 850 });
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= innerWidth)
  ).toBe(true);
});

test("ranked edition verifies the official replay and displays a tied place", async ({
  page,
  isMobile,
}) => {
  const document = { ...delayedMirror(), ranked: true },
    id = "qa-mirror",
    attempt = "qa-attempt";
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: "player-engine", displayName: "Engine QA" } },
      });
    if (path === `/v1/engine/games/${id}`)
      return route.fulfill({ json: { id, revision: "published", document } });
    const response = {
      id: attempt,
      project: id,
      revision: "published",
      document,
      role: 0,
      day: "2026-12-22",
      deadlineAt: new Date(Date.now() + 60000).toISOString(),
      result: null,
      shared: null,
    };
    if (path.endsWith("/start")) return route.fulfill({ json: response });
    if (path.endsWith("/rank"))
      return route.fulfill({ json: { place: 1, finishers: 2, settled: false } });
    if (path.endsWith("/finish")) {
      const input = route.request().postDataJSON(),
        r = replayProject(document, { role: 0, ...input });
      expect(r.valid).toBe(true);
      return route.fulfill({ json: { ...response, result: r.frame!.result } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`/games/workshop/${id}`);
  await page.locator("[data-ometwin-launch]").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await page.getByRole("button", { name: "Right", exact: true }).click();
  await expect(page.getByText("Verified score 95/100")).toBeVisible();
  await expect(page.getByText("Current rank #1 of 2 verified finishers")).toBeVisible();
  await expect(page.getByRole("button", { name: "Play again" })).toHaveCount(0);
  if (isMobile) await page.setViewportSize({ width: 320, height: 850 });
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= innerWidth)
  ).toBe(true);
});

test("author a live prototype with AI and advanced artwork controls", async ({
  page,
  isMobile,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  await page.route("**/v1/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/generation")) return route.fulfill({ json: { available: true } });
    if (path.endsWith("/generate"))
      return route.fulfill({ json: { document: splitControl(), source: "ai" } });
    if (path.endsWith("/validate")) {
      const b = route.request().postDataJSON();
      return route.fulfill({ json: validateProject(b.document, b.proofs) });
    }
    if (path.endsWith("/engine"))
      return route.fulfill({ json: { today: "2026-12-22", projects: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
  await studioProject(page);
  await page.getByLabel("Describe a game").fill("Build a live split control puzzle.");
  await page.getByRole("button", { name: "Generate AI draft" }).click();
  await expect(page.getByLabel("Game name")).toHaveValue("Meet in the middle");
  await studioProject(page, false);
  await studioDrawer(page, "tools");
  await page.getByRole("button", { name: "+ ellipse", exact: true }).click();
  await studioDrawer(page, "inspector");
  await page.getByText("Artwork & masks", { exact: true }).click();
  await page.getByRole("button", { name: "Flip X", exact: true }).click();
  await page.getByLabel("Clipping mask").selectOption("ellipse");
  await studioDrawer(page, "none");
  await page.getByRole("button", { name: "Start paused", exact: true }).click();
  await page.getByLabel("Playtest role").selectOption("0");
  await page.getByRole("button", { name: "Right", exact: true }).click();
  await page.getByRole("button", { name: "Step tick", exact: true }).click();
  await page.getByLabel("Playtest role").selectOption("1");
  await page.getByRole("button", { name: "Left", exact: true }).click();
  await page.getByRole("button", { name: "Step tick", exact: true }).click();
  await expect(page.getByText(/Win · Score 100/)).toBeVisible();
  await page.getByRole("button", { name: "Record winning proof" }).click();
  await page.getByRole("button", { name: "Validate on server" }).click();
  await expect(page.getByText(/Server validated 1 winning replay/)).toBeVisible();
  if (isMobile) await page.setViewportSize({ width: 320, height: 850 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("two player screens receive the same live result", async ({ page, context, isMobile }) => {
  const project = splitControl(),
    events: EngineInput[] = [],
    joined = new Set<number>(),
    second = await context.newPage();
  let tick = 0;
  const setup = async (target: typeof page, role: number) => {
    await target.route("**/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/v1/auth/session")
        return route.fulfill({
          json: {
            authenticated: true,
            account: { id: "live-player-" + role, displayName: "Live QA" },
          },
        });
      if (path === "/v1/orbits")
        return route.fulfill({
          json: { orbits: [{ orbit_id: "live-orbit", status: "active", lane_slug: "everyday" }] },
        });
      if (path === "/v1/engine/games/live-game")
        return route.fulfill({
          json: { id: "live-game", revision: "live-edition", document: project },
        });
      if (path.endsWith("/start")) {
        joined.add(role);
        return route.fulfill({
          json: {
            id: "attempt-" + role,
            project: "live-game",
            revision: "live-edition",
            document: project,
            role,
            day: "2026-12-22",
            deadlineAt: new Date(Date.now() + 60000).toISOString(),
            result: null,
            shared: null,
          },
        });
      }
      if (path.endsWith("/live")) {
        if (route.request().method() === "POST") {
          const body = route.request().postDataJSON();
          events.push({ ...body.event, tick: ++tick, actor: role });
        }
        return route.fulfill({
          json: {
            waiting: joined.size < 2,
            startsAt: joined.size === 2 ? new Date(Date.now() - 1000).toISOString() : null,
            frame: liveFrame(project, events, tick),
            role,
            accepted: true,
          },
        });
      }
      return route.fulfill({ json: {} });
    });
    await target.goto("/games/workshop/live-game");
    await target.locator("[data-ometwin-launch]").waitFor({ state: "hidden" });
    await target.getByRole("button", { name: "Twin 1 · everyday" }).click();
    await target.getByRole("button", { name: "Start game" }).click();
  };
  await setup(page, 0);
  await expect(page.getByText("Waiting for your Twin to join this game.")).toBeVisible();
  await setup(second, 1);
  await expect(page.getByText("Live together · Player 1")).toBeVisible();
  await page.getByRole("button", { name: "right", exact: true }).click();
  await second.getByRole("button", { name: "left", exact: true }).click();
  await expect(page.getByText("Verified shared score 100/100")).toBeVisible();
  await expect(second.getByText("Verified shared score 100/100")).toBeVisible();
  if (isMobile) await page.setViewportSize({ width: 320, height: 850 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await second.close();
});
