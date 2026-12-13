#!/usr/bin/env node
/**
 * @file db-backup-restore-drill.mjs
 *
 * Phase D3 (D3.03): Automated PostgreSQL Backup & Restore Drill.
 * Dumps the source database via pg_dump, restores into a throwaway database,
 * verifies table counts match, and drops the throwaway database.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CONTAINER = process.env.PG_CONTAINER || "oddly-postgres";
const PG_USER = process.env.POSTGRES_USER || "oddly";
const SOURCE_DB = process.env.SOURCE_DB || "oddly";
const DRILL_DB = process.env.DRILL_DB || "oddly_restore_drill";

function psql(db, sql) {
  return execFileSync(
    "docker",
    ["exec", CONTAINER, "psql", "-U", PG_USER, "-d", db, "-t", "-A", "-c", sql],
    { encoding: "utf8" }
  ).trim();
}

const dumpFile = path.join(os.tmpdir(), `oddly-backup-${Date.now()}.sql`);

try {
  console.log(`[DRILL] Dumping '${SOURCE_DB}' from container '${CONTAINER}'...`);
  const dumpSql = execFileSync(
    "docker",
    ["exec", CONTAINER, "pg_dump", "-U", PG_USER, "-d", SOURCE_DB, "--clean", "--if-exists"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  fs.writeFileSync(dumpFile, dumpSql, "utf8");
  const sizeKb = Math.round(Buffer.byteLength(dumpSql, "utf8") / 1024);

  console.log(`[DRILL] Recreating throwaway DB '${DRILL_DB}'...`);
  psql("postgres", `DROP DATABASE IF EXISTS ${DRILL_DB};`);
  psql("postgres", `CREATE DATABASE ${DRILL_DB} OWNER ${PG_USER};`);

  console.log(`[DRILL] Restoring dump (${sizeKb} KB) into '${DRILL_DB}'...`);
  execFileSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", PG_USER, "-d", DRILL_DB, "-v", "ON_ERROR_STOP=1"],
    { input: dumpSql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );

  const tables = ["lanes", "drops", "app_config"];
  const verification = {};
  let allMatch = true;

  for (const tbl of tables) {
    const srcCount = Number.parseInt(psql(SOURCE_DB, `SELECT COUNT(*) FROM ${tbl};`), 10);
    const dstCount = Number.parseInt(psql(DRILL_DB, `SELECT COUNT(*) FROM ${tbl};`), 10);
    verification[tbl] = { source: srcCount, restored: dstCount, match: srcCount === dstCount };
    if (srcCount !== dstCount) allMatch = false;
  }

  console.log(
    JSON.stringify(
      {
        ok: allMatch,
        sourceDb: SOURCE_DB,
        drillDb: DRILL_DB,
        dumpSizeKb: sizeKb,
        verification,
      },
      null,
      2
    )
  );

  if (!allMatch) process.exitCode = 1;
} finally {
  try {
    psql("postgres", `DROP DATABASE IF EXISTS ${DRILL_DB};`);
  } catch {}
  try {
    fs.unlinkSync(dumpFile);
  } catch {}
}

