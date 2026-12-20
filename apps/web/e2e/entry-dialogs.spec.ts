import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("illustrated login and age confirmation remain accessible at narrow and short viewports", async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  const identities: unknown[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session") return route.fulfill({ json: { authenticated: false } });
    if (path === "/v1/auth/google/config")
      return route.fulfill({ json: { clientId: null, siteKey: null } });
    if (path === "/v1/me/streaks")
      return route.fulfill({
        json: { ok: true, overall: { current: 0, longest: 0, total_played: 0 }, lanes: {} },
      });
    if (path === "/v1/me/passport")
      return route.fulfill({ json: { ok: true, regions: [], quests: [] } });
    if (path === "/v1/consents")
      return route.fulfill({ json: { ok: true, analytics: false, personalisation: false } });
    if (path === "/v1/me/privacy-receipt") return route.fulfill({ status: 401, json: {} });
    if (path === "/v1/lanes") return route.fulfill({ json: { ok: true, lanes: [] } });
    if (path === "/v1/identity/guest") {
      identities.push(route.request().postDataJSON());
      return route.fulfill({ json: { player_id: "guest-test" } });
    }
    return route.fulfill({ status: 503, json: {} });
  });
  const sizes = isMobile
    ? [
        { width: 320, height: 568 },
        { width: 390, height: 740 },
      ]
    : [
        { width: 768, height: 460 },
        { width: 1366, height: 768 },
      ];
  async function audit() {
    const a = await new AxeBuilder({ page })
      .include("[role='dialog']")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(a.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual(
      []
    );
  }
  async function fit(
    dialog: ReturnType<typeof page.getByRole>,
    primary: ReturnType<typeof page.getByRole>
  ) {
    for (const size of sizes) {
      await page.setViewportSize(size);
      await expect(dialog).toBeVisible();
      await primary.scrollIntoViewIfNeeded();
      expect(
        await primary.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width >= 44 &&
            r.height >= 44 &&
            r.left >= 0 &&
            r.right <= innerWidth + 1 &&
            r.top >= -1 &&
            r.bottom <= innerHeight + 1
          );
        })
      ).toBe(true);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
    }
  }
  await page.goto("/me");
  await page.getByRole("button", { name: "Sign in to OmeTwin" }).click();
  const login = page.getByRole("dialog", { name: "Sign in to OmeTwin" });
  const google = login.getByRole("button", { name: "Retry Google sign-in" });
  await expect(login.getByText("Keep your discoveries.")).toBeVisible();
  await fit(login, google);
  await audit();
  await page.screenshot({
    path: "test-results/login-dialog-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await google.click();
  await expect(login.getByRole("alert")).toContainText(/Google Sign-In is not configured/);
  await login.getByRole("button", { name: "Continue as a guest" }).click();
  await expect(login).toBeHidden();
  await page.getByRole("button", { name: "Sign in to OmeTwin" }).click();
  await expect(login.getByText("Keep your discoveries.")).toBeVisible();
  await login.getByRole("button", { name: "Close", exact: true }).click();
  await expect(login).toBeHidden();

  await page.goto("/");
  const gate = page.getByRole("dialog", { name: "Before you play" });
  const continueButton = gate.getByRole("button", { name: /Continue to today's five/i });
  const checkbox = gate.getByRole("checkbox");
  await expect(gate).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  await expect(continueButton).toBeDisabled();
  // Disabled buttons still have a measurable, reachable touch target.
  await fit(gate, continueButton);
  await audit();
  await page.screenshot({
    path: "test-results/age-dialog-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await gate.getByText(/I confirm that I am/).click();
  await expect(checkbox).toBeChecked();
  await expect(continueButton).toBeEnabled();
  await gate.getByText(/I confirm that I am/).click();
  await expect(continueButton).toBeDisabled();
  expect(identities).toEqual([]);
  await gate.getByText(/I confirm that I am/).click();
  await continueButton.click();
  await expect(gate).toBeHidden();
  await expect.poll(() => identities.length).toBeGreaterThan(0);
  expect(identities[0]).toMatchObject({ age_confirmed: true });
  expect(errors).toEqual([]);
});

test("Google credential and Turnstile proof reach the same-origin sign-in endpoint", async ({
  page,
}) => {
  let signed = false;
  let allowSecurityScript!: () => void;
  const securityScript = new Promise<void>((resolve) => {
    allowSecurityScript = resolve;
  });
  const attempts: unknown[] = [];
  const account = {
    id: "00000000-0000-4000-8000-000000000123",
    displayName: "QA",
    emailHash: "fixture",
  };
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{id:{initialize(o){this.cb=o.callback},renderButton(el){const b=document.createElement('button');b.textContent='Continue with Google';b.dataset.provider='google';b.style.height='44px';b.onclick=()=>this.cb({credential:'test-credential'});el.append(b)}}}};`,
    })
  );
  await page.route(
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
    async (route) => {
      await securityScript;
      return route.fulfill({
        contentType: "application/javascript",
        body: `window.turnstile={render(el,o){setTimeout(()=>o.callback('test-proof'),20);return 'fixture'},remove(){}};`,
      });
    }
  );
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/google/config")
      return route.fulfill({
        json: { clientId: "1234-fixture.apps.googleusercontent.com", siteKey: "fixture-site" },
      });
    if (path === "/v1/auth/session")
      return route.fulfill({ json: { authenticated: signed, account: signed ? account : null } });
    if (path === "/v1/auth/oauth") {
      attempts.push(route.request().postDataJSON());
      signed = true;
      return route.fulfill({
        json: {
          ok: true,
          account,
          mergedHistory: { merged: false, submissionsCount: 0, currentStreak: 0 },
        },
      });
    }
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/me");
  await page.getByRole("button", { name: "Sign in to OmeTwin" }).click();
  // A slow security script must never hold the Google provider button hostage.
  await expect(page.locator("[data-provider='google']")).toBeVisible();
  await page.locator("[data-provider='google']").click();
  await expect(
    page.getByRole("status").filter({ hasText: "Completing secure sign-in" })
  ).toBeVisible();
  expect(attempts).toEqual([]);
  allowSecurityScript();
  await expect
    .poll(() => attempts)
    .toEqual([{ provider: "google", id_token: "test-credential", turnstile_token: "test-proof" }]);
  await expect(page.getByRole("dialog", { name: "Sign in to OmeTwin" })).toBeHidden();
});

test("private QA confirms age in place and recovers from a failed save", async ({ page }) => {
  let confirmed = false;
  let attempts = 0;
  await page.addInitScript(() => localStorage.setItem("oddly_visit_count", "2"));
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: "qa-account", displayName: "QA" } },
      });
    if (path === "/v1/identity/guest") {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: {} });
      expect(route.request().postDataJSON()).toMatchObject({ age_confirmed: true });
      confirmed = true;
      return route.fulfill({ json: { player_id: "qa-player" } });
    }
    if (path.startsWith("/v1/qa/"))
      return confirmed
        ? route.fulfill({
            json: {
              me: "Player 1",
              day: 1,
              lane: "memes",
              submitted: false,
              locked: false,
              questions: [],
              result: null,
              stamps: [],
              wrapped: [],
            },
          })
        : route.fulfill({
            status: 403,
            json: {
              message: "Complete the age check on Today and sign in with the invited account.",
            },
          });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/qa/00000000-0000-4000-8000-000000000123");
  await page.getByRole("button", { name: "Confirm your age" }).click();
  const gate = page.getByRole("dialog", { name: "Before you play" });
  await gate.getByText(/I confirm that I am/).click();
  await gate.getByRole("button", { name: "Confirm and join private Drop" }).click();
  await expect(gate.getByRole("alert")).toContainText("could not be saved");
  await gate.getByRole("button", { name: "Confirm and join private Drop" }).click();
  await expect(gate).toBeHidden();
  await expect(page.getByText("Play five together")).toBeVisible();
  await page.getByRole("button", { name: "Refresh" }).click();
  expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).not.toBe("none");
});

test("Google account chooser can switch to the alternate method", async ({ page }) => {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{id:{initialize(o){window.fedcm=o.use_fedcm_for_button},renderButton(el,o){const b=document.createElement('button');b.textContent='Google account chooser';b.onclick=o.click_listener;el.append(b)}}}};`,
    })
  );
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/session") return route.fulfill({ json: { authenticated: false } });
    if (path === "/v1/auth/google/config")
      return route.fulfill({ json: { clientId: "fixture", siteKey: null } });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/qa/00000000-0000-4000-8000-000000000123");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("button", { name: "Google account chooser" }).click();
  await page.getByRole("button", { name: "Try alternate sign-in" }).click({ timeout: 15000 });
  await expect
    .poll(() => page.evaluate(() => (window as Window & { fedcm?: boolean }).fedcm))
    .toBe(false);
});
