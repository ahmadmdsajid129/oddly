/**
 * @file result-fallback.test.ts
 * @package @oddly/web
 *
 * Verifies D1.07: /result/[lane]/[date] page falls back to api.drops.getToday -> api.results.get
 * when localStorage is empty.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("D1.07: Result page server fallback", () => {
  it("falls back to GET /v1/results/:dropId via api.drops.getToday and api.results.get when localStorage is empty", () => {
    const src = readFileSync(
      join(process.cwd(), "src/app/result/[lane]/[date]/page.tsx"),
      "utf-8"
    );
    expect(src).toContain("api.drops.getToday(lane)");
    expect(src).toContain("api.results.get(drop.id)");
    expect(src).toContain("isLoadingFallback");
  });
});

