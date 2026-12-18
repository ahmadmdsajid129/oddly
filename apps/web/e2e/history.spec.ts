import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
test("archive distinguishes results, filters, pages, and recovers from failures", async ({
  page,
  isMobile,
}) => {
  const day = "2026-12-18";
  let failed = false;
  const base = {
    dropDate: day,
    completedAt: day + "T12:00:00Z",
    sharerScore: 4,
    sharerTier: "Rare",
    sharerPercentile: 90,
    twinCity: "Region IN",
    answersCount: 5,
    oddnessAvailable: true,
  };
  const entries = [
    {
      ...base,
      submissionId: "a",
      dropId: "a",
      laneSlug: "memes",
      matchStatus: "locked",
      similarity: 0.67,
      shareCardUrl: "/missing-card.png",
    },
    {
      ...base,
      submissionId: "b",
      dropId: "b",
      laneSlug: "everyday",
      matchStatus: "waiting",
      similarity: null,
      oddnessAvailable: false,
      shareCardUrl: null,
    },
  ];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/history/journal")
      return route.fulfill({
        json: {
          calendar: [],
          firstDay: null,
          milestones: [],
          scrapbook: [],
          flashbacks: [],
          today: day,
          signed: false,
        },
      });
    if (url.pathname === "/v1/history") {
      if (url.searchParams.get("lane") === "everyday" && failed)
        return route.fulfill({ status: 503, json: {} });
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const items = offset
        ? [{ ...entries[0], submissionId: "old", dropDate: "2026-12-10" }]
        : entries.filter(
            (e) => !url.searchParams.get("lane") || e.laneSlug === url.searchParams.get("lane")
          );
      return route.fulfill({
        json: {
          ok: true,
          items,
          total: url.searchParams.has("lane") ? items.length : 31,
          streak: { current: 3, longest: 7, total_played: 18, next_milestone: 7 },
        },
      });
    }
    if (url.pathname.includes("/discovery/drop/"))
      return route.fulfill({ json: { games: [], wrapped: [], stamps: [] } });
    return route.fulfill({ json: {} });
  });
  await page.route("**/missing-card.png", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/history");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByText("67%", { exact: true })).toBeVisible();
  await expect(page.getByText("Pairing pending")).toBeVisible();
  await expect(page.getByText("90% odd", { exact: false })).toHaveCount(1);
  for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  const audit = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    []
  );
  await page.screenshot({
    path: "test-results/history-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await page.getByRole("button", { name: "Open entry" }).first().click();
  await expect(page.getByText("5 answers submitted")).toBeVisible();
  await page.getByRole("button", { name: "Card", exact: true }).click();
  await expect(page.getByText(/This card is unavailable/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Older Drops" }).click();
  await expect(page.getByText("10 Dec 2026").first()).toBeVisible();
  await page.getByRole("button", { name: "Memes", exact: true }).click();
  await expect(page.getByText("Pairing pending")).toHaveCount(0);
  failed = true;
  await page.getByRole("button", { name: "Everyday", exact: true }).click();
  await expect(page.getByText(/Could not open the archive/)).toBeVisible({ timeout: 20000 });
  failed = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Pairing pending")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a new guest sees an honest empty journal and sign-in action", async ({ page }) => {
  await page.route("**/v1/**", (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).pathname === "/v1/history"
          ? {
              ok: true,
              items: [],
              total: 0,
              streak: { current: 0, longest: 0, total_played: 0, next_milestone: 7 },
            }
          : {},
    })
  );
  await page.goto("/history");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByRole("heading", { name: "Your journal is waiting" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in to sync" })).toBeVisible();
  await page.getByRole("button", { name: "Memes", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nothing in this lane yet" })).toBeVisible();
  await page.getByRole("button", { name: "Show all lanes" }).click();
  await expect(page.getByRole("heading", { name: "Your journal is waiting" })).toBeVisible();
});
