import { randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { dropOpensAt, getTwinDay, offsetDate, type Prisma } from "@oddly/shared";
import {
  ENGINE_VERSION,
  authoredPaperEdition,
  TICK_MS,
  projectSchema,
  proofsSchema,
  validateProject,
  replayProject,
  evaluateDuoGoal,
  proofSchema,
  inputSchema,
  liveFrame,
  GameRuntime,
  admitLiveInput,
  type EngineInput,
  type EngineProject,
  type EngineProof,
  type EngineResult,
} from "@oddly/shared/engine";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { recordContentSignal } from "../services/content-engagement.js";
import { membership } from "./conversation.js";
import { generateStudioDraft, studioAiConfigured } from "../services/studio-ai.js";

type DB = Prisma.TransactionClient;
type Revision = {
  id: string;
  project_id: string;
  parent_id: string | null;
  action: string;
  document: EngineProject;
  proofs: EngineProof[];
  engine_version: number;
  actor: string;
  note: string;
  created_at: Date;
};
type Published = { id: string; project_id: string; document: EngineProject; day: string };
type Room = {
  id: string;
  project_id: string;
  revision_id: string;
  day: Date;
  orbit_id: string;
  account_a: string;
  account_b: string;
  live_started_at: Date | null;
  live_inputs: { id: string; event: EngineInput }[];
  live_result: EngineResult | null;
};
type Attempt = {
  id: string;
  account_id: string;
  project_id: string;
  revision_id: string;
  room_id: string | null;
  role: number;
  day: Date;
  request_id: string;
  started_at: Date;
  deadline_at: Date;
  result: EngineResult | null;
  inputs: unknown;
  finished_at: Date | null;
};
const uuid = z.string().uuid();
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
const command = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("draft"),
      base: uuid.nullable(),
      document: projectSchema,
      proofs: proofsSchema,
      note: z.string().max(160).default(""),
    })
    .strict(),
  z
    .object({ action: z.literal("approve"), base: uuid, note: z.string().max(160).default("") })
    .strict(),
  z
    .object({
      action: z.literal("publish"),
      base: uuid,
      day,
      note: z.string().max(160).default(""),
    })
    .strict(),
  z
    .object({
      action: z.literal("rollback"),
      base: uuid,
      revision: uuid,
      day,
      note: z.string().trim().min(2).max(160),
    })
    .strict(),
  z
    .object({
      action: z.literal("retire"),
      base: uuid,
      day,
      note: z.string().trim().min(2).max(160),
    })
    .strict(),
]);
const startInput = z.object({ requestId: uuid, orbit: uuid.optional() }).strict();
const finishInput = proofSchema.omit({ role: true });
const failure = (status: number, message: string) => ({ status, message });
const today = () => getTwinDay(new Date());

function mediaValid(project: EngineProject) {
  for (const asset of project.assets) {
    if (asset.kind === "path" || asset.kind === "character") continue;
    const [header, data] = asset.data.split(","),
      bytes = Buffer.from(data ?? "", "base64");
    if (bytes.length < 4 || bytes.length > (asset.kind === "video" ? 190_000 : 110_000)) return false;
    if (asset.kind === "audio") {
      const tag = bytes.toString("ascii", 0, 4);
      if (header === "data:audio/wav;base64" && tag === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE") continue;
      if (header === "data:audio/ogg;base64" && tag === "OggS") continue;
      if (header === "data:audio/mpeg;base64" && (tag.startsWith("ID3") || (bytes[0] === 255 && (bytes[1]! & 224) === 224))) continue;
      return false;
    }
    if (asset.kind === "video") {
      if (header === "data:video/webm;base64" && bytes.readUInt32BE(0) === 0x1a45dfa3) continue;
      if (header === "data:video/mp4;base64" && bytes.toString("ascii", 4, 8) === "ftyp") continue;
      return false;
    }
    if (header === "data:image/png;base64") {
      if (
        bytes.length < 33 ||
        bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
        bytes.toString("ascii", 12, 16) !== "IHDR"
      )
        return false;
      const w = bytes.readUInt32BE(16),
        h = bytes.readUInt32BE(20);
      if (w < 1 || h < 1 || w > 1024 || h > 1024) return false;
    } else if (header === "data:image/jpeg;base64") {
      if (
        bytes.length < 4 ||
        bytes[0] !== 255 ||
        bytes[1] !== 216 ||
        bytes.at(-2) !== 255 ||
        bytes.at(-1) !== 217
      )
        return false;
      let index = 2,
        dimensions = false;
      while (index + 4 < bytes.length) {
        if (bytes[index++] !== 255) return false;
        const marker = bytes[index++]!;
        if (marker === 218 || marker === 217) break;
        const len = bytes.readUInt16BE(index);
        if (len < 2 || index + len > bytes.length) return false;
        if ([192, 193, 194].includes(marker) && len >= 8) {
          const h = bytes.readUInt16BE(index + 3),
            w = bytes.readUInt16BE(index + 5);
          if (!w || !h || w > 1024 || h > 1024) return false;
          dimensions = true;
          break;
        }
        index += len;
      }
      if (!dimensions) return false;
    } else return false;
  }
  return true;
}
async function revision(db: DB, id: string) {
  return (await db.$queryRaw<Revision[]>`SELECT * FROM engine_revisions WHERE id=${id}`)[0] ?? null;
}
async function published(db: DB, project: string, when = today()) {
  return (
    (
      await db.$queryRaw<
        Published[]
      >`SELECT r.id,p.project_id,r.document,p.day::text FROM (SELECT * FROM engine_publications WHERE project_id=${project} AND day<=${when}::date ORDER BY day DESC LIMIT 1) p JOIN engine_revisions r ON r.id=p.revision_id WHERE p.active AND r.engine_version=${ENGINE_VERSION}`
    )[0] ?? null
  );
}
async function adult(db: DB, account: string) {
  return !!(await db.player.findFirst({
    where: { account_id: account, age_confirmed_at: { not: null }, account: { deleted_at: null } },
    select: { id: true },
  }));
}
async function roomAuthorized(db: DB, room: Room, account: string) {
  const member = await membership(db, room.orbit_id, account);
  return (
    !!member &&
    [room.account_a, room.account_b].includes(account) &&
    [room.account_a, room.account_b].includes(member.peer!)
  );
}
async function getRoom(db: DB, id: string) {
  return (await db.$queryRaw<Room[]>`SELECT * FROM engine_rooms WHERE id=${id}`)[0] ?? null;
}
// Bounded process-local replay cache; the database event log and revision remain authoritative.
const roomReplays = new Map<
  string,
  {
    revision: string;
    runtime: GameRuntime;
    cursor: number;
    lastId?: string;
    frame: ReturnType<GameRuntime["frame"]>;
  }
>();
function roomFrame(room: Room, project: EngineProject, tick: number) {
  let replay = roomReplays.get(room.id);
  if (
    !replay ||
    replay.revision !== room.revision_id ||
    replay.frame.tick > tick ||
    (replay.cursor > 0 && room.live_inputs[replay.cursor - 1]?.id !== replay.lastId)
  ) {
    const runtime = new GameRuntime(project);
    replay = { revision: room.revision_id, runtime, cursor: 0, frame: runtime.frame() };
  }
  for (let t = replay.frame.tick + 1; t <= tick && !replay.frame.result; t++) {
    const events: EngineInput[] = [];
    while (room.live_inputs[replay.cursor]?.event.tick === t) {
      const next = room.live_inputs[replay.cursor++]!;
      events.push(next.event);
      replay.lastId = next.id;
    }
    replay.frame = replay.runtime.step(events);
  }
  roomReplays.delete(room.id);
  if (!replay.frame.result) {
    roomReplays.set(room.id, replay);
    if (roomReplays.size > 128) roomReplays.delete(roomReplays.keys().next().value!);
  }
  return replay.frame;
}
async function resultView(db: DB, a: Attempt) {
  const record = await revision(db, a.revision_id);
  if (!record) return null;
  let shared: null | {
    ready: boolean;
    mineSealed: boolean;
    peerSealed: boolean;
    score: number | null;
    peerScore: number | null;
    bothWon: boolean | null;
    goalMet: boolean | null;
  } = null;
  if (a.room_id) {
    const room = await getRoom(db, a.room_id);
    if (!room || !(await roomAuthorized(db, room, a.account_id))) return null;
    const [peer] = await db.$queryRaw<
      { result: EngineResult | null }[]
    >`SELECT result FROM engine_attempts WHERE room_id=${a.room_id} AND account_id<>${a.account_id}`;
    const ready = !!a.result && !!peer?.result;
    const joint = ready ? evaluateDuoGoal(record.document, a.result!, peer!.result!) : null;
    shared = {
      ready,
      mineSealed: !!a.result,
      peerSealed: !!peer?.result,
      score: joint?.score ?? null,
      peerScore: ready ? peer!.result!.score : null,
      bothWon: joint?.bothWon ?? null,
      goalMet: joint?.goalMet ?? null,
    };
  }
  return {
    id: a.id,
    project: a.project_id,
    revision: a.revision_id,
    document: record.document,
    role: a.role,
    day: a.day.toISOString().slice(0, 10),
    startedAt: a.started_at,
    deadlineAt: a.deadline_at,
    result: a.result,
    shared,
  };
}

export const gameEngineAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      !process.env.ADMIN_OPS_SECRET ||
      req.headers["x-admin-secret"] !== process.env.ADMIN_OPS_SECRET ||
      !["owner", "admin"].includes(String(req.headers["x-admin-role"])) ||
      !req.headers["x-admin-id"]
    )
      return reply.code(403).send({ message: "Owner or admin required." });
  });
  app.get("/v1/admin/studio/engine/generation", async () => ({ available: studioAiConfigured() }));
  app.post(
    "/v1/admin/studio/engine/generate",
    { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = z
        .object({ prompt: z.string().trim().min(5).max(1500) })
        .strict()
        .safeParse(req.body);
      if (!parsed.success)
        return reply.code(400).send({ message: "Describe the game in 5–1500 characters." });
      if (!studioAiConfigured())
        return reply
          .code(503)
          .send({ message: "AI provider is not configured. Local starter tools are available." });
      try {
        const document = await generateStudioDraft(parsed.data.prompt);
        return { document, source: "ai" };
      } catch (e) {
        return reply.code(422).send({
          message: e instanceof Error ? e.message.slice(0, 400) : "AI draft unavailable.",
        });
      }
    }
  );
  app.get("/v1/admin/studio/engine", async () => ({
    projects:
      await prisma.$queryRaw`SELECT p.id,p.head,r.document->>'name' AS name,r.action,r.created_at FROM engine_projects p JOIN engine_revisions r ON r.id=p.head ORDER BY r.created_at DESC LIMIT 100`,
    today: today(),
  }));
  app.post("/v1/admin/studio/engine", { bodyLimit: 700_000 }, async (req, reply) => {
    const body = z
      .object({ document: projectSchema, proofs: proofsSchema })
      .strict()
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ message: "Invalid project document." });
    if (!mediaValid(body.data.document))
      return reply
        .code(400)
        .send({ message: "Images must be valid PNG or JPEG artwork up to 1024px." });
    const id = randomUUID(),
      head = randomUUID(),
      actor = String(req.headers["x-admin-id"]);
    await prisma.$transaction(async (db) => {
      await db.$executeRaw`INSERT INTO engine_projects(id) VALUES(${id})`;
      await db.$executeRaw`INSERT INTO engine_revisions(id,project_id,action,document,proofs,engine_version,actor) VALUES(${head},${id},'draft',${JSON.stringify(body.data.document)}::jsonb,${JSON.stringify(body.data.proofs)}::jsonb,${ENGINE_VERSION},${actor})`;
      await db.$executeRaw`UPDATE engine_projects SET head=${head} WHERE id=${id}`;
    });
    return { id, head };
  });
  app.get("/v1/admin/studio/engine/:id", async (req, reply) => {
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success) return reply.code(404).send();
    const [p] = await prisma.$queryRaw<
      { id: string; head: string }[]
    >`SELECT id,head FROM engine_projects WHERE id=${id.data}`;
    if (!p) return reply.code(404).send();
    return {
      id: p.id,
      head: await revision(prisma, p.head),
      history:
        await prisma.$queryRaw`SELECT id,action,actor,note,created_at FROM engine_revisions WHERE project_id=${p.id} ORDER BY created_at DESC LIMIT 100`,
      publications:
        await prisma.$queryRaw`SELECT day::text,revision_id,active FROM engine_publications WHERE project_id=${p.id} ORDER BY day DESC LIMIT 90`,
      today: today(),
    };
  });
  app.post(
    "/v1/admin/studio/engine/:id",
    { bodyLimit: 700_000, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const id = uuid.safeParse((req.params as { id: string }).id),
        body = command.safeParse(req.body);
      if (!id.success || !body.success)
        return reply.code(400).send({ message: "Invalid project command." });
      const cmd = body.data,
        projectId = id.data,
        actor = String(req.headers["x-admin-id"]);
      const response = await prisma.$transaction(async (db) => {
        const [p] = await db.$queryRaw<
          { head: string }[]
        >`SELECT head FROM engine_projects WHERE id=${projectId} FOR UPDATE`;
        if (!p || p.head !== cmd.base)
          return failure(409, "Project changed. Reload before saving.");
        const head = await revision(db, p.head);
        if (!head) return failure(404, "Project missing.");
        let doc = head.document,
          proofs = head.proofs;
        if (cmd.action === "draft") {
          doc = cmd.document;
          proofs = cmd.proofs;
          if (!mediaValid(doc)) return failure(400, "Invalid or oversized media.");
        }
        if (cmd.action === "approve" && head.action !== "draft")
          return failure(409, "Save a draft first.");
        if (cmd.action === "publish" && head.action !== "approve")
          return failure(409, "Approve the current revision first.");
        if (cmd.action === "rollback") {
          const old = await revision(db, cmd.revision);
          if (!old || old.project_id !== projectId || !["publish", "rollback"].includes(old.action))
            return failure(409, "Choose a previously published revision.");
          doc = old.document;
          proofs = old.proofs;
        }
        if (cmd.action === "approve" || cmd.action === "publish" || cmd.action === "rollback") {
          if (doc.edition && !authoredPaperEdition(doc))
            return failure(400, "An edition needs five solo scenes, each with labeled options and exactly one winning tap.");
          const result = validateProject(doc, proofs);
          if (result.errors.length) return failure(400, result.errors.join(" ").slice(0, 500));
          if (!mediaValid(doc)) return failure(400, "Invalid media.");
        }
        if ("day" in cmd) {
          const now = today();
          if (
            cmd.day < now ||
            cmd.day > offsetDate(now, 370) ||
            (cmd.action === "rollback" && cmd.day === now)
          )
            return failure(409, "Choose a future edition or today's initial publication.");
          const existing = await published(db, projectId, cmd.day);
          if (cmd.action === "publish" && cmd.day === now && existing)
            return failure(409, "Today's edition is pinned. Schedule a future revision.");
          if (cmd.action === "retire" && cmd.day === now && !existing)
            return failure(409, "No active edition to retire.");
          const [sameDay] = await db.$queryRaw<
            { active: boolean }[]
          >`SELECT active FROM engine_publications WHERE project_id=${projectId} AND day=${cmd.day}::date`;
          if (cmd.action === "publish" && cmd.day === now && sameDay)
            return failure(409, "Today's publication history is pinned.");
          if (doc.edition && cmd.action !== "retire") {
            await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`paper-edition:${doc.edition}`}),hashtext(${cmd.day}))`;
            const [pinned] = await db.$queryRaw<{ day: Date }[]>`SELECT day FROM paper_editions WHERE kind=${doc.edition} AND day=${cmd.day}::date`;
            if (pinned) return failure(409, "Players have started this edition. Schedule a future day.");
            const [scheduled] = await db.$queryRaw<{ id: string }[]>`SELECT p.project_id id FROM engine_publications p JOIN engine_revisions r ON r.id=p.revision_id WHERE p.active AND p.day=${cmd.day}::date AND r.document->>'edition'=${doc.edition} AND p.project_id<>${projectId} LIMIT 1`;
            if (scheduled) return failure(409, "This date already has a scheduled edition. Choose another day.");
          }
        }
        const next = randomUUID();
        await db.$executeRaw`INSERT INTO engine_revisions(id,project_id,parent_id,action,document,proofs,engine_version,actor,note) VALUES(${next},${projectId},${head.id},${cmd.action},${JSON.stringify(doc)}::jsonb,${JSON.stringify(proofs)}::jsonb,${ENGINE_VERSION},${actor},${cmd.note})`;
        await db.$executeRaw`UPDATE engine_projects SET head=${next} WHERE id=${projectId}`;
        if ("day" in cmd)
          await db.$executeRaw`INSERT INTO engine_publications(project_id,day,revision_id,active) VALUES(${projectId},${cmd.day}::date,${next},${cmd.action !== "retire"}) ON CONFLICT(project_id,day) DO UPDATE SET revision_id=excluded.revision_id,active=excluded.active`;
        return { id: projectId, head: next };
      });
      return "status" in response
        ? reply.code(response.status).send({ message: response.message })
        : response;
    }
  );
  app.post("/v1/admin/studio/engine/validate", { bodyLimit: 700_000 }, async (req, reply) => {
    const body = z
      .object({ document: projectSchema, proofs: proofsSchema })
      .strict()
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ errors: ["Project format invalid."] });
    if (!mediaValid(body.data.document))
      return { errors: ["Invalid or oversized media asset."], results: [] };
    return validateProject(body.data.document, body.data.proofs);
  });
};

export const gameEnginePlayerRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });
  app.get("/v1/engine/games", async () => {
    const day = today();
    const games = await prisma.$queryRaw<{
      id: string;
      name: string;
      description: string;
      mode: "solo" | "duo";
      live: boolean;
      ranked: boolean;
      soloPractice: boolean;
      shareReplay: boolean;
      featured: boolean;
      levels: number;
    }[]>`
      SELECT p.project_id AS id,r.document->>'name' AS name,r.document->>'description' AS description,
        r.document->>'mode' AS mode, COALESCE((r.document->>'live')::boolean,false) AS live,
        COALESCE((r.document->>'ranked')::boolean,false) AS ranked,
        COALESCE((r.document->>'soloPractice')::boolean,false) AS "soloPractice",
        COALESCE((r.document->>'shareReplay')::boolean,false) AS "shareReplay",
        COALESCE((r.document->>'featured')::boolean,false) AS featured,
        (SELECT COUNT(DISTINCT scene->>'level')::int FROM jsonb_array_elements(r.document->'scenes') AS scene) AS levels
      FROM (SELECT DISTINCT ON(project_id) * FROM engine_publications WHERE day<=${day}::date ORDER BY project_id,day DESC) p
      JOIN engine_revisions r ON r.id=p.revision_id
      WHERE p.active AND r.engine_version=${ENGINE_VERSION} AND NOT (r.document ? 'edition')
      ORDER BY r.created_at DESC, p.project_id LIMIT 100`;
    const eligible = games.filter((game) => game.featured).sort((a, b) => a.id.localeCompare(b.id));
    const dayNumber = Math.floor(Date.parse(day) / 86400000);
    return { games, featured: eligible.length ? eligible[dayNumber % eligible.length] : null };
  });
  app.get("/v1/engine/games/:id", async (req, reply) => {
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success) return reply.code(404).send();
    const pub = await published(prisma, id.data);
    if (!pub || pub.document.edition) return reply.code(404).send({ message: "Game unavailable." });
    if (await getAuthAccount(req))
      await recordContentSignal(req, {
        surface: "engine",
        content: pub.id,
        mode: pub.document.mode === "duo" ? "orbit" : "practice",
        stage: "exposed",
      });
    return { id: pub.project_id, revision: pub.id, document: pub.document, editionDay: today() };
  });
  app.post(
    "/v1/engine/games/:id/start",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = await getAuthAccount(req),
        id = uuid.safeParse((req.params as { id: string }).id),
        input = startInput.safeParse(req.body);
      if (!auth) return reply.code(401).send({ message: "Sign in to play verified games." });
      if (!id.success || !input.success) return reply.code(400).send({ message: "Invalid start." });
      const account = auth.accountId,
        project = id.data,
        cmd = input.data;
      const response = await prisma.$transaction(async (db) => {
        if (cmd.orbit) await db.$queryRaw`SELECT id FROM orbits WHERE id=${cmd.orbit} FOR UPDATE`;
        await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
        if (!(await adult(db, account))) return failure(403, "Confirm your age before playing.");
        const [prior] = await db.$queryRaw<
          Attempt[]
        >`SELECT * FROM engine_attempts WHERE account_id=${account} AND request_id=${cmd.requestId}`;
        if (prior) {
          if (prior.project_id !== project) return failure(409, "Start request already used.");
          const priorRoom = prior.room_id ? await getRoom(db, prior.room_id) : null;
          if ((priorRoom?.orbit_id ?? null) !== (cmd.orbit ?? null))
            return failure(409, "Start request already used for another game session.");
          const view = await resultView(db, prior);
          return view ?? failure(404, "Game unavailable.");
        }
        const date = today();
        let current = await published(db, project, date),
          room: Room | null = null,
          role = 0;
        if (current?.document.edition) return failure(404, "Game unavailable.");
        if (cmd.orbit) {
          const member = await membership(db, cmd.orbit, account);
          if (!member) return failure(404, "Orbit unavailable.");
          room =
            (
              await db.$queryRaw<
                Room[]
              >`SELECT rooms.* FROM engine_rooms rooms
               JOIN engine_revisions rev ON rev.id=rooms.revision_id
               WHERE rooms.project_id=${project} AND rooms.orbit_id=${cmd.orbit}
                 AND (rooms.day=${date}::date OR (
                   rooms.day>=${date}::date-7 AND rooms.day<${date}::date
                   AND rev.document->'shareReplay'='true'::jsonb
                   AND (SELECT count(*) FROM engine_attempts WHERE room_id=rooms.id AND result IS NOT NULL)=1
                 ))
               ORDER BY rooms.day DESC LIMIT 1`
            )[0] ?? null;
          if (room) {
            if (!(await roomAuthorized(db, room, account)))
              return failure(404, "Orbit unavailable.");
            const pinned = await revision(db, room.revision_id);
            if (!pinned) return failure(404, "Game unavailable.");
            current = { id: pinned.id, project_id: project, document: pinned.document, day: date };
          }
          if (!current || current.document.mode !== "duo")
            return failure(409, "Choose a two-player game.");
          if (!room) {
            const roomId = randomUUID(),
              a = member.orbit.player_a.account_id!,
              b = member.orbit.player_b.account_id!;
            await db.$executeRaw`INSERT INTO engine_rooms(id,project_id,revision_id,day,orbit_id,account_a,account_b) VALUES(${roomId},${project},${current.id},${date}::date,${cmd.orbit},${a},${b})`;
            room = await getRoom(db, roomId);
          }
          role = room!.account_a === account ? 0 : 1;
          const [existing] = await db.$queryRaw<
            Attempt[]
          >`SELECT * FROM engine_attempts WHERE room_id=${room!.id} AND account_id=${account}`;
          if (existing) {
            if (existing.result || existing.deadline_at.getTime() > Date.now())
              return (await resultView(db, existing)) ?? failure(404, "Orbit unavailable.");
            const renewed = randomUUID();
            const [fresh] = await db.$queryRaw<
              Attempt[]
            >`UPDATE engine_attempts SET id=${renewed},request_id=${cmd.requestId},started_at=clock_timestamp(),deadline_at=clock_timestamp()+(${current.document.live ? 86400000 : current.document.maxTicks * TICK_MS + 20000}*interval '1 millisecond') WHERE id=${existing.id} RETURNING *`;
            return (await resultView(db, fresh!)) ?? failure(404, "Orbit unavailable.");
          }
        } else if (!current || current.document.mode !== "solo")
          return failure(409, "Choose an active game or a Twin for cooperative play.");
        if (current?.document.ranked) {
          const [official] = await db.$queryRaw<
            Attempt[]
          >`SELECT * FROM engine_attempts WHERE account_id=${account} AND project_id=${project} AND revision_id=${current.id} AND day=${date}::date ORDER BY started_at,id LIMIT 1`;
          if (official)
            return (await resultView(db, official)) ?? failure(404, "Edition unavailable.");
        }
        const [count] = await db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int AS n FROM engine_attempts WHERE account_id=${account} AND day=${date}::date`;
        if ((count?.n ?? 0) >= 50) return failure(429, "Take a break and play again tomorrow.");
        const attemptId = randomUUID(),
          game = current!;
        const [a] = await db.$queryRaw<
          Attempt[]
        >`INSERT INTO engine_attempts(id,account_id,project_id,revision_id,room_id,role,day,request_id,deadline_at) VALUES(${attemptId},${account},${project},${game.id},${room?.id ?? null},${role},${date}::date,${cmd.requestId},LEAST(clock_timestamp()+(${game.document.live ? 86400000 : game.document.maxTicks * TICK_MS + 20000}*interval '1 millisecond'),${game.document.ranked ? dropOpensAt(offsetDate(date, 1)) : null}::timestamptz)) RETURNING *`;
        return (await resultView(db, a!)) ?? failure(404, "Game unavailable.");
      });
      if (!("status" in response) && !response.result)
        await recordContentSignal(req, {
          surface: "engine",
          content: response.revision,
          mode: response.shared ? "orbit" : "practice",
          stage: "started",
        });
      return "status" in response
        ? reply.code(response.status).send({ message: response.message })
        : response;
    }
  );
  app.get("/v1/engine/attempts/:id", async (req, reply) => {
    const auth = await getAuthAccount(req),
      id = uuid.safeParse((req.params as { id: string }).id);
    if (!auth) return reply.code(401).send();
    if (!id.success || !(await adult(prisma, auth.accountId))) return reply.code(404).send();
    const [a] = await prisma.$queryRaw<
      Attempt[]
    >`SELECT * FROM engine_attempts WHERE id=${id.data} AND account_id=${auth.accountId}`;
    const view = a ? await resultView(prisma, a) : null;
    if (!view) return reply.code(404).send({ message: "Attempt unavailable." });
    if ((req.query as { status?: string }).status === "1")
      return { id: view.id, result: view.result, shared: view.shared, deadlineAt: view.deadlineAt };
    return view;
  });

  app.get("/v1/engine/attempts/:id/replays", async (req, reply) => {
    const auth = await getAuthAccount(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!auth) return reply.code(401).send();
    if (!id.success || !(await adult(prisma, auth.accountId))) return reply.code(404).send();
    const [mine] = await prisma.$queryRaw<Attempt[]>`
      SELECT * FROM engine_attempts WHERE id=${id.data} AND account_id=${auth.accountId}
    `;
    if (!mine?.room_id || !mine.result) return reply.code(404).send();
    const room = await getRoom(prisma, mine.room_id);
    const pinned = await revision(prisma, mine.revision_id);
    if (!room || !pinned?.document.shareReplay || !(await roomAuthorized(prisma, room, auth.accountId)))
      return reply.code(404).send();
    const [peer] = await prisma.$queryRaw<Attempt[]>`
      SELECT * FROM engine_attempts WHERE room_id=${room.id} AND account_id<>${auth.accountId} AND result IS NOT NULL
    `;
    if (!peer?.result) return reply.code(409).send({ message: "Both Twins must finish before the replays open." });
    return {
      yours: { role: mine.role, ticks: mine.result.tick, inputs: mine.inputs ?? [], marks: mine.result.marks ?? [] },
      twin: { role: peer.role, ticks: peer.result.tick, inputs: peer.inputs ?? [], marks: peer.result.marks ?? [] },
    };
  });
  app.get("/v1/engine/attempts/:id/rank", async (req, reply) => {
    const auth = await getAuthAccount(req),
      id = uuid.safeParse((req.params as { id: string }).id);
    if (!auth || !id.success || !(await adult(prisma, auth.accountId)))
      return reply.code(404).send();
    const [row] = await prisma.$queryRaw<
      { place: number; finishers: number; score: number; settled: boolean }[]
    >`
      SELECT (1+count(peer.id) FILTER (WHERE (peer.result->>'score')::integer > (mine.result->>'score')::integer))::int AS place,
             count(peer.id)::int AS finishers,(mine.result->>'score')::int AS score, mine.day < ${today()}::date AS settled
      FROM engine_attempts mine
      JOIN engine_revisions revision ON revision.id=mine.revision_id AND revision.document->>'ranked'='true'
      JOIN engine_attempts peer ON peer.revision_id=mine.revision_id AND peer.day=mine.day AND peer.result IS NOT NULL
      WHERE mine.id=${id.data} AND mine.account_id=${auth.accountId} AND mine.result IS NOT NULL
      GROUP BY mine.id`;
    if (!row) return reply.code(404).send();
    return row;
  });
  async function liveState(
    attemptId: string,
    account: string,
    command?: { id: string; event: EngineInput }
  ) {
    return prisma.$transaction(async (db) => {
      const [a] = await db.$queryRaw<
        Attempt[]
      >`SELECT * FROM engine_attempts WHERE id=${attemptId} AND account_id=${account}`;
      if (!a?.room_id) return failure(404, "Room unavailable.");
      const initial = await getRoom(db, a.room_id);
      if (!initial) return failure(404, "Room unavailable.");
      await db.$queryRaw`SELECT id FROM orbits WHERE id=${initial.orbit_id} FOR UPDATE`;
      const [room] = await db.$queryRaw<
        Room[]
      >`SELECT * FROM engine_rooms WHERE id=${initial.id} FOR UPDATE`;
      if (!room || !(await roomAuthorized(db, room, account)) || !(await adult(db, account)))
        return failure(404, "Room unavailable.");
      const rev = await revision(db, room.revision_id);
      if (!rev?.document.live) return failure(409, "Choose a live game.");
      const doc = rev.document;
      const [joined] = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int AS n FROM engine_attempts WHERE room_id=${room.id}`;
      if (!room.live_started_at && joined?.n === 2) {
        const [started] = await db.$queryRaw<
          { live_started_at: Date }[]
        >`UPDATE engine_rooms SET live_started_at=clock_timestamp()+interval '2 seconds' WHERE id=${room.id} RETURNING live_started_at`;
        room.live_started_at = started!.live_started_at;
      }
      const now = Date.now();
      if (!room.live_started_at)
        return { waiting: true, startsAt: null, frame: liveFrame(doc, [], 0), role: a.role };
      const start = room.live_started_at.getTime();
      const tick = Math.min(doc.maxTicks, Math.max(0, Math.floor((now - start) / TICK_MS)));
      const entries = room.live_inputs;
      let accepted = command ? entries.some((e) => e.id === command.id) : undefined;
      const frame = roomFrame(room, doc, tick);
      if (command && !frame.result && now >= start) {
        const appended = admitLiveInput(entries, command, a.role, tick, doc.maxTicks);
        accepted = appended.accepted;
        if (appended.entry) {
          entries.push(appended.entry);
          await db.$executeRaw`UPDATE engine_rooms SET live_inputs=${JSON.stringify(entries)}::jsonb WHERE id=${room.id}`;
        }
      }
      if (frame.result && !room.live_result) {
        await db.$executeRaw`UPDATE engine_rooms SET live_result=${JSON.stringify(frame.result)}::jsonb WHERE id=${room.id}`;
        await db.$executeRaw`UPDATE engine_attempts SET result=${JSON.stringify(frame.result)}::jsonb,inputs=${JSON.stringify(entries.map((e) => e.event))}::jsonb,finished_at=clock_timestamp() WHERE room_id=${room.id} AND result IS NULL`;
      }
      return {
        waiting: false,
        startsAt: room.live_started_at,
        running: now >= start,
        frame,
        role: a.role,
        accepted,
      };
    });
  }
  app.get(
    "/v1/engine/attempts/:id/live",
    { config: { rateLimit: { max: 240, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = await getAuthAccount(req),
        id = uuid.safeParse((req.params as { id: string }).id);
      if (!auth || !id.success) return reply.code(404).send();
      const response = await liveState(id.data, auth.accountId);
      return "status" in response
        ? reply.code(response.status).send({ message: response.message })
        : response;
    }
  );
  app.post(
    "/v1/engine/attempts/:id/live",
    { config: { rateLimit: { max: 450, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = await getAuthAccount(req),
        id = uuid.safeParse((req.params as { id: string }).id);
      const input = z.object({ id: uuid, event: inputSchema }).strict().safeParse(req.body);
      if (!auth || !id.success || !input.success)
        return reply.code(400).send({ message: "Invalid live input." });
      const response = await liveState(id.data, auth.accountId, input.data);
      return "status" in response
        ? reply.code(response.status).send({ message: response.message })
        : response;
    }
  );
  app.post(
    "/v1/engine/attempts/:id/finish",
    { bodyLimit: 150_000, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = await getAuthAccount(req),
        id = uuid.safeParse((req.params as { id: string }).id),
        input = finishInput.safeParse(req.body);
      if (!auth) return reply.code(401).send();
      if (!id.success || !input.success)
        return reply.code(400).send({ message: "Invalid replay." });
      const response = await prisma.$transaction(async (db) => {
        const [initial] = await db.$queryRaw<
          Attempt[]
        >`SELECT * FROM engine_attempts WHERE id=${id.data} AND account_id=${auth.accountId}`;
        if (!initial) return failure(404, "Attempt unavailable.");
        if (initial.room_id) {
          const room = await getRoom(db, initial.room_id);
          if (!room) return failure(404, "Orbit unavailable.");
          await db.$queryRaw`SELECT id FROM orbits WHERE id=${room.orbit_id} FOR UPDATE`;
          if (!(await roomAuthorized(db, room, auth.accountId)))
            return failure(404, "Orbit unavailable.");
        }
        await db.$queryRaw`SELECT id FROM accounts WHERE id=${auth.accountId} FOR UPDATE`;
        if (!(await adult(db, auth.accountId))) return failure(403, "Account unavailable.");
        const [a] = await db.$queryRaw<
          Attempt[]
        >`SELECT * FROM engine_attempts WHERE id=${id.data} AND account_id=${auth.accountId} FOR UPDATE`;
        if (!a) return failure(404, "Attempt unavailable.");
        if (a.result) return (await resultView(db, a)) ?? failure(404, "Attempt unavailable.");
        const now = Date.now();
        if (now > a.deadline_at.getTime())
          return failure(410, "Attempt expired. Start a fresh game.");
        if (now - a.started_at.getTime() + 350 < input.data.ticks * TICK_MS)
          return failure(409, "Replay arrived too early.");
        const r = await revision(db, a.revision_id);
        if (!r || r.engine_version !== ENGINE_VERSION)
          return failure(409, "Game revision unavailable.");
        if (r.document.live) return failure(409, "Live rounds are verified by the room server.");
        const checked = replayProject(r.document, { role: a.role, ...input.data });
        if (!checked.valid || !checked.frame?.result)
          return failure(400, "Replay did not reach a valid finish.");
        const result = checked.frame.result;
        await db.$executeRaw`UPDATE engine_attempts SET result=${JSON.stringify(result)}::jsonb,inputs=${JSON.stringify(input.data.inputs)}::jsonb,finished_at=clock_timestamp() WHERE id=${a.id}`;
        return (
          (await resultView(db, {
            ...a,
            result,
            inputs: input.data.inputs,
            finished_at: new Date(),
          })) ?? failure(404, "Attempt unavailable.")
        );
      });
      if (!("status" in response) && response.result)
        await recordContentSignal(req, {
          surface: "engine",
          content: response.revision,
          mode: response.shared ? "orbit" : "practice",
          stage: "completed",
          durationMs: response.result.tick * TICK_MS,
          accuracy: response.result.score,
        });
      return "status" in response
        ? reply.code(response.status).send({ message: response.message })
        : response;
    }
  );
};
