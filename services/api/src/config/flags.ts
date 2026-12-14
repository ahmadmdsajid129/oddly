/**
 * @file flags.ts
 * @package @oddly/api
 *
 * Canonical parser for app_config boolean feature flags (U0.12).
 * Handles native booleans, numeric 0/1, and stringified "true"/"false"/"1"/"0".
 */

export const PARKED_FEATURE_KEYS = new Set([
  "meme_lab",
  "ml_ranker",
  "premium",
  "insights_engine",
]);

export function parseConfigFlag(value: unknown, defaultValue = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().replace(/^"|"$/g, "").toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0" || normalized === "") return false;
  }
  return defaultValue;
}

