/**
 * @file reveal-oddness-ui.test.tsx
 * Component rendering tests for Phase 5 (P5.02, P5.05, P5.06, P5.07).
 */

import React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { TwinRevealScreen } from "./components/play/TwinRevealScreen";
import { OddnessScreen } from "./components/play/OddnessScreen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function textHtml(el: React.ReactElement): string {
  return renderToString(el).replace(/<!-- -->/g, "");
}

describe("Phase 5 UI: TwinRevealScreen & OddnessScreen", () => {
  it("P5.02 & P5.07: renders coarse region, age band, Closest so far (<200), and does not derive tier from matched_picks", () => {
    const html = textHtml(
      <TwinRevealScreen
        match={{
          matched_picks: 5,
          total_picks: 5,
          dice_coefficient: 1,
          twin_location: "Region IN-KA",
          twin_age_band: "25-34",
          is_provisional: true,
          total_players_today: 42,
        }}
        oddnessTier="Common"
        lane={{ name: "Everyday", slug: "everyday", accent: "violet" }}
        onSeeOddness={() => {}}
      />
    );

    expect(html).toContain("Stranger in Region IN-KA");
    expect(html).toContain("Age 25-34");
    expect(html).toContain("Closest so far");
    // Must use oddnessTier ("Common") rather than deriving "Mythic" from 5/5 matched picks
    expect(html).toContain("Common");
    expect(html).not.toContain("Mythic");
  });

  it("P5.05: OddnessScreen renders Early when pool is below 30 players (percentile null)", () => {
    const html = textHtml(
      <OddnessScreen
        oddness={{
          percentile: null,
          tier: "Common",
          is_early: true,
        }}
        onBackToTwin={() => {}}
      />
    );

    expect(html).toContain("Early");
    expect(html).toContain("30+ players");
    expect(html).not.toContain("Rarer than");
  });

  it("P5.05 & P5.06: OddnessScreen renders computed percentile and rarest_pick only when provided", () => {
    const htmlWithRarest = textHtml(
      <OddnessScreen
        oddness={{
          percentile: 88,
          tier: "Rare",
          is_early: false,
          rarest_pick: {
            prompt: "Morning drink?",
            value_label: "Filter coffee",
            frequency_pct: 6.4,
          },
        }}
        onBackToTwin={() => {}}
      />
    );

    expect(htmlWithRarest).toContain("88%");
    expect(htmlWithRarest).toContain("Filter coffee");
    expect(htmlWithRarest).toContain("Only 6.4%");
    expect(htmlWithRarest).not.toContain("Luminous Violet");

    const htmlWithoutRarest = textHtml(
      <OddnessScreen
        oddness={{
          percentile: 42,
          tier: "Common",
          is_early: false,
        }}
        onBackToTwin={() => {}}
      />
    );

    expect(htmlWithoutRarest).toContain("42%");
    expect(htmlWithoutRarest).not.toContain("Your Rarest Pick Today");
  });
});

