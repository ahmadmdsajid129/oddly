import { describe, expect, it } from "vitest";
import {
  scrubPii,
  scrubStringPii,
  findPiiLeaks,
  buildSentryEvent,
  buildPostHogEvent,
  createTraceContext,
  formatTraceparent,
  parseTraceparent,
} from "../index.js";

describe("Phase 12 Observability, Telemetry & PII Scrubber", () => {
  it("scrubs emails, phone numbers, and sensitive keys", () => {
    const dirty = {
      email: "user@example.com",
      raw_text: "secret thought",
      note: "Contact test.user@oddly.game or +91 9876543210",
    };

    const cleaned = scrubPii(dirty);
    expect(cleaned.email).toBe("[REDACTED]");
    expect(cleaned.raw_text).toBe("[REDACTED]");
    expect(cleaned.note).not.toContain("test.user@oddly.game");
    expect(findPiiLeaks(cleaned)).toEqual([]);
    expect(scrubStringPii("mail a@b.co")).toBe("mail [REDACTED_EMAIL]");
  });

  it("gates PostHog events strictly behind analytics consent", () => {
    expect(buildPostHogEvent("drop_viewed", "anon-1", { lane: "everyday" }, false)).toBeNull();

    const ev = buildPostHogEvent(
      "submission_completed",
      "anon-1",
      { lane: "everyday", email: "leak@test.com" },
      true
    );
    expect(ev).not.toBeNull();
    expect(ev?.properties.email).toBe("[REDACTED]");
  });

  it("builds PII-scrubbed Sentry error payloads and W3C traceparent headers", () => {
    const sentry = buildSentryEvent(
      new Error("Failed for alice@example.com"),
      { authorization: "Bearer secret-jwt" },
      { service: "api", environment: "test" }
    );
    expect(sentry.exception?.values[0]?.value).toContain("[REDACTED_EMAIL]");
    expect(sentry.extra?.authorization).toBe("[REDACTED]");

    const ctx = createTraceContext();
    const header = formatTraceparent(ctx);
    const parsed = parseTraceparent(header);
    expect(parsed?.traceId).toBe(ctx.traceId);
    expect(parsed?.parentSpanId).toBe(ctx.spanId);
  });
});

