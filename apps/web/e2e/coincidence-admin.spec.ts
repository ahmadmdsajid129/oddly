import { expect, test } from "@playwright/test";

test("Mission Control filters question metadata and reviews contextual ML decisions", async ({
  page,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start the local admin production build");
  const root = process.env.STUDIO_TEST_URL!;
  const questions = [
    {
      id: "one",
      prompt: "Your friend sends a movie",
      option_a: "Watch",
      option_b: "Save",
      status: "draft",
      reserve: false,
      language: "en",
      topic: "Movies",
      seen: 0,
      reserved: 0,
    },
    {
      id: "two",
      prompt: "Your buddy sends a film",
      option_a: "Watch",
      option_b: "Save",
      status: "approved",
      reserve: false,
      language: "en",
      topic: "Movies",
      seen: 0,
      reserved: 0,
    },
    {
      id: "three",
      prompt: "आज का खेल कैसा था",
      option_a: "अच्छा",
      option_b: "कठिन",
      status: "approved",
      reserve: false,
      language: "hi",
      topic: "Games",
      seen: 0,
      reserved: 0,
    },
  ];
  let imported: unknown;
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if(url.pathname==="/v1/admin/ops/chat-reports")return route.fulfill({json:{cases:[]}});
    if (url.pathname === "/v1/admin/coincidence") {
      const status = url.searchParams.get("status") ?? "all";
      const language = url.searchParams.get("language") ?? "all";
      const topic = url.searchParams.get("topic") ?? "all";
      return route.fulfill({
        json: {
          questions: questions.filter(
            (q) =>
              (status === "all" || q.status === status) &&
              (language === "all" || q.language === language) &&
              (topic === "all" || q.topic === topic)
          ),
          topics: ["Movies", "Games"],
          inventory: { available: 500, english: 500, low: 0, critical: 0, projected: 0 },
          hasMore: false,
        },
      });
    }
    if (url.pathname === "/v1/admin/coincidence/similar/one")
      return route.fulfill({
        json: { similar: [{ id: "two", prompt: questions[1]!.prompt, score: 0.8 }] },
      });
    if (url.pathname === "/v1/admin/coincidence/import") {
      imported = route.request().postDataJSON();
      return route.fulfill({ json: { added: 1, duplicates: 0 } });
    }
    if (url.pathname === "/v1/admin/ops/chat-violations")
      return route.fulfill({
        json: {
          cases: [
            {
              account_id: "qa",
              request_id: "qa-hold",
              category: "contextual_risk",
              review_status: "pending",
              created_at: "2026-12-21T10:00:00Z",
              strikes: 0,
              muted_until: null,
              banned: false,
            },
          ],
          model: {
            version: "coincidence-moderation-fixture",
            evaluation: { evaluationExamples: 33, evaluation: { tp: 19, fp: 1, tn: 13, fn: 0 } },
          },
          feedback: { pending: 1, confirmed: 0, reversed: 0 },
        },
      });
    if (url.pathname === "/v1/admin/ops/chat-violations/review")
      return route.fulfill({
        json: {
          evidence: {
            model: { version: "coincidence-moderation-fixture", category: "abuse", risk: 0.9 },
          },
        },
      });
    return route.fulfill({ json: {} });
  });
  await page.goto(root + "/coincidence");
  await expect(page.getByRole("heading", { name: "Final Coincidence Questions" })).toBeVisible();
  await page.getByRole("button", { name: "Check similar" }).click();
  await expect(page.getByText("Your buddy sends a film · 80% concept overlap")).toBeVisible();
  await page.getByRole("combobox", { name: "Filter", exact: true }).selectOption("approved");
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("hi");
  await expect(page.getByText("आज का खेल कैसा था")).toBeVisible();
  await expect(page.getByText("Your buddy sends a film", { exact: true })).toHaveCount(0);
  await page
    .locator("#question-import")
    .fill(
      "prompt,a,b,reserve,language,topic\nYour new notebook?,Draw,Write,true,hinglish,Creativity"
    );
  await page.getByRole("button", { name: "Import drafts" }).click();
  await expect(page.getByText("1 drafts added · 0 duplicates skipped")).toBeVisible();
  expect(imported).toEqual([
    {
      prompt: "Your new notebook?",
      a: "Draw",
      b: "Write",
      reserve: true,
      language: "hinglish",
      topic: "Creativity",
    },
  ]);
  await page.goto(root + "/moderation");
  await expect(page.getByText(/Local model coincidence-moderation-fixture/)).toBeVisible();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByLabel("Audit reason").fill("Isolated QA review");
  await page.getByRole("button", { name: "reveal", exact: true }).click();
  await expect(page.locator("pre")).toContainText("coincidence-moderation-fixture");
});
