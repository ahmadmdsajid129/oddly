import { test, expect } from "@playwright/test";

test("friends share a private link, replay five picks, and reveal the result", async ({
  page,
  browser,
  isMobile,
}) => {
  const id = "00000000-0000-4000-8000-000000000001",
    token = "a".repeat(43);
  const drop = { id, lane: "everyday", date: "2026-12-12" };
  const questions = Array.from({ length: 5 }, (_, i) => ({
    id: `question-${i}`,
    order: i + 1,
    type: "text",
    format: "pick1",
    payload: {
      prompt: `Pick ${i + 1}`,
      options: [
        { label: "Tea", value: "a" },
        { label: "Coffee", value: "b" },
      ],
    },
  }));
  let state = "waiting";
  let dropOpen = true;
  const result = {
    score: 100,
    exact: 5,
    rows: questions.map((q) => ({
      question: q.payload.prompt,
      yours: "Tea",
      theirs: "Tea",
      similarity: 100,
    })),
  };
  const errors: string[] = [];
  const guestContext = await browser.newContext({
    viewport: { width: isMobile ? 320 : 1280, height: 800 },
    isMobile,
  });
  const guest = await guestContext.newPage();
  async function setup(p: typeof page, side: "owner" | "guest") {
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
    await p.route("**/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      const detail = () => ({
        ...drop,
        role: side,
        status: state,
        expires: "2026-12-27T00:00:00Z",
        saved: false,
        questions: side === "guest" && state === "playing" && !dropOpen ? questions : [],
        replay_after: side === "guest" && state === "playing" && dropOpen ? new Date(Date.now() + 3600000).toISOString() : null,
        result: state === "complete" ? result : null,
      });
      if (path === "/v1/auth/session")
        return route.fulfill({
          json: { authenticated: true, account: { id: side, displayName: side } },
        });
      if (path === "/v1/friends" && method === "POST")
        return route.fulfill({ json: { id, token } });
      if (path === "/v1/friends")
        return route.fulfill({ json: { drops: [drop], comparisons: [] } });
      if (path === "/v1/friends/open") {
        if (route.request().postDataJSON().accept) {
          state = "playing";
          return route.fulfill({ json: detail() });
        }
        return route.fulfill({
          json: { ...drop, status: "invited", expires: "2026-12-27T00:00:00Z" },
        });
      }
      if (path === `/v1/friends/${id}`) {
        if (method === "POST") {
          expect(route.request().postDataJSON().answers).toHaveLength(5);
          state = "complete";
        }
        return route.fulfill({ json: detail() });
      }
      return route.fulfill({ json: {} });
    });
  }
  try {
    await setup(page, "owner");
    await setup(guest, "guest");
    await page.goto("/friends");
    await page.getByRole("button", { name: "Invite friend" }).click();
    const invite = page.getByRole("textbox", { name: "Private invitation link" });
    await expect(invite).toHaveValue(new RegExp(`#invite=${token}$`));
    await guest.goto(await invite.inputValue());
    await expect(guest.getByText("A friend sealed five picks for you.")).toBeVisible();
    await expect(guest.getByText("Tea", { exact: true })).toHaveCount(0);
    await guest.getByRole("button", { name: "Accept private invitation" }).click();
    await expect(guest.getByRole("heading", { name: "This Drop is still open" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Play the private five" })).toHaveCount(0);
    dropOpen = false;
    await guest.getByRole("button", { name: "Check again" }).click();
    await guest.getByRole("button", { name: "Play the private five" }).click();
    for (let i = 1; i <= 5; i++) {
      await expect(guest.getByText(`Pick ${i}`, { exact: true })).toBeVisible();
      await guest.getByRole("button", { name: "Tea", exact: true }).click();
    }
    await guest.getByRole("button", { name: "Reveal our comparison" }).click();
    await expect(guest.getByText("100%", { exact: true })).toBeVisible();
    await expect(guest.getByText("Two minds, five coincidences!")).toBeVisible();
    await expect
      .poll(() => guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      .toBe(true);
    await page.reload();
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await guestContext.close();
  }
});
