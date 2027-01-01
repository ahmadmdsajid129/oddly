import { isDropRevealed } from "../lib/drop-reveal.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AntiTwinRepository } from "../db/antitwin.repo.js";
import { prisma as db } from "../db/client.js";
import { requireSignedSessionPlayerId } from "./results.js";
import type { StoredAnswer } from "@oddly/shared";
import { crowdForecasts, distributionScore, leastPicked } from "@oddly/shared/party";

const dayMs = 86400000;
export const sixth = [
  ["An hour to spare. Where next?", "A tiny bookshop", "A hidden cafe"],
  ["Pick a sound for the journey", "Rain on glass", "Wheels on rails"],
  ["Choose the last scene", "A surprise ending", "A familiar face"],
  ["What goes in your pocket?", "A compass", "A camera"],
  ["Your extra room becomes...", "A workshop", "A library"],
  ["What would you bring to a picnic?", "A playlist", "A game"],
  ["The lights go out. What now?", "Tell stories", "Watch the stars"],
] as const;
export const puzzles = [
  [
    "duo",
    "Mind merge",
    "Meet somewhere without planning it.",
    "Dunes",
    "Forest",
    "Cliffs",
    "Lagoon",
  ],
  ["colour", "Same colour", "Pick a colour for the evening.", "Violet", "Coral", "Sun", "Mint"],
  ["word", "One word", "A perfect day in one word?", "Wander", "Create", "Rest", "Gather"],
  [
    "order",
    "Rank together",
    "Plan a route through town.",
    "Cafe, gallery, park",
    "Gallery, park, cafe",
    "Park, cafe, gallery",
    "Cafe, park, gallery",
    "Park, gallery, cafe",
    "Gallery, cafe, park",
  ],
  [
    "blind",
    "Blind choice",
    "Which meeting place will your partner pick?",
    "Dunes",
    "Forest",
    "Cliffs",
    "Lagoon",
  ],
  [
    "memory",
    "Memory duo",
    "Remember the three symbols in order.",
    "Moon, Star, Leaf",
    "Star, Leaf, Moon",
    "Leaf, Moon, Star",
    "Star, Moon, Leaf",
  ],
  ["build", "Build together", "Pick one part of a treehouse.", "Leaves", "Glass", "Tiles"],
  [
    "emoji",
    "Emoji puzzle",
    "Which title fits this tiny story? \u{1F319} + \u{1F686}",
    "Night ride",
    "Last stop",
    "Dream ticket",
  ],
] as const;
const memoryIndex = (day: number) => (Math.imul(day, 31) >>> 0) % 4;
type Game = {
  kind: string;
  title: string;
  prompt: string;
  options: string[];
  choice?: number;
  result?: string;
  preview?: string;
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
async function worldwide(date: Date, k: number) {
  const drops = await db.drop.findMany({
    where: { drop_date: date, pairing_locked_at: { not: null } },
    select: { id: true, closes_at: true },
  });
  if (!drops.length) return null;
  const votes = await db.discoveryPlay.findMany({
    where: {
      kind: "sixth",
      scope: { in: drops.map((d) => "drop:" + d.id) },
      created_at: { lte: new Date(Math.min(...drops.map((d) => +d.closes_at))) },
    },
    distinct: ["player_id"],
    orderBy: [{ created_at: "asc" }, { scope: "asc" }],
    select: { player_id: true, choice: true },
  });
  if (votes.length < k) return null;
  const [prompt, left, right] = sixth[Math.floor(+date / dayMs) % sixth.length]!;
  return {
    date: date.toISOString().slice(0, 10),
    prompt,
    left,
    right,
    percent: Math.round((100 * votes.filter((v) => v.choice === 0).length) / votes.length),
  };
}

export const discoveryRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/discovery/weekend", async (_req, reply) => {
    reply.header("Cache-Control", "public, max-age=300");
    const dates = await db.drop.findMany({
      where: {
        pairing_locked_at: { not: null },
        drop_date: { gte: new Date(Date.now() - 9 * dayMs) },
      },
      orderBy: { drop_date: "desc" },
      distinct: ["drop_date"],
      select: { drop_date: true },
    });
    const weekend = dates.find((d) => [0, 6].includes(d.drop_date.getUTCDay()));
    const setting = await db.appConfig.findUnique({
      where: { key: "privacy.k_anonymity_min_size" },
    });
    return {
      event: weekend
        ? await worldwide(weekend.drop_date, Math.max(20, Number(setting?.value) || 20))
        : null,
    };
  });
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
        const first = me === orbit.player_a_id;
        for (const [kind, title, prompt, ...options] of puzzles) {
          if (kind === "build")
            add(
              kind,
              title,
              first ? "Choose a treehouse roof." : "Choose a way inside.",
              first ? options : ["Rope", "Ladder", "Stairs"]
            );
          else if (kind === "memory") {
            add(kind, title, prompt, options);
            games[games.length - 1]!.preview = options[memoryIndex(today)];
          } else add(kind, title, prompt, options);
        }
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
        const paired = games.filter((g) => g.kind !== "capsule" && g.choice !== undefined);
        const partnerPick = (kind: string) =>
          plays.find((p) => p.scope === scope && p.kind === kind && p.player_id === other)?.choice;
        for (const game of paired) {
          const mine = game.choice!;
          const theirs = partnerPick(game.kind);
          if (game.kind === "blind") {
            const picked = partnerPick("duo");
            game.result =
              picked === undefined
                ? "Waiting for their meeting place."
                : picked === mine
                  ? "You read their mind."
                  : "They went to " + game.options[picked] + ".";
          }
          if (game.kind === "memory") {
            delete game.preview;
            if (theirs !== undefined)
              game.result =
                [mine, theirs].filter((i) => i === memoryIndex(today)).length +
                " of you remembered the sequence.";
          }
          if (theirs === undefined) continue;
          if (game.kind === "colour") {
            const distance = Math.abs(theirs - mine);
            game.result =
              distance === 0
                ? "Perfect colour match."
                : Math.min(distance, 4 - distance) + " steps apart on the colour wheel.";
          }
          if (game.kind === "order") {
            const order = game.options[mine]!.split(", ");
            const otherOrder = game.options[theirs]!.split(", ");
            game.result =
              order.filter((v, i) => otherOrder[i] === v).length + " stops in the same position.";
          }
          if (game.kind === "build") {
            const roof = ["leaves", "glass", "tiles"][first ? mine : theirs];
            const access = ["rope", "ladder", "stairs"][first ? theirs : mine];
            game.result =
              "Your treehouse has a roof of " + roof + " and a secret entrance by " + access + ".";
          }
        }
        const capsules = plays
          .filter((p) => p.player_id === me && p.kind === "capsule")
          .slice(0, 10)
          .map((p) => {
            const theirs = plays.find(
              (x) => x.kind === p.kind && x.scope === p.scope && x.player_id === other
            );
            const opens = Math.max(+p.created_at, theirs ? +theirs.created_at : 0) + 7 * dayMs;
            return {
              opens: new Date(opens).toISOString(),
              message:
                opens > now
                  ? "Sealed"
                  : !theirs
                    ? "Waiting for both picks"
                    : theirs.choice === p.choice
                      ? "You both chose " +
                        games.find((g) => g.kind === "capsule")!.options[p.choice]
                      : "You chose " +
                        games.find((g) => g.kind === "capsule")!.options[p.choice] +
                        ". They chose " +
                        games.find((g) => g.kind === "capsule")!.options[theirs.choice],
            };
          });
        const shared = new Set(
          plays
            .filter((p) => p.player_id === other && p.kind !== "capsule")
            .map((p) => p.scope + ":" + p.kind)
        );
        const flowers = plays.filter(
          (p) => p.player_id === me && shared.has(p.scope + ":" + p.kind)
        ).length;
        if (!paired.some((g) => g.kind === "blind") && paired.some((g) => g.kind === "duo")) {
          games[0]!.result = "Try Blind choice to reveal your partner's pick.";
        }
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
        isDropRevealed(sub.drop) ? db.match.findFirst({
          where: {
            drop_id: id,
            is_provisional: false,
            is_mutual: true,
            OR: [{ player_a_id: me }, { player_b_id: me }],
          },
        }) : null,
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
      const existingPlays = await db.discoveryPlay.findMany({
        where: { scope, player_id: { in: other ? [me, other] : [me] } },
      });
      const crowd = mine.find((a) => typeof a.value === "string" && number(a.question_id) > 0);
      const candidates = z.array(z.object({value:z.string(),label:z.string()})).min(2).max(4);
      const group = questions.flatMap(q=>{
        if(q.format!=="pick1" && q.format!=="scene")return [];
        const raw=q.payload as {options?:unknown;illustrations?:unknown};
        const parsed=candidates.safeParse(raw?.options??raw?.illustrations??q.options);
        if(!parsed.success||new Set(parsed.data.map(o=>o.value)).size!==parsed.data.length)return [];
        return [{question:q.id,position:q.position,options:parsed.data}];
      })[0];
      const forecasts = crowdForecasts(group?.options.length??0);
      const forecastClosed = Boolean(sub.drop.pairing_locked_at) || now >= +sub.drop.closes_at;
      const isGroupPrediction = input?.kind === "crowd_guess" || input?.kind === "odd_pick";
      const alreadyPlayed = (kind: string) => existingPlays.some(p => p.player_id === me && p.kind === kind);
      if (forecastClosed && isGroupPrediction && !alreadyPlayed(input.kind))
        return reply.code(409).send({ error: "The prediction window has closed." });
      if(group){
        if (!forecastClosed || alreadyPlayed("crowd_guess"))
          add("crowd_guess","Crowd Guess",`How will the lane split on question ${group.position}?`,
            forecasts.map(f=>group.options.map((o,i)=>`${o.label} ${f[i]}%`).join(" · ")));
        if (!forecastClosed || alreadyPlayed("odd_pick"))
          add("odd_pick","Odd Pick",`Which choice will be least picked on question ${group.position}?`,group.options.map(o=>o.label));
      }
      if (crowd && (!group || input?.kind==="crowd" || existingPlays.some(p=>p.player_id===me&&p.kind==="crowd")))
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
      const whyRows = existingPlays.filter(p=>p.kind==="why");
      if (other && whyRows.length === 2)
        add("reaction", "Your reaction", "How did their explanation land?", [
          "Makes sense",
          "Still disagree",
          "You changed my mind",
          "Fair enough",
        ]);
      if (!(await record(scope))) return reply.code(400).send();
      const plays = input ? await db.discoveryPlay.findMany({
        where: { scope, player_id: { in: other ? [me, other] : [me] } },
      }) : existingPlays;
      pairData(games, plays, me, scope);
      for (const game of games) {
        if (game.choice === undefined) continue;
        if (game.kind === "sixth" && !other)
          game.result = isDropRevealed(sub.drop)
            ? "Your pick is saved. No mutual pair this round."
            : "Sealed until the final pairing and both picks are in.";
        if (["mystery", "crowd", "crowd_guess", "odd_pick", "world", "opposite"].includes(game.kind))
          game.result = "Saved. Waiting for enough players and the final result.";
      }
      if (isDropRevealed(sub.drop) && count >= k) {
        const stats = await db.answerStat.findMany({ where: { drop_id: id } });
        if(group){
          const counts=group.options.map(o=>stats.find(row=>row.question_id===group.question&&row.value===o.value)?.count??0);
          if(counts.reduce((n,c)=>n+c,0)>=k){
            const forecast=games.find(g=>g.kind==="crowd_guess");
            if(forecast?.choice!==undefined&&forecasts[forecast.choice]){
              const score=distributionScore(forecasts[forecast.choice]!,counts);
              if(score!==null)forecast.result=`Your crowd forecast scored ${score}/100.`;
            }
            const odd=games.find(g=>g.kind==="odd_pick");
            if(odd?.choice!==undefined){
              const least=leastPicked(counts);
              odd.result=`${least.includes(odd.choice)?"You found a least-picked option.":"The crowd went another way."} ${least.length>1?"Tied least-picked":"Least picked"} · ${least.map(i=>group.options[i]!.label).join(" · ")}`;
            }
          }
        }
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
          const event = await worldwide(sub.drop_date, k);
          if (event) world.result = event.percent + "% picked " + event.left + " across lanes.";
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
      const milestones = await db.orbit.findMany({
        where: { status: "active", OR: [{ player_a_id: me }, { player_b_id: me }] },
        select: { co_streak_best: true, id: true },
      });
      const playedTogether = milestones.length
        ? await db.discoveryPlay.count({
            where: {
              player_id: me,
              kind: "duo",
              OR: milestones.map((o) => ({ scope: { startsWith: "orbit:" + o.id + ":" } })),
            },
          })
        : 0;
      const stamps = [
        playedTogether > 0 && "First Orbit pick",
        milestones.some((o) => o.co_streak_best >= 7) && "Shared week",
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
