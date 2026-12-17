import { test, expect } from "@playwright/test";

test("finishes the seven guest puzzles and Mind flip without a ranked write", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(100000);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/v1/tickets") && r.method() === "POST") writes.push(r.url());
  });
  await page.route("**/v1/**", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  const gate = page.getByRole("dialog", { name: "Before you play" });
  await gate.getByText(/I confirm that I am/).click({ timeout: 12000 });
  await gate.getByRole("button", { name: /Continue/ }).click({ timeout: 5000 });
  const open = page.getByRole("button", { name: "Explore the paper tickets" });
  await expect(open).toBeVisible({ timeout: 20000 });
  // Use a fixed shuffle for the local practice deck only.
  await page.evaluate(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView | null>(arr: T): T =>
      arr instanceof Uint8Array && arr.length === 24
        ? arr
        : arr === null
          ? arr
          : (random(arr) as T);
  });
  await open.click({ timeout: 7000 });
  const dialog = page.getByRole("dialog", { name: "Hidden Twin" });
  const press = async (name: string | RegExp) => {
    const b = dialog.getByRole("button", { name, exact: typeof name === "string" });
    if (isMobile) await b.tap({ timeout: 5000 });
    else await b.click({ timeout: 5000 });
  };
  for (const day of ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN", "BONUS"]) {
    await press("All 8 games");
    await press(new RegExp(day));
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBeTruthy();
    switch (day) {
      case "MON":
        await press("Check my print");
        await expect(dialog.getByRole("status")).toBeVisible();
        for (let i = 1; i <= 4; i++) for (let j = 0; j < 3; j++) await press("Turn scrap " + i);
        await press("Check my print");
        break;
      case "TUE":
        await press("Sun");
        await press("Rain");
        await press("Check my pair");
        break;
      case "WED":
        for (const slider of await dialog.getByRole("slider").all())
          await slider.press("ArrowRight");
        await press("Turn ↻");
        await press("Check my print");
        break;
      case "THU":
        for (const name of ["Moon", "Club", "Sun", "Heart", "Star", "Moon"]) await press(name);
        break;
      case "FRI":
        await press(/Fox 1/);
        await press(/Fox 4/);
        break;
      case "SAT":
        await press("Inspect sketch 1");
        await press("Fox");
        break;
      case "SUN":
        await press("Moon");
        await press("Heart");
        await press("Club");
        break;
      case "BONUS":
        await press("Start the clock");
        for (let i = 0; i < 8; i++) await press(i % 2 ? "Triangle" : "Circle");
        await expect(dialog.getByText(/8\/8 correct/)).toBeVisible();
    }
    if (day !== "BONUS") await expect(dialog.getByText("You found it!")).toBeVisible();
  }
  expect(writes).toEqual([]);
});
