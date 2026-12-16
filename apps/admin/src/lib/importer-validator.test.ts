import { describe, it, expect } from "vitest";
import { validateImportJsonText, MAX_IMPORT_BYTES } from "./importer-validator";

describe("Stage A4 importer validator", () => {
  it("rejects files over 2 MB with SIZE_LIMIT", () => {
    const oversized = "x".repeat(MAX_IMPORT_BYTES + 10);
    const res = validateImportJsonText(oversized);
    expect(res.ok).toBe(false);
    expect(res.issues[0].rule).toBe("SIZE_LIMIT");
  });

  it("rejects malformed JSON cleanly", () => {
    const res = validateImportJsonText("{ bad json");
    expect(res.ok).toBe(false);
    expect(res.issues[0].rule).toBe("INVALID_JSON");
  });

  it("validates a 5-question drop batch and computes deterministic idempotency hash", () => {
    const payload = JSON.stringify({
      drops: [
        {
          drop_date: "2026-12-25",
          lane: "everyday",
          questions: [{}, {}, {}, {}, {}],
        },
      ],
    });
    const r1 = validateImportJsonText(payload);
    const r2 = validateImportJsonText(payload);
    expect(r1.ok).toBe(true);
    expect(r1.dropsCount).toBe(1);
    expect(r1.questionsCount).toBe(5);
    expect(r1.contentHash).toBe(r2.contentHash);
  });
});

