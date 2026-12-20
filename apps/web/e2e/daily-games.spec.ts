import { test, expect } from "@playwright/test";
import { perceptionBoard, replayGhost } from "@oddly/shared/daily-games";
test("Ghost Twin steers, submits a deterministic replay, and displays a verified record", async ({
  page,
  isMobile,
}) => {
  const seed = 10,
    day = 21000;
  let mine: unknown = null;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: "qa", displayName: "QA" } },
      });
    if (path === "/v1/games/ghost") {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON();
        if (body.action === "start")
          return route.fulfill({ json: { id: "attempt", seed, day, hard: false } });
        const score = replayGhost(seed, body.trace);
        expect(score).not.toBeNull();
        mine = { day, first_score: score, best_score: score, best_input: body.trace };
        return route.fulfill({ json: { score } });
      }
      return route.fulfill({
        json: {
          day,
          today: day,
          seed,
          hard: false,
          signed: true,
          mine,
          history: mine ? [mine] : [],
          streak: mine ? 1 : 0,
          sharing: null,
          partner: null,
          sync: null,
          rarity: null,
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/games/ghost-twin");
  await page.getByRole("button", { name: "Race today" }).click();
  const course = page.getByLabel("Ghost Twin course. Steer with left and right arrows.");
  await expect(course).toBeVisible();
  await course.click({ position: { x: 3, y: 100 } });
  await expect(page.getByText("Verified survival")).toBeVisible({ timeout: 35000 });
  await expect(page.getByText(/My best/)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
  expect(errors).toEqual([]);
});
test("Twin Perception plays all five tests and reveals private accuracy", async ({
  page,
  isMobile,
}) => {
  const seed = 42,
    day = 21000,
    board = perceptionBoard(seed, false);
  let mine: unknown = null;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: "qa", displayName: "QA" } },
      });
    if (path === "/v1/games/perception") {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON();
        if (body.action === "start")
          return route.fulfill({ json: { id: "attempt", seed, day, hard: false } });
        expect(body.answers).toHaveLength(5);
        mine = { day, first_score: 72, best_score: 72, best_input: body.answers };
        return route.fulfill({ json: { score: 72 } });
      }
      return route.fulfill({
        json: {
          day,
          today: day,
          seed,
          hard: false,
          signed: true,
          mine,
          history: mine ? [mine] : [],
          streak: mine ? 1 : 0,
          sharing: null,
          partner: null,
          sync: null,
          rarity: null,
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/games/twin-perception");
  await page.getByRole("button", { name: "Play today's five" }).click();
  await expect(page.getByRole("heading", { name: "Paper Balance" })).toBeVisible();
  await page.getByRole("button", { name: "Seal and continue" }).click();
  await expect(page.getByRole("heading", { name: "Missing Fold" })).toBeVisible();
  await page.getByRole("button", { name: "Seal and continue" }).click();
  await expect(page.getByRole("heading", { name: "Echo Steps" })).toBeVisible();
  for (const v of board.echo)
    await page.getByRole("button", { name: `Footprint ${v + 1}` }).click();
  await page.getByRole("button", { name: "Seal and continue" }).click();
  await expect(page.getByRole("heading", { name: "Thread Measure" })).toBeVisible();
  await page.getByRole("button", { name: "Seal and continue" }).click();
  await expect(page.getByRole("heading", { name: "Shadow Shift" })).toBeVisible();
  await page.getByRole("button", { name: "Seal my perception" }).click();
  await expect(page.locator("p").filter({ hasText: /^72%$/ })).toBeVisible();
  await expect(
    page.getByText("Accuracy describes this round. Timing is recorded separately.")
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
  expect(errors).toEqual([]);
});
