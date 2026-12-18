import { test, expect } from "@playwright/test";
test("Studio authors a delayed mirror from a blank scene and plays it on the player", async ({
  page,
  baseURL,
}) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start a local Studio build and set STUDIO_TEST_URL");
  test.setTimeout(130000);
  const games = Array.from({ length: 7 }, (_, kind) => ({
    kind,
    title: "Game " + kind,
    hint: "",
    seed: 1,
    art: 0,
    level: 1,
    goal: 20,
  }));
  await page.route("**/v1/**", (r) =>
    r.fulfill({
      json: r.request().url().includes("/admin/studio")
        ? { start: 21000, today: 20000, history: [], stats: [], previous: [], live: games }
        : {},
    })
  );
  await page.route("**/playground-preview*", (r) => r.fulfill({ body: "" }));
  await page.goto(process.env.STUDIO_TEST_URL + "/studio");
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 12000 });
  await press("New scene");
  await press("+ Piece");
  await press("Place at 2,3");
  await page.getByLabel("Name", { exact: true }).fill("Moon");
  await page
    .getByLabel("Player instructions")
    .fill("Move the sun. Wait one turn for its reflection.");
  // Assemble only through the controls available to a creator.
  async function rule(
    event: string,
    op: string,
    target: number,
    source: number,
    delay = 0,
    condition?: [string, number, number]
  ) {
    await press("+ Add rule");
    const row = page
      .locator("div")
      .filter({ has: page.locator("strong", { hasText: /^Rule [0-9]+$/ }) })
      .filter({ has: page.locator("select") })
      .last();
    const choose = (label: string, value: string | number) =>
      row
        .locator("label")
        .filter({ hasText: new RegExp("^" + label) })
        .locator("select")
        .selectOption(String(value));
    const set = async (label: string, value: number) => {
      const n = row.getByLabel(label, { exact: true });
      await n.fill(String(value));
      await n.blur();
    };
    await choose("When", event);
    await choose("Do", op);
    if (op !== "Win") await choose("Target", target);
    if (source !== -1) await choose("Value from", source);
    if (delay) await set("Delay in turns", delay);
    if (condition) {
      await choose("If", condition[0]);
      await choose("Property", condition[1]);
      await set("Compare with", condition[2]);
    }
  }
  await rule("Left", "Subtract", 0, -1);
  await rule("Right", "Add", 0, -1);
  for (const event of ["Left", "Right"]) await rule(event, "Reflect", 2, 0, 1);
  await rule("Wait", "Set", 12, 0, 0, [">", 15, 1]);
  await rule("Wait", "Add", 12, 2);
  await rule("Wait", "Win", 0, 0, 0, ["=", 12, 4]);
  const paths = [["Left", "Left"], ["Left"], ["Left", "Right"], ["Right"], ["Right", "Right"]];
  for (const steps of paths) {
    await press("Debug from start");
    for (const key of steps) await press(key);
    await press("Back");
    await press("Step");
    await press("Wait");
    await page.getByRole("button", { name: /Record win/ }).click();
  }
  const source = await page.locator("iframe[title='Playable unranked puzzle']").getAttribute("src");
  const hash = source!.slice(source!.indexOf("#"));
  const game = JSON.parse(decodeURIComponent(hash.slice(1)));
  expect(game.proofs).toEqual([
    [0, 0, 4],
    [0, 4],
    [0, 1, 4],
    [1, 4],
    [1, 1, 4],
  ]);
  await page.unroute("**/playground-preview*");
  await page.goto(baseURL + "/playground-preview" + hash);
  await press("Right");
  await press("Wait");
  await expect(page.getByText(/Solved.*Club/)).toBeVisible();
});
