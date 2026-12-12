/**
 * @file say-it-composer.test.tsx
 * @package @oddly/web
 *
 * Verifies P10Q.07 SayItComposer renders 80-char counter and privacy notice.
 */

import React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { SayItComposer } from "./components/play/SayItComposer";

describe("Stage L6 (P10Q.07): SayItComposer", () => {
  it("renders live 80-char counter and inline privacy notice", () => {
    const html = renderToString(
      <SayItComposer
        prompt="What is your first instinct when plans change?"
        initialValue="Take a breath"
        onSubmit={() => {}}
      />
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("13 / 80");
    expect(html).toContain("Never shown to other players.");
    expect(html).toContain('maxLength="80"');
  });
});

