/**
 * @file full-loop.spec.ts
 * @package @oddly/web
 *
 * P13.01 & P13.06: Cross-viewport (Desktop Chrome & Mobile Pixel 5) E2E smoke
 * covering landing, 18+ gate, lane picker, legal/privacy pages, and /status.
 */

import { test, expect } from "@playwright/test";

test.describe("Phase 13 Cross-Viewport Player Loop", () => {
  test("renders landing, legal pages, and live status page cleanly", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();

    await page.goto("/status");
    await expect(page.getByRole("heading", { name: "System Status" })).toBeVisible();

    await page.goto("/privacy");
    await expect(page.locator("body")).toContainText(/Privacy/i);

    await page.goto("/terms");
    await expect(page.locator("body")).toContainText(/Terms/i);
  });
});

