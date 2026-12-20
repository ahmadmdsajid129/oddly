import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("two asynchronous Twins complete every activity and pin a shared memory", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(100000);
  const orbit = "00000000-0000-4000-8000-000000000095",
    today = "2026-12-18",
    yesterday = "2026-12-17",
    week = "2026-12-14";
  const kinds = ["postcard", "handshake", "comic", "weekly"];
  const options = (kind: string, side: number) =>
    kind === "postcard"
      ? side
        ? ["Wish you were here", "A tiny hello"]
        : ["Rooftop at dusk", "Quiet bookshop"]
      : kind === "handshake"
        ? ["Sun", "Moon", "Heart", "Star", "Wave"]
        : kind === "comic"
          ? side
            ? ["Share a sandwich", "Follow the crumbs"]
            : ["A cat steals the map", "A bird drops a ticket"]
          : ["2", "4", "6", "8"];
  const choices = new Map<string, [number | null, number | null]>();
  choices.set("comic:" + yesterday, [0, null]);
  const pins = [new Set<string>(), new Set<string>()];
  function view(kind: string, date: string, side: number) {
    const key = kind + ":" + date,
      values = choices.get(key) ?? [null, null],
      complete = values.every((x) => x !== null);
    const result = complete
      ? kind === "handshake"
        ? { left: ["Sun", "Moon", "Star"], right: ["Sun", "Moon", "Star"], score: 3 }
        : kind === "weekly"
          ? { left: ["Code 6"], right: ["Mark 2"], treasure: "A golden ticket" }
          : { left: [options(kind, 0)[values[0]!]], right: [options(kind, 1)[values[1]!]] }
      : null;
    return {
      kind,
      date,
      prompt:
        kind === "weekly"
          ? "Find the next number"
          : kind === "handshake"
            ? "Choose three marks"
            : "Choose your half",
      options: options(kind, side),
      mine: values[side],
      partnerReady: values[1 - side] !== null,
      complete,
      result,
      pinned: pins[side]!.has(key),
      completed: complete ? today + "T10:00:00Z" : null,
    };
  }
  function payload(side: number) {
    const all = [...choices.keys()].map((key) => {
      const [kind, date] = key.split(":");
      return view(kind!, date!, side);
    });
    const memories = all
      .filter((r) => r.complete)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
    return {
      today,
      week,
      side,
      current: kinds.map((k) => view(k, k === "weekly" ? week : today, side)),
      pending: all.filter((r) => !r.complete && r.date !== today && r.date !== week),
      memories,
      total: memories.length,
      bestStreak: 5,
      started: "2026-12-01",
    };
  }
  const errors: string[] = [];
  async function setup(p: typeof page, side: number) {
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
    await p.route("**/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/v1/auth/session")
        return route.fulfill({
          json: { authenticated: true, account: { id: "qa" + side, displayName: "Twin " + side } },
        });
      if (path === "/v1/orbits/" + orbit)
        return route.fulfill({
          json: {
            ok: true,
            orbit: {
              id: orbit,
              status: "active",
              started_on: "2026-12-01",
              co_streak_current: 3,
              co_streak_best: 5,
              partner: { region: "IN", age_band: "25-34" },
              today_expressions: [],
              can_express_today: true,
            },
          },
        });
      if (path.endsWith("/studio")) {
        if (route.request().method() === "POST") {
          const cmd = route.request().postDataJSON(),
            key = cmd.kind + ":" + cmd.date;
          if (cmd.action === "play") {
            if (cmd.kind === "weekly" && cmd.choice !== 2)
              return route.fulfill({ status: 400, json: { error: "TRY_AGAIN" } });
            const v = choices.get(key) ?? [null, null];
            v[side] = cmd.choice;
            choices.set(key, v);
          } else if (cmd.pinned) pins[side]!.add(key);
          else pins[side]!.delete(key);
        }
        return route.fulfill({ json: payload(side) });
      }
      if (path.endsWith("/doors")) return route.fulfill({ status: 503, json: {} });
      if (path.includes("/discovery/"))
        return route.fulfill({ json: { games: [], wrapped: [], stamps: [] } });
      return route.fulfill({ json: {} });
    });
    await p.goto("/orbit/" + orbit + "#studio");
    const skip = p.getByRole("button", { name: /Skip OmeTwin/ });
    if (await skip.isVisible()) await skip.click();
    await expect(p.getByRole("region", { name: "Orbit creative studio" })).toBeVisible();
  }
  const otherContext = await browser.newContext({
    viewport: { width: isMobile ? 390 : 1366, height: 900 },
    isMobile,
    hasTouch: isMobile,
  });
  const other = await otherContext.newPage();
  try {
    await setup(page, 0);
    await setup(other, 1);
    const studio = (p: typeof page) => p.getByRole("region", { name: "Orbit creative studio" });
    const press = (p: typeof page, name: string) =>
      studio(p).getByRole("button", { name, exact: true }).click();
    await press(page, "Rooftop at dusk");
    await expect(studio(page).getByText("Your half is sealed")).toBeVisible();
    await page.reload();
    await expect(studio(page).getByText("Your half is sealed")).toBeVisible();
    await other.reload();
    await expect(studio(other).getByText("Your Twin has left their half")).toBeVisible();
    await press(other, "Wish you were here");
    await expect(studio(other).getByText(/Both halves complete/)).toBeVisible();
    await page.reload();
    await expect(studio(page).getByText(/Both halves complete/)).toBeVisible();
    await expect(page.locator("[data-ometwin-launch]")).toBeHidden();
    await studio(page).screenshot({
      path: "test-results/orbit-postcard-" + (isMobile ? "mobile" : "desktop") + ".png",
      scale: "css",
    });
    for (const p of [page, other]) {
      await press(p, "Marks - Secret handshake");
      for (const mark of ["Sun", "Moon", "Star"]) await press(p, mark);
      await press(p, "Seal handshake");
    }
    await expect(studio(other).getByText("3 of 3 marks in the same position")).toBeVisible();
    await studio(other)
      .getByText(/unfinished page/)
      .click();
    await studio(other)
      .getByRole("button", { name: /Comic strip.*Your Twin left a half/ })
      .click();
    await press(other, "Share a sandwich");
    await expect(studio(other).getByText("A cat steals the map")).toBeVisible();
    for (const p of [page, other]) {
      await press(p, "Mystery");
      await press(p, "2");
      await expect(studio(p).getByRole("alert")).toContainText("Try another answer");
      await press(p, "6");
    }
    await expect(studio(other).getByText("A golden ticket")).toBeVisible();
    await press(other, "Book - Memory book");
    await expect(
      studio(other).getByRole("button", { name: "Pin memory", exact: true })
    ).toHaveCount(4);
    await studio(other).getByRole("button", { name: "Pin memory", exact: true }).first().click();
    await expect(studio(other).getByRole("button", { name: /Unpin memory/ })).toBeVisible();
    await other.reload();
    await press(other, "Book - Memory book");
    await expect(studio(other).getByRole("button", { name: /Unpin memory/ })).toBeVisible();
    await studio(other)
      .getByRole("button", { name: /Unpin memory/ })
      .click();
    await expect(studio(other).getByRole("button", { name: /Unpin memory/ })).toHaveCount(0);
    for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
      await other.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => other.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      const buttons = studio(other)
        .getByRole("group", { name: "Orbit studio activities" })
        .getByRole("button");
      expect(
        await buttons.evaluateAll((nodes) =>
          nodes.every(
            (el) => el.getBoundingClientRect().width >= 44 && el.scrollWidth <= el.clientWidth
          )
        )
      ).toBe(true);
    }
    const audit = await new AxeBuilder({ page: other })
      .include("#studio")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      audit.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    ).toEqual([]);
    await studio(other).screenshot({
      path: "test-results/orbit-memory-book-" + (isMobile ? "mobile" : "desktop") + ".png",
      scale: "css",
    });
    expect(errors).toEqual([]);
  } finally {
    await otherContext.close();
  }
});
