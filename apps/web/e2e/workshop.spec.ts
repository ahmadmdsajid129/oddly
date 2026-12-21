import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("four personal activities are playable, persist and remain responsive", async ({
  page,
  isMobile,
}) => {
  const account = "workshop-qa";
  const board: any = {
    today: "2026-12-19",
    week: "2026-12-14",
    avatar: { palette: "violet", face: "smile", accessory: "none" },
    palettes: ["violet", "mint", "coral", "sun", "lilac"],
    faces: ["wink", "smile", "wonder"],
    accessories: [
      { id: "none", unlocked: true },
      { id: "pin", unlocked: true },
      { id: "crown", unlocked: true },
      { id: "spark", unlocked: false },
      { id: "star", unlocked: false },
      { id: "clock", unlocked: false },
    ],
    achievements: [
      {
        id: "first",
        title: "First ink",
        hint: "Complete your first Drop",
        earned: "2026-12-10",
        reward: "pin",
      },
      {
        id: "remember",
        title: null,
        hint: "Remember one past answer correctly",
        earned: null,
        reward: "spark",
      },
      {
        id: "open",
        title: null,
        hint: "Open a capsule after its wait",
        earned: null,
        reward: "clock",
      },
    ],
    replay: {
      date: "2026-12-10",
      prompt: "Tea or coffee?",
      options: ["Tea", "Coffee"],
      guess: null,
      answer: null,
    },
    sealedToday: false,
    totalCapsules: 1,
    capsules: [{ date: "2026-11-18", opens: "2026-12-18", opened: false, ready: true }],
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("oddly_push_prompt_dismissed", "true"); localStorage.setItem("oddly_adult_confirmed", "true"); });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: account, displayName: "Workshop QA" } },
      });
    if (path === "/v1/me/workshop") {
      if (route.request().method() === "POST") {
        const cmd = route.request().postDataJSON();
        if (cmd.action === "avatar") board.avatar = cmd.avatar;
        if (cmd.action === "guess") {
          board.replay.guess = cmd.choice;
          board.replay.answer = 0;
          board.achievements[1].title = "Memory detective";
          board.achievements[1].earned = board.today;
          board.accessories[3].unlocked = true;
        }
        if (cmd.action === "seal") {
          board.sealedToday = true;
          board.capsules.unshift({
            date: board.today,
            opens: "2027-01-18",
            opened: false,
            ready: false,
          });
          board.totalCapsules++;
        }
        if (cmd.action === "open") {
          const target = board.capsules.find((c: any) => c.date === cmd.date);
          target.opened = true;
          target.note = "A thought from last month";
          target.mood = "Hopeful";
          board.achievements[2].title = "Time traveller";
          board.achievements[2].earned = board.today;
          board.accessories[5].unlocked = true;
        }
        if (cmd.action === "remove") {
          board.capsules = board.capsules.filter((c: any) => c.date !== cmd.date);
          board.totalCapsules--;
          board.sealedToday = board.capsules.some((c: any) => c.date === board.today);
        }
      }
      return route.fulfill({ json: board });
    }
    if (path === "/v1/me/avatar") return route.fulfill({json:{avatar:board.avatar}});
    if (path === "/v1/me/streaks")
      return route.fulfill({
        json: { ok: true, overall: { current: 4, longest: 4, total_played: 4 }, lanes: {} },
      });
    if (path === "/v1/history") return route.fulfill({json:{ok:true,items:[],streak:{current:365,longest:365,total_played:365,next_milestone:365}}});
    if (path === "/v1/keeps/incoming") return route.fulfill({ json: { ok: true, incoming: [] } });
    if (path === "/v1/orbits") return route.fulfill({ json: { ok: true, orbits: [] } });
    if (path === "/v1/globe") return route.fulfill({ json: { ok: true, mode: "replay", status_text: "Yesterday", live_count: 0, arcs: [], user_orbits: [], twins_formed_count: null, twins_formed_window: "yesterday" } });
    if (path.endsWith("/atlas")) return route.fulfill({ json: { today: board.today, date: board.today, signed: true, home: [22,78], trail: [], questions: [] } });
    if (path === "/v1/me/passport")
      return route.fulfill({ json: { ok: true, regions: [], quests: [] } });
    if (path === "/v1/consents")
      return route.fulfill({ json: { ok: true, analytics: false, personalisation: false } });
    if (path === "/v1/inbox")
      return route.fulfill({ json: { enabled: false, key: null, items: [] } });
    if (path === "/v1/me/privacy-receipt") return route.fulfill({ json: { ok: true, items: [] } });
    if (path === "/v1/lanes") return route.fulfill({ json: { lanes: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/me");
  await page.getByRole("button",{name:"Edit avatar"}).click();
  const workshop = page.getByRole("region", { name: "Personal workshop" });
  await expect(workshop.getByRole("heading", { name: "My workshop" })).toBeVisible();
  await expect(workshop.getByRole("button", { name: "Memory spark (locked)" })).toBeDisabled();
  await workshop.getByRole("button", { name: "sun", exact: true }).click();
  await page.getByRole("button", {name:"Close details"}).click();
  await page.getByRole("button", {name:"Edit avatar"}).click();
  await expect(workshop.getByRole("button",{name:"sun",exact:true})).toHaveAttribute("aria-pressed","true");
  await workshop.getByRole("button", { name: /wink/ }).first().click();
  await workshop.getByRole("button", { name: "Paper crown", exact: true }).click();
  await workshop.getByRole("button", { name: "Save my avatar" }).click();
  await expect(
    page
      .getByRole("region", { name: "Your account" })
      .getByRole("img", { name: /sun wink avatar with Paper crown/ })
  ).toBeVisible();
  await workshop.getByRole("button", { name: "Past self", exact: true }).click();
  await expect(workshop.getByText("Tea or coffee?")).toBeVisible();
  await workshop.getByRole("button", { name: "Tea", exact: true }).click();
  await expect(workshop.getByText(/You remembered/)).toBeVisible();
  await workshop.getByRole("button", { name: "Secrets", exact: true }).click();
  await expect(workshop.getByText("Memory detective")).toBeVisible();
  await workshop.getByRole("button", { name: "Capsules", exact: true }).click();
  await workshop.getByLabel("What do you want to remember?").fill("Today I started something");
  await workshop.getByRole("button", { name: "Seal my capsule" }).click();
  await expect(workshop.getByText(/Today's capsule is sealed/)).toBeVisible();
  await expect(workshop.getByText("Today I started something")).toHaveCount(0);
  await workshop.getByRole("button", { name: "Open my capsule" }).click();
  await expect(workshop.getByText("A thought from last month")).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Your account" })
      .getByRole("img", { name: /sun wink avatar with Paper crown/ })
  ).toBeVisible();
  await page.getByRole("button", { name: "Capsules", exact: true }).click();
  await expect(workshop.getByText("A thought from last month")).toBeVisible();
  for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
    await page.setViewportSize({ width, height: 850 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await workshop.getByRole("button", { name: "Avatar", exact: true }).click();
  await expect(workshop.getByRole("button", { name: "Memory spark", exact: true })).toBeEnabled();
  const audit = await new AxeBuilder({ page }).include("#personal-workshop").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(audit.violations.filter(v=>v.impact==="serious"||v.impact==="critical")).toEqual([]);
  await workshop.screenshot({
    path: "test-results/workshop-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  if (isMobile) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" })
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect(page.getByRole("button", { name: "Expand navigation (Me)" })).toBeVisible();
    await page.getByRole("button", { name: "Expand navigation (Me)" }).click();
    await expect(page.getByRole("button", { name: "Collapse navigation" })).toBeVisible();
    await page.goto("/globe");
    await expect(page.getByRole("button", { name: "Expand navigation (Globe)" })).toBeVisible();
    await expect(page.getByRole("region", { name: /Interactive 3D/ })).toBeVisible({ timeout: 20000 });
    await page.screenshot({path:"test-results/mobile-globe-dock.png",scale:"css"});
    await page.goto("/");
    await page.locator("[data-ometwin-launch]").waitFor({ state: "hidden" });
    const brand = page.locator("[data-brand-home]:visible").first();
    await expect(brand.locator("svg")).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(page.locator("[aria-label='365 day streak']:visible")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await page.screenshot({path:"test-results/mobile-home-brand.png",scale:"css"});
  }
  expect(errors).toEqual([]);
});

test("public information pages use the same tactile, responsive heading", async ({
  page,
  isMobile,
}) => {
  await page.route("**/v1/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("/stats/numbers")
        ? {
            ok: true,
            twins_formed_total: 200,
            unique_players_7d: 500,
            active_regions_k20: [{ region: "IN", count: 100 }],
          }
        : { ok: true },
    })
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1366, height: 850 });
  for (const [path, heading] of [
    ["/about", "About OmeTwin"],
    ["/terms", "Terms of Service"],
    ["/privacy", "Privacy Notice"],
    ["/status", "System Status"],
    ["/numbers", "OmeTwin by the Numbers"],
    ["/changelog", "What's New"],
    ["/offline", "You're currently offline"],
  ]) {
    await page.goto(path!);
    await expect(page.getByRole("heading", { name: heading!, exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    if (path !== "/offline")
      await expect(page.locator("[data-brand-home]:visible svg")).toHaveCount(2);
  }
});
