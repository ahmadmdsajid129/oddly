import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { PrismaClient } from "@oddly/shared";
import { starterQuestions } from "./coincidence-starter.js";

// Only reviewed, plain SQL migrations. Do not replay the historical
// migration directory or use this splitter for procedural SQL.
export async function migratePairing(db: PrismaClient, expectedDatabase: string) {
  const files = ["024_drop_pairing.sql", "025_opposite_drop.sql", "026_orbit_chat.sql", "027_hidden_tickets.sql", "028_ticket_clock.sql"];
  const clocks:string[]=[];
  const tickets: string[] = [];
  const chat: string[] = [];
  const statements: string[] = [];
  for (const file of files) {
    const sql = await readFile(resolve(__dirname, "../../../../packages/shared/prisma/migrations", file), "utf8");
    const parts = sql.replace(/^--.*$/gm, "").split(";").map(s => s.trim()).filter(Boolean);
    if (parts.shift() !== "BEGIN" || parts.pop() !== "COMMIT") throw Error("Unexpected SQL wrapper");
    (file.startsWith("028") ? clocks : file.startsWith("027") ? tickets : file.startsWith("026") ? chat : statements).push(...parts);
  }
  const playground = (await readFile(resolve(__dirname, "../../../../packages/shared/prisma/migrations/029_playground.sql"), "utf8")).split(/^-- next\s*$/m);
  const scrapbook=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/030_twin_scrapbook.sql"),"utf8")).split(/^-- next\s*$/m);
  const workshop=await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/031_personal_workshop.sql"),"utf8");
  const conversation=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/032_orbit_conversation.sql"),"utf8")).split(/^-- next\s*$/m);
  const chatNotifications=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/033_chat_notifications.sql"),"utf8")).split(/^-- next\s*$/m);
  const friendCompare=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/034_friend_compare.sql"),"utf8")).split(/^-- next\s*$/m);
  const dailyGames=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/035_daily_games.sql"),"utf8")).split(/^-- next\s*$/m);
  const dailyLevels=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/036_daily_game_levels.sql"),"utf8")).split(/^-- next\s*$/m);
  const duo=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/037_duo_challenges.sql"),"utf8")).split(/^-- next\s*$/m);
  const coincidence=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/038_final_coincidence_library.sql"),"utf8")).split(/^-- next\s*$/m);
  const safety=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/039_account_chat_safety.sql"),"utf8")).split(/^-- next\s*$/m);
  const telepathy=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/040_telepathy_round_baselines.sql"),"utf8")).split(/^-- next\s*$/m);
  const safetyReview=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/041_chat_safety_review.sql"),"utf8")).split(/^-- next\s*$/m);
  const withdrawal=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/042_coincidence_withdrawal.sql"),"utf8")).split(/^-- next\s*$/m);
  const coincidenceMetadata=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/043_coincidence_metadata.sql"),"utf8")).split(/^-- next\s*$/m);
  const contextualRateLimit=await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/046_contextual_review_rate_limit.sql"),"utf8");
  const engagement=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/047_content_engagement.sql"),"utf8")).split(";").map(s=>s.trim()).filter(Boolean);
  if (engagement.shift()!=="BEGIN"||engagement.pop()!=="COMMIT") throw Error("Unexpected engagement SQL wrapper");
  const engine=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/048_game_engine.sql"),"utf8")).replace(/^\uFEFF/,"").split(";").map(s=>s.trim()).filter(Boolean);
  const engineLive=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/049_engine_live.sql"),"utf8")).split(";").map(s=>s.trim()).filter(Boolean);
  const paper=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/051_paper_competition.sql"),"utf8")).split(";").map(s=>s.trim()).filter(Boolean);
  const paperPredictions=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/052_paper_predictions.sql"),"utf8")).split(";").map(s=>s.trim()).filter(Boolean);
  const intelligence=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/053_content_intelligence.sql"),"utf8")).split("-- next").map(s=>s.trim()).filter(Boolean);
  const radarConsent=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/054_radar_consent_invalidation.sql"),"utf8")).split("-- next").map(s=>s.trim()).filter(Boolean);
  const parties=(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/055_social_play.sql"),"utf8")).split(";").map(s=>s.trim()).filter(Boolean);
  if(engineLive.shift()!=="BEGIN"||engineLive.pop()!=="COMMIT")throw Error("Unexpected live migration wrapper");
  if(engine.shift()!=="BEGIN"||engine.pop()!=="COMMIT")throw Error("Unexpected engine migration wrapper");
  return db.$transaction(async tx => {
    const [target] = await tx.$queryRaw<{name:string}[]>`SELECT current_database() AS name`;
    if (target?.name !== expectedDatabase) throw Error("Unexpected database");
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '25s'");
    await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(240025)");
    await tx.$executeRawUnsafe("CREATE TABLE IF NOT EXISTS oddly_schema_updates (revision text PRIMARY KEY, applied_at timestamptz DEFAULT now(), previous_indexes jsonb)");
    const claimed = await tx.$executeRawUnsafe(`INSERT INTO oddly_schema_updates(revision,previous_indexes)
      SELECT '024-025', jsonb_agg(indexdef) FROM pg_indexes
      WHERE schemaname=current_schema() AND tablename IN ('submissions','matches','twin_keeps','anti_twin_results')
      ON CONFLICT DO NOTHING`);
    if (claimed) {
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
    }
    const chatClaimed = await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('026') ON CONFLICT DO NOTHING");
    if (chatClaimed) for (const statement of chat) await tx.$executeRawUnsafe(statement);
    const ticketClaim = await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('027') ON CONFLICT DO NOTHING");
    if (ticketClaim) for (const statement of tickets) await tx.$executeRawUnsafe(statement);
    const clockClaim = await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('028') ON CONFLICT DO NOTHING");
    if(clockClaim) for (const statement of clocks) await tx.$executeRawUnsafe(statement);
    const newsClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('029') ON CONFLICT DO NOTHING");
    if(newsClaim) for(const sql of playground) await tx.$executeRawUnsafe(sql);
    const scrapbookClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('030') ON CONFLICT DO NOTHING");
    if(scrapbookClaim)for(const sql of scrapbook)await tx.$executeRawUnsafe(sql);
    const workshopClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('031') ON CONFLICT DO NOTHING");
    if(workshopClaim)await tx.$executeRawUnsafe(workshop);
    const conversationClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('032') ON CONFLICT DO NOTHING");
    if(conversationClaim)for(const sql of conversation)await tx.$executeRawUnsafe(sql);
    const chatNotificationClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('033') ON CONFLICT DO NOTHING");
    if(chatNotificationClaim)for(const sql of chatNotifications)await tx.$executeRawUnsafe(sql);
    const friendCompareClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('034') ON CONFLICT DO NOTHING");
    if(friendCompareClaim)for(const sql of friendCompare)await tx.$executeRawUnsafe(sql);
    const gamesClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('035') ON CONFLICT DO NOTHING");
    if(gamesClaim)for(const sql of dailyGames)await tx.$executeRawUnsafe(sql);
    const levelClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('036') ON CONFLICT DO NOTHING");
    if(levelClaim)for(const sql of dailyLevels)await tx.$executeRawUnsafe(sql);
    const duoClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('037') ON CONFLICT DO NOTHING");
    if(duoClaim)for(const sql of duo)await tx.$executeRawUnsafe(sql);
    const coincidenceClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('038') ON CONFLICT DO NOTHING");
    if(coincidenceClaim)for(const sql of coincidence)await tx.$executeRawUnsafe(sql);
    const safetyClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('039') ON CONFLICT DO NOTHING");
    if(safetyClaim)for(const sql of safety)await tx.$executeRawUnsafe(sql);
    const telepathyClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('040') ON CONFLICT DO NOTHING");
    if(telepathyClaim)for(const sql of telepathy)await tx.$executeRawUnsafe(sql);
    const reviewClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('041') ON CONFLICT DO NOTHING");
    if(reviewClaim)for(const sql of safetyReview)await tx.$executeRawUnsafe(sql);
    const withdrawalClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('042') ON CONFLICT DO NOTHING");
    if(withdrawalClaim)for(const sql of withdrawal)await tx.$executeRawUnsafe(sql);
    const metadataClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('043') ON CONFLICT DO NOTHING");
    if(metadataClaim)for(const sql of coincidenceMetadata)await tx.$executeRawUnsafe(sql);
    const starterClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('044-starter-drafts') ON CONFLICT DO NOTHING");
    if(starterClaim){
      const rows=starterQuestions();
      await tx.$executeRaw`INSERT INTO coincidence_questions(id,fingerprint,prompt,option_a,option_b,reserve,language,topic,concept_tokens) SELECT id,fingerprint,prompt,option_a,option_b,reserve,language,topic,concept_tokens FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS q(id text,fingerprint text,prompt text,option_a text,option_b text,reserve boolean,language text,topic text,concept_tokens text[]) ON CONFLICT DO NOTHING`;
    }
    const approvalClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('045-starter-approved') ON CONFLICT DO NOTHING");
    if(approvalClaim){
      const approved=await tx.$executeRaw`UPDATE coincidence_questions q SET status='approved',activated_at=now() FROM jsonb_to_recordset(${JSON.stringify(starterQuestions().map(({id,fingerprint})=>({id,fingerprint})))}::jsonb) s(id text,fingerprint text) WHERE q.id=s.id AND q.fingerprint=s.fingerprint AND q.status='draft'`;
      await tx.auditLog.create({data:{actor:"founder-authorized-release",action:"coincidence_starter_approved",target_type:"coincidence_library",target_id:"starter-500",after_data:{approved,reason:"Founder explicitly approved all 500 starter questions for automatic assignment."}}});
    }
    const rateClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('046') ON CONFLICT DO NOTHING");
    if(rateClaim)await tx.$executeRawUnsafe(contextualRateLimit);
    const engagementClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('047') ON CONFLICT DO NOTHING");
    if(engagementClaim) for(const sql of engagement) await tx.$executeRawUnsafe(sql);
    const engineClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('048') ON CONFLICT DO NOTHING");
    if(engineClaim)for(const sql of engine)await tx.$executeRawUnsafe(sql);
    const liveClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('049') ON CONFLICT DO NOTHING");
    if(liveClaim)for(const sql of engineLive)await tx.$executeRawUnsafe(sql);
    const rankClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('050') ON CONFLICT DO NOTHING");
    if(rankClaim)await tx.$executeRawUnsafe("CREATE INDEX IF NOT EXISTS engine_ranked_result ON engine_attempts(revision_id,day) WHERE result IS NOT NULL");
    const paperClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('051') ON CONFLICT DO NOTHING");
    if(paperClaim)for(const sql of paper)await tx.$executeRawUnsafe(sql);
    const predictionClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('052') ON CONFLICT DO NOTHING");
    if(predictionClaim)for(const sql of paperPredictions)await tx.$executeRawUnsafe(sql);
    const intelligenceClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('053') ON CONFLICT DO NOTHING");
    if(intelligenceClaim)for(const sql of intelligence)await tx.$executeRawUnsafe(sql);
    const radarConsentClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('054') ON CONFLICT DO NOTHING");
    if(radarConsentClaim)for(const sql of radarConsent)await tx.$executeRawUnsafe(sql);
    const partyClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('055') ON CONFLICT DO NOTHING");
    if(partyClaim)for(const sql of parties)await tx.$executeRawUnsafe(sql);
    const editionClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('056') ON CONFLICT DO NOTHING");
    if(editionClaim)await tx.$executeRawUnsafe(await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/056_party_hour_edition.sql"),"utf8"));
    const rankingClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('057') ON CONFLICT DO NOTHING");
    if(rankingClaim){
      const rankings=await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/057_game_rankings.sql"),"utf8");
      for(const sql of rankings.split(";").map(s=>s.trim()).filter(Boolean))await tx.$executeRawUnsafe(sql);
    }
    await tx.$queryRawUnsafe("SELECT account_id,stamp FROM game_season_stamps LIMIT 0");
    const raceClaim=await tx.$executeRawUnsafe("INSERT INTO oddly_schema_updates(revision) VALUES ('058') ON CONFLICT DO NOTHING");
    if(raceClaim){
      const races=await readFile(resolve(__dirname,"../../../../packages/shared/prisma/migrations/058_party_races.sql"),"utf8");
      for(const sql of races.split(";").map(s=>s.trim()).filter(Boolean))await tx.$executeRawUnsafe(sql);
    }
    await tx.$queryRawUnsafe("SELECT phase,invite_hash,edition_day FROM party_rooms LIMIT 0");
    await tx.$queryRawUnsafe("SELECT fingerprint,epoch FROM radar_runs LIMIT 0");
    await tx.$queryRawUnsafe("SELECT score,round_at,guesses FROM paper_runs LIMIT 0");
    await tx.$queryRawUnsafe("SELECT live_started_at,live_inputs,live_result FROM engine_rooms LIMIT 0");
    await tx.$queryRawUnsafe("SELECT revision_id,result FROM engine_attempts LIMIT 0");
    await tx.$queryRawUnsafe("SELECT participants,returned FROM content_engagement_daily LIMIT 0");
    await tx.$queryRawUnsafe("SELECT question_id FROM coincidence_assignments LIMIT 0");
    await tx.$queryRawUnsafe("SELECT input_a,input_b,result FROM duo_challenges LIMIT 0");
    await tx.$queryRawUnsafe("SELECT level,action FROM daily_game_levels LIMIT 0");
    await tx.$queryRawUnsafe("SELECT best_input,first_score FROM daily_game_records LIMIT 0");
    await tx.$queryRawUnsafe("SELECT token_hash,guest_account,result FROM friend_comparisons LIMIT 0");
    await tx.$queryRawUnsafe("SELECT chat_enabled,drop_enabled FROM ot_devices LIMIT 0");
    await tx.$queryRawUnsafe("SELECT sequence,message_kind FROM orbit_stickers LIMIT 0");
    await tx.$queryRawUnsafe("SELECT data FROM personal_workshop LIMIT 0");
    await tx.$queryRawUnsafe("SELECT stamp FROM twin_scrapbook LIMIT 0");
    await tx.$queryRawUnsafe("SELECT h.elapsed,h.edition,t.sketch_counts,h.route,t.counts,c.answered FROM hidden_tickets h,ticket_totals t,ticket_halves c LIMIT 0");
    await tx.$queryRawUnsafe(`SELECT d.pairing_locked_at, s.rhythm, a.drop_id, p.choice
      FROM drops d, submissions s, anti_twin_results a, discovery_plays p LIMIT 0`);
    const [check] = await tx.$queryRaw<{valid:boolean}[]>`SELECT
      to_regclass('matches_drop_date_drop_id_player_a_id_key') IS NOT NULL AND
      to_regclass('idx_orbits_active_pair') IS NOT NULL AND
      to_regclass('orbit_stickers') IS NOT NULL AND
      to_regclass('matches_drop_player_b_final_uniq') IS NOT NULL AND
      to_regclass('submissions_drop_date_drop_id_player_id_key') IS NOT NULL AND
      to_regclass('twin_keeps_drop_date_lane_id_from_player_id_key') IS NOT NULL AND
      EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='anti_twin_results'::regclass
        AND contype='p' AND pg_get_constraintdef(oid)='PRIMARY KEY (drop_date, drop_id, player_id)') AS valid`;
    if (!check?.valid) throw Error("Incomplete pairing migration");
    return claimed ? "applied" : "verified";
  }, { timeout: 60000 });
}
