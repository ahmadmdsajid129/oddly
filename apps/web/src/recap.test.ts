/**
 * @file recap.test.ts
 * @package @oddly/web
 *
 * Test suite for S9 Morning Recap Screen (P9.04 / U0.04).
 */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import MorningRecapPage from "./app/recap/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("./components/providers/AuthProvider", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    openLoginModal: vi.fn(),
  }),
}));

vi.mock("./components/ui/Toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

describe("Stage 9 / U0.04: S9 Morning Recap Screen", () => {
  it("contains zero hardcoded Drop #42 / 84.6% Odd / 4.8% of players demo copy", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "app/recap/page.tsx"), "utf8");
    expect(src).not.toMatch(/Drop #42/i);
    expect(src).not.toMatch(/84\.6% Odd/i);
    expect(src).not.toMatch(/4\.8% of players/i);
    expect(src).toContain("api.history");
  });

  it("renders loading/honest shell without hardcoded demo stats", () => {
    const html = renderToStaticMarkup(React.createElement(MorningRecapPage));
    expect(html).toContain("Morning Recap");
    expect(html).not.toContain("Drop #42");
    expect(html).not.toContain("84.6%");
  });
});
