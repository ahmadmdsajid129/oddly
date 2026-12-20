import { test, expect, type Page } from "@playwright/test";
import {
  DUO_LABELS,
  DUO_SYMBOLS,
  duoKind,
  duoPuzzle,
  duoResult,
  shortestCircuit,
  type DuoPuzzle,
  type DuoResult,
  type DuoInput,
} from "@oddly/shared/duo";

test("two asynchronous Twins solve each Duo game and open a private rematch", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(110000);
  const orbit = "00000000-0000-4000-8000-000000000091",
    today = 21000,
    errors: string[] = [];
  type Board = {
    id: string;
    day: number;
    round: number;
    puzzle: DuoPuzzle;
    inputs: [DuoInput | null, DuoInput | null];
    result: DuoResult | null;
    rematch: [boolean, boolean];
  };
  const states = new Map<string, Board>();
  const board = (day: number, round = 0) => {
    const key = `${day}:${round}`;
    let value = states.get(key);
    if (!value) {
      value = {
        id: key,
        day,
        round,
        puzzle: duoPuzzle(duoKind(day), day * 7 + round),
        inputs: [null, null],
        result: null,
        rematch: [false, false],
      };
      states.set(key, value);
    }
    return value;
  };
  const otherContext = await browser.newContext({
    viewport: { width: isMobile ? 320 : 1280, height: 800 },
    isMobile,
    hasTouch: isMobile,
  });
  const other = await otherContext.newPage();
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  function data(b: Board, side: number) {
    return {
      id: b.id,
      day: b.day,
      round: b.round,
      today,
      earliest: today - 90,
      kind: b.puzzle.kind,
      side,
      part: b.puzzle.parts[side],
      mine: b.inputs[side],
      partnerReady: b.inputs[1 - side] !== null,
      result: b.result,
      completedAt: b.result ? new Date().toISOString() : null,
      onTime: !!b.result && b.day === today && b.round === 0,
      history: [...states.values()].map((x) => ({
        day: x.day,
        round: x.round,
        kind: x.puzzle.kind,
        score: x.result?.score ?? null,
        on_time: x.day === today && x.round === 0 && !!x.result,
        mineReady: x.inputs[side] !== null,
        partnerReady: x.inputs[1 - side] !== null,
      })),
      streak: 0,
      dailyFinishes: 0,
      rematch:
        b.round === 0 && b.result
          ? {
              available: !states.has(`${b.day}:1`),
              mine: b.rematch[side],
              theirs: b.rematch[1 - side],
              ready: states.has(`${b.day}:1`),
              expires: new Date(Date.now() + 86400000).toISOString(),
            }
          : null,
    };
  }
  async function setup(p: Page, side: number) {
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem("oddly_push_prompt_dismissed", "true"));
    await p.route("**/v1/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/v1/auth/session")
        return route.fulfill({
          json: {
            authenticated: true,
            account: { id: `duo-user-${side}`, displayName: `Twin ${side}` },
          },
        });
      if (url.pathname === `/v1/orbits/${orbit}/duo`) {
        if (route.request().method() === "POST") {
          const cmd = route.request().postDataJSON(),
            b = board(cmd.day, cmd.round ?? 0);
          if (cmd.action === "submit") {
            b.inputs[side] = cmd.input;
            if (b.inputs[0] && b.inputs[1])
              b.result = duoResult(b.puzzle, b.inputs[0], b.inputs[1]);
            return route.fulfill({ json: data(b, side) });
          }
          b.rematch[side] = cmd.enabled;
          if (b.rematch.every(Boolean)) return route.fulfill({ json: data(board(b.day, 1), side) });
          return route.fulfill({ json: data(b, side) });
        }
        return route.fulfill({
          json: data(
            board(
              Number(url.searchParams.get("day") ?? today),
              Number(url.searchParams.get("round") ?? 0)
            ),
            side
          ),
        });
      }
      return route.fulfill({ json: {} });
    });
  }
  async function play(p: Page, b: Board, side: 0 | 1, reload = false) {
    const puzzle = b.puzzle;
    if (puzzle.kind === "circuit") {
      const path = shortestCircuit(puzzle.parts[side]);
      for (const [i, cell] of path.slice(1).entries()) {
        await p.getByRole("button", { name: new RegExp(`^Cell ${cell + 1}(?: |$)`) }).click();
        if (i === 0 && reload) {
          await p.reload();
          await expect(p.getByText("2 linked squares")).toBeVisible();
        }
      }
    } else if (puzzle.kind === "mirror") {
      for (const pick of puzzle.targets[side])
        await p.getByRole("button", { name: `Place ${DUO_SYMBOLS[pick]}`, exact: true }).click();
    } else if (puzzle.kind === "rule")
      await p.getByRole("button", { name: String(puzzle.targets[side]), exact: true }).click();
    else
      for (const prompt of puzzle.parts[side].prompts)
        await p.getByRole("button", { name: prompt.choices[0], exact: true }).click();
    await p.getByRole("button", { name: "Seal my half" }).click();
  }
  try {
    await setup(page, 0);
    await setup(other, 1);
    for (let day = today; day > today - 4; day--) {
      const b = board(day),
        url = `/games/duo?orbit=${orbit}&day=${day}`;
      await page.goto(url);
      await expect(
        page.getByRole("heading", { name: DUO_LABELS[b.puzzle.kind], exact: true })
      ).toBeVisible();
      await play(page, b, 0, b.puzzle.kind === "circuit");
      await expect(page.getByRole("heading", { name: "Your half is sealed." })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "Your half is sealed." })).toBeVisible();
      await other.goto(url);
      await expect(other.getByText("Sealed ✓", { exact: true })).toBeVisible();
      await play(other, b, 1);
      await expect(other.locator("p").filter({ hasText: /^100%$/ })).toBeVisible();
      await page.getByRole("button", { name: "Check for result" }).click();
      await expect(page.locator("p").filter({ hasText: /^100%$/ })).toBeVisible();
      await expect
        .poll(() => other.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        .toBe(true);
    }
    await page.getByRole("button", { name: "Invite Twin to rematch" }).click();
    await expect(page.getByText("Waiting for your Twin.")).toBeVisible();
    await other.reload();
    await other.getByRole("button", { name: "Accept rematch" }).click();
    await expect(other.getByText("Private rematch", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("link", { name: "Open private rematch" }).click();
    await expect(page.getByText("Private rematch", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await otherContext.close();
  }
});
