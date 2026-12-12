/**
 * @file situations-reveal.test.tsx
 * @package @oddly/web
 *
 * Verifies P10P.04 SituationsRevealCard renders non-evaluative archetype style label
 * with zero numerical percentages or ranking tiers.
 */

import React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { SituationsRevealCard } from "./components/situations/SituationsRevealCard";

describe("Stage L5 (P10P.04): SituationsRevealCard", () => {
  it("renders archetype label and kind description with zero percentage or rank", () => {
    const html = renderToString(
      <SituationsRevealCard
        styleResult={{
          archetype_key: "calm",
          label: "The Calm Anchor",
          description: "Steady and unfazed when unexpected moments land.",
          example_phrase: "Take a breath, wait ten seconds, and see what happens.",
          accent_token: "mint",
        }}
        twinSummary="You both move through moments as The Calm Anchor."
      />
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("The Calm Anchor");
    expect(html).toContain("Steady and unfazed");
    expect(html).toContain("You both move through moments as The Calm Anchor.");
    expect(html).not.toMatch(/\d+%/);
    expect(html).not.toContain("Mythic");
  });
});

