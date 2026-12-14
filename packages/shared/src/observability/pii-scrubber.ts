/**
 * @file pii-scrubber.ts
 * @package @oddly/shared
 *
 * P12.06: Zero PII leakage across logs, network responses, and client error messages.
 */

const SENSITIVE_KEYS = new Set([
  "email",
  "phone",
  "raw_text",
  "push_token",
  "push_token_enc",
  "authorization",
  "cookie",
  "set-cookie",
  "x-admin-secret",
  "password",
  "secret",
  "token",
  "did",
]);

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,4}\)?[\s-]?)\d{3,4}[\s-]?\d{4}/g;

export function scrubStringPii(input: string): string {
  return input
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(PHONE_RE, "[REDACTED_PHONE]");
}

export function scrubPii<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return scrubStringPii(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubPii(item, depth + 1)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = scrubPii(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

export function findPiiLeaks(value: unknown, path = "$"): string[] {
  const leaks: string[] = [];
  if (value === null || value === undefined) return leaks;

  if (typeof value === "string") {
    if (EMAIL_RE.test(value)) leaks.push(`${path}:email`);
    EMAIL_RE.lastIndex = 0;
    if (PHONE_RE.test(value)) leaks.push(`${path}:phone`);
    PHONE_RE.lastIndex = 0;
    return leaks;
  }

  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      leaks.push(...findPiiLeaks(item, `${path}[${idx}]`));
    });
    return leaks;
  }

  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase()) && v !== "[REDACTED]" && v != null) {
        leaks.push(`${path}.${k}:sensitive_key`);
      } else {
        leaks.push(...findPiiLeaks(v, `${path}.${k}`));
      }
    }
  }
  return leaks;
}

