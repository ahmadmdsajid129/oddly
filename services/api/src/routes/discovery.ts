import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AntiTwinRepository } from "../db/antitwin.repo.js";
import { prisma as db } from "../db/client.js";
import { requireSignedSessionPlayerId } from "./results.js";
import type { StoredAnswer } from "@oddly/shared";

const dayMs = 86400000;
const sixth = [
  ["An hour to spare. Where next?", "A tiny bookshop", "A hidden cafe"],
  ["Pick a sound for the journey", "Rain on glass", "Wheels on rails"],
  ["Choose the last scene", "A surprise ending", "A familiar face"],
  ["What goes in your pocket?", "A compass", "A camera"],
  ["Your extra room becomes...", "A workshop", "A library"],
  ["What would you bring to a picnic?", "A playlist", "A game"],
  ["The lights go out. What now?", "Tell stories", "Watch the stars"],
] as const;
const puzzles = [
  ["Two voices, one landscape", "Dunes", "Forest", "Cliffs", "Lagoon"],
  ["Pick a colour for the evening", "Plum", "Mint", "Amber", "Coral"],
  ["Choose one word for a perfect day", "Wander", "Create", "Rest", "Gather"],
  ["Order the stops", "Cafe, gallery, park", "Gallery, park, cafe", "Park, cafe, gallery"],
  ["Pick a secret signal", "Two taps", "A whistle", "A wave", "A wink"],
  ["Pick a path through the garden", "Bridge", "Arch", "Stepping stones"],
  ["Choose a roof for our treehouse", "Leaves", "Glass", "Tiles"],
  ["Which title fits this tiny story? Moon + train", "Night ride", "Last stop", "Dream ticket"],
] as const;
type Game = {
  kind: string;
  title: string;
  prompt: string;
  options: string[];
  choice?: number;
  result?: string;
};
type Play = { kind: string; scope: string; choice: number; player_id: string; created_at: Date };
export function correctedSync(hits: number, expected: number, n: number) {
  if (n < 5 || expected >= n) return null;
  return Math.round((100 * (hits - expected)) / (n - expected));
}
export function agreed(a: StoredAnswer[], b: StoredAnswer[]) {
  return a.filter((x) =>
    b.some(
      (y) => y.question_id === x.question_id && JSON.stringify(x.value) === JSON.stringify(y.value)
    )
  );
}
function pairData(games: Game[], plays: Play[], me: string, scope: string) {
  for (const game of games) {
    const rows = plays.filter((p) => p.kind === game.kind && p.scope === scope);
    const mine = rows.find((p) => p.player_id === me),
      other = rows.find((p) => p.player_id !== me);
    if (!mine) continue;
    game.choice = mine.choice;
    game.result = other
      ? mine.choice === other.choice
        ? "You picked the same thing."
        : "Their pick was " + game.options[other.choice] + "."
      : "Saved. Check back when both picks are in.";
  }
}
const params = z.object({ id: z.string().uuid(), mode: z.enum(["drop", "orbit"]) });
const body = z
  .object({ kind: z.string().max(32), choice: z.number().int().nonnegative() })
  .optional();
export const discoveryRoutes: FastifyPluginAsyncZod = async (app) => {
  app.route({
    method: ["GET", "POST"],
    url: "/v1/discovery/:mode/:id",
    schema: { params },
    handler: async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const me = requireSignedSessionPlayerId(req, reply);
      if (!me) return;
      const { id, mode } = params.parse(req.params);
      const parsed = body.safeParse(req.body);
      if (!parsed.success || (req.method === "POST" && !parsed.data))
        return reply.code(400).send({ error: "Invalid play" });
      const input = req.method === "POST" ? parsed.data : undefined;
      const games: Game[] = [];
      const add = (kind: string, title: string, prompt: string, options: string[]) =>
        games.push({ kind, title, prompt, options });
      const blocked = async (other: string) =>
        Boolean(
          await db.block.findFirst({
            where: {
              OR: [
                { blocker_id: me, blocked_id: other },
                { blocker_id: other, blocked_id: me },
              ],
            },
          })
        );
      const record = async (scope: string) => {
        if (!input) return true;
        const game = games.find((g) => g.kind === input.kind);
        if (!game || input.choice >= game.options.length) return false;
        await db.discoveryPlay.createMany({
          data: [{ player_id: me, scope, ...input }],
          skipDuplicates: true,
        });
        return true;
      };
      const now = Date.now();
      const today = Math.floor((now - 90 * 60000) / dayMs);
      if (mode === "orbit") {
        const orbit = await db.orbit.findFirst({
          where: { id, status: "active", OR: [{ player_a_id: me }, { player_b_id: me }] },
        });
        if (!orbit) return reply.code(404).send();
        const other = orbit.player_a_id === me ? orbit.player_b_id : orbit.player_a_id;
        if (await blocked(other)) return reply.code(404).send();
        const scope = "orbit:" + id + ":" + today;
        const [prompt, ...options] = puzzles[today % puzzles.length]!;
        add("duo", "Mind merge", prompt, options);
        add("capsule", "Seven-day capsule", "Which outing would you choose next week?", [
          "A night market",
          "A mountain trail",
          "A quiet beach",
        ]);
        if (!(await record(scope))) return reply.code(400).send();
        const [plays, subjects, guesses] = await Promise.all([
          db.discoveryPlay.findMany({
            where: { scope: { startsWith: "orbit:" + id + ":" }, player_id: { in: [me, other] } },
            orderBy: { created_at: "desc" },
          }),
          db.orbitSubjectSync.findMany({
            where: { orbit_id: id, total: { gte: 5 } },
            orderBy: { total: "desc" },
            take: 6,
          }),
          db.telepathyGuess.findMany({
            where: { orbit_id: id, guesser_player_id: me, hit: { not: null } },
            select: { hit: true, baseline_p: true },
          }),
        ]);
        pairData(
          games,
          plays.filter((p) => p.kind !== "capsule" || p.player_id === me),
          me,
          scope
        );
        const capsules = plays
          .filter((p) => p.player_id === me && p.kind === "capsule")
          .slice(0, 10)
          .map((p) => {
            const theirs = plays.find(
              (x) => x.kind === p.kind && x.scope === p.scope && x.player_id === other
            );
            const opens = +p.created_at + 7 * dayMs;
            return {
              opens: new Date(opens).toISOString(),
              message:
                opens > now
                  ? "Sealed"
                  : !theirs
                    ? "Waiting for both picks"
                    : theirs.choice === p.choice
                      ? "You both chose " + games[1]!.options[p.choice]
                      : "You chose " +
                        games[1]!.options[p.choice] +
                        ". They chose " +
                        games[1]!.options[theirs.choice],
            };
          });
        const shared = new Set(
          plays.filter((p) => p.player_id === other && p.kind === "duo").map((p) => p.scope)
        );
        const flowers = plays.filter(
          (p) => p.player_id === me && shared.has(p.scope) && p.kind === "duo"
        ).length;
        return {
          games,
          flowers,
          capsules,
          subjects: subjects.map((s) => ({
            name: s.tag_slug,
            percent: Math.round((s.agreed / s.total) * 100),
          })),
          sync: correctedSync(
            guesses.filter((g) => g.hit).length,
            guesses.reduce((s, g) => s + g.baseline_p, 0),
            guesses.length
          ),
        };
      }
      const sub = await db.submission.findFirst({
        where: { player_id: me, drop_id: id, is_bot_flagged: false },
        include: { drop: { include: { questions: { orderBy: { position: "asc" } } } } },
      });
      if (!sub) return reply.code(404).send();
      const scope = "drop:" + id;
      const date = +sub.drop_date;
      const mine = sub.answers as unknown as StoredAnswer[];
      const [match, settings, count, history, submitted] = await Promise.all([
        db.match.findFirst({
          where: {
            drop_id: id,
            is_provisional: false,
            is_mutual: true,
            OR: [{ player_a_id: me }, { player_b_id: me }],
          },
        }),
        db.appConfig.findMany({
          where: { key: { in: ["privacy.k_anonymity_min_size", "antitwin.min_pool"] } },
        }),
        db.submission.count({ where: { drop_id: id, is_bot_flagged: false } }),
        db.match.findMany({
          where: {
            is_provisional: false,
            is_mutual: true,
            OR: [{ player_a_id: me }, { player_b_id: me }],
            drop_date: { gte: new Date(date - 89 * dayMs), lte: sub.drop_date },
          },
          select: {
            drop_date: true,
            player_a_id: true,
            player_b_id: true,
            similarity_score: true,
            lane_id: true,
          },
        }),
        db.submission.findMany({
          where: {
            player_id: me,
            drop_date: { gte: new Date(date - 29 * dayMs), lte: sub.drop_date },
          },
          select: { drop_date: true, answers: true },
        }),
      ]);
      const floor = (key: string, min: number) =>
        Math.max(min, Number(settings.find((x) => x.key === key)?.value) || min);
      const k = floor("privacy.k_anonymity_min_size", 20);
      const partner = match && (match.player_a_id === me ? match.player_b_id : match.player_a_id);
      const other = partner && !(await blocked(partner)) ? partner : null;
      const [prompt, ...options] = sixth[Math.floor(date / dayMs) % sixth.length]!;
      add("sixth", "The sixth question", prompt, options);
      const questions = sub.drop.questions;
      const number = (q: string) => questions.findIndex((x) => x.id === q) + 1;
      const crowd = mine.find((a) => typeof a.value === "string" && number(a.question_id) > 0);
      if (crowd)
        add(
          "crowd",
          "Predict the crowd",
          "What share picked your answer on question " + number(crowd.question_id) + "?",
          Array.from({ length: 21 }, (_, i) => i * 5 + "%")
        );
      add(
        "mystery",
        "Daily mystery",
        "Which question had the most evenly split answers?",
        questions.map((q) => "Question " + q.position)
      );
      const weekend = [0, 6].includes(sub.drop_date.getUTCDay());
      if (weekend)
        add("world", "Weekend forecast", "Which sixth pick will win across all lanes?", options);
      if (count >= floor("antitwin.min_pool", 200))
        add(
          "opposite",
          "Opposite instincts",
          "How many of your picks will differ from your Anti-Twin?",
          mine.map((_, i) => String(i + 1))
        );
      if (other) {
        const twin = await db.submission.findFirst({
          where: { player_id: other, drop_id: id },
          select: { answers: true },
        });
        if (twin) {
          const same = agreed(mine, twin.answers as unknown as StoredAnswer[]);
          const split = questions.find((q) => !same.some((a) => a.question_id === q.id));
          if (split)
            add(
              "why",
              "Where you split",
              "What guided your choice on question " + split.position + "?",
              ["First instinct", "A memory", "Pure curiosity", "The practical option"]
            );
        }
      }
      if (!(await record(scope))) return reply.code(400).send();
      const plays = await db.discoveryPlay.findMany({
        where: { scope, player_id: { in: other ? [me, other] : [me] } },
      });
      pairData(games, plays, me, scope);
      for (const game of games) {
        if (game.choice === undefined) continue;
        if (game.kind === "sixth" && !other)
          game.result = sub.drop.pairing_locked_at
            ? "Your pick is saved. No mutual pair this round."
            : "Sealed until the final pairing and both picks are in.";
        if (["mystery", "crowd", "world", "opposite"].includes(game.kind))
          game.result = "Saved. Waiting for enough players and the final result.";
      }
      if (sub.drop.pairing_locked_at && count >= k) {
        const stats = await db.answerStat.findMany({ where: { drop_id: id } });
        const prediction = games.find((g) => g.kind === "crowd");
        if (prediction?.choice !== undefined && crowd) {
          const stat = stats.find(
            (s) => s.question_id === crowd.question_id && s.value === crowd.value
          );
          if (stat) {
            const pct = Math.round((stat.count / count) * 100);
            prediction.result =
              pct +
              "% picked it. Your estimate was " +
              Math.abs(pct - prediction.choice * 5) +
              " points away.";
          }
        }
        const mystery = games.find((g) => g.kind === "mystery");
        if (mystery?.choice !== undefined) {
          const diversity = questions.map((q) =>
            stats.filter((s) => s.question_id === q.id).reduce((sum, s) => sum + s.count ** 2, 0)
          );
          if (diversity.every((d) => d > 0))
            mystery.result =
              "Most evenly split: " +
              mystery.options.filter((_, i) => diversity[i] === Math.min(...diversity)).join(", ");
        }
        const world = games.find((g) => g.kind === "world");
        if (world?.choice !== undefined) {
          const drops = await db.drop.findMany({
            where: { drop_date: sub.drop_date },
            select: { id: true },
          });
          const votes = await db.discoveryPlay.findMany({
            where: {
              kind: "sixth",
              scope: { in: drops.map((d) => "drop:" + d.id) },
              created_at: { lte: sub.drop.closes_at },
            },
            distinct: ["player_id"],
            orderBy: { created_at: "asc" },
            select: { player_id: true, choice: true },
          });
          if (votes.length >= k)
            world.result =
              Math.round((100 * votes.filter((v) => v.choice === 0).length) / votes.length) +
              "% picked " +
              options[0] +
              " across lanes.";
        }
        const anti = games.find((g) => g.kind === "opposite");
        if (anti?.choice !== undefined) {
          const opposite = await AntiTwinRepository.getOrComputeAntiTwin(
            id,
            me,
            2000,
            floor("antitwin.min_pool", 200)
          );
          if (opposite.differed_count !== undefined)
            anti.result =
              "You differed on " + opposite.differed_count + " picks. Their answers stay private.";
        }
      }
      const encounters = other
        ? history.filter((h) => h.player_a_id === other || h.player_b_id === other)
        : [];
      const reunion = encounters.filter((h) => +h.drop_date < date).length;
      const stamps = [
        history.length && "First pair",
        history.some((h) => h.similarity_score === 1) && "Perfect match",
        reunion && "Reunion",
        encounters.filter((h) => +h.drop_date === date).length > 1 && "Super Twin",
      ].filter(Boolean);
      const wrapped = [7, 30].map((days) => {
        const since = date - (days - 1) * dayMs;
        const rows = submitted.filter((s) => +s.drop_date >= since);
        const pairs = history.filter((h) => +h.drop_date >= since);
        return {
          days,
          questions: rows.reduce(
            (n, s) => n + (Array.isArray(s.answers) ? s.answers.length : 0),
            0
          ),
          pairs: pairs.length,
          perfect: pairs.filter((h) => h.similarity_score === 1).length,
        };
      });
      return { games, stamps, wrapped, reunion, locked: Boolean(other), small: count < 200 };
    },
  });
};
