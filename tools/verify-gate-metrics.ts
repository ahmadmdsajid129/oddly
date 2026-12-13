#!/usr/bin/env node
/**
 * @file verify-gate-metrics.ts
 *
 * Phase D4 (D4.02) & Phase D5 (D5.02): CLI to evaluate Gate G0 & Gate G1 exit criteria.
 *
 * Usage:
 *   pnpm gate:check --gate g0
 *   pnpm gate:check --gate g1
 */

import { PrismaClient } from "../packages/shared/src/db.js";
import { computeGateG0Metrics, computeGateG1Metrics } from "../packages/shared/src/gate-metrics.js";

const gateArgIdx = process.argv.indexOf("--gate");
const gate = (gateArgIdx >= 0 ? process.argv[gateArgIdx + 1] : "g0")?.toLowerCase();
const includeSynthetic = process.argv.includes("--include-synthetic");

async function main() {
  const prisma = new PrismaClient();
  try {
    const report =
      gate === "g1"
        ? await computeGateG1Metrics(prisma, { includeSynthetic })
        : await computeGateG0Metrics(prisma, { includeSynthetic });

    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

