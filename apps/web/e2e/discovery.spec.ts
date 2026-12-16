import { test, expect } from "@playwright/test";

test("opens post-match activities and persists a sealed pick", async ({ page }) => {
  let choice: number | undefined;
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/history")
      return route.fulfill({
        json: {
          ok: true,
          items: [
            {
              dropId: "ef92b459-7357-4a42-881c-25f8d17cb93c",
              dropDate: "2026-12-12",
              sharerTier: "Common",
              sharerPercentile: 45,
            },
          ],
        },
      });
    if (url.pathname.startsWith("/v1/discovery/drop/")) {
      if (route.request().method() === "POST") choice = route.request().postDataJSON().choice;
      return route.fulfill({
        json: {
          games: [
            {
              kind: "sixth",
              title: "The sixth question",
              prompt: "Pick a place",
              options: ["Library", "Park"],
              choice,
              result: choice === undefined ? undefined : "Sealed until both picks are in.",
            },
            {
              kind: "mystery",
              title: "Daily mystery",
              prompt: "Which was closest?",
              options: ["Question 1", "Question 2"],
            },
          ],
          wrapped: [{ days: 7, questions: 5, pairs: 1, perfect: 0 }],
          stamps: ["First pair"],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/recap", { waitUntil: "domcontentloaded" });
  const board = page.getByRole("region", { name: "After the Drop" });
  await expect(board).toBeVisible({ timeout: 30000 });
  await board.getByRole("button", { name: "Park" }).click();
  await expect(board.getByText(/Sealed until/)).toBeVisible();
  await board.getByText("Next activity").click();
  await expect(board.getByText("Which was closest?")).toBeVisible();
  await board.getByText(/passport/).click();
  await expect(board.getByText("First pair")).toBeVisible();
  expect(await board.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.reload();
  await expect(board.getByText("You chose Park")).toBeVisible();
});
