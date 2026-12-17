import type { prisma } from "../db/client.js";

export async function countPlayers(db: Pick<typeof prisma, "$queryRaw">, day: string) {
  const [row] = await db.$queryRaw<{ total: number }[]>`
    SELECT count(DISTINCT (p.account_id IS NULL, coalesce(p.account_id,p.id)))::int AS total
    FROM submissions s JOIN players p ON p.id=s.player_id
    LEFT JOIN accounts a ON a.id=p.account_id
    WHERE s.drop_date=${day}::date AND s.is_synthetic IS NOT TRUE
      AND NOT s.is_bot_flagged AND p.is_synthetic IS NOT TRUE AND a.deleted_at IS NULL`;
  return row!.total;
}

// Share one in-flight lookup across a burst. Keep just one Drop in memory.
export function previousPlayers(load: (date: string) => Promise<number>) {
  let entry: { day: string; value: Promise<number | null>; retry: number } | undefined;
  return (today: Date) => {
    const day = new Date(+today - 86400000).toISOString().slice(0, 10);
    if (entry?.day === day && Date.now() < entry.retry) return entry.value;
    const value = load(day).catch(() => {
      if (entry?.day === day) entry.retry = Date.now() + 60000;
      return null;
    });
    entry = { day, value, retry: Infinity };
    return value;
  };
}
