import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mockMe(page: Page, signed: boolean) {
  let analytics = false,
    personalisation = true,
    failConsent = false,
    enabled = true,
    chatEnabled = false,
    erased = false;
  let signedIn = signed;
  let language="en";
  const writes: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("oddly_push_prompt_dismissed", "true");
    const subscription = {
      toJSON: () => ({
        endpoint: "https://fcm.googleapis.com/fcm/send/test",
        keys: { p256dh: "p".repeat(65), auth: "a".repeat(16) },
      }),
    };
    const registration = {
      pushManager: { getSubscription: async () => null, subscribe: async () => subscription },
    };
    Object.defineProperty(Notification, "requestPermission", { value: async () => "granted" });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        register: async () => registration,
        ready: Promise.resolve(registration),
        addEventListener() {},
        removeEventListener() {},
      },
    });
  });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname,
      method = route.request().method();
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: signedIn
          ? {
              authenticated: true,
              account: {
                id: "qa-me",
                displayName: "Sajid's illustration studio with a very long name",
              },
            }
          : { authenticated: false },
      });
    if (path === "/v1/auth/logout") {
      signedIn = false;
      return route.fulfill({ json: { ok: true } });
    }
    if(path==="/v1/me/coincidence-language"){
      if(!signedIn)return route.fulfill({status:401,json:{error:"SIGN_IN_REQUIRED"}});
      if(method==="POST")language=route.request().postDataJSON().language;
      return route.fulfill({json:{language}});
    }
    if (path === "/v1/me/streaks")
      return route.fulfill({
        json: { ok: true, overall: { current: 4, longest: 8, total_played: 12 }, lanes: {} },
      });
    if (path === "/v1/me/passport")
      return route.fulfill({
        json: {
          ok: true,
          regions: signedIn
            ? [
                { region: "IN", count: 2 },
                { region: "JP", count: 1 },
              ]
            : [],
          quests: [
            {
              id: "q_3_regions",
              title: "Twin 3 k>=20 regions",
              progress: signedIn ? 2 : 0,
              target: 3,
              completed: false,
            },
          ],
        },
      });
    if (path === "/v1/consents") {
      if (method === "PUT") {
        const body = route.request().postDataJSON();
        if (failConsent) return route.fulfill({ status: 500, json: {} });
        if (body.purpose === "analytics") analytics = body.granted;
        else personalisation = body.granted;
        writes.push(body.purpose);
        return route.fulfill({ json: { ok: true, purpose: body.purpose, granted: body.granted } });
      }
      return route.fulfill({ json: { ok: true, analytics, personalisation, policy_version: 1 } });
    }
    if (path === "/v1/inbox") {
      if (method === "POST") {
        const body = route.request().postDataJSON();
        if (body.channel === "chat") {
          chatEnabled = body.action === "enable";
          writes.push(`chat:${body.action}`);
        } else {
          enabled = body.action === "enable";
          writes.push(body.action);
        }
      }
      return route.fulfill({
        json: { enabled, dropEnabled: enabled, chatEnabled, key: "AAAA", items: [] },
      });
    }
    if (path === "/v1/me/privacy-receipt")
      return signedIn
        ? route.fulfill({
            json: {
              ok: true,
              items: [{ category: "Daily submissions", count: 12, note: "Structured picks" }],
            },
          })
        : route.fulfill({ status: 401, json: {} });
    if (path === "/v1/me/export")
      return route.fulfill({ json: { ok: true, export_date: "2026-12-19", submissions: [] } });
    if (path === "/v1/me" && method === "DELETE") {
      erased = true;
      writes.push("erase");
      return route.fulfill({ json: { ok: true, message: "erased" } });
    }
    return route.fulfill({ json: {} });
  });
  return {
    language:()=>language,
    writes,
    fail: (value: boolean) => {
      failConsent = value;
    },
    erased: () => erased,
  };
}

test("Me shows real account progress, responsive drawings and working privacy controls", async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const fixture = await mockMe(page, true);
  await page.goto("/me");
  await page.locator("[data-ometwin-launch]").waitFor({ state: "hidden" });
  const me = page.getByRole("main");
  await me.getByRole("button", {name:"Settings",exact:true}).click();
  const settings=page.getByRole("dialog",{name:"Settings"});
  const coincidenceLanguage=settings.getByLabel("Final Coincidence language");
  await expect(coincidenceLanguage).toHaveValue("en");
  await coincidenceLanguage.selectOption("hinglish");
  await expect.poll(fixture.language).toBe("hinglish");
  await expect(coincidenceLanguage).toHaveValue("hinglish");
  await settings.getByRole("button",{name:"Close"}).click();
  await expect(me.getByRole("heading", { name: "Your little corner." })).toBeVisible();
  await expect(me.getByText("Sajid's illustration studio with a very long name")).toBeVisible();
  await expect(
    me.getByRole("region", { name: "Your account" }).getByText("12", { exact: true })
  ).toBeVisible();
  await me.getByRole("button",{name:"Passport & stamps"}).click();
  await expect(me.getByText("India", { exact: true })).toBeVisible();
  await expect(me.getByText("Japan", { exact: true })).toBeVisible();
  await expect(me.getByRole("progressbar", { name: "Meet Twins from 3 regions" })).toHaveAttribute(
    "aria-valuenow",
    "67"
  );
  await expect(me.getByText(/k\s*>=?\s*20/i)).toHaveCount(0);
  for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
    await page.setViewportSize({ width, height: 850 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await me.getByRole("button",{name:"Settings",exact:true}).click();
  const analytics = settings.getByRole("checkbox", { name: "Anonymous quality analytics" });
  await expect(analytics).not.toBeChecked();
  fixture.fail(true);
  await analytics.click();
  await expect(page.getByText(/Could not save your preference/)).toBeVisible();
  await expect(analytics).not.toBeChecked();
  fixture.fail(false);
  await analytics.click();
  await expect(analytics).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("oddly_consent_analytics"))).toBe("true");
  await settings.getByRole("button", { name: "Turn off drop alerts" }).click();
  await expect(settings.getByRole("button", { name: "Enable drop alerts" })).toBeVisible();
  await settings.getByRole("button", { name: "Enable chat alerts" }).click();
  await expect(settings.getByRole("button", { name: "Turn off chat alerts" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Enable drop alerts" })).toBeVisible();
  await settings.getByRole("button", { name: "Enable drop alerts" }).click();
  await expect(settings.getByRole("button", { name: "Turn off drop alerts" })).toBeVisible();
  expect(fixture.writes).toEqual(["analytics", "off", "chat:enable", "enable"]);
  await page.reload();
  await me.getByRole("button",{name:"Settings",exact:true}).click();
  await expect(analytics).toBeChecked();
  await settings.getByText("View stored records").click();
  await expect(settings.getByText("Daily submissions")).toBeVisible();
  const pending = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Export my data" }).click();
  expect((await pending).suggestedFilename()).toMatch(/^ometwin-data-.*\.json$/);
  await settings.getByRole("button", { name: "Erase my data" }).click();
  const confirm = page.getByRole("dialog", { name: "Erase your data?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  expect(fixture.erased()).toBe(false);
  await settings.getByRole("button", { name: "Report an issue" }).click();
  const report = page.getByRole("dialog", { name: "Report an issue" });
  await expect(report.getByLabel("Reason")).toBeVisible();
  await report.getByRole("button", { name: "Cancel" }).click();
  const audit = await new AxeBuilder({ page })
    .include("[role=dialog]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    []
  );
  await page.screenshot({path:"test-results/settings-"+(isMobile?"mobile":"desktop")+".png",scale:"css"});
  await settings.getByRole("button",{name:"Close"}).click();
  await page.screenshot({
    path: "test-results/me-" + (isMobile ? "mobile" : "desktop") + ".png",
    fullPage: true,
    scale: "css",
  });
  expect(errors).toEqual([]);
  await page.evaluate(() => localStorage.setItem("oddly_completed_qa", "{}"));
  await me.getByRole("button",{name:"Settings",exact:true}).click();
  await settings.getByRole("button", { name: "Erase my data" }).click();
  await page
    .getByRole("dialog", { name: "Erase your data?" })
    .getByRole("button", { name: "Erase my data" })
    .click();
  await expect.poll(fixture.erased).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem("oddly_completed_qa"))).toBeNull();
});

test("guest sees truthful passport, sign-in and unavailable data actions", async ({ page }) => {
  const fixture = await mockMe(page, false);
  await page.goto("/me");
  await expect(
    page.getByRole("main").getByRole("button", { name: "Sign in to OmeTwin" })
  ).toBeVisible();
  await page.getByRole("button",{name:"Passport & stamps"}).click();
  await expect(page.getByText(/first eligible region/)).toBeVisible();
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await expect(page.getByText(/Play your first Drop or sign in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Erase my data" })).toHaveCount(0);
  await expect(page.getByLabel("Final Coincidence language")).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
});
