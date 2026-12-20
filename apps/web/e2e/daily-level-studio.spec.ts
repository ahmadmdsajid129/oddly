import { test, expect } from "@playwright/test";
import {
  defaultLevel,
  validateDailyLevel,
  type DailyLevel,
  type GhostLevel,
  type PerceptionLevel,
} from "@oddly/shared/daily-games";
import { ticketDay } from "@oddly/shared/tickets";
test("Studio authors, validates, and publishes both games with visual controls", async ({
  page,
  baseURL,
  isMobile,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Studio and player builds");
  test.setTimeout(90000);
  const today = ticketDay(Date.now()),
    day = today + 1;
  type Revision = {
    id: string;
    level: DailyLevel;
    action: string;
    actor: string;
    created_at: string;
  };
  const history: Record<string, Revision[]> = { ghost: [], perception: [] };
  const previews: DailyLevel[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url().split("#")[0]}: ${e.message}`));
  const ghost: GhostLevel = {
    ...(defaultLevel("ghost", 12) as GhostLevel),
    gates: [
      { tick: 90, centre: 350, half: 120, duration: 10, drift: 0 },
      { tick: 450, centre: 650, half: 120, duration: 10, drift: 0 },
    ],
  };
  const perception = defaultLevel("perception", 23) as PerceptionLevel;
  await page.route("**/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/v1/admin/studio/daily") return route.fulfill({ json: {} });
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON(),
        level = body.level as DailyLevel;
      const errors = validateDailyLevel(level);
      if (body.action !== "validate")
        history[level.game]!.unshift({
          id: String(history[level.game]!.length + 1),
          level,
          action: body.action,
          actor: "QA",
          created_at: new Date().toISOString(),
        });
      return route.fulfill({
        json: { errors, checks: errors.length ? 0 : level.game === "ghost" ? 1800 : 5 },
      });
    }
    const game = url.searchParams.get("game") ?? "ghost",
      rev = history[game]!,
      published = rev.find((r) => r.action === "publish");
    return route.fulfill({
      json: {
        today,
        day,
        game,
        history: rev,
        published: published ? { id: published.id, level: published.level } : null,
        calendar: [],
        stats: [],
        level: rev[0]?.level ?? (game === "ghost" ? ghost : perception),
      },
    });
  });
  await page.route("**/playground-preview*", (r) => r.fulfill({ body: "" }));
  if (isMobile) await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(process.env.STUDIO_TEST_URL + "/studio/daily");
  await expect(page.getByRole("heading", { name: "Level workshop" })).toBeVisible();
  async function publish() {
    await page.getByRole("button", { name: "Run server check" }).click();
    await expect(page.getByText("Server validation passed.")).toBeVisible();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText("Approved. Publish this exact revision next.")).toBeVisible();
    await page.getByRole("button", { name: "Publish level" }).click();
    await expect(page.getByText("Published for the selected 7 AM IST cycle.")).toBeVisible();
    await page.getByRole("button", { name: "Play preview" }).click();
    const src = await page.getByTitle("Exact authored daily game preview").getAttribute("src");
    previews.push(JSON.parse(decodeURIComponent(src!.split("#")[1]!)));
  }
  await page.getByLabel("Level title").fill("My first track");
  if (!isMobile) {
    const gate = page.getByRole("button", { name: "Gate 1", exact: true });
    await gate.scrollIntoViewIfNeeded();
    const box = await gate.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up();
      await expect(page.getByLabel("Gap centre")).not.toHaveValue("350");
    }
  }
  await page.getByRole("button", { name: "Add gate", exact: true }).click();
  await expect(page.getByRole("button", { name: "Gate 3", exact: true })).toBeVisible();
  await page.getByLabel("Gap half width").fill("180");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await publish();
  expect((previews[0] as GhostLevel).gates).toHaveLength(3);
  await page.getByRole("button", { name: "Twin Perception", exact: true }).click();
  await page.getByLabel("Level title").fill("My first five");
  await page.getByRole("button", { name: "3. Echo Steps" }).click();
  await page.getByRole("button", { name: "Set symbol 4" }).click();
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByRole("button", { name: "4. Thread Measure" }).click();
  await page.getByRole("button", { name: "Insert point" }).click();
  await publish();
  expect((previews[1] as PerceptionLevel).thread).toHaveLength(perception.thread.length + 1);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
  // Open the actual web preview, as the Studio's iframe uses the production host.
  await page.unroute("**/playground-preview*");
  await page.goto(
    `${baseURL}/playground-preview#${encodeURIComponent(JSON.stringify(previews[0]))}`
  );
  await expect(page.getByRole("heading", { name: "My first track" })).toBeVisible();
  await page.getByRole("button", { name: "Play level" }).click();
  await expect(
    page.getByLabel("Ghost Twin course. Steer with left and right arrows.")
  ).toBeVisible();
  await page.getByRole("button", { name: "Exit run" }).click();
  await page.goto(
    `${baseURL}/playground-preview#${encodeURIComponent(JSON.stringify(previews[1]))}`
  );
  await expect(page.getByRole("heading", { name: "My first five" })).toBeVisible();
  await page.getByRole("button", { name: "Play level" }).click();
  await expect(page.getByRole("heading", { name: "Paper Balance" })).toBeVisible();
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  expect(errors).toEqual([]);
});
