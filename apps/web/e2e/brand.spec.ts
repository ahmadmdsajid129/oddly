import { test, expect } from "@playwright/test";

test("short monogram entrance plays once per session and shares the favicon artwork", async ({
  page,
  request,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/v1/**", (route) => route.fulfill({ status: 503, json: {} }));
  await page.addInitScript(() => {
    const record = () => {
      if (document.documentElement?.dataset.ometwinIntro === "play") {
        document.documentElement.dataset.testIntroObserved = "yes";
      }
    };
    new MutationObserver(record).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-ometwin-intro"],
    });
  });
  await page.goto("/", { waitUntil: "commit" });
  const launch = page.locator("[data-ometwin-launch]");
  await expect(launch).toBeVisible({ timeout: 5000 });
  await expect(launch).toHaveCSS("animation-duration", "1.7s");
  await expect(page.locator("html")).toHaveAttribute("data-test-intro-observed", "yes");
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("[data-ometwin-launch]")?.getAnimations()[0]?.currentTime ?? 0
      ) >= 950,
    undefined,
    { timeout: 1800 }
  );
  await page.screenshot({
    path: `test-results/ometwin-entrance-${isMobile ? "mobile" : "desktop"}.png`,
  });
  await expect(launch).toBeHidden({ timeout: 2500 });
  expect(await page.evaluate(() => sessionStorage.getItem("ometwin-intro-v2"))).toBe("1");
  await page.reload();
  await expect(launch).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute("data-test-intro-observed", "yes");

  const favicon = await request.get("/favicon.svg?v=2");
  expect(favicon.ok()).toBe(true);
  const svg = await favicon.text();
  const brand = page.locator("[data-brand-home]:visible svg[aria-label='OmeTwin']").first();
  await expect(brand).toBeVisible();
  const paths = await brand
    .locator("path[fill-rule='evenodd']")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("d")));
  expect(paths).toHaveLength(2);
  expect(paths.every((path) => path && svg.includes(path))).toBe(true);
  await expect(page.locator("link[rel='icon'][href='/favicon.svg?v=2']")).toHaveCount(1);
  const trail = await request.get("/api/share/twin-trail?alias=Twin&days=2&regions=1");
  expect(trail.ok()).toBe(true);
  expect(trail.headers()["content-type"]).toContain("image/png");
  expect((await trail.body()).subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));
  await page.setViewportSize({ width: isMobile ? 320 : 768, height: 850 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.goto("/about");
  await expect(launch).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute("data-test-intro-observed", "yes");
  expect(errors).toEqual([]);
});

test("skipping the opening persists and reduced motion bypasses it", async ({ page }) => {
  await page.route("**/v1/**", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/", { waitUntil: "commit" });
  const skip = page.getByRole("button", { name: "Skip OmeTwin introduction" });
  await expect(skip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(skip).toBeHidden();
  await page.reload();
  await expect(skip).toBeHidden();
  await page.evaluate(() => sessionStorage.removeItem("ometwin-intro-v2"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(skip).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem("ometwin-intro-v2"))).toBeNull();
});
