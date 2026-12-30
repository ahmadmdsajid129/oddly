import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("rankings open from Games, apply opt-in and keep sparse boards private", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  let optedIn = false;
  await page.route("**/v1/game-rankings**", async (route) => {
    if (route.request().method() === "POST") {
      optedIn = route.request().postDataJSON().enabled;
      await route.fulfill({ json: { optedIn } });
      return;
    }
    const query = new URL(route.request().url()).searchParams;
    await route.fulfill({
      json: {
        enabled: true,
        optedIn,
        available: optedIn,
        population: optedIn ? 20 : null,
        own: optedIn ? { place: 1, points: 100, attempts: 1 } : null,
        entries: optedIn
          ? [
              {
                alias: query.get("game") === "duo" ? "Duo F847209E" : "Player A764209E",
                place: 1,
                points: 100,
                mine: true,
              },
            ]
          : [],
        stamps: [],
        from: "2026-12-28",
        until: "2026-12-30",
        season: { from: "2026-12-28", ends: "2027-01-25" },
      },
    });
  });
  await page.goto("/games");
  await page.getByRole("link", { name: "Rankings & seasons" }).click();
  await expect(
    page.getByText("The board opens when enough eligible scores have settled.")
  ).toBeVisible();
  await page.getByRole("button", { name: "Join rankings" }).click();
  await expect(page.getByText("Player A764209E · You")).toBeVisible();
  await page.getByLabel("Game", { exact: true }).selectOption("duo");
  await expect(page.getByText("Duo F847209E · You")).toBeVisible();
  await page.getByRole("button", { name: "Leave rankings" }).click();
  await expect(
    page.getByText("The board opens when enough eligible scores have settled.")
  ).toBeVisible();
  await expect(page.getByText("Duo F847209E · You")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
});
