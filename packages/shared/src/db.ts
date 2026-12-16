/**
 * @file db.ts
 * @package @oddly/shared
 *
 * Database client and Prisma exports.
 */

export * from "../generated/client/index.js";

import type { PrismaClient } from "../generated/client/index.js";

// Reviews are audit events. Repeated decisions for one report must count only once.
export async function countOpenReports(db: Pick<PrismaClient, "$queryRaw">): Promise<number> {
  const [row] = await db.$queryRaw<{ total: bigint }[]>`
    SELECT COUNT(*) AS total FROM reports r
    WHERE NOT EXISTS (
      SELECT 1 FROM audit_logs a
      WHERE a.target_type = 'report' AND a.action = 'review_report' AND a.target_id = r.id
    )`;
  return Number(row.total);
}

