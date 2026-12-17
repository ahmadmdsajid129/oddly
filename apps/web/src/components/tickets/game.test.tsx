import React from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { vi, describe, it, expect } from "vitest";
import { puzzle, rarity, type TicketState } from "@oddly/shared";
import { Book } from "./Book";
import { clamp } from "./Drag";
import { PuzzleBoard, resumeBoard } from "./PuzzleBoard";

const daily = puzzle(20803, [1, 2, 3, 4, 5, 6, 7, 8]);
const page = {
  day: daily.day,
  moves: 1,
  route: 2,
  solved: 310,
  found: 555,
  counts: [0, 0, 12, 0, 0],
  paired: false,
  together: false,
  coincidence: false,
};
const state: TicketState = {
  puzzle: daily,
  pages: [page],
  seeking: false,
  canPair: true,
  coop: [],
  cooldown: false,
  efficiency: 50,
};
const html = (data: TicketState) => render(<Book state={data} busy={false} send={() => {}} />);
describe("Hidden Twin", () => {
  it("starts replay apart but restores an incomplete drag", () => {
    const solved = [
      { x: 150 - daily.gap / 2, y: 150 },
      { x: 150 + daily.gap / 2, y: 150 },
    ];
    const getItem = vi
      .fn()
      .mockReturnValueOnce(JSON.stringify(solved))
      .mockReturnValueOnce(
        JSON.stringify([
          { x: 52, y: 120 },
          { x: 200, y: 215 },
        ])
      );
    vi.stubGlobal("localStorage", { getItem });
    try {
      expect(resumeBoard("qa", daily)).toEqual(daily.start);
      expect(resumeBoard("qa", daily)[1]?.y).toBe(215);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("leaves both ticket controls reachable and offers tap controls", () => {
    const board = render(
      <PuzzleBoard board={daily} busy={false} storage="test" onPlay={() => {}} />
    );
    expect(board).toContain("Violet ticket");
    expect(board).toContain("Coral ticket");
    expect(board).toContain("tap instead");
    expect(clamp(-400, 40)).toBe(40);
    expect(clamp(450, 54)).toBe(246);
  });
  it("keeps QA results private and uses the run clock", () => {
    const output = render(<Book state={state} busy={false} send={() => {}} privateRun />);
    expect(output).not.toContain("Share ticket");
    expect(output).toContain("Private QA players");
    expect(output).toContain("ends on private day advance.");
  });
  it("shows the streak, counts and opt-in before a mutual match", () => {
    const output = html({ ...state, pages: [page, { ...page, day: page.day - 1 }] });
    for (const name of [
      "2 day ticket streak",
      "5.1%",
      "Epic",
      "555 discovered",
      "310 solved",
      "Find my Hidden Twin",
    ])
      expect(output).toContain(name);
    expect(output).not.toContain("Impossible Odds");
  });
  it("keeps rarity private for small samples and celebrates a final coincidence", () => {
    const output = html({
      ...state,
      efficiency: null,
      pages: [{ ...page, solved: 80, paired: true, coincidence: true }],
    });
    expect(output).toContain("Impossible Odds");
    expect(output).toContain("Early explorer");
    expect(output).not.toContain("5.1%");
  });
  it("classifies the six tiers after smoothing", () => {
    expect(
      [500, 220, 100, 45, 10, 1].map(
        (n) => rarity({ ...page, solved: 1000, counts: [0, 0, n, 0, 0] })?.tier
      )
    ).toEqual(["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"]);
  });
});
