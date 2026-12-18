import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("signed-in journal plays all five activities and persists a memory", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(100000);
  await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  const today = new Date(Date.now() - 90 * 60000).toISOString().slice(0, 10);
  const date = new Date(Date.parse(today) - 7 * 86400000).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const prev = new Date(month + "-01T00:00:00Z");
  prev.setUTCMonth(prev.getUTCMonth() - 1);
  const previousMonth = prev.toISOString().slice(0, 7);
  const id = "6d862f99-e62f-40ae-9ac7-d867609c9290";
  const account = "a169f6fa-40bc-461a-a247-204ae87b0e55";
  const entry = {
    submissionId: id,
    dropId: id,
    dropDate: date,
    completedAt: date + "T03:00:00Z",
    sharerScore: 5,
    sharerTier: "Rare",
    sharerPercentile: 95,
    twinCity: "Region DE",
    shareCardUrl: null,
    answersCount: 5,
    matchStatus: "locked",
    similarity: 1,
    oddnessAvailable: true,
    laneSlug: "everyday",
  };
  let stamp: string | null = null,
    fail = false;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: account, displayName: "Journal tester" } },
      });
    if (path === "/v1/history")
      return route.fulfill({
        json: {
          ok: true,
          items: [entry],
          total: 1,
          streak: { current: 2, longest: 7, total_played: 7, next_milestone: 7 },
        },
      });
    if (path === "/v1/history/journal")
      return route.fulfill({
        json: {
          today,
          signed: true,
          firstDay: previousMonth + "-01",
          calendar: [{ date, lane: "everyday", count: 1 }].filter((x) =>
            x.date.startsWith(url.searchParams.get("month") ?? month)
          ),
          scrapbook: stamp
            ? [
                {
                  submission_id: id,
                  drop_id: id,
                  date,
                  lane: "everyday",
                  similarity: 1,
                  stamp,
                  saved_at: today + "T03:00:00Z",
                },
              ]
            : [],
          milestones: [
            {
              id: "perfect",
              title: "In perfect sync",
              description: "Reach 100% agreement with a confirmed Twin",
              value: 1,
              target: 1,
            },
            {
              id: "week",
              title: "Seven pages",
              description: "Play on seven distinct days",
              value: 2,
              target: 7,
            },
          ],
          flashbacks: [{ date, label: "One week ago" }],
        },
      });
    if (path === "/v1/history/answers")
      return route.fulfill({
        json: {
          entries: [
            {
              date: today,
              dropId: "latest",
              lane: "everyday",
              answers: [{ prompt: "Tea or coffee?", answer: "Coffee" }],
            },
            {
              date,
              dropId: id,
              lane: "everyday",
              answers: [{ prompt: "Tea or coffee?", answer: "Tea" }],
            },
          ],
          comparisons: [
            {
              date: today,
              beforeDate: date,
              lane: "everyday",
              prompt: "Tea or coffee?",
              before: "Tea",
              after: "Coffee",
              changed: true,
            },
          ],
        },
      });
    if (path === "/v1/history/scrapbook") {
      if (fail) return route.fulfill({ status: 503, json: {} });
      const body = route.request().postDataJSON();
      expect(body.submission).toBe(id);
      expect(body.date).toBe(date);
      stamp = body.stamp;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/history");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  const pin = page.getByRole("button", { name: "Pin memory", exact: true });
  await expect(pin).toBeVisible();
  const desk = page.getByRole("region", { name: "Your memory desk" });
  const button = (name: string) => desk.getByRole("button", { name, exact: true });
  await expect(button("Find a Twin to pin")).toBeVisible();
  for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await desk
        .getByRole("group", { name: "Journal activities" })
        .getByRole("button")
        .evaluateAll((nodes) =>
          nodes.every(
            (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().width >= 44
          )
        )
    ).toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await pin.click();
  const modal = page.getByRole("dialog", { name: "Pin a Twin memory" });
  fail = true;
  await modal.getByRole("button", { name: "A little spark" }).click();
  await expect(modal.getByRole("alert")).toBeVisible();
  fail = false;
  await modal.getByRole("button", { name: "A little spark" }).click();
  await expect(modal).toBeHidden();
  await expect(desk.getByRole("heading", { name: "A little spark" })).toBeVisible();
  await page.reload();
  await expect(desk.getByRole("heading", { name: "A little spark" })).toBeVisible();
  await button("Edit pin").click();
  await modal.getByRole("button", { name: "Same page" }).click();
  await expect(desk.getByRole("heading", { name: "Same page" })).toBeVisible();
  await desk.screenshot({
    path: "test-results/scrapbook-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await button("Calendar").click();
  await button("Previous month").click();
  await expect(
    desk.getByRole("heading", {
      name: prev.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
    })
  ).toBeVisible();
  await button("Next month").click();
  await expect(
    desk.getByRole("heading", {
      name: new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    })
  ).toBeVisible();
  if (date.slice(0, 7) === month) {
    const dayButton = desk.getByRole("button", { name: /played Drops/ });
    await expect(dayButton).toBeVisible();
    await desk.screenshot({
      path: "test-results/calendar-" + (isMobile ? "mobile" : "desktop") + ".png",
      scale: "css",
    });
    await dayButton.click();
  } else {
    await button("Previous month").click();
    await desk.getByRole("button", { name: /played Drops/ }).click();
  }
  await expect(page.getByText(/Revisiting /)).toBeVisible();
  await page.getByRole("button", { name: "All dates" }).click();
  await button("Milestones").click();
  await expect(desk.getByText("1 of 2 stamps earned")).toBeVisible();
  await expect(desk.getByRole("progressbar", { name: "Seven pages progress" })).toHaveAttribute(
    "aria-valuenow",
    "2"
  );
  await desk.screenshot({
    path: "test-results/milestones-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await button("My picks").click();
  await expect(desk.getByText("A different pick")).toBeVisible();
  await desk.screenshot({
    path: "test-results/evolution-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await button("Next answer sheet").click();
  await expect(desk.getByText("2 of 2", { exact: false })).toBeVisible();
  await button("Flashbacks").click();
  await desk.getByRole("button", { name: /One week ago/ }).click();
  await expect(page.getByText(/Revisiting /)).toBeVisible();
  await button("Scrapbook").click();
  await button("Edit pin").click();
  await modal.getByRole("button", { name: "Remove from scrapbook" }).click();
  await expect(button("Find a Twin to pin")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  const audit = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual(
    []
  );
  expect(errors).toEqual([]);
});
