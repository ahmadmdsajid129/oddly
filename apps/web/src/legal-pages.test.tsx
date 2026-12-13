/**
 * @file legal-pages.test.tsx
 * @package @oddly/web
 *
 * Tests for Phase D3 (D3.06): Privacy Policy (/privacy) and Terms (/terms)
 * render updated DPDP Act 2023 text and Grievance Officer contact details.
 */

import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

import PrivacyPage from "./app/privacy/page.js";
import TermsPage from "./app/terms/page.js";

describe("Phase D3 (D3.06): Legal Pages & DPDP Grievance Officer", () => {
  it("renders /privacy with DPDP Act 2023 rights and Grievance Officer details", () => {
    const html = renderToStaticMarkup(React.createElement(PrivacyPage));
    expect(html).toContain("DPDP");
    expect(html).toContain("DPDP Grievance Officer");
    expect(html).toContain("grievance@oddly.app");
    expect(html).toContain("7 working days");
    expect(html).toContain("December 2026");
  });

  it("renders /terms with 18+ eligibility, Bengaluru jurisdiction, and grievance contact", () => {
    const html = renderToStaticMarkup(React.createElement(TermsPage));
    expect(html).toContain("18+");
    expect(html).toContain("Bengaluru, India");
    expect(html).toContain("grievance@oddly.app");
    expect(html).toContain("December 2026");
  });
});

