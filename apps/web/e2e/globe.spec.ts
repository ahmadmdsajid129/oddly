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
        : path.endsWith("/answer-map")
          ? {
              ok: true,
              prompt: "Choose one",
              regions: [{ region: "South Asia", top_label: "Rain", top_pct: 75, count: 20 }],
            }
          : path.endsWith("/lanes")
            ? { ok: true, lanes: [{ slug: "memes", status: "open" }] }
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
    const canvas = map.locator("canvas").first();
    await expect
      .poll(async () => {
        const b = await canvas.boundingBox(),
          z = await zoom.boundingBox();
        return !!b && !!z && b.y + b.height <= z.y && b.height > 140 && b.width > 250;
      })
      .toBe(true);
  }
  await zoom.click();
  await page.getByRole("button", { name: "Reset view" }).click();
  await page.getByRole("button", { name: "Pause rotation" }).click();
  await expect(page.getByRole("button", { name: "Resume rotation" })).toBeVisible();
  await page.getByRole("button", { name: "Stars" }).click();
  await expect(page.getByRole("button", { name: "Earth" })).toBeVisible();
  await page.getByRole("button", { name: "Answer Map" }).click();
  await expect(page.getByText(/Rain.*75/)).toBeInViewport();
  expect(errors).toEqual([]);
});

test("Studio preview stays outside the player shell", async ({ page }) => {
  const game = { kind: 0, title: "Fold test", level: 1, art: 0, seed: 23, goal: 25, hint: "" };
  await page.goto("/playground-preview#" + encodeURIComponent(JSON.stringify(game)));
  await expect(page.getByRole("heading", { name: "Fold test" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});
