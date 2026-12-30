import { expect, test } from "@playwright/test";

test("Content Intelligence shows cold forecasts and records a reviewed policy change", async ({
  page,
  isMobile,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Requires Mission Control");
  if (isMobile) await page.setViewportSize({ width: 390, height: 800 });
  const origin = new URL(process.env.STUDIO_TEST_URL!).origin;
  let mode = "shadow",
    revision = 1;
  await page.route("**/v1/admin/content-engagement/intelligence", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body).toMatchObject({
        action: "policy",
        mode: "paused",
        revision,
        reason: "Pause for owner review",
      });
      mode = "paused";
      revision++;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json: {
        today: "2026-12-30",
        policy: { mode, revision },
        registry: [],
        slots: [],
        alerts: [],
        inventory: { approved: 500, draft: 0, reserve: 50, scheduled: 0, runway_days: null },
        candidateUsable: false,
      },
    });
  });
  await page.goto(origin + "/content-radar/intelligence");
  await expect(page.getByRole("heading", { name: "Content Intelligence" })).toBeVisible();
  await page.getByRole("button", { name: "What to build" }).click();
  await expect(
    page.getByText("More consented activity is needed before recommending new content.")
  ).toBeVisible();
  await page.getByRole("button", { name: "Publish queue" }).click();
  await expect(
    page.getByRole("option", { name: "Evaluated model with curated fallback" })
  ).toBeDisabled();
  await page.getByLabel("New policy").selectOption("paused");
  await expect(page.getByRole("button", { name: "Save policy" })).toBeDisabled();
  await page.getByLabel("Reason for change").fill("Pause for owner review");
  await page.getByRole("button", { name: "Save policy" }).click();
  await expect(page.getByText("Saved and added to the audit log.")).toBeVisible();
  await expect(page.getByText("Current mode · Paused.", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    (await page.viewportSize())!.width
  );
});
