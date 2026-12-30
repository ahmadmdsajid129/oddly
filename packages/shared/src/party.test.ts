import { expect, it } from "vitest";
import {
  crowdForecasts,
  distributionScore,
  leastPicked,
  partyCohesion,
  partyReplay,
  echoStarts,
  type PartyEvent,
} from "./party.js";

it("scores actual cohesion, distribution distance and tied least-picked options", () => {
  const picks = [0, 0, 0, 1].map((choice, i) => ({ seat: i + 1, choice, ms: i }));
  expect(partyCohesion(picks)).toBe(50);
  expect(partyCohesion(picks.slice(0, 1))).toBeNull();
  expect(distributionScore([50, 50], [2, 2])).toBe(100);
  expect(distributionScore([100, 0], [0, 2])).toBe(0);
  expect(distributionScore([30, 30], [1, 1])).toBeNull();
  expect(leastPicked([4, 0, 0])).toEqual([1, 2]);
  expect(leastPicked([0, 0, 0])).toEqual([]);
  expect(crowdForecasts(3).map((row) => row.reduce((n, c) => n + c, 0))).toEqual([
    100, 100, 100, 100,
  ]);
});

it("replays axis, navigator and beat games with enforced roles and bounded timing", () => {
  const event = (
    seat: number,
    move: PartyEvent["move"],
    order: number,
    ms = order * 125 + 200
  ): PartyEvent => ({ id: String(order), seat, move, ms, order });
  const axis: PartyEvent[] = [];
  for (const [i, move] of [
    "right",
    "right",
    "down",
    "down",
    "right",
    "right",
    "down",
    "down",
  ].entries())
    axis.push(event(move === "right" ? 1 : 2, move as PartyEvent["move"], i));
  expect(partyReplay("axis", [1, 2], axis)).toMatchObject({ gate: 3, score: 100 });
  expect(
    partyReplay("axis", [1, 2], [event(2, "right", 0), event(1, "beat", 1), event(3, "down", 2)])
  ).toMatchObject({ x: 0, y: 0, accounted: 0 });
  const navigator = [
    event(3, "up", 0),
    ...(["up", "up", "up", "up", "right", "right", "right", "right"] as const).map((m, i) =>
      event(4, m, i + 1)
    ),
  ];
  expect(partyReplay("navigator", [3, 4], navigator)).toMatchObject({
    x: 4,
    y: 0,
    ping: "up",
    gate: 1,
    score: 100,
  });
  const beats = [
    ...echoStarts(0).map((ms) => ({ ms, seat: 1 })),
    ...echoStarts(1).map((ms) => ({ ms, seat: 2 })),
  ]
    .sort((a, b) => a.ms - b.ms)
    .map((hit, i) => event(hit.seat, "beat", i, hit.ms + 90));
  expect(partyReplay("echo", [1, 2], beats)).toMatchObject({ score: 100, accounted: 8 });
  expect(
    partyReplay("echo", [1, 2], [event(1, "beat", 0, 100), event(2, "beat", 1, 1600)])
  ).toMatchObject({ score: 0, accounted: 0 });
});
