import { expect, test, type Locator, type Page } from "@playwright/test";
import { studioAssets, studioDrawer, studioPanel, studioProject } from "./studio-workspace";
import { depthDelivery, inkDelivery, TICK_MS, validateProject, workshopCollection, WORKSHOP_LEVELS, type EngineProject, type EngineProof } from "@oddly/shared/engine";

const games = workshopCollection.slice(0, 3).map((g) => ({ id: g.id, document: g.create() }));
const catalogue = games.map(({ id, document }) => ({
  id, name: document.name, description: document.description, mode: document.mode,
  soloPractice: true, shareReplay: true, levels: WORKSHOP_LEVELS,
}));

async function drawRamp(page: Page, canvas: Locator, isMobile: boolean) {
  await canvas.scrollIntoViewIfNeeded();
  const bounds = (await canvas.boundingBox())!;
  const from = { x: bounds.x + bounds.width * 180 / 800, y: bounds.y + bounds.height * 205 / 500 };
  const to = { x: bounds.x + bounds.width * 620 / 800, y: bounds.y + bounds.height * 405 / 500 };
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [to] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  }
}

test("build a working ink ramp on desktop and mobile", async ({ page, isMobile }) => {
  const id = games[0]!.id;
  await page.addInitScript(() => {
    localStorage.setItem("oddly_adult_confirmed", "true");
    localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 }));
  });
  await page.route(`**/v1/engine/games/${id}`, (route) => route.fulfill({ json: { id, revision: id, document: inkDelivery() } }));
  await page.goto(`/games/workshop/${id}`);
  await page.getByRole("button", { name: "Play solo", exact: true }).click();
  await page.getByRole("button", { name: "Draw ramps", exact: true }).click();
  await drawRamp(page, page.getByRole("img", { name: "Playable puzzle canvas" }), isMobile);
  await expect(page.getByText("Practice score 100/100")).toBeVisible();
});

test("Studio can tune and playtest a player-drawn ramp", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) => route.fulfill({ json: { projects: [], today: "2027-01-01" } }));
  await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
  await studioProject(page);
  await page.getByRole("button", { name: "Ink delivery", exact: true }).click();
  await studioProject(page, false);
  await studioPanel(page, "Physics");
  await expect(page.getByLabel("Ink length")).toHaveValue("560");
  await page.getByLabel("Ink length").fill("610");
  await studioDrawer(page, "none");
  await page.getByRole("button", { name: "Playtest", exact: true }).click();
  await page.getByRole("button", { name: "Draw ramps", exact: true }).click();
  await drawRamp(page, page.getByRole("img", { name: "Game canvas", exact: true }), isMobile);
  await expect(page.getByText("Win · Score 100 · Stamp 1")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record winning proof" })).toBeEnabled();
  await studioProject(page);
  await page.getByRole("button", { name: "Moving ink starter", exact: true }).click();
  await page.getByText("Project settings", { exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Offer this board as a Workshop Race" })).toBeChecked();
  await studioProject(page, false);
  await studioPanel(page, "Physics");
  await expect(page.getByLabel("Ink physics")).toHaveValue("moving");
  await expect(page.getByLabel("Drawing area height")).toHaveValue("205");
  await expect(page.getByLabel("Ink drift")).toHaveValue("2");
});

test("author an isometric room and use depth controls to reach the goal", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  const id = games[0]!.id;
  if (isMobile) await page.setViewportSize({ width: 320, height: 820 });
  await page.addInitScript(() => localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 })));
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) => route.fulfill({ json: { projects: [], today: "2027-01-01" } }));
  await page.route(`**/v1/engine/games/${id}`, (route) => route.fulfill({ json: { id, revision: id, document: depthDelivery() } }));
  await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
  await studioProject(page);
  await page.getByRole("button", { name: "The third aisle", exact: true }).click();
  await studioProject(page, false);
  await studioPanel(page, "Physics");
  await expect(page.getByRole("button", { name: "Use 2D stage", exact: true })).toHaveAttribute("aria-pressed", "true");
  await studioPanel(page, "Object");
  await expect(page.getByLabel("Depth position (Z)")).toHaveValue("60");
  await page.goto(`/games/workshop/${id}`);
  await page.getByRole("button", { name: "Play solo", exact: true }).click();
  const forward = page.getByRole("button", { name: "Forward", exact: true });
  const right = page.getByRole("button", { name: "Right", exact: true });
  for (const button of [...Array<Locator>(3).fill(forward), ...Array<Locator>(7).fill(right)]) {
    await button.click();
    // Each action sets velocity for one physics tick.
    await page.waitForTimeout(TICK_MS + 15);
  }
  await expect(page.getByText("Practice score 100/100")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the three Workshop originals play five levels, with one featured on Today", async ({ page, isMobile }, info) => {
  test.setTimeout(110000);
  page.setDefaultTimeout(12000);
  if (isMobile) await page.setViewportSize({ width: 320, height: 820 });
  const orbit = "00000000-0000-4000-8000-000000000095";
  let signed = false;
  await page.addInitScript(() => {
    localStorage.setItem("oddly_adult_confirmed", "true");
    localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 }));
  });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({ json: signed ? { authenticated: true, account: { id: "workshop-test" } } : { authenticated: false } });
    if (path === "/v1/lanes") return route.fulfill({ json: { lanes: [{
      id: "everyday", slug: "everyday", name: "Everyday", name_key: "lane.everyday.name",
      description_key: "lane.everyday.description", accent_token: "violet", icon_key: "sparkles",
      status: "open", sort_order: 1, formats_allowed: ["pick1"], age_rating: "18+",
    }] } });
    if (path === "/v1/drop/today") return route.fulfill({ json: {
      id: "00000000-0000-4000-8000-000000000001", status: "live",
      closes_at: new Date(Date.now() + 3600000).toISOString(), questions: [],
    } });
    if (path === "/v1/history") return route.fulfill({ json: { ok: true, items: [], streak: { current: 0, longest: 0 } } });
    if (path === "/v1/engine/games") return route.fulfill({ json: { games: catalogue, featured: catalogue[0] } });
    if (path.startsWith("/v1/engine/games/")) {
      const game = games.find((item) => item.id === path.split("/").at(-1));
      return route.fulfill({ json: game ? { ...game, revision: game.id } : {} });
    }
    if (path === "/v1/orbits/" + orbit) return route.fulfill({ json: { ok: true, orbit: {
      id: orbit, status: "active", started_on: "2026-12-01", co_streak_current: 0,
      co_streak_best: 0, partner: { region: "IN", age_band: "25-34" },
      today_expressions: [], can_express_today: true,
    } } });
    if (path === `/v1/orbits/${orbit}/studio`) return route.fulfill({ json: {
      today: "2027-01-01", week: "2026-12-28", side: 0, current: [], pending: [], memories: [],
      total: 0, bestStreak: 0, started: "2026-12-01",
    } });
    if (path.includes("/discovery/")) return route.fulfill({ json: { games: [], wrapped: [], stamps: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Play featured game" })).toHaveAttribute("href", "/games/workshop/" + games[0]!.id);
  await page.goto("/games/workshop");
  await expect(page.getByText(`${WORKSHOP_LEVELS} levels`, { exact: true })).toHaveCount(games.length);
  for (const [i, game] of games.entries()) {
    await page.goto("/games/workshop/" + game.id);
    await page.getByRole("button", { name: "Play solo", exact: true }).click();
    const tap = (object: string) => page.getByRole("button", { name: "Tap " + object, exact: true }).click();
    const tapBoard = async (board: Locator, x: number, y: number) => {
      const bounds = (await board.boundingBox())!;
      const position = { x: bounds.width * x / 800, y: bounds.height * y / 500 };
      if (isMobile) await board.tap({ position });
      else await board.click({ position });
    };
    for (let level = 1; level <= WORKSHOP_LEVELS; level++) {
      await expect(page.getByText(new RegExp(`^Level ${level} ·`))).toBeVisible();
      if (i === 0) {
        if (level === 1) {
          const market = page.getByRole("img", { name: "Closing time illustrated room" });
          await expect(market).toBeVisible();
          if (process.env.WORKSHOP_PREVIEW) await market.screenshot({ path: info.outputPath("one-trip-market.png") });
          await tapBoard(market, 212, 190);
        }
        if (level === 2) {
          await tap("Pear");
          await expect(page.getByText("The tin belongs on the bottom. Pack it first.")).toBeVisible();
        }
        const groceries = level === 1 ? ["Tin", "Plant"] : level === 2 ? ["Tin", "Pear", "Plant"] : ["Pear", "Tin", "Plant"];
        for (const object of [...groceries, "Carry"]) await tap(object);
        if (level === 3) await tap("Shut window");
        await tap("Brace!");
        if (level === 4) {
          await expect(page.getByText("The elevator dropped! Switch grip.", { exact: true })).toBeVisible();
          await tap("Switch grip");
        }
        if (level === 5) await expect(page.getByText("The handle rattles. The bag is still upright.", { exact: true })).toBeVisible();
        if (level === 5) {
          await expect(page.getByText("The bag really tilted. Brace now!", { exact: true })).toBeVisible();
          await tap("Brace!");
        }
      } else if (i === 1) {
        if (level === 1) {
          const gallery = page.getByRole("img", { name: "The cup that heckles illustrated room" });
          await expect(gallery).toBeVisible();
          await expect(page.getByRole("button", { name: "Tap Laugh trap", exact: true })).toHaveCount(0);
          await tap("Offer a note");
          await expect(page.getByText("No reaction yet. Try the other experiment.")).toBeVisible();
        }
        if (level === 3) {
          await tap("Weigh it");
          await expect(page.getByText("Nothing on the scale yet. Try sighing first.")).toBeVisible();
          await tap("Sigh");
        }
        if (level === 1) await tapBoard(page.getByRole("img", { name: "The cup that heckles illustrated room" }), 224, 262);
        else await tap(["Ring bell", "Offer a letter", "Weigh it", "Stomp twice", "Make a guess"][level - 1]!);
        if (level === 1) {
          if (process.env.WORKSHOP_PREVIEW) await page.getByRole("img", { name: "The cup that heckles illustrated room" }).screenshot({ path: info.outputPath("museum-gallery.png") });
          await tap("Plant pot");
          await tap("Exhibit");
          await expect(page.getByText("It spat that label back. Check what the experiment showed.")).toBeVisible();
        }
        await tap(["Laugh trap", "Mailbox", "Sigh collector", "Footstep counter", "Expectation mirror"][level - 1]!);
        await tap("Exhibit");
        if (level >= 4) {
          await tap(level === 4 ? "Echo cage" : "Portrait of a guess");
          await tap("Exhibit");
        }
        await tap(level === WORKSHOP_LEVELS ? "Close the museum" : "Next exhibit");
      } else {
        if (level === 1) {
          await expect(page.getByRole("img", { name: "The sleepy hall illustrated room" })).toBeVisible();
          if (process.env.HOUSE_PREVIEW) await page.getByRole("img", { name: "The sleepy hall illustrated room" }).screenshot({ path: info.outputPath("sleepy-hall.png") });
          await tap("Bell");
          await expect(page.getByText("The eye opened! Try the other prop.")).toBeVisible();
          await page.getByRole("button", { name: "Restart checkpoint" }).click();
          await expect(page.getByText("Checkpoint retry 1")).toBeVisible();
        }
        await tap(["Rug", "Kettle", isMobile ? "Chimes" : "Kettle", "Rain stick", "Clock"][level - 1]!);
        if (level === 4) await expect(page.getByText("It's a fake signal. The latch is still closed.", { exact: true })).toBeVisible();
        if (level === 5) await tap("Curtain");
        await expect(page.getByText("Quiet now. Tap the door.", { exact: true })).toBeVisible();
        await tap(isMobile && level === 2 ? "Pantry hatch" : "Door");
        await expect(page.getByText(level === 2 && isMobile ? "Sneaking through the pantry hatch…" : "Shhh… you're crossing the room.")).toBeVisible();
        if (level >= 4) {
          await expect(page.getByText("The eye is scanning. Tap Hide!")).toBeVisible();
          await tap("Hide");
        }
      }
    }
    await expect(page.getByText("Practice score 100/100")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  signed = true;
  await page.evaluate(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  await page.goto("/orbit/" + orbit);
  await page.getByRole("button", { name: "Play together" }).click();
  const challenges = page.getByRole("region", { name: "Workshop challenges" });
  for (const game of games)
    await expect(challenges.getByRole("link", { name: game.document.name })).toHaveAttribute(
      "href", `/games/workshop/${game.id}?orbit=${orbit}`,
    );
});

test("Studio opens editable original projects and validates the spring and level controls", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  test.setTimeout(100000);
  page.setDefaultTimeout(12000);
  if (isMobile) await page.setViewportSize({ width: 320, height: 820 });
  const root = "/v1/admin/studio/engine";
  const saved = new Map<string, { id: string; document: EngineProject; proofs: EngineProof[]; action: string }>();
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const post = route.request().method() === "POST";
    if (path.endsWith("/validate")) {
      const { document, proofs } = route.request().postDataJSON();
      return route.fulfill({ json: validateProject(document, proofs) });
    }
    if (path === root && post) {
      const { document, proofs } = route.request().postDataJSON();
      const id = "original-" + saved.size;
      saved.set(id, { id: "draft-" + id, document, proofs, action: "draft" });
      return route.fulfill({ json: { id } });
    }
    const id = path.slice(root.length + 1);
    const head = saved.get(id);
    if (head) {
      if (post) {
        const { action } = route.request().postDataJSON();
        expect(validateProject(head.document, head.proofs).errors).toEqual([]);
        head.action = action;
        head.id = action + "-" + id;
      }
      return route.fulfill({ json: { id, head, history: [], publications: [], today: "2027-01-01" } });
    }
    return route.fulfill({ json: { projects: [], today: "2027-01-01" } });
  });
  await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
  for (const game of games) {
    await studioProject(page);
    await page.getByRole("button", { name: game.document.name, exact: true }).click();
    await expect(page.getByLabel("Game name")).toHaveValue(game.document.name);
    await studioProject(page, false);
    await studioAssets(page);
    await expect(page.getByLabel("Level number (0 for unnumbered)")).toHaveValue("1");
    await studioDrawer(page, "none");
    await page.getByRole("button", { name: "Validate on server" }).click();
    await expect(page.getByText("Server validated 2 winning replay(s).")).toBeVisible();
    if (game === games[0]) {
      await studioPanel(page, "Physics");
      await expect(page.getByLabel("Spring length")).toHaveValue("86");
    }
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("draft saved.", { exact: true })).toBeVisible();
    await studioPanel(page, "Versions");
    await page.getByRole("button", { name: "Approve draft" }).click();
    await page.getByRole("button", { name: "Publish edition" }).click();
    await expect(page.getByText(/Published for 2027-01-01/)).toBeVisible();
  }
  await page.locator('summary[aria-label="Review"]').click();
  await page.getByRole("button", { name: "Check seed variations" }).click();
  await expect(page.getByText("Recorded route passed all 8 seeds.")).toBeVisible();
  await studioPanel(page, "Course");
  await expect(page.getByRole("checkbox", { name: "Save checkpoint on entry" })).toBeChecked();
  await page.getByLabel("Published and playtest difficulty").selectOption("sharp");
  await expect(page.getByLabel("Rule delay (%)")).toHaveValue("75");
  await page.getByLabel("Mechanic name").fill("Open a safe route");
  await page.getByRole("checkbox", { name: "walk", exact: true }).check();
  await page.getByRole("button", { name: "Save selected rules as mechanic" }).click();
  await expect(page.getByLabel("Bind ghost")).toHaveValue("ghost");
  await page.getByRole("button", { name: "Insert mechanic into scene" }).click();
  await page.getByText("Transfer between projects", { exact: true }).click();
  await page.getByRole("button", { name: "Show export data" }).click();
  await expect(page.getByLabel("Mechanic data")).toHaveValue(/Open a safe route/);
  await page.getByRole("button", { name: "Import mechanic" }).click();
  await expect(page.getByText("Mechanic imported. Bind its objects before inserting it.")).toBeVisible();
  await page.getByLabel("Branch trigger object").selectOption("sound0");
  await page.getByLabel("Branch destination").selectOption("level3");
  await page.getByRole("button", { name: "Add tap branch" }).click();
  await expect(page.getByText("tap Bell → The echo landing")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
