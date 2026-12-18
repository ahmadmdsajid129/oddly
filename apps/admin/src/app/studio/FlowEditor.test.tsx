import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { blank, demo, FlowEditor } from "./FlowEditor";
import {
  FLOW,
  graphError,
  projectFile,
  puzzle,
  flowProof,
  solve,
  recipe,
} from "@oddly/shared/tickets";
it("explains an incomplete blank canvas and renders the branching example", () => {
  const render = (graph: typeof demo) =>
    renderToStaticMarkup(<FlowEditor graph={graph} commit={() => {}} locked={false} />);
  expect(render(blank)).toContain("Connect #0");
  expect(render(demo)).toContain("All five paths reach Finish");
});
it("round trips a project, validates its routes and rejects unknown instructions", () => {
  const game = { ...recipe(0), kind: FLOW, graph: demo };
  const restored = projectFile.parse(JSON.parse(JSON.stringify(game)));
  expect(graphError(restored.graph)).toBe("");
  for (let i = 0; i < 20; i++) {
    const p = { ...puzzle(20000, [i, 3, 6, 1, 9]), game: restored };
    for (let route = 0; route < 5; route++) expect(solve(p, flowProof(p, route))).toBe(route);
  }
  expect(projectFile.safeParse({ ...game, script: "unrecognized" }).success).toBe(false);
  expect(projectFile.safeParse({ ...game, graph: { ...demo, version: 2 } }).success).toBe(false);
});
