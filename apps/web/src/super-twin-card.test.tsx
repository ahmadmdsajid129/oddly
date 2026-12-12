/**
 * @file super-twin-card.test.tsx
 * @package @oddly/web
 *
 * Verifies P10R.03 SuperTwinCard dual-accent split border and lane chips.
 */

import React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { SuperTwinCard } from "./components/share/SuperTwinCard";

describe("Stage L7 (P10R.03): SuperTwinCard", () => {
  it("renders Super Twin badge, both lane chips, and dual-accent split border", () => {
    const html = renderToString(
      <SuperTwinCard laneSlugs={["everyday", "memes"]} meanSimilarityPct={88} />
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("Super Twin");
    expect(html).toContain("88% across 2 lanes");
    expect(html).toContain("border-t-violet");
    expect(html).toContain("border-r-sun");
  });
});

