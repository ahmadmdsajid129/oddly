#!/usr/bin/env node
/**
 * @file import-drops.ts
 *
 * Phase D2 (D2.01): Drop Schedule Import CLI (CSV / JSON -> PostgreSQL).
 *
 * Usage:
 *   pnpm drops:import --file path/to/schedule.json [--lane everyday] [--status staged|live] [--dry-run]
 *   pnpm drops:import --file path/to/schedule.csv [--lane everyday] [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "../packages/shared/src/db.js";
import { parseDropCsv, importDropSchedule, type DropScheduleInput } from "../packages/shared/src/drop-importer.js";

function parseArgs(argv: string[]) {
  const args = { file: "", lane: "", status: "pending", dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--file" || a === "-f") args.file = argv[++i] ?? "";
    else if (a === "--lane" || a === "-l") args.lane = argv[++i] ?? "";
    else if (a === "--status" || a === "-s") args.status = argv[++i] ?? "staged";
    else if (a === "--dry-run") args.dryRun = true;
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.file) {
  console.error(
    "Usage: pnpm drops:import --file <path.json|path.csv> [--lane <slug>] [--status pending|live] [--dry-run]"
  );
  process.exit(1);
}

const resolved = path.resolve(process.cwd(), args.file);
if (!fs.existsSync(resolved)) {
  console.error(`ERROR: File not found: ${resolved}`);
  process.exit(1);
}

const raw = fs.readFileSync(resolved, "utf8");
const ext = path.extname(resolved).toLowerCase();

let schedule: DropScheduleInput;
if (ext === ".csv") {
  schedule = parseDropCsv(raw, args.lane || undefined);
} else {
  const parsed = JSON.parse(raw);
  schedule = Array.isArray(parsed) ? { drops: parsed } : parsed;
  if (args.lane && Array.isArray(schedule.drops)) {
    schedule.drops = schedule.drops.map((d) => ({ ...d, lane: d.lane || args.lane }));
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await importDropSchedule(prisma, schedule, {
      dryRun: args.dryRun,
      status: args.status === "live" ? "live" : "pending",
    });

    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) {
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
