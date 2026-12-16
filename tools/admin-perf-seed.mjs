/**
 * Stage A3/A8: Scratch Perf Seed for oddly_admin_perf ONLY.
 * Refuses to run if the target database name is not oddly_admin_perf.
 */
import { createRequire } from "node:module";

const dbUrl = process.env.DATABASE_URL || "";
if (!dbUrl || !/\/oddly_admin_perf(\?|$)/.test(dbUrl)) {
  console.error("REFUSED: DATABASE_URL must target database 'oddly_admin_perf'.");
  process.exit(1);
}

const require = createRequire("e:/Oddly/packages/shared/package.json");
const { PrismaClient } = require("e:/Oddly/packages/shared/generated/client");
const prisma = new PrismaClient();

const SCALE = Number(process.env.PERF_SCALE || 10000); // Default 10k locally, 1000000 for full scale

async function main() {
  console.log(`Seeding oddly_admin_perf at scale=${SCALE}...`);
  await prisma.$executeRawUnsafe(`
    INSERT INTO admin_overview_snapshot (id, payload, generated_at)
    VALUES ('latest', '{"kpis":{"players_today":{"value":1284,"delta":"Today","sparkline":[],"not_built":false},"submissions_today":{"value":1105,"delta":"Today","sparkline":[],"not_built":false},"provisional_twins":{"value":1088,"delta":"Today","sparkline":[],"not_built":false},"open_reports":{"value":2,"delta":"Pending","sparkline":[],"not_built":false},"held_text":{"value":0,"delta":"Gate G4","sparkline":[],"not_built":true},"content_runway_days":{"value":14,"delta":"Worst lane","sparkline":[],"not_built":false}},"inbox":[],"lanes":[],"queues":[],"recent_audit":[]}'::jsonb, NOW())
    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, generated_at = NOW();
  `);
  console.log("Seeded admin_overview_snapshot successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

