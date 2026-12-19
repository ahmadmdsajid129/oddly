/**
 * @file player-auth.ts
 * @package @oddly/api
 *
 * Helper to resolve and authenticate player identities for connection features.
 * Guarantees strict authentication:
 * - Google authenticated users have an account_id linked to their Player record.
 * - Test mode (NODE_ENV !== "production") allows x-player-id header for automated suites.
 */

import type { FastifyRequest } from "fastify";
import { getAuthAccount } from "./tokens.js";
import { prisma } from "../db/client.js";

export interface AuthenticatedPlayerResult {
  id: string;
  accountId: string | null;
  region: string;
  ageBand: string;
  isGoogleAuthenticated: boolean;
}

/** Private history reads use account membership or the signed guest identity. */
export async function resolvePrivatePlayerIds(req: FastifyRequest) {
  const auth = await getAuthAccount(req);
  if (auth) {
    const active = await prisma.account.findFirst({
      where: { id: auth.accountId, deleted_at: null },
      select: { id: true },
    });
    if (!active) return { account: null, ids: [] as string[] };
    const players = await prisma.player.findMany({
      where: { account_id: active.id },
      select: { id: true },
    });
    return { account: active.id, ids: players.map((p) => p.id) };
  }
  let playerId: string | undefined;
  if (req.cookies.oddly_at) {
    const identity = req.unsignCookie(req.cookies.oddly_at);
    if (identity.valid && identity.value) playerId = identity.value;
  }
  if (!playerId && req.cookies.oddly_did) {
    const identity = req.unsignCookie(req.cookies.oddly_did);
    if (identity.valid && identity.value) {
      playerId = (
        await prisma.player.findUnique({ where: { did: identity.value }, select: { id: true } })
      )?.id;
    }
  }
  if (playerId) {
    const guest = await prisma.player.findFirst({where:{id:playerId,account_id:null},select:{id:true}});
    if(guest)return {account:null,ids:[guest.id]};
  }
  return { account: null, ids: [] };
}

export async function resolveAuthenticatedPlayer(
  req: FastifyRequest
): Promise<AuthenticatedPlayerResult | null> {
  // 1. Test header bypass (non-production only for automated testing)
  if (process.env.NODE_ENV !== "production") {
    const testPlayerId = req.headers["x-player-id"] as string | undefined;
    if (testPlayerId) {
      const p = await prisma.player.findUnique({
        where: { id: testPlayerId },
      });
      if (p) {
        return {
          id: p.id,
          accountId: p.account_id,
          region: p.region,
          ageBand: p.age_band,
          isGoogleAuthenticated: !!p.account_id,
        };
      }
    }
  }

  // 2. Check JWT Auth Token
  const auth = await getAuthAccount(req);
  if (auth && auth.accountId) {
    const signed = req.cookies.oddly_at && req.unsignCookie(req.cookies.oddly_at);
    const current =
      signed && signed.valid && signed.value
        ? await prisma.player.findFirst({
            where: { id: signed.value, account_id: auth.accountId, account: { deleted_at: null } },
          })
        : null;
    const p =
      current ||
      (await prisma.player.findFirst({
        where: { account_id: auth.accountId, account: { deleted_at: null } },
        orderBy: { created_at: "asc" },
      }));
    if (p) {
      return {
        id: p.id,
        accountId: p.account_id,
        region: p.region,
        ageBand: p.age_band,
        isGoogleAuthenticated: true,
      };
    }
  }

  // 3. The current guest registration issues signed identity cookies.
  const signedGuest = await resolvePrivatePlayerIds(req);
  if (!signedGuest.account && signedGuest.ids[0]) {
    const p = await prisma.player.findUnique({ where: { id: signedGuest.ids[0] } });
    if (p)
      return {
        id: p.id,
        accountId: null,
        region: p.region,
        ageBand: p.age_band,
        isGoogleAuthenticated: false,
      };
  }

  // Fall back to the legacy guest session cookie.
  const sessionPlayerId =
    process.env.NODE_ENV !== "production" ? req.cookies.oddly_session : undefined;
  if (sessionPlayerId) {
    const p = await prisma.player.findUnique({
      where: { id: sessionPlayerId },
    });
    if (p) {
      return {
        id: p.id,
        accountId: p.account_id,
        region: p.region,
        ageBand: p.age_band,
        isGoogleAuthenticated: !!p.account_id,
      };
    }
  }

  // 4. Fall back to device ID header (guest player)
  const deviceId =
    process.env.NODE_ENV !== "production"
      ? (req.headers["x-device-id"] as string | undefined)
      : undefined;
  if (deviceId) {
    const p = await prisma.player.findUnique({
      where: { did: deviceId },
    });
    if (p) {
      return {
        id: p.id,
        accountId: p.account_id,
        region: p.region,
        ageBand: p.age_band,
        isGoogleAuthenticated: !!p.account_id,
      };
    }
  }

  return null;
}
