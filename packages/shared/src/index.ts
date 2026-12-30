/**
 * @oddly/shared
 * Core shared types, Zod schemas, constants, scoring math, matching engine,
 * privacy helpers, date arithmetic, and database exports.
 */

export const ODDLY_VERSION = "1.0.0" as const;

export * from "./types.js";
export * from "./schemas.js";
export * from "./scoring.js";
export * from "./matching.js";
export * from "./privacy.js";
export * from "./dates.js";
export * from "./qrcode.js";
export * from "./share-cards.js";
export * from "./card-render-pool.js";
export * from "./storage.js";
export * from "./degradation.js";
export * from "./telepathy.js";
export * from "./antitwin.js";
export * from "./taxonomy.js";
export * from "./memes.js";
export * from "./memes-lane.js";
export * from "./situations-lane.js";
export * from "./say-it.js";
export * from "./live-stats.js";
export * from "./merkle-integrity.js";
export * from "./answer-rarity.js";
export * from "./formats.js";
export * from "./chat-unlock.js";
export * from "./bonus-rounds.js";
export * from "./super-twin.js";
export * from "./collector-badges.js";
export * from "./oddly-deck.js";
export * from "./friend-orbit.js";
export * from "./seeds/rich-questions.js";
export * from "./seeds/memes-lane-drops.js";
export * from "./seeds/situations-lane-drops.js";
export * from "./demo-mode.js";
export * from "./bitminhash.js";
export * from "./tie-breaker.js";
export * from "./mutual-pairing.js";
export * from "./batch-importer.js";
export * from "./drop-importer.js";
export * from "./gate-metrics.js";
export * from "./entitlements/index.js";
export * from "./ml/explainable-ranker.js";
export * from "./ml/audit.js";
export * from "./redis/keys.js";
export * from "./redis/client.js";
export * from "./blueprint-generator.js";
export * from "./lane-definitions.js";
export * from "./observability/pii-scrubber.js";
export * from "./observability/sentry.js";
export * from "./observability/otel.js";
export * from "./telemetry/posthog.js";
export {
  PrismaClient,
  countOpenReports,
  type Prisma,
  KeepStatus,
  OrbitStatus,
} from "./db.js";

export function getAppMeta() {
  return {
    ok: true,
    service: "oddly-shared",
    version: ODDLY_VERSION,
    timestamp: new Date().toISOString(),
  };
}

export * from "./tickets";
export * from "./final-coincidence.js";

export * from "./content-engagement-rollup.js";
export * from "./content-intelligence.js";
