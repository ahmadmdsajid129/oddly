import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  activeRadarModels,
  dropOpensAt,
  getTwinDay,
  offsetDate,
  rollupDueContentEngagement,
  runContentIntelligence,
} from "@oddly/shared";
import { authoredPaperEdition, ENGINE_VERSION, paperStudioTemplate } from "@oddly/shared/engine";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { signAccessToken } from "./auth/tokens.js";
import { buildServer } from "./server.js";
import { assignCoincidence } from "./db/coincidence-library.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "trains consented aggregate snapshots and safely publishes, pauses and rolls back an approved edition",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated database required");
    await migratePairing(db, database);
    await migratePairing(db, database);
    const current = getTwinDay(new Date()),
      tomorrow = offsetDate(current, 1),
      fixtureDay = offsetDate(current, -4);
    const now = new Date(+dropOpensAt(current) + 2_400_000);
    const [prior] = await db.$queryRaw<
      { mode: string; revision: number }[]
    >`SELECT mode,revision FROM radar_policy WHERE singleton`;
    const old = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = "radar-test-ops";
    const app = await buildServer({ logger: false, underPressure: false });
    const path = "/v1/admin/content-engagement/intelligence";
    const headers = {
      "x-admin-id": "radar-qa",
      "x-admin-role": "owner",
      "x-admin-secret": "radar-test-ops",
    };
    const call = (payload?: object) =>
      app.inject({ url: path, headers, ...(payload ? { method: "POST", payload } : {}) });
    const ids = Array.from({ length: 104 }, randomUUID),
      pseudonyms = ids.map(() => randomUUID());
    const accounts = ids.map(() => randomUUID());
    const prefix = "phase5-fixture:" + randomUUID();
    const projects: string[] = [];
    const orbitIds = Array.from({ length: 3 }, randomUUID);
    try {
      expect((await app.inject({ url: path })).statusCode).toBe(403);
      await db.$executeRaw`UPDATE radar_policy SET mode='shadow' WHERE singleton`;
      await db.$executeRaw`DELETE FROM radar_runs WHERE day=${current}::date`;
      await db.$executeRaw`DELETE FROM radar_slots WHERE kind='sprint' AND day BETWEEN ${tomorrow}::date AND ${offsetDate(current, 3)}::date`;
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          email_hash: id,
          google_sub: id,
          display_name: "Test Radar",
        })),
      });
      await db.player.createMany({
        data: ids.map((id, i) => ({
          id,
          did: id,
          account_id: accounts[i]!,
          age_confirmed_at: new Date(),
          region: "IN",
          age_band: "18-24",
        })),
      });
      await db.analyticsId.createMany({
        data: ids.map((player_id, i) => ({ player_id, analytics_id: pseudonyms[i]! })),
      });
      await db.consent.createMany({
        data: ids.slice(0, 103).flatMap((player_id) => [
          { id: randomUUID(), player_id, purpose: "analytics", policy_version: 1 },
          { id: randomUUID(), player_id, purpose: "personalisation", policy_version: 1 },
        ]),
      });
      await db.$executeRaw`INSERT INTO content_engagement(analytics_id,day,surface,content_key,mode,exposed_at,started_at,completed_at,accuracy_band,duration_band,feedback)
        SELECT id,${fixtureDay}::date,'sprint',${prefix},'daily',now(),now(),now(),9,4,4 FROM unnest(${pseudonyms}::text[]) id`;
      await db.$executeRaw`INSERT INTO content_engagement(analytics_id,day,surface,content_key,mode,exposed_at)
        VALUES(${pseudonyms[0]},${fixtureDay}::date,'coincidence',${prefix},'orbit',now())`;

      async function addProject(state: string, seed: number) {
        const project = randomUUID(),
          id = randomUUID(),
          document = paperStudioTemplate("sprint", seed);
        document.name = `QA approved edition ${seed}`;
        document.category = "logic";
        const first = document.scenes[0]!;
        const target = first.rules.find(
          (rule) => rule.actions[0]?.kind === "finish" && rule.actions[0].win
        )!.target;
        const piece = first.objects.find((object) => object.id === target)!;
        const proofs = [
          { role: 0, ticks: 1, inputs: [{ kind: "tap", tick: 1, x: piece.x, y: piece.y }] },
        ];
        expect(authoredPaperEdition(document)).toHaveLength(5);
        projects.push(project);
        await db.$executeRaw`INSERT INTO engine_projects(id,head) VALUES(${project},${id})`;
        await db.$executeRaw`INSERT INTO engine_revisions(id,project_id,action,document,proofs,engine_version,actor)
          VALUES(${id},${project},${state},${JSON.stringify(document)}::jsonb,${JSON.stringify(proofs)}::jsonb,${ENGINE_VERSION},'radar-qa')`;
        return { project, id };
      }
      const approved = await addProject("approve", 9);
      const draft = await addProject("draft", 11);
      await runContentIntelligence(db, now);
      const shadow = await call();
      expect(shadow.statusCode, shadow.body).toBe(200);
      expect(shadow.json().policy.mode).toBe("shadow");
      expect(shadow.json().slots).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "sprint", day: tomorrow, status: "candidate" }),
        ])
      );
      expect(shadow.json().registry[0].report.recommendations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ surface: "sprint", people: 103, exposed: 103, rating: 4 }),
        ])
      );
      expect(
        shadow
          .json()
          .registry[0].report.recommendations.some(
            (r: { surface: string }) => r.surface === "coincidence"
          )
      ).toBe(false);
      expect(shadow.body).not.toContain(pseudonyms[0]);
      const jwt = await signAccessToken({
        accountId: accounts[0]!,
        emailHash: accounts[0]!,
        displayName: "QA",
      });
      const auth = { authorization: `Bearer ${jwt}` };
      const discover = await app.inject({ url: "/v1/content-engagement/discover", headers: auth });
      expect(discover.json().game).toBe("sprint");
      const version = shadow.json().policy.revision;
      expect(
        (
          await call({
            action: "policy",
            mode: "model",
            revision: version,
            reason: "Verify data quality gate",
          })
        ).statusCode
      ).toBe(409);
      expect(
        (
          await call({
            action: "policy",
            mode: "paused",
            revision: version,
            reason: "Pause before next release",
          })
        ).statusCode
      ).toBe(200);
      expect(
        (
          await call({
            action: "policy",
            mode: "curated",
            revision: version,
            reason: "Confirm stale write rejection",
          })
        ).statusCode
      ).toBe(409);
      await runContentIntelligence(db, now);
      expect(
        await db.$queryRaw`SELECT day FROM engine_publications WHERE project_id=${approved.project}`
      ).toEqual([]);
      expect(
        (
          await call({
            action: "policy",
            mode: "curated",
            revision: version + 1,
            reason: "Enable approved content only",
          })
        ).statusCode
      ).toBe(200);
      await Promise.all([runContentIntelligence(db, now), runContentIntelligence(db, now)]);
      const released = await db.$queryRaw<{ parent_id: string }[]>`
        SELECT r.parent_id FROM engine_publications p JOIN engine_revisions r ON r.id=p.revision_id WHERE p.project_id=${approved.project} AND p.active`;
      expect(released).toEqual([{ parent_id: approved.id }]);
      expect(
        await db.$queryRaw`SELECT day FROM engine_publications WHERE project_id=${draft.project}`
      ).toEqual([]);
      const queued = (await call())
        .json()
        .slots.find(
          (slot: { status: string; kind: string }) =>
            slot.status === "published" && slot.kind === "sprint"
        );
      expect(queued.day).toBe(tomorrow);
      expect(
        (
          await call({
            action: "rollback",
            kind: "sprint",
            day: tomorrow,
            reason: "Use next Studio candidate",
          })
        ).statusCode
      ).toBe(200);
      await runContentIntelligence(db, now);
      expect((await call()).json().slots).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "sprint", day: tomorrow, status: "rolled_back" }),
        ])
      );
      expect(
        await db.$queryRaw`SELECT day FROM engine_publications WHERE project_id=${approved.project} AND day=${tomorrow}::date AND active`
      ).toEqual([]);

      // Inject an evaluated artifact only in the isolated database to exercise the serving path.
      const forecastProject = await addProject("approve", 24);
      await db.$executeRaw`
        UPDATE radar_runs
        SET artifact=jsonb_set(artifact,'{start}',
          (artifact->'start') || '{"healthy":true,"weights":{"bias":1,"surface:sprint":1}}'::jsonb),
          report=jsonb_set(report,'{recommendations,0,family}','"logic"'::jsonb)
        WHERE day=${current}::date`;
      const gate = (await call()).json();
      expect(gate.candidateUsable).toBe(true);
      expect(
        (
          await call({
            action: "policy",
            mode: "model",
            revision: gate.policy.revision,
            reason: "Exercise the evaluated model gate",
          })
        ).statusCode
      ).toBe(200);
      await runContentIntelligence(db, now);
      const [forecasted] = await db.$queryRaw<{ model_fingerprint: string | null }[]>`
        SELECT model_fingerprint FROM radar_slots WHERE project_id=${forecastProject.project} AND status='published'`;
      expect(forecasted?.model_fingerprint).toBe(gate.evaluatedModel);

      await db.analyticsId.delete({ where: { analytics_id: pseudonyms[0] } });
      expect(await activeRadarModels(db, current)).toBeNull();
      expect((await call()).json().registry).toEqual([]);
      expect(
        (await app.inject({ url: "/v1/content-engagement/discover", headers: auth })).json().game
      ).toBeNull();
      await rollupDueContentEngagement(db, now);
      await runContentIntelligence(db, now);
      const regenerated = (await call()).json().registry[0];
      expect(regenerated.report.recommendations).toEqual(
        expect.arrayContaining([expect.objectContaining({ surface: "sprint", people: 102 })])
      );
      expect(regenerated.fingerprint).not.toBe(shadow.json().registry[0].fingerprint);
      const spare = randomUUID();
      await db.player.create({ data: { id: spare, did: spare, region: "IN", age_band: "18-24" } });
      try {
        await db.analyticsId.create({ data: { player_id: spare, analytics_id: spare } });
        await db.analyticsId.delete({ where: { analytics_id: spare } });
        expect(await activeRadarModels(db, current)).toBeNull();
      } finally {
        await db.player.delete({ where: { id: spare } });
      }
      const library = prefix + ":prompt:";
      await db.$executeRaw`
        INSERT INTO coincidence_questions(id,fingerprint,prompt,option_a,option_b,status,language,topic,activated_at)
        SELECT ${library}||i,${library}||i,'QA inventory '||i,'First','Second',
          CASE WHEN i<=1000 THEN 'approved' WHEN i<=1010 THEN 'draft' ELSE 'retired' END, 'radarqa','general',now()
        FROM generate_series(1,1020) i`;
      await db.$executeRaw`UPDATE accounts SET coincidence_language='radarqa' WHERE id=ANY(${accounts.slice(0, 4)}::text[])`;
      await db.$executeRaw`INSERT INTO coincidence_exposures(account_id,question_id)
        SELECT ${accounts[0]},${library}||i FROM generate_series(1,998) i`;
      await db.orbit.createMany({
        data: orbitIds.map((id, i) => ({
          id,
          player_a_id: ids[0]!,
          player_b_id: ids[i + 1]!,
          started_on: new Date(current),
        })),
      });
      const assigned = await Promise.all(
        orbitIds
          .slice(0, 2)
          .map((orbit, i) =>
            db.$transaction((tx) => assignCoincidence(tx, orbit, accounts[0]!, accounts[i + 1]!))
          )
      );
      expect(assigned.map((q) => q?.id).sort()).toEqual([`${library}1000`, `${library}999`]);
      const fallback = await db.$transaction((tx) =>
        assignCoincidence(tx, orbitIds[2]!, accounts[0]!, accounts[3]!)
      );
      expect(fallback?.id).toBeTruthy();
      expect(fallback?.id).not.toContain(library);
    } finally {
      await app.close();
      await db.$executeRaw`UPDATE radar_policy SET mode=${prior!.mode},revision=${prior!.revision} WHERE singleton`;
      for (const project of projects) {
        await db.$executeRaw`DELETE FROM radar_slots WHERE project_id=${project}`;
        await db.$executeRaw`DELETE FROM engine_publications WHERE project_id=${project}`;
        await db.$executeRaw`DELETE FROM engine_revisions WHERE project_id=${project}`;
        await db.$executeRaw`DELETE FROM engine_projects WHERE id=${project}`;
      }
      await db.consent.deleteMany({ where: { player_id: { in: ids } } });
      await db.orbit.deleteMany({ where: { id: { in: orbitIds } } });
      await db.analyticsId.deleteMany({ where: { player_id: { in: ids } } });
      await db.player.deleteMany({ where: { id: { in: ids } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await db.$executeRaw`DELETE FROM coincidence_questions WHERE id LIKE ${prefix + ":prompt:%"}`;
      if (old === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = old;
    }
  },
  90_000
);
