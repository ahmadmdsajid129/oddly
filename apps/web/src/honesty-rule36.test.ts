/**
 * @file honesty-rule36.test.ts
 * Build-fail honesty test (P10V.02 / Rule 36).
 * Scans player-facing components and routes for literal stand-in values.
 * Zero invented data on player screens.
 */

import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

const FORBIDDEN_LITERALS = [
  "Berlin, Germany",
  "Luminous Violet",
  "3482",
  "Tokyo, Japan",
  "São Paulo",
  "FALLBACK_QUESTIONS",
  "Only 0.4%",
];

function getSourceFiles(dir: string): string[] {
  const files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== ".next" && entry.name !== ".turbo") {
        files.push(...getSourceFiles(fullPath));
      }
    } else if (
      (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) &&
      !entry.name.includes(".test.") &&
      !entry.name.includes(".spec.")
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("Rule 36 Honesty: No invented data on player-facing screens (P10V.02)", () => {
  const srcDir = path.resolve(__dirname);
  const sourceFiles = getSourceFiles(srcDir);

  it("found player source files to inspect", () => {
    expect(sourceFiles.length).toBeGreaterThan(10);
  });

  for (const literal of FORBIDDEN_LITERALS) {
    it(`ensures no source file contains forbidden literal: "${literal}"`, () => {
      const violations: { file: string; line: number }[] = [];

      for (const file of sourceFiles) {
        // Skip test files from this check if they merely test something else, but player components and app routes MUST not have them
        const content = fs.readFileSync(file, "utf8");
        if (content.includes(literal)) {
          const lines = content.split("\n");
          lines.forEach((lineText, idx) => {
            if (lineText.includes(literal)) {
              violations.push({
                file: path.relative(srcDir, file),
                line: idx + 1,
              });
            }
          });
        }
      }

      expect(
        violations,
        `Found forbidden literal "${literal}" in files:\n${violations.map((v) => `  ${v.file}:${v.line}`).join("\n")}`
      ).toEqual([]);
    });
  }
});
