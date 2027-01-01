type DropWindow = { closes_at: Date; pairing_locked_at: Date | null };

export function isDropRevealed(drop: DropWindow | null, now = new Date()) {
  return !!drop?.pairing_locked_at && drop.closes_at <= now;
}
