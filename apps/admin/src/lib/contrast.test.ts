import { colors } from "@oddly/ui-tokens";
import { expect, it } from "vitest";
import { contrastRatio } from "./tokens";

it("uses readable text and button labels across Mission Control", () => {
  for (const surface of [colors.paper, colors.cream, colors.lavender]) {
    for (const text of [colors.ink, colors.muted])
      expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(4.5);
  }
  for (const surface of [colors.mint, colors.coral, colors.sun])
    expect(contrastRatio(colors.ink, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(colors.paper, colors.violet)).toBeGreaterThanOrEqual(4.5);
});
