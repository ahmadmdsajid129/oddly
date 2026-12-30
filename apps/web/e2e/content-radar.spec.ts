import { test, expect } from "@playwright/test";

test("Content Radar shows only settled measurements and handles an empty cohort", async ({
  page,
  isMobile,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start the local admin production build");
  const root = new URL(process.env.STUDIO_TEST_URL!).origin;
  await page.route("**/v1/admin/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/v1/admin/content-engagement") return route.fulfill({ json: {} });
    return route.fulfill({
      json: {
        rows:
          url.searchParams.get("detail") === "yes"
            ? []
            : [
                {
                  day: "2026-12-20",
                  surface: "ghost",
                  content_key: "all",
                  mode: "all",
                  participants: 32,
                  exposed: 32,
                  started: 22,
                  completed: null,
                  shared: null,
                  replayed: null,
                  returned: null,
                  ratings: null,
                  mean_rating: null,
                  duration_band_p50: null,
                  accuracy_band_p50: null,
                  updated_at: "2026-12-21T01:45:00Z",
                },
              ],
        hasMore: false,
        latest: { day: "2026-12-20", finished_at: "2026-12-21T01:45:00Z" },
      },
    });
  });
  await page.goto(root + "/content-radar");
  await expect(page.getByRole("heading", { name: "Content Radar" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ghost Twin" })).toBeVisible();
  await expect(page.getByText("32 participants")).toBeVisible();
  await expect(
    page.getByText("Completed", { exact: true }).locator("..").getByText("—")
  ).toBeVisible();
  await page.getByRole("button", { name: "Show content revisions" }).click();
  await expect(
    page.getByRole("heading", { name: "Waiting for sufficient activity" })
  ).toBeVisible();
  if (isMobile) await page.setViewportSize({ width: 320, height: 850 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
