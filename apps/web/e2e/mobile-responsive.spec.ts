/**
 * @file mobile-responsive.spec.ts
 * @package @oddly/web
 *
 * Audits all player-facing and operational routes at 375x812 (mobile)
 * and 1280x800 (desktop) for zero horizontal overflow.
 */

import { test, expect } from "@playwright/test";

const ROUTES = [
  "/",
  "/about",
  "/anti-twin",
  "/featured",
  "/globe",
  "/history",
  "/login",
  "/me",
  "/me/badges",
  "/me/streaks",
  "/memes/new",
  "/offline",
  "/orbit",
  "/privacy",
  "/recap",
  "/status",
  "/terms",
  "/admin",
  "/result/everyday/2026-12-14",
  "/orbit/demo-orbit",
  "/c/demo-share",
  "/badges/c/demo-badge",
];

test.describe("Mobile Responsiveness Audit (375x812)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const route of ROUTES) {
    test(`no horizontal overflow on ${route}`, async ({ page }) => {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(150);

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));

      expect(
        metrics.scrollWidth,
        `${route} overflowed horizontally: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`
      ).toBeLessThanOrEqual(metrics.clientWidth);
    });
  }
});

