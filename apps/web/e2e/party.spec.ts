import { expect, test } from "@playwright/test";
import { inkCutouts, replayProject } from "@oddly/shared/engine";

test.use({ reducedMotion: "reduce" });

test("an eight-seat party races a moving-ink course using mouse or touch", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 800 });
  const id = "00000000-0000-4000-8000-000000000093", project = "00000000-0000-4000-8000-000000000094";
  const course = inkCutouts();
  let phase = "lobby", opens = 0, closes = 0, proofCount = 0;
  const finishes = [{ seat: 1, ms: 3900, place: 1, points: 100 }, { seat: 8, ms: 5700, place: 2, points: 90 }];
  const state = () => ({ id, kind: "friends", phase, host: true, seat: 1, capacity: 8, expires: Date.now() + 120000,
    now: Date.now(), match: 1, next: 1, members: Array.from({ length: 8 }, (_, i) => ({ seat: i + 1, name: `Seat ${i + 1}`, host: i === 0, ready: true, online: true })),
    waitingSeats: [], marks: [], archives: [], current: phase === "lobby" ? null : {
      game: "race", match: 1, round: 1, opens, closes, status: phase === "play" ? "open" : "sealed",
      eligible: true, submitted: !!proofCount, players: 8, name: course.name, prompt: "Finish the same course before the other seats.",
      options: [], result: phase === "reveal" ? { shared: null, scores: finishes, unfinished: [2, 3, 4, 5, 6, 7] } : null,
    },
  });
  await page.route("**/v1/auth/session", (route) => route.fulfill({ json: { authenticated: true, account: { id: "party-race-test" } } }));
  await page.route(/\/v1\/parties(?:\/|$)/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/races")) return route.fulfill({ json: { games: [{ id: project, name: course.name }] } });
    if (path.endsWith("/race")) return route.fulfill({ json: { document: course, match: 1, round: 1 } });
    if (route.request().method() === "POST") {
      const { action, ticks, inputs, project: selected } = route.request().postDataJSON();
      if (action === "start") {
        expect(selected).toBe(project);
        phase = "play"; opens = Date.now() - 100; closes = opens + 60000;
      } else if (action === "finish-race") {
        const result = replayProject(course, { role: 0, ticks, inputs });
        expect(result.valid && result.frame?.result?.win).toBe(true);
        proofCount++;
        phase = "reveal";
      }
    }
    return route.fulfill({ json: state() });
  });
  await page.goto(`/games/party?room=${id}`);
  await expect(page.getByText("8/8 seats")).toBeVisible();
  await page.getByLabel("Game to play").selectOption("race");
  await expect(page.getByLabel("Workshop course")).toHaveValue(project);
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Draw moving shapes" }).click();
  const board = page.getByRole("img", { name: "Party race board" });
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  const path = [[360, 105], [408, 128], [399, 164], [366, 146], [360, 105]]
    .map(([x, y]) => ({ x: box.x + box.width * x! / 800, y: box.y + box.height * y! / 500 }));
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [path[0]!] });
    for (const point of path.slice(1)) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(path[0]!.x, path[0]!.y);
    await page.mouse.down();
    for (const point of path.slice(1)) await page.mouse.move(point.x, point.y);
    await page.mouse.up();
  }
  await expect(page.getByText("#1 Seat 1 · 100 points · 3.900 s")).toBeVisible();
  await expect(page.getByText("Seat 7 · Did not finish")).toBeVisible();
  expect(proofCount).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("an invite opened from the party desk fills the code without a reload", async ({ page }) => {
  await page.route("**/v1/parties", route => route.fulfill({json:{rooms:[],capacity:6,hour:21,reminder:false}}));
  await page.goto("/games/party");
  const request = page.getByRole("button", { name: "Request a seat" });
  await expect(request).toBeDisabled();
  await page.evaluate(() => { location.hash = "#invite=" + "a".repeat(32); });
  await expect(request).toBeEnabled();
  await expect(page.getByLabel("Invitation code or link")).toHaveValue("a".repeat(32));
});

test("a private room reveals sealed picks and downloads a consented scorecard", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  const id = "00000000-0000-4000-8000-000000000091";
  let phase = "lobby",
    waiting = true,
    ready = false,
    submitted = false,
    sharing = false;
  const round = () => ({
    game: "cohesion",
    match: 1,
    round: 1,
    opens: Date.now() - 1000,
    closes: Date.now() + 30000,
    status: phase === "play" ? "open" : "sealed",
    eligible: true,
    submitted,
    sealed: submitted ? 1 : 0,
    players: 2,
    name: "Same Page",
    prompt: "Pick a late-night snack.",
    options: ["Popcorn", "Toast"],
    flash: null,
    predicts: null,
    live: null,
    result: phase === "reveal" ? { shared: 100, played: 2, scores: [], solution: null } : null,
  });
  const room = () => ({
    id,
    kind: "friends",
    phase,
    host: true,
    seat: 1,
    capacity: 6,
    expires: Date.now() + 120000,
    now: Date.now(),
    match: 1,
    next: phase === "lobby" ? 1 : 2,
    sharing,
    shareReady: sharing,
    rematch: false,
    members: [
      { seat: 1, name: "Seat 1", host: true, online: true, ready },
      ...(!waiting ? [{ seat: 2, name: "Seat 2", host: false, online: true, ready: true }] : []),
    ],
    waitingSeats: waiting ? [2] : [],
    current: phase === "lobby" ? null : round(),
    marks: [],
    archives: [],
    scorecard:
      phase === "finished"
        ? { match: 1, rounds: 1, scores: [{ seat: 1, points: 100, rounds: 1, fastest: null }] }
        : null,
  });
  await page.route("**/v1/parties**", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        json: route.request().url().endsWith(id)
          ? room()
          : { rooms: [], capacity: 6, hour: 21, reminder: false },
      });
      return;
    }
    const body = route.request().postDataJSON();
    switch (body.action) {
      case "create":
        await route.fulfill({ json: { id, token: "a".repeat(32) } });
        return;
      case "approve":
        waiting = false;
        break;
      case "ready":
        ready = body.enabled;
        break;
      case "start":
        phase = "play";
        break;
      case "answer":
        expect(body.choice).toBe(0);
        submitted = true;
        break;
      case "finish":
        phase = "finished";
        break;
      case "share":
        sharing = body.enabled;
        break;
      default:
        throw new Error(`Unexpected party action: ${body.action}`);
    }
    await route.fulfill({ json: room() });
  });
  await page.goto("/games/party");
  await page.getByRole("button", { name: "Create Friends Room" }).click();
  await expect(page.getByRole("heading", { name: "Friends Room" })).toBeVisible();
  await page.getByRole("button", { name: "Approve Seat 2" }).click();
  await page.getByRole("button", { name: "Mark ready" }).click();
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Popcorn" }).click();
  await page.getByRole("button", { name: "Seal my pick" }).click();
  await expect(page.getByText("Pick sealed. Waiting for your table.")).toBeVisible();
  phase = "reveal";
  await expect(page.getByRole("heading", { name: "The reveal" })).toBeVisible();
  await expect(page.getByText("100/100")).toBeVisible();
  await page.getByRole("button", { name: "Finish game" }).click();
  await expect(page.getByRole("heading", { name: "Party scorecard" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download scorecard" })).toHaveCount(0);
  await page.getByRole("button", { name: "Allow anonymous scorecard" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download scorecard" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("ometwin-party.png");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
});
