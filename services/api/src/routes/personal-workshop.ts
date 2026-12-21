import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { Prisma, todayDropDate, offsetDate } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { resolvePrivatePlayerIds } from "../auth/player-auth.js";
import { weekStart } from "./orbit-studio.js";

const palettes = ["violet", "mint", "coral", "sun", "lilac"] as const;
const faces = ["wink", "smile", "wonder"] as const;
const accessories = ["none", "pin", "crown", "spark", "star", "clock"] as const;
const avatar = z.object({
  palette: z.enum(palettes),
  face: z.enum(faces),
  accessory: z.enum(accessories),
});
const moods = ["Curious", "Calm", "Excited", "Reflective", "Hopeful"] as const;
const date = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine((s) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("avatar"), avatar }),
  z.object({ action: z.literal("guess"), week: date, choice: z.number().int().min(0).max(9) }),
  z.object({
    action: z.literal("seal"),
    mood: z.enum(moods),
    note: z.string().trim().min(1).max(240),
  }),
  z.object({ action: z.literal("open"), date }),
  z.object({ action: z.literal("remove"), date }),
]);
type Avatar = z.infer<typeof avatar>;
type Replay = {
  source: string;
  prompt: string;
  options: string[];
  answer: number;
  date: string;
  guess?: number;
};
type Capsule = { mood: string; note: string; opened?: boolean };
type Row = { kind: string; scope: string; data: unknown };
const starter: Avatar = { palette: "violet", face: "smile", accessory: "none" };
const secrets = [
  { id: "first", title: "First ink", hint: "Complete your first Drop", reward: "pin" },
  {
    id: "three",
    title: "Three little rituals",
    hint: "Play three different Drops",
    reward: "crown",
  },
  {
    id: "week",
    title: "A week's worth of you",
    hint: "Play on seven different days",
    reward: "star",
  },
  {
    id: "remember",
    title: "Memory detective",
    hint: "Remember one past answer correctly",
    reward: "spark",
  },
  { id: "seal", title: "Letter to tomorrow", hint: "Seal a personal capsule", reward: null },
  { id: "open", title: "Time traveller", hint: "Open a capsule after its wait", reward: "clock" },
] as const;
type Tx = Prisma.TransactionClient;
type Choice = { label: string; value: string };
function choices(value: unknown): Choice[] {
  return Array.isArray(value)
    ? value.filter((v): v is Choice => typeof v?.label === "string" && typeof v?.value === "string")
    : [];
}
async function offer(tx: Tx, ids: string[], before: string, previous: Row[]): Promise<Replay | null> {
  const seen = new Set(
    previous.filter((r) => r.kind === "replay").map((r) => (r.data as Replay).source)
  );
  const submissions = await tx.submission.findMany({
    where: {
      player_id: { in: ids },
      drop_date: { lt: new Date(before) },
      is_bot_flagged: false,
      OR: [{ is_synthetic: false }, { is_synthetic: null }],
    },
    orderBy: [{ drop_date: "desc" }, { id: "asc" }],
    take: 40,
    select: {
      id: true,
      drop_date: true,
      answers: true,
      drop: {
        select: {
          questions: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              payload: true,
              options: true,
              answerOptions: {
                select: { label: true, value: true },
                orderBy: { display_order: "asc" },
              },
            },
          },
        },
      },
    },
  });
  for (const submission of submissions) {
    if (!Array.isArray(submission.answers)) continue;
    for (const q of submission.drop.questions) {
      const a = submission.answers.find(
        (v) => v && typeof v === "object" && !Array.isArray(v) && v.question_id === q.id
      ) as { value?: unknown } | undefined;
      if (typeof a?.value !== "string") continue;
      const payload = q.payload as Record<string, unknown>;
      const list =
        [
          q.answerOptions,
          choices(payload?.options),
          choices(payload?.illustrations),
          choices(payload?.swatches),
          choices(q.options),
        ].find((v) => v.length) ?? [];
      const source = submission.id + ":" + q.id;
      const answer = list.findIndex((v) => v.value === a.value);
      if (
        seen.has(source) ||
        typeof payload?.prompt !== "string" ||
        answer < 0 ||
        list.length < 2 ||
        list.length > 10 ||
        new Set(list.map((v) => v.label)).size !== list.length
      )
        continue;
      return {
        source,
        prompt: payload.prompt,
        options: list.map((v) => v.label),
        answer,
        date: submission.drop_date.toISOString().slice(0, 10),
      };
    }
  }
  return null;
}

export const personalWorkshopRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/me/avatar", async (req,reply) => {
    reply.header("Cache-Control","private, no-store");
    const {account}=await resolvePrivatePlayerIds(req);
    if(!account) return reply.code(401).send({error:"SIGN_IN_REQUIRED"});
    const [row]=await prisma.$queryRaw<{data:unknown}[]>`SELECT data FROM personal_workshop WHERE account_id=${account} AND kind='avatar' AND scope='current'`;
    return {avatar:avatar.safeParse(row?.data).data??starter};
  });
  app.route({
    method: ["GET", "POST"],
    url: "/v1/me/workshop",
    schema: {
      querystring: z.object({ offset: z.coerce.number().int().min(0).max(100000).default(0) }),
    },
    async handler(req, reply) {
      reply.header("Cache-Control", "private, no-store");
      const { account, ids } = await resolvePrivatePlayerIds(req);
      if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const offset = (req.query as { offset: number }).offset;
      const parsed = req.method === "POST" ? command.safeParse(req.body) : null;
      if (parsed && !parsed.success) return reply.code(400).send({ error: "INVALID_ACTION" });
      const cmd = parsed?.success ? parsed.data : null;
      const today = todayDropDate(),
        week = weekStart(today);
      const result = await prisma.$transaction(
        async (tx) => {
          const active = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM accounts WHERE id=${account} AND deleted_at IS NULL FOR UPDATE`;
          if (!active.length) return { status: 401, error: "SIGN_IN_REQUIRED" } as const;
          const load = () =>
            tx.$queryRaw<
              Row[]
            >`SELECT kind,scope,data FROM personal_workshop WHERE account_id=${account} ORDER BY scope DESC`;
          const put = (kind: string, scope: string, data: unknown) =>
            tx.$executeRaw`INSERT INTO personal_workshop(account_id,kind,scope,data) VALUES(${account},${kind},${scope},${JSON.stringify(data)}::jsonb) ON CONFLICT(account_id,kind,scope) DO UPDATE SET data=excluded.data`;
          let rows = await load();
          const [stats] = await tx.$queryRaw<
            { drops: number; days: number }[]
          >`SELECT count(DISTINCT drop_id)::int AS drops,count(DISTINCT drop_date)::int AS days FROM submissions WHERE player_id=ANY(${ids}::text[]) AND NOT is_bot_flagged AND is_synthetic IS NOT TRUE`;
          async function earn() {
            const earned = [
              Boolean(stats?.drops),
              (stats?.drops ?? 0) >= 3,
              (stats?.days ?? 0) >= 7,
              rows.some(
                (r) => r.kind === "replay" && (r.data as Replay).guess === (r.data as Replay).answer
              ),
              rows.some((r) => r.kind === "capsule"),
              rows.some((r) => r.kind === "capsule" && (r.data as Capsule).opened),
            ];
            for (const [i, secret] of secrets.entries()) {
              if (
                earned[i] &&
                !rows.some((r) => r.kind === "achievement" && r.scope === secret.id)
              ) {
                await put("achievement", secret.id, { earned: today });
                rows.push({ kind: "achievement", scope: secret.id, data: { earned: today } });
              }
            }
          }
          await earn();
          const unlocked = () =>
            new Set([
              "none",
              ...secrets
                .filter((s) => rows.some((r) => r.kind === "achievement" && r.scope === s.id))
                .map((s) => s.reward)
                .filter(Boolean),
            ]);
          let replay = rows.find((r) => r.kind === "replay" && r.scope === week)?.data as
            Replay | undefined;
          if (!replay && (cmd === null || cmd.action === "guess")) {
            replay = (await offer(tx, ids, today, rows)) ?? undefined;
            if (replay) {
              await put("replay", week, replay);
              rows.push({ kind: "replay", scope: week, data: replay });
            }
          }
          if (cmd?.action === "avatar") {
            if (!unlocked().has(cmd.avatar.accessory))
              return { status: 403, error: "ACCESSORY_LOCKED" } as const;
            await put("avatar", "current", cmd.avatar);
          } else if (cmd?.action === "guess") {
            if (cmd.week !== week || !replay || cmd.choice >= replay.options.length)
              return { status: 400, error: "REPLAY_UNAVAILABLE" } as const;
            if (replay.guess !== undefined && replay.guess !== cmd.choice)
              return { status: 409, error: "ALREADY_ANSWERED" } as const;
            await put("replay", week, { ...replay, guess: cmd.choice });
          } else if (cmd?.action === "seal") {
            const old = rows.find((r) => r.kind === "capsule" && r.scope === today)?.data as
              Capsule | undefined;
            if (old && (old.note !== cmd.note || old.mood !== cmd.mood))
              return { status: 409, error: "CAPSULE_SEALED" } as const;
            if (!old) await put("capsule", today, { mood: cmd.mood, note: cmd.note });
          } else if (cmd?.action === "open" || cmd?.action === "remove") {
            const capsule = rows.find((r) => r.kind === "capsule" && r.scope === cmd.date)?.data as
              Capsule | undefined;
            if (!capsule) return { status: 404, error: "CAPSULE_UNAVAILABLE" } as const;
            if (cmd.action === "open") {
              if (today < offsetDate(cmd.date, 30))
                return { status: 403, error: "CAPSULE_LOCKED" } as const;
              if (!capsule.opened) await put("capsule", cmd.date, { ...capsule, opened: true });
            } else
              await tx.$executeRaw`DELETE FROM personal_workshop WHERE account_id=${account} AND kind='capsule' AND scope=${cmd.date}`;
          }
          if (cmd) {
            rows = await load();
            await earn();
          }
          const current = rows.find((r) => r.kind === "replay" && r.scope === week)?.data as
            Replay | undefined;
          const capsules = rows.filter((r) => r.kind === "capsule");
          return {
            status: 200,
            data: {
              today,
              week,
              avatar: avatar.safeParse(rows.find((r) => r.kind === "avatar")?.data).data ?? starter,
              palettes,
              faces,
              accessories: accessories.map((id) => ({ id, unlocked: unlocked().has(id) })),
              achievements: secrets.map((s) => {
                const earned = rows.find((r) => r.kind === "achievement" && r.scope === s.id);
                return {
                  id: s.id,
                  hint: s.hint,
                  title: earned ? s.title : null,
                  earned: earned ? (earned.data as { earned: string }).earned : null,
                  reward: s.reward,
                };
              }),
              replay: current
                ? {
                    date: current.date,
                    prompt: current.prompt,
                    options: current.options,
                    guess: current.guess ?? null,
                    answer: current.guess !== undefined ? current.answer : null,
                  }
                : null,
              sealedToday: capsules.some((r) => r.scope === today),
              totalCapsules: capsules.length,
              capsules: capsules.slice(offset, offset + 8).map((r) => {
                const data = r.data as Capsule;
                return {
                  date: r.scope,
                  opens: offsetDate(r.scope, 30),
                  opened: !!data.opened,
                  ready: today >= offsetDate(r.scope, 30),
                  ...(data.opened ? { note: data.note, mood: data.mood } : {}),
                };
              }),
            },
          } as const;
        },
        { timeout: 15000 }
      );
      if (result.status !== 200) return reply.code(result.status).send({ error: result.error });
      return reply.send(result.data);
    },
  });
};
