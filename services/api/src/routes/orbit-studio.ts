import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { todayDropDate, offsetDate } from "@oddly/shared";

const kinds = ["postcard", "handshake", "comic", "weekly"] as const;
type Kind = (typeof kinds)[number];
type Play = { scope: string; kind: string; choice: number; player_id: string; created_at: Date };
const dateSchema = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine((s) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("play"),
    kind: z.enum(kinds),
    date: dateSchema,
    choice: z.number().int().min(0).max(124),
  }),
  z.object({
    action: z.literal("pin"),
    kind: z.enum(kinds),
    date: dateSchema,
    pinned: z.boolean(),
  }),
]);

// Version-one decks are immutable after launch. Future decks must use a new scope version so saved artifacts keep their original meaning.
const postcards = [
  {
    places: ["Rooftop at dusk", "Quiet bookshop", "A moonlit train", "A garden cafe"],
    lines: [
      "Wish you were here",
      "We would laugh here",
      "A moment of calm",
      "Let's take the scenic route",
    ],
  },
  {
    places: ["A snowy cabin", "Tiny seaside town", "An old arcade", "A park bench"],
    lines: ["A tiny hello", "This made me smile", "Save me a seat", "One for our memories"],
  },
  {
    places: ["A planet with two moons", "A lighthouse", "A mountain trail", "A night market"],
    lines: ["Same wavelength", "A little adventure", "A good kind of weird", "Take the long way"],
  },
  {
    places: ["A cinema in the rain", "A riverboat", "A secret library", "A floating island"],
    lines: [
      "What a coincidence",
      "A day to remember",
      "Two tickets, please",
      "Here's to small joys",
    ],
  },
  {
    places: ["An underwater library", "A windy hill", "An old cinema", "A bakery at dawn"],
    lines: [
      "Small things matter",
      "A pocket of sunshine",
      "Let's get lost here",
      "Our little detour",
    ],
  },
  {
    places: ["A bamboo forest", "A tiny theatre", "A quiet museum", "A sky full of kites"],
    lines: [
      "What would we find?",
      "A good day for wonder",
      "Same little universe",
      "A surprise around the corner",
    ],
  },
  {
    places: ["A train through clouds", "A seaside cafe", "A rooftop garden", "A vintage arcade"],
    lines: [
      "A postcard from nowhere",
      "One more adventure",
      "Take a deep breath",
      "We should remember this",
    ],
  },
  {
    places: ["A lantern festival", "A foggy lighthouse", "A treehouse", "A street of murals"],
    lines: [
      "A small bright thing",
      "A good kind of quiet",
      "Look at that",
      "A little pocket of joy",
    ],
  },
  {
    places: ["A bookshop on wheels", "A lake at sunrise", "A secret garden", "A moonlit bridge"],
    lines: [
      "Here for the little moments",
      "One lucky coincidence",
      "A place for daydreams",
      "See what we found",
    ],
  },
  {
    places: [
      "A cinema under stars",
      "A mountain cabin",
      "A glass greenhouse",
      "An island of clouds",
    ],
    lines: [
      "A tiny escape",
      "That's our kind of strange",
      "Keep this memory",
      "Where shall we go next?",
    ],
  },
];
const comicPrompts = [
  {
    first: [
      "A cat steals the map",
      "A paper robot waves",
      "A bird drops a ticket",
      "A cloud falls asleep",
    ],
    second: ["Build a tiny boat", "Follow the crumbs", "Start a dance party", "Offer a cup of tea"],
  },
  {
    first: [
      "The moon loses its hat",
      "A fox misses the train",
      "A pencil comes to life",
      "A frog finds a crown",
    ],
    second: ["Invent a disguise", "Ask a friendly ghost", "Make a paper plane", "Share a sandwich"],
  },
  {
    first: [
      "A snail wins the race",
      "A lamp tells a joke",
      "A star falls in a cup",
      "An owl opens a bakery",
    ],
    second: ["Draw a new map", "Write a postcard", "Call for a parade", "Plant a little flower"],
  },
  {
    first: [
      "A robot forgets its name",
      "A cat opens a hotel",
      "A cloud drops a rainbow",
      "A pencil draws a door",
    ],
    second: [
      "Make a tiny flag",
      "Offer a cup of tea",
      "Take a wrong turn",
      "Start a marching band",
    ],
  },
  {
    first: [
      "A frog buys a telescope",
      "A bird delivers a crown",
      "A moon makes pancakes",
      "A fox finds a puzzle",
    ],
    second: [
      "Invite a friendly ghost",
      "Build a cardboard castle",
      "Share a sandwich",
      "Write a silly song",
    ],
  },
  {
    first: [
      "A snail becomes a detective",
      "A star misses its orbit",
      "A robot adopts a plant",
      "An owl discovers a ticket",
    ],
    second: [
      "Follow a trail of stars",
      "Make a paper plane",
      "Plant a little flower",
      "Turn on the disco lights",
    ],
  },
  {
    first: [
      "A cat drives a bus",
      "A bird opens a shop",
      "A cloud borrows a scarf",
      "A pencil runs away",
    ],
    second: [
      "Draw a new map",
      "Put on matching hats",
      "Call for a parade",
      "Invent a secret handshake",
    ],
  },
  {
    first: [
      "A fox starts a band",
      "A frog takes a nap",
      "A snail finds a coin",
      "A robot bakes a cake",
    ],
    second: [
      "Share the last slice",
      "Catch the next train",
      "Write a postcard",
      "Build a tower of books",
    ],
  },
  {
    first: [
      "A moon gets the hiccups",
      "A bird becomes a pilot",
      "A cat puts on glasses",
      "An owl finds a tiny door",
    ],
    second: [
      "Ask a friendly ghost",
      "Offer a cup of tea",
      "Take a scenic route",
      "Start a dance party",
    ],
  },
  {
    first: [
      "A pencil learns to swim",
      "A star wears sunglasses",
      "A frog runs a cafe",
      "A cloud makes a wish",
    ],
    second: [
      "Build a tiny boat",
      "Make a paper plane",
      "Plant a little flower",
      "Share a sandwich",
    ],
  },
];
export const handshakeMarks = ["Sun", "Moon", "Heart", "Star", "Wave"];
const weeklyObjects = [
  "A golden ticket",
  "A tiny telescope",
  "A paper crown",
  "A secret compass",
  "A folded star",
  "A moon postcard",
  "A lucky leaf",
];
const dayNumber = (date: string) => Math.floor(Date.parse(date) / 86400000);
export function weekStart(date: string) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return offsetDate(date, -((weekday + 6) % 7));
}
export function decodeHandshake(value: number) {
  return [Math.floor(value / 25), Math.floor(value / 5) % 5, value % 5];
}
function weeklyClue(date: string, side: number) {
  const w = Math.floor(dayNumber(date) / 7);
  if (side === 0) {
    const start = 2 + (w % 6),
      jump = 2 + (w % 4),
      answer = start + 3 * jump;
    const options = [answer - 1, answer, answer + 2, answer + jump + 1].map(String);
    const shift = w % 4;
    const shifted = options.slice(shift).concat(options.slice(0, shift));
    return {
      prompt:
        "Complete the sequence: " + [start, start + jump, start + jump * 2].join(", ") + ", ?",
      options: shifted,
      answer: shifted.indexOf(String(answer)),
      piece: answer,
    };
  }
  const directions = ["North", "East", "South", "West"],
    start = w % 4,
    steps = 1 + (w % 3);
  const end = (start + steps) % 4;
  const options = directions.slice((w + 1) % 4).concat(directions.slice(0, (w + 1) % 4));
  return {
    prompt:
      "Face " +
      directions[start] +
      ". Turn right " +
      steps +
      (steps === 1 ? " time" : " times") +
      ". Which way are you facing?",
    options,
    answer: options.indexOf(directions[end]!),
    piece: end + 1,
  };
}
export function definition(kind: Kind, date: string, side: number) {
  const n = dayNumber(date);
  if (kind === "postcard") {
    const p = postcards[n % postcards.length]!;
    return {
      prompt: side === 0 ? "Choose a place for your postcard." : "Choose the message on the back.",
      options: side === 0 ? p.places : p.lines,
    };
  }
  if (kind === "comic") {
    const p = comicPrompts[n % comicPrompts.length]!;
    return {
      prompt: side === 0 ? "Choose how the story begins." : "Choose what happens next.",
      options: side === 0 ? p.first : p.second,
    };
  }
  if (kind === "handshake")
    return {
      prompt: "Pick three marks in order. Your Twin makes their own sequence.",
      options: handshakeMarks,
    };
  const { prompt, options } = weeklyClue(date, side);
  return { prompt, options };
}
export function validChoice(kind: Kind, date: string, side: number, value: number) {
  if (!Number.isInteger(value) || value < 0) return false;
  if (kind === "handshake") return value < 125;
  if (kind === "weekly") return value === weeklyClue(date, side).answer;
  return value < definition(kind, date, side).options.length;
}
export function combined(kind: Kind, date: string, left: number, right: number) {
  if (kind === "handshake") {
    const a = decodeHandshake(left),
      b = decodeHandshake(right);
    return {
      left: a.map((i) => handshakeMarks[i]!),
      right: b.map((i) => handshakeMarks[i]!),
      score: a.filter((x, i) => x === b[i]).length,
    };
  }
  if (kind === "weekly") {
    const first = weeklyClue(date, 0).piece,
      second = weeklyClue(date, 1).piece;
    const object =
      weeklyObjects[(first + second + Math.floor(dayNumber(date) / 7)) % weeklyObjects.length]!;
    return { left: ["Code " + first], right: ["Mark " + second], treasure: object };
  }
  return {
    left: [definition(kind, date, 0).options[left]!],
    right: [definition(kind, date, 1).options[right]!],
  };
}
const scope = (orbit: string, kind: Kind, date: string) =>
  "studio:" + orbit + ":" + kind + ":" + date;
function parseScope(value: string) {
  const [, , kind, date] = value.split(":");
  if (!kind || !kinds.includes(kind as Kind) || !date || !dateSchema.safeParse(date).success)
    return null;
  return { kind: kind as Kind, date };
}
type StudioRow = {
  kind: Kind;
  date: string;
  scope: string;
  mine?: number;
  peer?: number;
  left?: number;
  right?: number;
  pinned: boolean;
  completed: string | null;
};
function rounds(rows: Play[], me: string, leftId: string, rightId: string) {
  const map = new Map<string, StudioRow>();
  for (const p of rows) {
    const parsed = parseScope(p.scope);
    if (!parsed) continue;
    const r = map.get(p.scope) ?? { ...parsed, scope: p.scope, pinned: false, completed: null };
    if (p.kind === "pin") {
      if (p.player_id === me) r.pinned = true;
    } else if (p.kind === r.kind) {
      if (p.player_id === me) r.mine = p.choice;
      else r.peer = p.choice;
      if (p.player_id === leftId) r.left = p.choice;
      if (p.player_id === rightId) r.right = p.choice;
      const created = p.created_at.toISOString();
      if (!r.completed || created > r.completed) r.completed = created;
    }
    map.set(p.scope, r);
  }
  return map;
}
function view(r: StudioRow, side: number) {
  const done = r.left !== undefined && r.right !== undefined;
  return {
    kind: r.kind,
    date: r.date,
    ...definition(r.kind, r.date, side),
    mine: r.mine ?? null,
    partnerReady: r.peer !== undefined,
    complete: done,
    pinned: r.pinned,
    result: done ? combined(r.kind, r.date, r.left!, r.right!) : null,
    completed: done ? r.completed : null,
  };
}
export const orbitStudioRoutes: FastifyPluginAsyncZod = async (app) => {
  app.route({
    method: ["GET", "POST"],
    url: "/v1/orbits/:id/studio",
    schema: {
      params: z.object({ id: z.string().uuid() }),
      querystring: z.object({ offset: z.coerce.number().int().min(0).max(100000).optional() }),
    },
    handler: async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const auth = await resolveAuthenticatedPlayer(req);
      if (!auth?.isGoogleAuthenticated) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const { id } = req.params as { id: string };
      const offset = (req.query as { offset?: number }).offset ?? 0;
      const member = await prisma.orbit.findFirst({
        where: { id, status: "active", OR: [{ player_a_id: auth.id }, { player_b_id: auth.id }] },
        include: {
          player_a: { select: { account_id: true } },
          player_b: { select: { account_id: true } },
        },
      });
      if (!member) return reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
      const left = member.player_a_id,
        right = member.player_b_id,
        me = auth.id,
        side = me === left ? 0 : 1,
        other = side === 0 ? right : left;
      const owner = side === 0 ? member.player_a.account_id : member.player_b.account_id;
      const partner = side === 0 ? member.player_b.account_id : member.player_a.account_id;
      const blocked = (db: Pick<typeof prisma, "block"> = prisma) =>
        db.block.findFirst({
          where: {
            OR: [
              {
                AND: [
                  {
                    OR: [
                      { blocker_id: me },
                      ...(owner ? [{ blocker: { account_id: owner } }] : []),
                    ],
                  },
                  {
                    OR: [
                      { blocked_id: other },
                      ...(partner ? [{ blocked: { account_id: partner } }] : []),
                    ],
                  },
                ],
              },
              {
                AND: [
                  {
                    OR: [
                      { blocked_id: me },
                      ...(owner ? [{ blocked: { account_id: owner } }] : []),
                    ],
                  },
                  {
                    OR: [
                      { blocker_id: other },
                      ...(partner ? [{ blocker: { account_id: partner } }] : []),
                    ],
                  },
                ],
              },
            ],
          },
        });
      if (await blocked()) return reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
      const today = todayDropDate(),
        week = weekStart(today);
      const load = () =>
        prisma.discoveryPlay.findMany({
          where: { player_id: { in: [left, right] }, scope: { startsWith: "studio:" + id + ":" } },
          orderBy: { created_at: "asc" },
        });
      let records = await load(),
        map = rounds(records, me, left, right);
      let saved = false;
      if (req.method === "POST") {
        const parsed = body.safeParse(req.body);
        if (!parsed.success) return reply.code(400).send({ error: "INVALID_PLAY" });
        const cmd = parsed.data,
          period = cmd.kind === "weekly" ? week : today,
          key = scope(id, cmd.kind, cmd.date);
        const r = map.get(key);
        if (
          cmd.date > period ||
          (cmd.date !== period && (!r || (r.left === undefined && r.right === undefined)))
        )
          return reply.code(400).send({ error: "ROUND_UNAVAILABLE" });
        if (cmd.action === "play") {
          if (r?.mine !== undefined && r.mine !== cmd.choice)
            return reply.code(409).send({ error: "ALREADY_LOCKED" });
          if (!validChoice(cmd.kind, cmd.date, side, cmd.choice))
            return reply
              .code(400)
              .send({ error: cmd.kind === "weekly" ? "TRY_AGAIN" : "INVALID_CHOICE" });
          // Unique discovery key locks the first choice. Recheck active membership and blocks before writing.
          const outcome = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${id}), 31037)::text`;
            const [current] = await tx.$queryRaw<
              { status: string }[]
            >`SELECT status::text FROM orbits WHERE id=${id} FOR UPDATE`;
            if (current?.status !== "active" || (await blocked(tx))) return "unavailable";
            const count = await tx.discoveryPlay.createMany({
              data: [{ player_id: me, scope: key, kind: cmd.kind, choice: cmd.choice }],
              skipDuplicates: true,
            });
            const mine = await tx.discoveryPlay.findUnique({
              where: { player_id_scope_kind: { player_id: me, scope: key, kind: cmd.kind } },
            });
            if (mine?.choice !== cmd.choice) return "locked";
            if (count.count && owner && partner && owner !== partner) {
              const theirs = await tx.discoveryPlay.findUnique({
                where: { player_id_scope_kind: { player_id: other, scope: key, kind: cmd.kind } },
              });
              await tx.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${partner},${owner},${theirs ? "studio_complete" : "studio_half"},${id + ":" + cmd.kind + ":" + cmd.date}) ON CONFLICT DO NOTHING`;
            }
            return "ok";
          });
          if (outcome === "unavailable")
            return reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
          if (outcome === "locked") return reply.code(409).send({ error: "ALREADY_LOCKED" });
        } else {
          if (r?.left === undefined || r.right === undefined)
            return reply.code(400).send({ error: "ROUND_INCOMPLETE" });
          if (cmd.pinned)
            await prisma.discoveryPlay.createMany({
              data: [{ player_id: me, scope: key, kind: "pin", choice: 1 }],
              skipDuplicates: true,
            });
          else
            await prisma.discoveryPlay.deleteMany({
              where: { player_id: me, scope: key, kind: "pin" },
            });
        }
        saved = true;
        records = await load();
        map = rounds(records, me, left, right);
      }
      const current = kinds.map((kind) => {
        const date = kind === "weekly" ? week : today,
          key = scope(id, kind, date);
        return view(
          map.get(key) ?? { kind, date, scope: key, pinned: false, completed: null },
          side
        );
      });
      const pending = [...map.values()]
        .filter(
          (r) =>
            (r.left === undefined || r.right === undefined) &&
            r.date !== (r.kind === "weekly" ? week : today)
        )
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => view(r, side));
      const memories = [...map.values()]
        .filter((r) => r.left !== undefined && r.right !== undefined)
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            (b.completed ?? "").localeCompare(a.completed ?? "")
        );
      return {
        today,
        week,
        side,
        current,
        pending,
        memories: memories.slice(offset, offset + 12).map((r) => view(r, side)),
        total: memories.length,
        started: member.started_on.toISOString().slice(0, 10),
        bestStreak: member.co_streak_best,
        saved,
      };
    },
  });
};
