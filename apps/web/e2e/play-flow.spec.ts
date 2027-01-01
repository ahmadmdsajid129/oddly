import { test, expect, type Page } from "@playwright/test";

const dropId = "00000000-0000-4000-8000-000000000021";
const playerId = "00000000-0000-4000-8000-000000000022";
const questions = [
  {
    type: "text",
    payload: {
      prompt: "Choose a snack",
      options: [
        { label: "Always cold pizza", value: "pizza" },
        { label: "Popcorn", value: "popcorn" },
      ],
    },
  },
  { type: "number", payload: { prompt: "Pick a number", min: 1, max: 50 } },
  { type: "colour", payload: { prompt: "Choose a colour" } },
  {
    type: "image",
    payload: {
      prompt: "Pick a meal",
      illustrations: [
        { label: "Instant Ramen", value: "ramen", illustration_key: "market-sweets" },
        { label: "Pancakes", value: "pancakes", illustration_key: "path-chai" },
      ],
    },
  },
  {
    type: "word",
    payload: {
      prompt: "What matters?",
      max_selections: 3,
      chips: ["Loyalty", "Humour", "Honesty", "Patience"].map((label) => ({
        label,
        value: label.toLowerCase(),
      })),
    },
  },
].map((question, index) => ({ ...question, id: "question-" + index, order: index + 1 }));

async function fixture(page: Page) {
  const submissions: Array<{
    answers: Array<{ question_id: string; type: string; value: unknown }>;
  }> = [];
  const identities: string[] = [];
  let outcome: "waiting" | "unmatched" = "waiting";
  await page.route("**/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/lanes") {
      return route.fulfill({
        json: {
          lanes: [
            {
              id: "everyday",
              slug: "everyday",
              name: "Everyday",
              name_key: "lane.everyday.name",
              description: "Daily choices",
              description_key: "lane.everyday.description",
              accent_token: "violet",
              icon_key: "sparkles",
              status: "open",
              sort_order: 1,
              formats_allowed: ["pick1"],
              age_rating: "18+",
              text_enabled: false,
              super_twin_enabled: true,
              players_today: 300,
            },
          ],
        },
      });
    }
    if (url.pathname === "/v1/drop/today") {
      return route.fulfill({
        json: {
          id: dropId,
          status: "live",
          closes_at: new Date(Date.now() + 3600000).toISOString(),
          questions,
        },
      });
    }
    if (url.pathname === "/v1/identity/guest") {
      identities.push(url.pathname);
      return route.fulfill({ json: { player_id: playerId } });
    }
    if (url.pathname === "/v1/submissions") {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({
        json: { submission_id: "submission-1", match_status: "waiting", match: null, oddness: null },
      });
    }
    if (url.pathname === "/v1/results/" + dropId) {
      return route.fulfill({ json: { submission_id: "submission-1", match_status: outcome, match: null, oddness: null } });
    }
    if (url.pathname === "/v1/discovery/drop/" + dropId) {
      return route.fulfill({ json: { games: [], wrapped: [], stamps: [] } });
    }
    return route.fulfill({ json: {} });
  });
  return { submissions, identities, closeWithoutTwin: () => { outcome = "unmatched"; } };
}

test.describe("OmeTwin guest play and age gate", () => {
  test("seals all five formats and offers Friend Compare after pairing without a Twin", async ({
    page,
  }) => {
    const { submissions, closeWithoutTwin } = await fixture(page);
    await page.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
    await page.goto("/");
    await expect(page.locator("h1")).toContainText(/Wait.*you too\?/);
    const gate = page.getByRole("dialog", { name: "Before you play" });
    await gate.getByText(/I confirm that I am/).click();
    await gate.getByRole("button", { name: /Continue/ }).click();
    await page.getByRole("button", { name: /Answer today's five/ }).click();

    await page.getByRole("button", { name: /Always cold pizza/i }).click();
    await page.getByRole("button", { name: "Confirm Number" }).click();
    await page.getByRole("radio", { name: /Mint swatch/ }).click();
    await page.getByRole("button", { name: /Instant Ramen/i }).click();
    for (const mark of ["Loyalty", "Humour", "Honesty"]) {
      await page.getByRole("button", { name: mark, exact: true }).click();
    }
    await expect(page.getByText("Review your five picks", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Seal my five picks" }).click();
    await expect(page.getByRole("heading", { name: "Your five are sealed" })).toBeVisible();
    await expect(page.getByText(/Final pairing starts at 7 AM IST/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Closest so far" })).toHaveCount(0);
    expect(submissions).toHaveLength(1);
    expect(submissions[0]!.answers.map((answer) => answer.type)).toEqual([
      "text",
      "number",
      "colour",
      "image",
      "word",
    ]);
    closeWithoutTwin();
    await page.getByRole("button", { name: "Back to lanes" }).click();
    await page.getByRole("button", { name: "View result" }).click();
    await expect(page.getByRole("heading", { name: "No mutual Twin this Drop" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Compare with a friend" })).toHaveAttribute("href", "/friends");
    await expect(page.getByRole("button", { name: /Keep this Twin/i })).toHaveCount(0);
  });

  test("under-18 gate blocks guest creation", async ({ page }) => {
    const { identities } = await fixture(page);
    await page.goto("/");
    await page
      .getByRole("dialog", { name: "Before you play" })
      .getByRole("button", { name: /I am under 18/i })
      .click();
    await expect(page.getByText("Thanks for visiting OmeTwin")).toBeVisible();
    await expect(page.getByText(/No age confirmation or game answers were submitted/)).toBeVisible();
    expect(identities).toEqual([]);
  });
});
