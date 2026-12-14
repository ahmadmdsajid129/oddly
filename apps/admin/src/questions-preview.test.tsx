/**
 * @file questions-preview.test.tsx
 * @package @oddly/admin
 *
 * Tests for Phase 11 (P11.02): Polymorphic PhonePreview rendering across formats.
 */

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePreview } from "./components/PhonePreview.js";

describe("Phase 11 (P11.02): Polymorphic Phone Preview", () => {
  it("renders pick1, rank3, and slider7 formats cleanly in phone frame", () => {
    const pick1Html = renderToStaticMarkup(
      React.createElement(PhonePreview, {
        question: {
          lane: "everyday",
          format: "pick1",
          prompt: "Chai or coffee?",
          options: ["Chai", "Coffee"],
        },
      })
    );
    expect(pick1Html).toContain("Chai or coffee?");
    expect(pick1Html).toContain("Chai");
    expect(pick1Html).toContain("phone-preview-frame");

    const rank3Html = renderToStaticMarkup(
      React.createElement(PhonePreview, {
        question: {
          lane: "everyday",
          format: "rank3",
          prompt: "Rank snacks",
          options: ["Samosa", "Popcorn", "Peanuts"],
        },
      })
    );
    expect(rank3Html).toContain("#1");
    expect(rank3Html).toContain("#3");

    const sliderHtml = renderToStaticMarkup(
      React.createElement(PhonePreview, {
        question: {
          lane: "memes",
          format: "slider7",
          prompt: "How funny is this?",
          options: [],
        },
      })
    );
    expect(sliderHtml).toContain('type="range"');

    const sayItHtml = renderToStaticMarkup(
      React.createElement(PhonePreview, {
        question: {
          lane: "everyday",
          format: "say_it",
          prompt: "One sentence on Sundays?",
          options: [],
        },
      })
    );
    expect(sayItHtml).toContain("0 / 140");
  });
});

