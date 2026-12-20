/**
 * @file identity.ts
 * @package @oddly/api
 *
 * Guest identity creation and session cookie issuance (P3.04).
 * Zero-friction onboarding: players can play immediately as guests (F1).
 */

import { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { calculateStreak, getTwinDay } from "@oddly/shared";
import { PlayersRepository } from "../db/players.repo.js";
import { getAuthAccount } from "../auth/tokens.js";
import { prisma } from "../db/client.js";
import { randomUUID } from "node:crypto";

export const identityRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /v1/identity/guest — initialize or refresh guest identity
  app.post<{ Body: { did: string; region: string; age_band: string; age_confirmed?: boolean } }>(
    "/v1/identity/guest",
    {
      schema: {
        description: "Register or verify a guest device identity",
        tags: ["Identity"],
        body: z.object({
          did: z.string().min(16).max(128),
          region: z.string().min(2).max(10).default("IN"),
          age_band: z.string().min(3).max(10).default("18-24"),
          age_confirmed: z.boolean().optional().default(false),
        }),
        response: {
          200: z.object({
            player_id: z.string(),
            did: z.string(),
            region: z.string(),
            age_band: z.string(),
            streak: z.number(),
          }),
        },
      },
    },
    async (req, reply) => {
      const { region, age_band, age_confirmed } = req.body;
      let did = req.body.did;

      const auth = await getAuthAccount(req);
      let previous = auth || process.env.NODE_ENV === "production"
        ? await prisma.player.findUnique({ where: { did }, select: { id: true, account_id: true } })
        : null;
      const signed = req.cookies.oddly_did && req.unsignCookie(req.cookies.oddly_did);
      const ownsGuest = signed && signed.valid && signed.value === did;
      if (previous && (previous.account_id
        ? previous.account_id !== auth?.accountId
        : auth && age_confirmed && !ownsGuest)) {
        did = "did_" + randomUUID();
        previous = null;
      }
      const player = await PlayersRepository.upsertGuest(did, region, age_band, age_confirmed);
      if (auth && age_confirmed) {
        if (!previous || ownsGuest) {
          await prisma.player.updateMany({
            where: { id: player.id, account_id: null },
            data: { account_id: auth.accountId },
          });
        }
      }
      const submissionDates = await PlayersRepository.getPlayerSubmissionDates(player.id);
      const streak = calculateStreak(submissionDates, getTwinDay(new Date()));

      // Issue HTTP-only signed cookies for session persistence
      reply.setCookie("oddly_did", player.did, {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 365 * 24 * 60 * 60, // 1 year
        signed: true,
      });

      reply.setCookie("oddly_at", player.id, {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 365 * 24 * 60 * 60,
        signed: true,
      });

      return {
        player_id: player.id,
        did: player.did,
        region: player.region,
        age_band: player.age_band,
        streak,
      };
    }
  );

  // POST /v1/identity/confirm-age — record server-side 18+ confirmation timestamp (P10V.05 / product §0.1)
  app.post<{ Body?: { did?: string } }>(
    "/v1/identity/confirm-age",
    {
      schema: {
        description: "Record 18+ adult confirmation on the server with timestamp",
        tags: ["Identity"],
        body: z
          .object({
            did: z.string().min(16).max(128).optional(),
          })
          .optional(),
        response: {
          200: z.object({
            ok: z.boolean(),
            player_id: z.string(),
            confirmed_at: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      let playerId: string | undefined;
      const rawCookie = req.cookies.oddly_at;
      if (rawCookie) {
        const unsigned = req.unsignCookie(rawCookie);
        if (unsigned.valid && unsigned.value) {
          playerId = unsigned.value;
        }
      }

      let player;
      if (playerId) {
        player = await PlayersRepository.confirmAge(playerId).catch(() => null);
      }

      if (!player) {
        let cookieDid: string | undefined;
        if (req.cookies.oddly_did) {
          const unsignedDid = req.unsignCookie(req.cookies.oddly_did);
          if (unsignedDid.valid && unsignedDid.value) {
            cookieDid = unsignedDid.value;
          }
        }
        const did =
          req.body?.did ||
          cookieDid ||
          `did_${Math.random().toString(36).slice(2).padEnd(16, "0")}`;
        player = await PlayersRepository.upsertGuest(did, "IN", "18-24", true);
        reply.setCookie("oddly_did", player.did, {
          path: "/",
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 365 * 24 * 60 * 60,
          signed: true,
        });
        reply.setCookie("oddly_at", player.id, {
          path: "/",
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 365 * 24 * 60 * 60,
          signed: true,
        });
      }

      return {
        ok: true,
        player_id: player.id,
        confirmed_at: (player.age_confirmed_at || new Date()).toISOString(),
      };
    }
  );

  // GET /v1/me — fetch player profile and streak from session cookie (strictly requires valid signed session)
  app.get(
    "/v1/me",
    {
      schema: {
        description: "Fetch active player profile and streak",
        tags: ["Identity"],
        response: {
          200: z.object({
            authenticated: z.boolean(),
            player_id: z.string().nullable(),
            streak: z.number(),
          }),
        },
      },
    },
    async (req) => {
      const rawCookie = req.cookies.oddly_at;
      if (!rawCookie) {
        return {
          authenticated: false,
          player_id: null,
          streak: 0,
        };
      }

      const unsigned = req.unsignCookie(rawCookie);
      if (!unsigned.valid || !unsigned.value) {
        return {
          authenticated: false,
          player_id: null,
          streak: 0,
        };
      }
      const playerId = unsigned.value;

      const player = await PlayersRepository.getById(playerId);
      if (!player) {
        return {
          authenticated: false,
          player_id: null,
          streak: 0,
        };
      }

      const submissionDates = await PlayersRepository.getPlayerSubmissionDates(player.id);
      const streak = calculateStreak(submissionDates, getTwinDay(new Date()));

      return {
        authenticated: true,
        player_id: player.id,
        streak,
      };
    }
  );
};
