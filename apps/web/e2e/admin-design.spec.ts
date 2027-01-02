import { expect, test } from "@playwright/test";
import { studioDrawer } from "./studio-workspace";
import { ticketDay, week } from "@oddly/shared/tickets";
import { colors } from "@oddly/ui-tokens";
import { ADMIN_NAV_ITEMS } from "../../admin/src/lib/nav";

test("Mission Control applies its workspace design to every tab", async ({
  page,
  isMobile,
}, info) => {
  const url = process.env.STUDIO_TEST_URL;
  test.skip(!url, "Start local Mission Control");
  test.setTimeout(150_000);
  await page.setViewportSize(isMobile ? { width: 320, height: 740 } : { width: 1024, height: 720 });
  const start = ticketDay(Date.parse("2027-01-04T02:00:00Z"));
  const email = "long-mission-control-owner-address@workspace.example.test";
  const metric = { value: 0, delta: "", sparkline: [], not_built: false };
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: { authenticated: true, session: { email, role: "owner" } },
    })
  );
  await page.route("**/v1/health", (route) =>
    route.fulfill({ json: { time: "2027-01-03T10:00:00Z" } })
  );
  await page.route("**/v1/admin/**", (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/v1/admin/overview":
        return route.fulfill({
          json: {
            kpis: {
              players_today: metric,
              submissions_today: metric,
              provisional_twins: metric,
              open_reports: metric,
              held_text: metric,
              content_runway_days: metric,
            },
            inbox: [],
            lanes: [],
            queues: [],
            recent_audit: [],
          },
        });
      case "/v1/admin/studio":
        return route.fulfill({
          json: {
            start,
            today: start - 1,
            live: week(start, 71, []),
            history: [],
            previous: [],
            stats: [],
          },
        });
      case "/v1/admin/studio/engine":
        return route.fulfill({ json: { projects: [], today: "2027-01-04" } });
      default:
        return route.fulfill({
          status: 503,
          json: { message: "Fixture has no records for this tab." },
        });
    }
  });

  await page.goto(url!);
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Drop Clock" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("today.png") });
  const trigger = page.getByRole("button", { name: "Search Mission Control" });
  const size = await trigger.boundingBox();
  expect(size?.width).toBeGreaterThanOrEqual(44);
  expect(size?.height).toBeGreaterThanOrEqual(44);
  await trigger.click();
  const search = page.getByRole("combobox", { name: "Search workspace" });
  await expect(search).toBeFocused();
  await search.fill("Game Engine");
  await expect(page.getByRole("option", { name: /Game Engine/ })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await search.press("Enter");
  await expect(page).toHaveURL(/\/studio\/engine$/);
  await expect(page.getByRole("heading", { name: "Game engine", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Exit Game Engine" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0);
  const canvas = page.getByRole("img", { name: "Game canvas" });
  await studioDrawer(page, "tools");
  const objects = page.getByRole("complementary", { name: "Scene and object library" })
    .getByRole("searchbox", { name: "Search scene objects" });
  await expect(canvas).toBeVisible();
  await expect(objects).toBeVisible();
  const primary = page.getByRole("button", { name: "Validate on server" });
  await expect(primary).toHaveCSS("box-shadow", "none");
  await page.screenshot({ path: info.outputPath("game-engine.png") });

  for (const item of ADMIN_NAV_ITEMS) {
    await page.goto(url + item.href, { waitUntil: "domcontentloaded" });
    if (item.href === "/studio/engine") await expect(page.getByRole("heading", { name: "Game engine", exact: true })).toBeVisible();
    else await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(item.label);
    if (item.href === "/studio") {
      await expect(page.getByRole("navigation", { name: "Puzzle timeline" })).toBeVisible();
      await page.screenshot({ path: info.outputPath("playground-studio.png") });
    }
    const layout = await page.evaluate((color) => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = color;
      document.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        light: getComputedStyle(document.documentElement).backgroundColor === expected,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    }, colors.cream);
    expect(layout.light, item.href).toBe(true);
    expect(layout.overflow, item.href).toBeLessThanOrEqual(1);
  }
  const verifyControls = async (scope: typeof page | ReturnType<typeof page.getByRole>) => {
    const account = scope.getByText(email, { exact: true });
    const signOut = scope.getByRole("button", { name: "Sign out" });
    await expect(account).toBeVisible();
    const [identity, button] = await Promise.all([account.boundingBox(), signOut.boundingBox()]);
    expect(identity!.x + identity!.width).toBeLessThan(button!.x);
    expect(button!.width).toBeGreaterThanOrEqual(44);
    expect(await account.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    const density = scope.getByRole("group", { name: "Display density" });
    await density.getByRole("button", { name: "Compact" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    await expect(density.getByRole("button", { name: "Compact" })).toHaveAttribute("aria-pressed", "true");
  };
  if (isMobile) {
    await expect(page.getByRole("link", { name: "Operator inbox (0 items)", exact: true })).toBeVisible();
    const menu = page.getByRole("button", { name: "Open navigation menu" });
    await menu.click();
    const nav = page.getByRole("dialog", { name: "Admin navigation" });
    await expect(nav.getByRole("heading", { name: "People", exact: true })).toBeVisible();
    await verifyControls(nav);
    await expect(nav.getByRole("link", { name: /Text Safety Queue/ })).toBeVisible();
    await nav.getByRole("link", { name: /Text Safety Queue/ }).click();
    await expect(page).toHaveURL(/\/moderation$/);
    await expect(nav).toBeHidden();
  } else {
    await verifyControls(page);
    await page.reload();
    await expect(page.getByRole("button", { name: "Compact", exact: true })).toHaveAttribute("aria-pressed", "true");
  }
});
