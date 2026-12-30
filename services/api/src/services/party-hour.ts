import { getTwinDay, type PrismaClient } from "@oddly/shared";
import { partySettings } from "./party-state.js";

let cached: { hour: number; until: number } | undefined;

export function partyHourDay(now: Date, hour: number) {
  const ist = new Date(now.getTime() + 19_800_000);
  return ist.getUTCHours() === hour && ist.getUTCMinutes() < 20 ? getTwinDay(now) : null;
}

export async function runPartyHour(db: PrismaClient, now = new Date()) {
  const ist = new Date(now.getTime() + 19_800_000);
  if (ist.getUTCMinutes() >= 20) return 0;
  if (!cached || cached.until < now.getTime())
    cached = { hour: (await partySettings(db)).hour, until: now.getTime() + 60_000 };
  const day = partyHourDay(now, cached.hour);
  if (!day) return 0;
  return db.$executeRaw`
    INSERT INTO ot_news(recipient,kind,ref)
    SELECT reminder.account_id,'party_hour',${day} FROM party_reminders reminder
    JOIN accounts a ON a.id=reminder.account_id AND a.deleted_at IS NULL
    WHERE EXISTS(SELECT 1 FROM players p WHERE p.account_id=a.id AND p.age_confirmed_at IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM ot_news n WHERE n.recipient=a.id AND n.kind='party_hour' AND n.ref=${day})
    ORDER BY reminder.account_id LIMIT 200 ON CONFLICT DO NOTHING`;
}
