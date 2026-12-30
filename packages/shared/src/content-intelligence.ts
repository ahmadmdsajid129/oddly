import { createHash, randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "./db.js";
import { dropOpensAt, getTwinDay, offsetDate } from "./dates.js";
import {
  authoredPaperEdition,
  ENGINE_VERSION,
  validateProject,
  type EngineProject,
  type EngineProof,
} from "./engine/index.js";
import {
  beta,
  interval,
  predict,
  RADAR_VERSION,
  supports,
  trainRadar,
  trainTimeBands,
  type Fact,
  type Models,
} from "./content-intelligence-model.js";

type DB = Prisma.TransactionClient;
type Policy = "shadow" | "paused" | "curated" | "model";
type Candidate = { project_id: string; id: string; document: EngineProject; proofs: EngineProof[] };

const paperKinds = ["sprint", "perception"] as const;

type Cohort = {
  surface: string;
  family: string;
  people: number;
  exposed: number;
  started: number;
  completed: number;
  replayed: number;
  rated: number;
  rating: number | null;
  eligible: number;
  solved: number;
  timed: number;
  p50: number | null;
  p90: number | null;
  incomplete: number;
  missing: number;
};

// Only aggregated stage counts leave PostgreSQL; one account is counted once per cohort.
async function extract(db: DB, from: string, through: string) {
  return db.$queryRaw<Fact[]>`
    WITH people AS (
      SELECT e.day,e.surface,e.content_key AS content,e.mode,
        CASE WHEN ppr.id IS NOT NULL THEN coalesce(ppr.document->>'category','mixed')
             WHEN cq.id IS NOT NULL THEN cq.topic
             WHEN lane.id IS NOT NULL THEN lane.slug
             WHEN e.surface IN ('hidden','duo') THEN regexp_replace(e.content_key,'^.*:','')
             WHEN e.surface IN ('sprint','perception') AND e.content_key LIKE 'paper:builtin:%' THEN 'built-in'
             ELSE 'all' END AS family,
        coalesce(p.account_id,p.id) AS person,
        bool_or(e.exposed_at IS NOT NULL) AS exposed,
        bool_or(e.started_at IS NOT NULL) AS started,
        bool_or(e.completed_at IS NOT NULL) AS completed,
        max(e.accuracy_band) AS accuracy,min(e.duration_band) FILTER(WHERE e.completed_at IS NOT NULL) AS duration
      FROM content_engagement e JOIN analytics_ids a USING(analytics_id)
      JOIN players p ON p.id=a.player_id AND p.age_confirmed_at IS NOT NULL
      JOIN consents c ON c.player_id=p.id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
      LEFT JOIN accounts account ON account.id=p.account_id
      LEFT JOIN coincidence_questions cq ON e.surface='coincidence' AND cq.id=e.content_key
      LEFT JOIN drops d ON e.surface='drop' AND d.id=e.content_key AND d.drop_date=e.day
      LEFT JOIN lanes lane ON lane.id=d.lane_id
      LEFT JOIN engine_revisions released ON e.surface IN ('sprint','perception','engine') AND released.id=regexp_replace(e.content_key,'^paper:','')
      LEFT JOIN engine_revisions ppr ON ppr.id=coalesce(released.parent_id,released.id)
      WHERE e.day BETWEEN ${from}::date AND ${through}::date+1 AND e.mode<>'practice'
        AND (p.account_id IS NULL OR account.deleted_at IS NULL)
      GROUP BY 1,2,3,4,5,6
    ), returners AS (
      SELECT DISTINCT day, surface, person FROM people WHERE started OR completed
    )
    SELECT p.day::text,p.surface,p.family,p.content,p.mode,
      count(*) FILTER(WHERE p.exposed)::int exposed,
      count(*) FILTER(WHERE p.exposed AND p.started)::int started,
      count(*) FILTER(WHERE p.exposed AND p.completed)::int completed,
      count(*) FILTER(WHERE p.completed AND p.accuracy IS NOT NULL)::int eligible,
      count(*) FILTER(WHERE p.completed AND p.accuracy>=8)::int solved,
      count(*) FILTER(WHERE p.exposed AND n.person IS NOT NULL)::int returned,
      ARRAY[count(*) FILTER(WHERE p.completed AND p.duration=0 )::int,count(*) FILTER(WHERE p.completed AND p.duration=1 )::int,count(*) FILTER(WHERE p.completed AND p.duration=2 )::int,count(*) FILTER(WHERE p.completed AND p.duration=3 )::int,count(*) FILTER(WHERE p.completed AND p.duration=4 )::int,count(*) FILTER(WHERE p.completed AND p.duration=5 )::int,count(*) FILTER(WHERE p.completed AND p.duration=6 )::int,count(*) FILTER(WHERE p.completed AND p.duration=7 )::int,count(*) FILTER(WHERE p.completed AND p.duration=8 )::int,count(*) FILTER(WHERE p.completed AND p.duration=9 )::int,count(*) FILTER(WHERE p.completed AND p.duration=10 )::int,count(*) FILTER(WHERE p.completed AND p.duration=11 )::int,count(*) FILTER(WHERE p.completed AND p.duration=12 )::int,count(*) FILTER(WHERE p.completed AND p.duration=13 )::int,count(*) FILTER(WHERE p.completed AND p.duration=14 )::int,count(*) FILTER(WHERE p.completed AND p.duration=15 )::int] AS bands
    FROM people p LEFT JOIN returners n ON n.day=p.day+1 AND n.surface=p.surface AND n.person=p.person
    WHERE p.day<=${through}::date
    GROUP BY 1,2,3,4,5 HAVING count(*)>=20
    ORDER BY 1 DESC,2,3,4,5 LIMIT 2500`;
}

async function cohorts(db: DB, from: string, through: string) {
  return db.$queryRaw<Cohort[]>`
    WITH people AS (
      SELECT e.surface,
        CASE WHEN release.id IS NOT NULL THEN coalesce(release.document->>'category','mixed')
             WHEN q.id IS NOT NULL THEN q.topic
             WHEN lane.id IS NOT NULL THEN lane.slug
             WHEN e.surface IN ('hidden','duo') THEN regexp_replace(e.content_key,'^.*:','')
             WHEN e.surface IN ('sprint','perception') AND e.content_key LIKE 'paper:builtin:%' THEN 'built-in'
             ELSE 'all' END AS family,
        coalesce(p.account_id,p.id) person,
        bool_or(e.exposed_at IS NOT NULL) exposed,bool_or(e.started_at IS NOT NULL) started,
        bool_or(e.completed_at IS NOT NULL) completed,bool_or(e.replayed_at IS NOT NULL) replayed,
        max(e.feedback) rating,max(e.accuracy_band) FILTER(WHERE e.completed_at IS NOT NULL) accuracy,
        min(e.duration_band) FILTER(WHERE e.completed_at IS NOT NULL) duration
      FROM content_engagement e JOIN analytics_ids a USING(analytics_id)
      JOIN players p ON p.id=a.player_id AND p.age_confirmed_at IS NOT NULL
      JOIN consents c ON c.player_id=p.id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
      LEFT JOIN accounts account ON account.id=p.account_id
      LEFT JOIN coincidence_questions q ON e.surface='coincidence' AND q.id=e.content_key
      LEFT JOIN drops d ON e.surface='drop' AND d.id=e.content_key AND d.drop_date=e.day
      LEFT JOIN lanes lane ON lane.id=d.lane_id
      LEFT JOIN engine_revisions release ON e.surface IN ('sprint','perception','engine') AND release.id=regexp_replace(e.content_key,'^paper:','')
      WHERE e.day BETWEEN ${from}::date AND ${through}::date AND e.mode<>'practice'
        AND (p.account_id IS NULL OR account.deleted_at IS NULL)
      GROUP BY 1,2,3
    )
    SELECT surface,family,count(*)::int people,count(*) FILTER(WHERE exposed)::int exposed,
      count(*) FILTER(WHERE started AND exposed)::int started,
      count(*) FILTER(WHERE completed AND exposed)::int completed,
      count(*) FILTER(WHERE replayed)::int replayed,count(rating)::int rated,
      CASE WHEN count(rating)>=20 THEN avg(rating)::real END rating,
      count(accuracy)::int eligible,count(*) FILTER(WHERE accuracy>=8)::int solved,
      count(duration)::int timed,percentile_disc(.50) WITHIN GROUP(ORDER BY duration)::int p50,
      percentile_disc(.90) WITHIN GROUP(ORDER BY duration)::int p90,
      count(*) FILTER(WHERE started AND NOT completed)::int incomplete,
      count(*) FILTER(WHERE completed AND accuracy IS NULL)::int missing
    FROM people GROUP BY 1,2 HAVING count(*)>=20
    ORDER BY count(*) DESC,surface,family LIMIT 120`;
}

function insights(rows: Cohort[], models: Models) {
  return rows
    .filter((row) => row.exposed >= 100 && row.people >= 50)
    .map((row) => {
      const start = beta(row.started, row.exposed),
        finish = beta(row.completed, row.exposed);
      const replay = row.replayed >= 20 ? beta(row.replayed, row.people) : null;
      const score =
        (start * 0.55 +
          finish * 0.3 +
          (replay === null ? 0 : replay * 0.1) +
          (row.rating === null ? 0 : (row.rating / 5) * 0.05)) /
        (0.85 + (replay === null ? 0 : 0.1) + (row.rating === null ? 0 : 0.05));
      const solve = row.eligible >= 50 ? beta(row.solved, row.eligible) : null;
      const input = {
        surface: row.surface,
        family: row.family,
        mode: ["coincidence", "duo"].includes(row.surface) ? "orbit" : "daily",
      };
      return {
        surface: row.surface,
        family: row.family,
        people: row.people,
        exposed: row.exposed,
        demand: score,
        start,
        completion: finish,
        confidence: interval(row.started, row.exposed),
        solve,
        solveConfidence: solve === null ? null : interval(row.solved, row.eligible),
        difficulty:
          solve === null ? null : solve < 0.45 ? "hard" : solve < 0.75 ? "balanced" : "easy",
        time: row.timed >= 50 ? { samples: row.timed, p50: row.p50, p90: row.p90 } : null,
        incomplete: row.incomplete >= 20 ? row.incomplete : null,
        rating: row.rating,
        ratings: row.rated >= 20 ? row.rated : null,
        replay,
        missing: row.missing >= 20 ? row.missing : null,
        shadowStart: supports(models.start, input) ? predict(models.start, input) : null,
        shadowComplete: supports(models.complete, input) ? predict(models.complete, input) : null,
        next:
          solve !== null && solve < 0.45
            ? "Test an easier variant or a clearer clue."
            : start >= 0.5 && finish >= 0.35
              ? "Make more variants and compare voluntary replay."
              : "Test a clearer invitation or a shorter first round.",
      };
    })
    .sort((a, b) => b.demand - a.demand || a.family.localeCompare(b.family))
    .slice(0, 20);
}

export async function radarInventory(db: DB, today: string) {
  const [row] = await db.$queryRaw<
    {
      approved: number;
      draft: number;
      reserve: number;
      scheduled: number;
      runway_days: number | null;
    }[]
  >`
    WITH ready AS (SELECT id,language FROM coincidence_questions WHERE status='approved' AND activated_at<=now()),
    eligible AS (
      SELECT e.account_id,
        (SELECT count(*) FROM ready r WHERE r.language='en' OR r.language=a.coincidence_language)
        -count(r.id) FILTER (WHERE r.language='en' OR r.language=a.coincidence_language) AS remaining,
        count(*) FILTER (WHERE e.reserved_at>=${dropOpensAt(offsetDate(today, -7))}) AS weekly
      FROM coincidence_exposures e JOIN accounts a ON a.id=e.account_id AND a.deleted_at IS NULL
      LEFT JOIN ready r ON r.id=e.question_id GROUP BY e.account_id,a.coincidence_language
    )
    SELECT (SELECT count(*)::int FROM ready) approved,
      (SELECT count(*)::int FROM coincidence_questions WHERE status='draft') draft,
      (SELECT count(*)::int FROM coincidence_questions WHERE status='approved' AND activated_at<=now() AND reserve) reserve,
      (SELECT count(*)::int FROM engine_publications p JOIN engine_revisions r ON r.id=p.revision_id WHERE p.active AND p.day>${today}::date AND r.document ? 'edition') scheduled,
      (SELECT CASE WHEN count(*)>=20 THEN percentile_disc(.10) WITHIN GROUP(ORDER BY floor(7.0*greatest(0,remaining)/weekly)::int) END FROM eligible WHERE weekly>0) runway_days`;
  return row!;
}

async function operational(db: DB, today: string) {
  // Daily capacity buckets are operational, while timing needs historical analytics permission.
  const [traffic, timing, moderation] = await Promise.all([
    db.$queryRaw<{ day: string; submissions: number }[]>`
      SELECT drop_date::text AS day,count(*)::int submissions FROM submissions
      WHERE drop_date BETWEEN ${offsetDate(today, -14)}::date AND ${offsetDate(today, -1)}::date
        AND NOT is_bot_flagged AND is_synthetic IS NOT TRUE
      GROUP BY drop_date HAVING count(*)>=20 ORDER BY drop_date`,
    db.$queryRaw<{ hour: number; delivered: number; seen: number }[]>`
      WITH eligible AS (
        SELECT floor(extract(epoch FROM f.delivered+interval '5 hours 30 minutes')/3600)::int % 24 AS hour,
          f.recipient,bool_or(f.seen>=f.delivered AND f.seen<f.delivered+interval '24 hours') AS seen
        FROM ot_news f JOIN accounts a ON a.id=f.recipient AND a.deleted_at IS NULL
        WHERE f.delivered>=${dropOpensAt(offsetDate(today, -15))}
          AND f.delivered<${dropOpensAt(offsetDate(today, -1))}
          AND f.kind NOT IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')
          AND EXISTS (SELECT 1 FROM players p JOIN consents c ON p.id=c.player_id
            WHERE p.account_id=f.recipient AND c.purpose='analytics' AND c.withdrawn_at IS NULL AND c.granted_at<=f.delivered)
        GROUP BY 1,2
      )
      SELECT hour,count(*)::int delivered,count(*) FILTER(WHERE seen)::int seen
      FROM eligible WHERE hour BETWEEN 7 AND 21 GROUP BY hour HAVING count(*)>=100`,
    db.$queryRaw<{ cases: number }[]>`
      SELECT count(*)::int cases FROM orbit_chat_reports
      WHERE created_at>=${dropOpensAt(offsetDate(today, -14))} HAVING count(*)>=20`,
  ]);
  return {
    timing: timing
      .map((row) => ({
        hour: row.hour,
        sample: row.delivered,
        rate: beta(row.seen, row.delivered),
      }))
      .sort((a, b) => b.rate - a.rate || a.hour - b.hour)
      .slice(0, 3),
    capacity:
      traffic.length >= 7
        ? {
            days: traffic.length,
            peak: Math.max(...traffic.map((x) => x.submissions)),
            forecast: Math.round(traffic.slice(-7).reduce((a, b) => a + b.submissions, 0) / 7),
          }
        : null,
    moderation: moderation[0]?.cases ?? null,
  };
}

async function rankedItems(db: DB, from: string, through: string) {
  return db.$queryRaw<
    { day: string; kind: string; item: string; reached: number; answered: number; solved: number }[]
  >`
    WITH consented AS (
      SELECT DISTINCT e.day,e.surface AS kind,p.account_id
      FROM content_engagement e JOIN analytics_ids a USING(analytics_id)
      JOIN players p ON p.id=a.player_id AND p.age_confirmed_at IS NOT NULL
      JOIN accounts account ON account.id=p.account_id AND account.deleted_at IS NULL
      JOIN consents c ON c.player_id=p.id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
      WHERE e.day BETWEEN ${from}::date AND ${through}::date AND e.surface IN ('sprint','perception')
        AND e.content_key LIKE 'paper:%' AND e.mode='daily' AND e.started_at IS NOT NULL
    )
    SELECT run.day::text,run.kind,puzzle.value->>'name' item,count(*)::int reached,
      count(*) FILTER(WHERE answer.option IS NOT NULL)::int answered,
      count(*) FILTER(WHERE answer.option=(puzzle.value->>'correct')::int)::int solved
    FROM consented c JOIN paper_runs run ON run.day=c.day AND run.kind=c.kind AND run.account_id=c.account_id
    JOIN paper_editions edition ON edition.kind=run.kind AND edition.day=run.day
    CROSS JOIN LATERAL jsonb_array_elements(edition.items) WITH ORDINALITY puzzle(value,position)
    CROSS JOIN LATERAL (SELECT (run.answers->>((puzzle.position-1)::int))::int option) answer
    WHERE puzzle.position<=jsonb_array_length(run.answers)+1
    GROUP BY run.day,run.kind,puzzle.position,puzzle.value->>'name'
    HAVING count(*)>=20
    ORDER BY run.day DESC,run.kind,puzzle.position LIMIT 50`;
}

async function train(db: PrismaClient, today: string) {
  return db.$transaction(
    async (tx) => {
      const [lock] = await tx.$queryRaw<
        { locked: boolean }[]
      >`SELECT pg_try_advisory_xact_lock(530053) locked`;
      if (!lock?.locked) return;
      const [privacy] = await tx.$queryRaw<
        { epoch: bigint }[]
      >`SELECT epoch FROM radar_privacy WHERE singleton FOR SHARE`;
      const [existing] = await tx.$queryRaw<
        { day: string }[]
      >`SELECT day::text FROM radar_runs WHERE day=${today}::date AND epoch=${privacy!.epoch}`;
      if (existing) return;
      const from = offsetDate(today, -29),
        through = offsetDate(today, -2),
        boundary = offsetDate(today, -8);
      const facts = await extract(tx, from, through);
      const group = await cohorts(tx, from, through);
      const models = trainRadar(facts, boundary);
      const time = trainTimeBands(facts, boundary);
      const inventory = await radarInventory(tx, today);
      const notices = await operational(tx, today);
      const items = (await rankedItems(tx, from, through)).map((row) => ({
        day: row.day,
        kind: row.kind,
        item: row.item,
        reached: row.reached,
        answered: row.answered >= 20 ? row.answered : null,
        solve: row.answered >= 50 ? beta(row.solved, row.answered) : null,
        interval: row.answered >= 50 ? interval(row.solved, row.answered) : null,
      }));
      const recommendations = insights(group, models);
      const dataset = { from, through, boundary, facts, group };
      const fingerprint = createHash("sha256")
        .update(JSON.stringify({ version: RADAR_VERSION, dataset }))
        .digest("hex");
      const report = {
        from,
        through,
        boundary,
        examples: facts.length,
        recommendations,
        inventory,
        notices,
        items,
        time,
      };
      await tx.$executeRaw`DELETE FROM radar_runs WHERE day<${offsetDate(today, -35)}::date OR epoch<${privacy!.epoch}`;
      await tx.$executeRaw`INSERT INTO radar_runs(day,epoch,fingerprint,version,dataset,artifact,report)
      VALUES(${today}::date,${privacy!.epoch},${fingerprint},${RADAR_VERSION},${JSON.stringify(dataset)}::jsonb,${JSON.stringify(models)}::jsonb,${JSON.stringify(report)}::jsonb)
      ON CONFLICT(day) DO UPDATE SET epoch=excluded.epoch,fingerprint=excluded.fingerprint,version=excluded.version,dataset=excluded.dataset,artifact=excluded.artifact,report=excluded.report,generated_at=clock_timestamp()`;
      const alerts = [
        {
          code: "coincidence_inventory",
          active:
            inventory.approved < 50 ||
            (inventory.runway_days !== null && inventory.runway_days < 7),
          message:
            "Add approved Final Coincidence prompts. The available stock or projected unseen runway is low.",
        },
        {
          code: "model_drift",
          active: Object.values(models).some(
            (m) => (m.drift ?? 0) > 0.35 || (m.temporal?.calibrationGap ?? 0) > 0.12
          ),
          message: "The held-out mix or calibration shifted. Review it before using predictions.",
        },
        {
          code: "integrity_review",
          active: (models.solve.temporal?.calibrationGap ?? 0) > 0.18,
          message:
            "Verified solve rates changed substantially. Review game balance and integrity before drawing conclusions.",
        },
      ];
      for (const alert of alerts) {
        if (alert.active)
          await tx.$executeRaw`INSERT INTO radar_alerts(code,message) VALUES(${alert.code},${alert.message}) ON CONFLICT(code) DO UPDATE SET resolved_at=NULL,opened_at=CASE WHEN radar_alerts.resolved_at IS NULL THEN radar_alerts.opened_at ELSE clock_timestamp() END`;
        else
          await tx.$executeRaw`UPDATE radar_alerts SET resolved_at=clock_timestamp() WHERE code=${alert.code} AND resolved_at IS NULL`;
      }
    },
    { timeout: 35_000 }
  );
}

export async function activeRadarModels(db: DB, now: string) {
  const [row] = await db.$queryRaw<
    { artifact: Models; fingerprint: string; families: { surface: string; family: string }[] }[]
  >`
    SELECT r.artifact,r.fingerprint,r.report->'recommendations' AS families
    FROM radar_runs r JOIN radar_privacy p ON p.epoch=r.epoch
    WHERE r.version=${RADAR_VERSION} AND r.day BETWEEN ${offsetDate(now, -2)}::date AND ${now}::date
    ORDER BY r.day DESC LIMIT 1`;
  return row ?? null;
}

function hasEvidence(
  model: NonNullable<Awaited<ReturnType<typeof activeRadarModels>>>,
  surface: string,
  family: string
) {
  return model.families?.some((row) => row.surface === surface && row.family === family) ?? false;
}

async function schedule(db: PrismaClient, today: string) {
  const [policy] = await db.$queryRaw<
    { mode: Policy; revision: number }[]
  >`SELECT mode,revision FROM radar_policy WHERE singleton`;
  if (!policy || policy.mode === "paused") return;
  const models = policy.mode === "model" ? await activeRadarModels(db, today) : null;
  for (const kind of paperKinds) {
    const choices = await db.$queryRaw<Candidate[]>`
      SELECT r.project_id,r.id,r.document,r.proofs
      FROM engine_revisions r JOIN engine_projects p ON p.head=r.id
      WHERE r.action='approve' AND r.engine_version=${ENGINE_VERSION} AND r.document->>'edition'=${kind}
      AND NOT EXISTS (SELECT 1 FROM engine_publications pub JOIN engine_revisions rel ON rel.id=pub.revision_id
        WHERE pub.active AND rel.parent_id=r.id)
      ORDER BY r.created_at,r.id LIMIT 40`;
    const eligible = choices.filter((c) => {
      const items = authoredPaperEdition(c.document);
      return (
        items &&
        new Set(
          items.map(({ prompt, options, flash, art }) =>
            JSON.stringify([prompt, options, flash, art])
          )
        ).size === 5 &&
        validateProject(c.document, c.proofs).errors.length === 0
      );
    });
    const chosen = new Set<string>();
    const lastCategories = await db.$queryRaw<{ day: string; category: string }[]>`
      SELECT pub.day::text,coalesce(r.document->>'category','mixed') category FROM engine_publications pub
        JOIN engine_revisions r ON r.id=pub.revision_id WHERE pub.active AND r.document->>'edition'=${kind}
        AND pub.day BETWEEN ${offsetDate(today, -2)}::date AND ${offsetDate(today, 3)}::date ORDER BY pub.day DESC`;
    for (let ahead = 1; ahead <= 3; ahead++) {
      const day = offsetDate(today, ahead);
      const recent = lastCategories
        .filter((row) => row.day < day)
        .slice(0, 2)
        .map((row) => row.category);
      const score = (item: Candidate) => {
        const family = item.document.category ?? "mixed";
        const features = { surface: kind, family, mode: "daily" };
        const model = models && hasEvidence(models, kind, family) ? models.artifact : null;
        return (
          (recent.includes(family) ? -0.18 : 0) +
          (model && supports(model.start, features) ? 0.6 * predict(model.start, features) : 0) +
          (model && supports(model.complete, features)
            ? 0.4 * predict(model.complete, features)
            : 0) -
          (model && supports(model.solve, features)
            ? 0.2 * Math.abs(predict(model.solve, features) - 0.65)
            : 0)
        );
      };
      const item = eligible.filter((c) => !chosen.has(c.id)).sort((a, b) => score(b) - score(a))[0];
      const usedModel =
        !!item &&
        !!models &&
        hasEvidence(models, kind, item.document.category ?? "mixed") &&
        Object.entries(models.artifact).some(
          ([target, model]) =>
            target !== "return" &&
            supports(model, {
              surface: kind,
              family: item.document.category ?? "mixed",
              mode: "daily",
            })
        );
      const done = await db.$transaction(async (tx) => {
        if (item)
          await tx.$queryRaw`SELECT id FROM engine_projects WHERE id=${item.project_id} AND head=${item.id} FOR UPDATE`;
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`paper-edition:${kind}`}),hashtext(${day}))`;
        const [current] = await tx.$queryRaw<
          { mode: Policy; revision: number }[]
        >`SELECT mode,revision FROM radar_policy WHERE singleton FOR SHARE`;
        if (
          !current ||
          current.mode !== policy.mode ||
          current.revision !== policy.revision ||
          day <= getTwinDay(new Date())
        )
          return false;
        if (usedModel) {
          await tx.$queryRaw`SELECT epoch FROM radar_privacy WHERE singleton FOR SHARE`;
          if ((await activeRadarModels(tx, today))?.fingerprint !== models?.fingerprint)
            return false;
        }
        const [slot] = await tx.$queryRaw<
          { status: string }[]
        >`SELECT status FROM radar_slots WHERE kind=${kind} AND day=${day}::date`;
        if (slot && !["candidate", "empty"].includes(slot.status)) return false;
        const [occupied] = await tx.$queryRaw<{ present: boolean }[]>`
          SELECT EXISTS(SELECT 1 FROM paper_editions e WHERE e.kind=${kind} AND e.day=${day}::date
          UNION ALL SELECT 1 FROM engine_publications pub JOIN engine_revisions r ON r.id=pub.revision_id
          WHERE pub.active AND pub.day=${day}::date AND r.document->>'edition'=${kind}) present`;
        if (occupied?.present) return false;
        if (item) {
          const [head] = await tx.$queryRaw<
            { head: string }[]
          >`SELECT head FROM engine_projects WHERE id=${item.project_id} AND head=${item.id}
            AND NOT EXISTS(SELECT 1 FROM engine_publications pub JOIN engine_revisions rel ON rel.id=pub.revision_id WHERE pub.active AND rel.parent_id=${item.id})`;
          if (!head) return false;
        }
        const release = item && policy.mode !== "shadow" ? randomUUID() : null;
        const reason = !item
          ? "No validated approved edition in inventory."
          : usedModel
            ? "Approved revision selected for forecast demand, difficulty and variety."
            : "Approved revision selected by category variety and approval order.";
        if (release && item) {
          await tx.$executeRaw`INSERT INTO engine_revisions(id,project_id,parent_id,action,document,proofs,engine_version,actor,note)
            SELECT ${release},project_id,id,'publish',document,proofs,engine_version,'content-radar',${reason} FROM engine_revisions WHERE id=${item.id} AND action='approve'`;
          await tx.$executeRaw`INSERT INTO engine_publications(project_id,day,revision_id,active)
            VALUES(${item.project_id},${day}::date,${release},true)
            ON CONFLICT(project_id,day) DO UPDATE SET revision_id=excluded.revision_id,active=true WHERE NOT engine_publications.active`;
          await tx.auditLog.create({
            data: {
              actor: "content-radar",
              action: "radar_publish",
              target_type: "engine_edition",
              target_id: release,
              after_data: {
                day,
                kind,
                source: item.id,
                policy: policy.revision,
                model: usedModel ? models!.fingerprint : null,
                reason,
              },
            },
          });
        }
        await tx.$executeRaw`INSERT INTO radar_slots(kind,day,status,project_id,revision_id,source_revision,policy_version,reason,model_fingerprint)
          VALUES(${kind},${day}::date,${release ? "published" : item ? "candidate" : "empty"},${item?.project_id ?? null},${release},${item?.id ?? null},${policy.revision},${reason},${usedModel ? models!.fingerprint : null})
          ON CONFLICT(kind,day) DO UPDATE SET status=excluded.status,project_id=excluded.project_id,revision_id=excluded.revision_id,source_revision=excluded.source_revision,
          policy_version=excluded.policy_version,reason=excluded.reason,model_fingerprint=excluded.model_fingerprint,updated_at=clock_timestamp()`;
        return !!item;
      });
      if (done && item) {
        chosen.add(item.id);
        lastCategories.unshift({ day, category: item.document.category ?? "mixed" });
      }
    }
  }
}

export async function runContentIntelligence(db: PrismaClient, now = new Date()) {
  const today = getTwinDay(now);
  if (+now < +dropOpensAt(today) + 20 * 60_000) return;
  try {
    await train(db, today);
  } finally {
    await schedule(db, today);
  }
}
