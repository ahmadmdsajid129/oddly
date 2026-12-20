import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("My Orbits handles incoming Keeps, partial failure, real chat state and daily Waves", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(100000);
  await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
  const day = "2026-12-18",
    p = "00000000-0000-4000-8000-000000000001",
    q = "00000000-0000-4000-8000-000000000002";
  const requests = [
    {
      id: "request-a",
      drop_date: day,
      similarity_snapshot: 0.8,
      region: "India",
      age_band: "25-34",
      created_at: day + "T01:30:00Z",
      expires_at: "2026-12-20T01:30:00Z",
      lane_slug: "memes",
    },
    {
      id: "request-b",
      drop_date: day,
      similarity_snapshot: 1,
      region: "Germany",
      age_band: "18-24",
      created_at: day + "T01:30:00Z",
      expires_at: "2026-12-20T01:30:00Z",
      lane_slug: "everyday",
    },
  ];
  const base = {
    orbit_id: p,
    status: "active",
    started_on: day,
    co_streak_current: 0,
    co_streak_best: 0,
    last_co_date: null,
    chat_state: "closed",
    lane_slug: "memes",
    partner: { region: "India", age_band: "25-34" },
  };
  const orbits = [{ ...base, chat_state: "chat_ready", co_streak_current: 4, co_streak_best: 5 }];
  let failed = true,
    sent = false;
  const messages: Array<{
    id: string;
    sequence: string;
    from_me: boolean;
    expression_key: string;
    kind: string;
    body: string | null;
    created_at: string;
    read: boolean;
  }> = [];
  let level = 0;
  let picks: { answer: number; guess: number } | null = null;
  let releaseLive!: () => void;
  let releaseSecond!: () => void;
  const liveFrame = new Promise<void>((resolve) => {
    releaseLive = resolve;
  });
  const secondFrame = new Promise<void>((resolve) => {
    releaseSecond = resolve;
  });
  let liveRequests = 0;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/chat/live-token")
      return route.fulfill({ json: { token: "fixture", url: "/v1/chat/live" } });
    if (path === "/v1/chat/live") {
      if (++liveRequests > 2) return route.fulfill({ status: 503, json: {} });
      return (liveRequests === 1 ? liveFrame : secondFrame).then(() =>
        route.fulfill({
          contentType: "text/event-stream",
          body: `data: {"kind":"connected"}\n\ndata: ${JSON.stringify({ kind: "message", orbitId: q })}\n\n`,
        })
      );
    }
    if (path === "/v1/auth/session")
      return route.fulfill({
        json: { authenticated: true, account: { id: p, displayName: "QA" } },
      });
    if (path === "/v1/keeps/incoming")
      return route.fulfill({ json: { ok: true, incoming: requests } });
    if (path === "/v1/orbits")
      return failed
        ? route.fulfill({ status: 503, json: { message: "Try again" } })
        : route.fulfill({ json: { ok: true, orbits, max_active: 3 } });
    if (path.startsWith("/v1/keeps/") && path.endsWith("/respond")) {
      const id = path.split("/")[3];
      const i = requests.findIndex((r) => r.id === id);
      if (i >= 0) requests.splice(i, 1);
      const action = route.request().postDataJSON().decision;
      if (action === "accept") orbits.push({ ...base, orbit_id: q });
      return route.fulfill({ json: { ok: true, decision: action, orbit_id: q } });
    }
    if (path === "/v1/orbits/" + q)
      return route.fulfill({
        json: {
          ok: true,
          orbit: {
            ...base,
            id: q,
            can_express_today: !sent,
            today_expressions: sent
              ? [
                  {
                    id: "exp",
                    is_from_me: true,
                    expression_key: "wave_hand",
                    created_at: day + "T05:00:00Z",
                  },
                ]
              : [],
          },
        },
      });
    if (path.endsWith("/express")) {
      sent = true;
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith("/doors")) return route.fulfill({ status: 503, json: {} });
    if (path.endsWith("/conversation")) {
      if (route.request().method() === "POST") {
        const c = route.request().postDataJSON();
        if (c.action === "send")
          messages.push({
            id: "msg-" + messages.length,
            sequence: String(messages.length + 1),
            from_me: true,
            expression_key: c.value,
            kind: c.kind,
            body:
              c.kind === "phrase"
                ? "Glad we found each other!"
                : c.kind === "text"
                  ? c.value
                  : null,
            created_at: day + "T05:00:00Z",
            read: false,
          });
        if (c.action === "coincidence") {
          expect(c.consent).toBe(true);
          picks = { answer: c.answer, guess: c.guess };
          level = 2;
        }
      }
      return route.fulfill({
        json: {
          ok: true,
          level,
          shared: level > 0,
          qualifying: false,
          chatReady: level === 2,
          released: true,
          consent: level === 2,
          peerConsent: true,
          partner: { nickname: "Twin #ABCD", region: "IN" },
          coincidence: {
            question: "Pick a sound for the journey",
            options: ["Rain", "Train"],
            mine: picks,
            peerSubmitted: true,
            theirs: picks ? { answer: 0, guess: 0 } : null,
            complete: !!picks,
            hits: picks ? Number(picks.guess === 0) + Number(picks.answer === 0) : null,
          },
          coStreak: 0,
          bestStreak: 0,
          targetDays: 3,
          restricted: false,
          phrases: { hello: "Glad we found each other!" },
          unread: 0,
          hasMore: false,
          messages,
        },
      });
    }
    if (path.includes("/discovery/"))
      return route.fulfill({ json: { games: [], wrapped: [], stamps: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/orbit");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByText("Could not load your Orbits.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep Twin" })).toHaveCount(2);
  failed = false;
  await page.getByRole("button", { name: "Retry Orbits" }).click();
  await expect(page.getByText("Chat ready", { exact: true })).toBeVisible();
  for (const width of isMobile ? [320, 390, 430] : [768, 1366, 1908]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await page.getByRole("button", { name: "Keep Twin" }).first().click();
  await expect(
    page.getByRole("region", { name: "Incoming Keep requests" }).locator("article")
  ).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Not now" })).toBeEnabled();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Your inbox is quiet")).toBeVisible();
  await expect(page.getByRole("link", { name: /Your Twin/ })).toHaveCount(2);
  const audit = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual(
    []
  );
  await page.screenshot({
    path: "test-results/orbits-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await page.locator('a[href="/orbit/' + q + '"]').click();
  const conversation = page.locator("#conversation");
  await expect(conversation.getByText("Twin #ABCD")).toBeVisible();
  await expect(conversation.getByText("India", { exact: true })).toBeVisible();
  await expect(conversation.getByText("The Final Coincidence")).toBeVisible();
  await expect(conversation.getByLabel("Message", { exact: true })).toBeDisabled();
  await conversation.getByRole("button", { name: "Train", exact: true }).first().click();
  await conversation.getByRole("button", { name: "Train", exact: true }).last().click();
  await conversation.getByRole("button", { name: /Seal picks/ }).click();
  await expect(conversation.getByText("A Little Unexpected")).toBeVisible();
  await conversation.getByLabel("Message", { exact: true }).fill("Hello from the chat!");
  await conversation.getByRole("button", { name: "Send message" }).click();
  await expect(conversation.getByLabel("Conversation messages")).toContainText(
    "Hello from the chat!"
  );
  messages.push({
    id: "incoming-live",
    sequence: String(messages.length + 1),
    from_me: false,
    expression_key: "text",
    kind: "text",
    body: "Instant note from Twin",
    created_at: day + "T05:01:00Z",
    read: false,
  });
  releaseLive();
  // The recovery poll is twelve seconds; this must arrive via the live event.
  await expect(conversation.getByLabel("Conversation messages")).toContainText(
    "Instant note from Twin",
    { timeout: 5000 }
  );
  await page.screenshot({
    path: "test-results/conversation-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
  });
  await page.getByRole("button", { name: "Play together" }).click();
  releaseSecond();
  await expect(page.getByText("A note from your Twin")).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole("link", { name: /Open conversation/ })).toHaveAttribute(
    "href",
    `/orbit/${q}#conversation`
  );
  await page.getByRole("button", { name: "Dismiss chat notification" }).click();
  await expect(page.getByRole("button", { name: "Send Wave" })).toBeVisible();
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  const waves = page.getByRole("button", {
    name: /^Send (Wave|Sparkle|Nod|Coffee|High five|Eyes)$/,
  });
  await expect(waves).toHaveCount(6);
  expect(
    await waves.evaluateAll((nodes) =>
      nodes.every(
        (el) => el.getBoundingClientRect().width >= 44 && el.getBoundingClientRect().height >= 44
      )
    )
  ).toBe(true);
  await page.getByRole("button", { name: "Send Wave" }).click();
  await expect(page.getByText("Expressed today!")).toBeVisible();
  await page.getByRole("button", { name: "Our story" }).click();
  await expect(page.getByText("You · Wave")).toBeVisible();
  await page.screenshot({
    path: "test-results/orbit-detail-" + (isMobile ? "mobile" : "desktop") + ".png",
    scale: "css",
    fullPage: true,
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  expect(errors).toEqual([]);
});

test("guest sees sign-in prompt and no fabricated Orbit statistics", async ({ page }) => {
  await page.route("**/v1/**", (r) => r.fulfill({ json: {} }));
  await page.goto("/orbit");
  const skip = page.getByRole("button", { name: /Skip OmeTwin/ });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your connections" })).toHaveCount(0);
});
