import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { authoredPaperEdition, projectSchema } from "@oddly/shared/engine";

test.use({ reducedMotion: "reduce" });

const runId = "4ef98adf-b458-48f2-9a08-51a6d116a904";
const roomId = "5a82c3ba-59d4-4861-a9a9-d5a2d1e34305";

test("a player finishes the ranked Perception edition on the game desk", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 730 });
  const round = (index: number) => ({
    id: runId,
    index,
    count: 5,
    complete: false,
    now: Date.now(),
    deadline: Date.now() + 60000,
    expires: Date.now() + 60000,
    question: {
      name: "Paper shape",
      prompt: `Match round ${index + 1}`,
      options: ["Paper star", "Paper moon"],
    },
  });
  await page.route("**/v1/paper**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/start")) return route.fulfill({ json: round(0) });
    if (path.endsWith(runId)) {
      const { index } = route.request().postDataJSON();
      return route.fulfill({
        json:
          index < 4
            ? round(index + 1)
            : {
                id: runId,
                count: 5,
                complete: true,
                score: 100,
                rank: { place: 1, settled: false },
              },
      });
    }
    return route.fulfill({ json: { today: "2026-12-29", rooms: [], history: [], editions: [] } });
  });
  await page.goto("/games/perception-daily");
  await expect(page.getByRole("heading", { name: "Twin Perception", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Play or resume ranked daily" }).click();
  for (let index = 1; index <= 5; index++) {
    await expect(page.getByRole("heading", { name: `Match round ${index}` })).toBeFocused();
    await page.getByRole("button", { name: "Paper star" }).click();
  }
  await expect(page.getByText("100% accuracy")).toBeVisible();
  await expect(page.getByText("Current private rank · #1")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    (await page.viewportSize())!.width
  );
});

test("Studio exports an edited five-scene competitive edition", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL || isMobile, "Requires local Mission Control");
  await page.goto(process.env.STUDIO_TEST_URL!);
  await page.getByRole("button", { name: "Mind Sprint edition", exact: true }).click();
  await page.getByRole("textbox", { name: "Scene instructions" }).fill("Pick the best paper pattern.");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export", exact: true }).click(),
  ]);
  const draft = JSON.parse(await readFile((await download.path())!, "utf8"));
  const document = projectSchema.parse(draft.document);
  expect(document.edition).toBe("sprint");
  const items = authoredPaperEdition(document);
  expect(items).toHaveLength(5);
  expect(items?.[0]?.prompt).toBe("Pick the best paper pattern.");
});

test("a friend can join a sealed Mind Sprint and see the consent controls", async ({ page }) => {
  let share = false;
  await page.route("**/v1/paper**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/join")) return route.fulfill({ json: { id: roomId } });
    if (!path.endsWith(roomId))
      return route.fulfill({ json: { today: "2026-12-29", rooms: [], history: [], editions: [] } });
    if (route.request().method() === "POST") share = route.request().postDataJSON().enabled;
    return route.fulfill({
      json: {
        id: roomId,
        kind: "sprint",
        mode: "async",
        host: false,
        joined: true,
        closed: false,
        mine: { id: runId, count: 5, complete: true },
        result: {
          mine: { score: 5, elapsed: 5200 },
          peer: { score: 4, elapsed: 4000 },
          winner: 0,
          sync: null,
        },
        share,
        shareReady: share,
        canConnect: true,
      },
    });
  });
  await page.goto("/games/mind-sprint#invite=" + "a".repeat(43));
  await page.getByRole("button", { name: "Accept challenge" }).click();
  await expect(page.getByRole("heading", { name: "You won!" })).toBeVisible();
  await expect(page.getByText("5/5 correct · 5.2 s")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download result card" })).toHaveCount(0);
  await page.getByRole("button", { name: "Allow anonymous result card" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download result card" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("OmeTwin-result.png");
  await expect(page.getByRole("button", { name: "Offer a Friend Orbit" })).toBeVisible();
});
