import { test, expect } from "@playwright/test";
test("fits the globe and controls above navigation and exposes regional results", async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  test.setTimeout(95000);
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json =
      path === "/v1/globe"
        ? {
            ok: true,
            mode: "replay",
            status_text: "Yesterday",
            live_count: 0,
            arcs: [],
            user_orbits: [],
            twins_formed_count: 100,
            twins_formed_window: "yesterday",
          }
        : path.endsWith("/atlas")
          ? {
              today: "2026-12-18",
              date: "2026-12-18",
              signed: true,
              home: [22, 78],
              trail: [
                { date: "2026-12-12", code: "DE", coords: [51, 10] },
                { date: "2026-12-13", code: "JP", coords: [36, 139] },
              ],
              questions: Array.from({ length: 5 }, (_, i) => ({
                position: i + 1,
                prompt: "Choose " + (i + 1),
                mine: 1,
                labels: ["Sun", "Rain"],
                regions: [
                  { code: "IN", coords: [22, 78], agreement: 75, winners: [1], shares: [25, 75] },
                  { code: "DE", coords: [51, 10], agreement: 30, winners: [0], shares: [70, 30] },
                ],
              })),
            }
          : path.endsWith("/lanes")
            ? {
                ok: true,
                lanes: [
                  { slug: "everyday", status: "open" },
                  { slug: "memes", status: "open" },
                  { slug: "parked", status: "planned" },
                ],
              }
            : null;
    return route.fulfill({ status: json ? 200 : 503, json: json ?? {} });
  });
  await page.goto("/globe");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  const map = page.getByRole("region", { name: /Interactive 3D/ });
  await expect(map).toBeVisible({ timeout: 18000 });
  const zoom = page.getByRole("button", { name: "Zoom in" });
  await expect(zoom).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("live-stats-badge")).not.toContainText("200");
  await expect(page.getByRole("button", { name: /tour/i })).toHaveCount(0);
  for (const [width, height] of (isMobile
    ? [
        [320, 568],
        [390, 844],
        [430, 932],
      ]
    : [
        [768, 1024],
        [1366, 650],
        [1908, 870],
      ]) as [number, number][]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await expect
      .poll(async () => {
        const b = await zoom.boundingBox();
        return b ? b.y + b.height : Infinity;
      })
      .toBeLessThanOrEqual(height - (isMobile ? 80 : 0));
    const controls = page.getByRole("group", { name: "Globe controls" }).getByRole("button");
    await expect(controls).toHaveCount(5);
    expect(
      await controls.evaluateAll((nodes) =>
        nodes.every((el, i) => {
          const box = el.getBoundingClientRect();
          return (
            box.width >= 44 &&
            box.height >= 44 &&
            box.right <= innerWidth &&
            box.left >= 0 &&
            (!i || box.left >= nodes[i - 1]!.getBoundingClientRect().right) &&
            el.scrollWidth <= el.clientWidth &&
            !!el.querySelector("svg")
          );
        })
      )
    ).toBe(true);
    const tools = page.getByRole("group", { name: "Explore the globe" }).getByRole("button");
    await expect(tools).toHaveCount(5);
    expect(
      await tools.evaluateAll((nodes) =>
        nodes.every((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width >= 44 &&
            r.height >= 44 &&
            el.scrollWidth <= el.clientWidth &&
            !!el.querySelector("svg")
          );
        })
      )
    ).toBe(true);
    const lane = page.getByRole("button", { name: /^Globe lane:/ });
    expect(
      await lane.getByText("Everyday").evaluate((el) => el.scrollWidth <= el.clientWidth)
    ).toBe(true);
    await lane.click();
    const lanes = page.getByRole("dialog", { name: "Pick a lane" });
    await expect(lanes.getByRole("button", { name: "Everyday" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(lanes.getByText("Parked")).toHaveCount(0);
    expect(
      await lanes.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= innerHeight
      )
    ).toBe(true);
    await lanes.getByRole("button", { name: "Close lane picker" }).click();
    const canvas = map.locator("canvas").first();
    await expect
      .poll(async () => {
        const b = await canvas.boundingBox(),
          z = await zoom.boundingBox();
        return !!b && !!z && b.y + b.height <= z.y && b.height > 140 && b.width > 250;
      })
      .toBe(true);
  }
  await page.getByRole("button", { name: "Globe lane: Everyday" }).click();
  const switched = page.waitForRequest(/globe\/atlas\?lane=memes/);
  await page
    .getByRole("dialog", { name: "Pick a lane" })
    .getByRole("button", { name: "Memes" })
    .click();
  await switched;
  await expect(page.getByRole("button", { name: "Globe lane: Memes" })).toBeVisible();
  await zoom.click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Reset view" }).click();
  await page.getByRole("button", { name: "Pause rotation" }).click();
  await expect(page.getByRole("button", { name: "Resume rotation" })).toBeVisible();
  await page.getByRole("button", { name: "Resume rotation" }).click();
  await page.getByRole("button", { name: "Stars" }).click();
  await expect(page.getByRole("button", { name: "Earth" })).toBeVisible();
  await page.getByRole("button", { name: "Earth" }).click();
  await page.getByRole("button", { name: "Answer Map" }).click();
  const press = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 7000 });
  await expect(page.getByText(/Rain.*75/)).toBeVisible();
  await press("Q5");
  await expect(page.getByText("Choose 5")).toBeVisible();
  await press("Predict");
  await press("Rain");
  await expect(page.getByText(/You called it/)).toBeVisible();
  await press("Explore");
  await expect(page.getByText(/Closest.*75%/)).toBeVisible();
  const picker = page.getByRole("button", { name: /^Country or region:/ });
  await picker.click();
  const sheet = page.getByRole("dialog", { name: "Where to?" });
  const search = sheet.getByRole("searchbox");
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await expect
    .poll(() =>
      sheet.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= innerHeight
      )
    )
    .toBe(true);
  await search.fill("zzzz");
  await expect(sheet.getByText(/No matches/)).toBeVisible();
  await search.fill("Germany");
  await sheet.getByRole("button", { name: /Germany/ }).click();
  await expect(picker).toContainText("Germany");
  await picker.click();
  await search.fill("IN");
  await search.press("ArrowDown");
  await expect(sheet.getByRole("button", { name: /India/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  if (isMobile) await page.setViewportSize({ width: 430, height: 932 });
  await expect(picker).toContainText("Germany");
  await expect(page.getByText(/30% average/)).toBeVisible();
  await press("Passport");
  await press("Play trail");
  await expect(page.getByText(/2026-12-13/)).toBeVisible({ timeout: 7000 });
  await press("Hunt");
  await press("Point me there");
  await expect(page.getByRole("button", { name: "Resume rotation" })).toBeVisible();
  await press("Find the lost ticket");
  await expect(page.getByText(/Remember the four/)).toBeVisible();
  await expect(page.getByText(/k\s*[>\u2265]|20\+ players|at least 20/)).toHaveCount(0);
  await expect
    .poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  const marks = await page.locator("aside p.tracking-widest").innerText();
  await press("Hide and play");
  for (const mark of marks.trim().split(/\s+/)) await press(mark);
  await expect(page.getByText(/Ticket recovered/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Studio preview stays outside the player shell", async ({ page }) => {
  const game = { kind: 0, title: "Fold test", level: 1, art: 0, seed: 23, goal: 25, hint: "" };
  await page.goto("/playground-preview#" + encodeURIComponent(JSON.stringify(game)));
  await expect(page.getByRole("heading", { name: "Fold test" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});

test("only announces a new live route after a change", async ({ page }) => {
  let count = 25;
  await page.clock.install();
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path !== "/v1/globe") return route.fulfill({ status: 503, json: {} });
    return route.fulfill({
      json: {
        ok: true,
        mode: "live",
        status_text: "Live matches",
        live_count: 500,
        arcs: [
          {
            id: "in-de",
            from_region: "IN",
            to_region: "DE",
            from_coords: [22, 78],
            to_coords: [51, 10],
            count,
          },
        ],
        user_orbits: [],
        twins_formed_count: count,
        twins_formed_window: "today",
      },
    });
  });
  await page.goto("/globe");
  await expect(page.getByRole("button", { name: "Tour", exact: true })).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByText(/New activity/)).toHaveCount(0);
  count++;
  await page.clock.fastForward(60000);
  await expect(page.getByText(/New activity.*India to Germany/)).toBeVisible();
});
