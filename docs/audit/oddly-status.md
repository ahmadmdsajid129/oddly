# Oddly Status Report (Read-Only Audit)

**Date:** 2026-12-12  
**Branch / HEAD:** `main`, `stage-B0-build` at `86f8263`  
**Audit Rules Followed:** Zero source, test, migration, config, seed, script, dependency, flag, or `.md` edits. Only this file (`docs/audit/oddly-status.md`) was created.

---

## STEP 0: GROUND TRUTH (Raw Output)

### 0.1 Git Log (`a3b7b8f..HEAD`), Tags, and Working Tree Status
```text
86f8263 feat(stage-c0): batch 3 & 4 (doors, streaks, globe k>=20, bonus/badges, 50-player E2E, documented-only cleanup)
a8df1ad feat(stage-c0): honest matching pipeline, lexicographic pairing, and real results (batch 2 - P10V.07-14)
ddd9640 feat(stage-c0): honesty, security, and lane hygiene (batch 1 - P10V.01-06, P10V.21-23)
60e03f7 docs: correct task audit (duplicates, paths, old features)
d5e6894 docs: audit task statuses against the running app
122c0c3 docs: deep dive of B0 code and reset product, rules and tasks
54a4b27 feat(b0-complete): complete Tier B (B1-B5) and Slice Z final hardening and report
e7faf2a feat(scenario): complete Slice A14 200-Player Scenario Seeder, Tests and explain:twin CLI
339d75c feat(signals): complete Slice A13 Notifications, Events Dictionary & Consent-Gated Signals
8e22bd7 feat(unlock): complete Slice A11 Subject Sync and Slice A12 Chat Unlock Engine
f89e0c5 feat(antitwin): complete Slice A10 Anti-twin bounded opposite match and Satori flip card
5ce5956 feat(globe): complete Slice A9 Twin Globe SVG map, k-anonymity arcs, and replay mode
21fea17 feat(telepathy): complete Slice A8 Telepathy instinct challenge, luck baseline, and Sync score
da391f4 feat(orbit): complete Slice A7 lane-tagged Keep and Orbit, per-lane co-streak, and UI badges
e4bf30f feat(safety): complete Slice A6 safety foundation, blocks, ops tools, and audit log
e30d852 feat(result-hub): complete Slice A5 result view per lane, streaks, and history filter
d8a363c feat(memes-lane): complete Slice A4 Memes lane launch, seed runway, and share cards
7f7f670 feat(twin-depth): complete Slice A3 twin depth, tie groups, and mutual pairing
7d04d9d feat(formats): complete Slice A2 question formats, similarity metrics, and sample questions
2c9af43 feat(lanes): complete Slice A1 lane picker first, per-lane drop clock, and multi-lane play
ed0772c feat(math): implement symmetric drop similarity, lexicographic tie-breaker, tie-group mutual pairing, and migration 015 data safety
6f56aa1 docs(b0): reconcile honesty in report, audit M3-M8 code flags, and update config registry
640b73e feat(b0): complete Slice A0 pre-flight, baseline, and demo mode scaffolding
---TAGS (last 30)---
b0-B5-done
stage-0-complete
stage-0.5-complete
stage-1-complete
stage-10-complete
stage-2-complete
stage-3-complete
stage-4-complete
stage-5-complete
stage-6-complete
stage-7-complete
stage-8-complete
stage-9-complete
stage-B0-complete
stage-DOC1-complete
stage-F0-complete
stage-F1-complete
stage-F2-complete
stage-F3-complete
stage-F4-complete
stage-L0-add-complete
stage-L0-fix-complete
stage-L0-fix2-complete
stage-L0-fix3-complete
stage-L0-repair-complete
stage-M0-complete
stage-M1-complete
stage-M2-complete
stage-r1-complete
stage-r1-patch-complete
---STATUS (before creating this file)---
(empty)
```

### 0.2 Every Fastify Route (`services/api/src/routes/*.ts`)
```text
admin-ml.ts:31:       GET  /v1/admin/ml-ranker/status
admin-ml.ts:132:      POST /v1/admin/ml-ranker/kill-switch
admin-ml.ts:180:      POST /v1/admin/ml-ranker/toggle-shadow
admin-ml.ts:227:      POST /v1/admin/ml-ranker/train
antitwin.ts:54:       GET  /v1/results/:dropId/anti-twin
auth.ts:48:           POST /v1/auth/oauth
auth.ts:234:          POST /v1/auth/merge-guest
auth.ts:305:          POST /v1/auth/logout
auth.ts:333:          POST /v1/auth/refresh
auth.ts:489:          GET  /v1/auth/session
auth.ts:533:          POST /v1/auth/phone/otp-stub
badges.ts:25:         GET  /v1/badges/mine (gated by feature.creator_badges -> 404 when off)
badges.ts:116:        GET  /v1/me/collector-badges
badges.ts:251:        POST /v1/me/collector-badges/:id/share
badges.ts:329:        GET  /v1/me/super-twin
blocks.ts:24:         POST /v1/blocks
blocks.ts:152:        GET  /v1/blocks (also DELETE /v1/blocks/:blockedId in blocks.ts)
bonus.ts:48:          GET  /v1/bonus/:dropId
bonus.ts:167:         POST /v1/bonus/:roundId/answers
bonus.ts:259:         GET  /v1/bonus/:roundId/result
cards.ts:42:          GET  /v1/results/:dropId/card
cards.ts:226:         GET  /v1/cards/*
cards.ts:249:         GET  /v1/results/:dropId/anti-twin/card
cards.ts:304:         GET  /v1/orbits/:id/card
cards.ts:364:         GET  /v1/cards/achievement/:badgeId
config.ts:17:         GET  /v1/config/public
content.ts:16:        GET  /v1/content/:locale
content.ts:70:        GET  /v1/content
drops.ts:122:         GET  /v1/drop/today
drops.ts:136:         GET  /v1/drops/today
drops.ts:151:         GET  /v1/drops/:id.json
drops.ts:213:         GET  /v1/stats/today
drops.ts:251:         GET  /v1/time
drops.ts:272:         GET  /v1/drop/:date
events.ts:35:         POST /v1/events
events.ts:155:        GET  /v1/consents
events.ts:214:        PUT  /v1/consents
globe.ts:79:          GET  /v1/globe
health.ts:17:         GET  /health
health.ts:43:         GET  /ready
history.ts:30:        GET  /v1/history
identity.ts:18:       POST /v1/identity/guest
identity.ts:78:       POST /v1/identity/confirm-age
identity.ts:146:      GET  /v1/me
insights.ts:30:       GET  /v1/admin/insights/tags/performance
insights.ts:63:       GET  /v1/admin/insights/questions/flags
insights.ts:100:      GET  /v1/admin/insights/timing
insights.ts:135:      GET  /v1/admin/insights/suggestions
insights.ts:178:      POST /v1/admin/insights/suggestions/generate
insights.ts:210:      POST /v1/admin/insights/suggestions/:id/dismiss
keeps.ts:32:          POST /v1/keeps
keeps.ts:263:         GET  /v1/keeps/incoming
keeps.ts:319:         POST /v1/keeps/:id/respond
lanes.ts:48:          GET  /v1/lanes
lanes.ts:139:         GET  /v1/lanes/:id
lanes.ts:285:         POST /v1/lanes/:id/interest
lanes.ts:400:         GET  /v1/me/lane-prefs
lanes.ts:467:         PUT  /v1/me/lane-prefs
lanes.ts:536:         GET  /v1/lanes/:id/gate-status
me.ts:33:             GET  /v1/me/preferences
me.ts:76:             GET  /v1/me/streaks
me.ts:207:            PUT  /v1/me/preferences
me.ts:256:            POST /v1/me/export
me.ts:381:            DELETE /v1/me
memes.ts:63..1037:    /v1/memes/{featured,templates,corner,submissions,submissions/mine,:id/rating,:id} (all gated by feature.meme_lab -> 404 when off)
memes.ts:642..1198:   /v1/admin/memes/{candidates,:id/promote,:id/approve-candidate,:id/reject-candidate,:id/takedown,:id/moderate}
orbits.ts:34:         GET  /v1/orbits
orbits.ts:91:         GET  /v1/orbits/:id
orbits.ts:201:        GET  /v1/orbits/:id/subject-sync
orbits.ts:290:        POST /v1/orbits/:id/express
orbits.ts:393:        POST /v1/orbits/:id/end
orbits.ts:458:        POST /v1/admin/orbits/:id/sever
orbits.ts:540:        GET  /v1/orbits/:id/doors
orbits.ts:741:        POST /v1/orbits/:id/doors/trial/start
orbits.ts:865:        POST /v1/orbits/:id/doors/trial/answers
orbits.ts:1038:       POST /v1/orbits/:id/doors/confirm
pages.ts:16:          GET  /v1/pages/:slug
push.ts:29:           POST /v1/me/push-subscription
push.ts:70:           POST /v1/push/subscribe
push.ts:116:          POST /v1/push/track
push.ts:161:          GET  /v1/push/stats
reports.ts:36:        POST /v1/reports
results.ts:19:        GET  /v1/results/:dropId
results.ts:163:       GET  /v1/results/submission/:submissionId
submissions.ts:41:    POST /v1/submissions
submissions.ts:548:   GET  /v1/submissions/status/:requestId
submissions.ts:650:   GET  /v1/admin/submissions/reconciliation
subscriptions.ts:32:  GET  /v1/plans
subscriptions.ts:92:  GET  /v1/me/subscription
subscriptions.ts:196: POST /v1/subscriptions/subscribe
subscriptions.ts:292: POST /v1/subscriptions/cancel
subscriptions.ts:376: POST /v1/subscriptions/webhook
subscriptions.ts:479: GET  /v1/paywall/eligibility
subscriptions.ts:535: POST /v1/paywall/event
telepathy.ts:72:      GET  /v1/orbits/:id/telepathy
telepathy.ts:153:     POST /v1/orbits/:id/telepathy/guess
world.ts:18:          GET  /v1/world/:dropId
```

### 0.3 Every Web Page Route (`apps/web/src/app/**/page.tsx`)
```text
/
/about
/anti-twin
/c/[shortId]
/design
/dev/ui
/featured          (returns notFound() 404 per P10V.25)
/globe
/history
/login
/me
/me/badges
/me/streaks
/memes/new         (returns notFound() 404 per P10V.25)
/offline
/orbit
/orbit/[id]
/privacy
/recap
/result/[lane]/[date]
/terms
```

### 0.4 Every Prisma Model & Migration (`packages/shared/prisma`)
- **64 models in `schema.prisma`:** `Account`, `Player`, `Drop`, `Question`, `AnswerOption`, `Submission`, `SubmissionAnswer`, `AnswerStat`, `Match`, `OddnessScore`, `StreakLog`, `ShareCard`, `ShortLink`, `PushSubscription`, `AppContent`, `AppConfig`, `TierDefinition`, `Page`, `Report`, `BatchRun`, `SchedulerRun`, `UserHistorySummary`, `PartitionAlert`, `TwinKeep`, `Orbit`, `OrbitExpression`, `TelepathyGuess`, `AntiTwinResult`, `Tag`, `QuestionTag`, `MemeTemplate`, `Consent`, `AnalyticsId`, `EventRaw`, `QuestionStatsDaily`, `TagStatsDaily`, `MemeSubmission`, `MemeRating`, `MemeStat`, `MemeExposure`, `ModerationAction`, `PlayerTaste`, `NotificationTimingStat`, `EditorSuggestion`, `BadgeDefinition`, `CreatorBadge`, `FeaturedMeme`, `MLModel`, `MLShadowPrediction`, `Plan`, `Entitlement`, `Subscription`, `PaywallEvent`, `Lane`, `LaneInterest`, `PlayerLanePref`, `LaneHistorySignature`, `Block`, `GlobeArc`, `OrbitSubjectSync`, `TrialPrompt`, `OrbitTrial`, `OrbitTrialAnswer`, `BonusRound`, `BonusParticipant`, `BonusAnswer`, `BonusResult`, `CollectorBadgeDefinition`, `CollectorBadge`, `AuditLog`.
- **16 migrations:** `001_partitioning.sql` through `016_stage_c0_age_confirmation.sql`.

### 0.5 BullMQ Queues, Workers, and Crons (`services/worker/src`)
- **Workers (`index.ts:152,169`):** `cards` (`processRenderCardJob`, concurrency 4), `daily-pipeline` (`processPipelineJob`, concurrency 1).
- **Queue producer (`pipeline.worker.ts:1084`):** `push-notifications`.
- **Scheduled jobs in `DailyScheduler.getScheduledJobs()` (`scheduler.ts:62-99`, `clock.ts:48-53`):**
  - `stage-drop`: `0 1 * * *` (06:30 IST)
  - `open-drop`: `30 1 * * *` (07:00 IST)
  - `provisional-pairing`: `*/5 * * * *` (every 5 min)
  - `close-drop`: `29 1 * * *` (06:59 IST)
  - `match-final`: `30 1 * * *` (07:00 IST)
  - `recap`: `35 1 * * *` (07:05 IST)
  - `globe-aggregation`: `*/5 * * * *` (every 5 min)
  - `bonus-close`: `1 1 * * *` (07:01 UTC / note: 07:01 IST is `31 1 * * *`)

### 0.6 Live Test Totals (`DATABASE_URL=postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public`)
| Package | Files | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|
| `@oddly/shared` | 34/34 passed | 322 | 0 | 0 | All unit/simulation tests pass |
| `@oddly/web` | 18/18 passed | 140 | 0 | 0 | All component/honesty tests pass |
| `@oddly/worker` | 10 passed / 3 failed (13) | 83 | 3 | 3 | `player-taste`, `signals.aggregation`, `partition` fail on `lane_id` NOT NULL / `(lane_id, drop_date)` index |
| `@oddly/api` | 14 passed / 12 failed (26) | 138 | 37 | 35 | `memes*` fail with 404 `FEATURE_DISABLED` (P10V.25); legacy F1-F4/M4 tests fail on `chk_drops_lane_not_null` / `age_confirmed_at` / empty today drop |

**Every Failing / Skipped Test Suite & First Error Line:**
- `services/worker/src/player-taste.test.ts` (1 skipped): `new row for relation "questions" violates check constraint "chk_questions_lane_not_null"` (`player-taste.test.ts:148`)
- `services/worker/src/signals.aggregation.test.ts` (2 skipped): `there is no unique or exclusion constraint matching the ON CONFLICT specification` (`signals.aggregation.test.ts:35`)
- `services/worker/src/partition.test.ts` (3 failed): `new row for relation "submissions_y2026_m12_d01" violates check constraint "chk_submissions_lane_not_null"` (`partition.test.ts:45,84`); `ON CONFLICT` error (`partition.test.ts:163`)
- `services/api/src/memes-abuse.integration.test.ts` (9 failed): `expected 404 to be 400/201/200` (all `/v1/memes/*` gated by `feature.meme_lab` returning 404 `FEATURE_DISABLED`)
- `services/api/src/memes.integration.test.ts` (17 failed): `expected 404 to be 200/401/400/409/503` (same `feature.meme_lab` gate)
- `services/api/src/memes-takedown.integration.test.ts` (4 failed): `404 FEATURE_DISABLED` on `DELETE /v1/memes/:id`
- `services/api/src/memes-exposure.integration.test.ts` (3 failed): `404 FEATURE_DISABLED` on `GET /v1/memes/corner`
- `services/api/src/orbit.integration.test.ts` (13 skipped): `new row for relation "drops" violates check constraint "chk_drops_lane_not_null"` (`orbit.integration.test.ts:105`)
- `services/api/src/telepathy.integration.test.ts` (6 skipped): `chk_drops_lane_not_null` (`telepathy.integration.test.ts:66`)
- `services/api/src/antitwin.integration.test.ts` (4 skipped): `chk_drops_lane_not_null` (`antitwin.integration.test.ts:73`)
- `services/api/src/insights-invariants.integration.test.ts` (6 skipped): `chk_questions_lane_not_null` (`insights-invariants.integration.test.ts:137`)
- `services/api/src/recognition-invariants.integration.test.ts` (6 skipped): `chk_drops_lane_not_null` (`recognition-invariants.integration.test.ts:...`)
- `services/api/src/degradation.test.ts` (1 failed): `chk_drops_lane_not_null` (`degradation.test.ts:126`)
- `services/api/src/lanes.test.ts` (1 failed): `expected 'resting' to be 'open'` (no drop seeded for `2026-12-12` in `oddly_test`)
- `services/api/src/reliability.test.ts` (2 failed): `expected 403 to be 409` (`reliability.test.ts:276` — missing `age_confirmed_at` on test player) and `expected "spy" to be called` (`reliability.test.ts:317`)

---

## STEP 1 & STEP 2: FEATURE-BY-FEATURE AUDIT (30 Target Features)

### 1. 18+ confirmation, stored on the server with a timestamp
- **Plain language:** First-time players tick an 18+ box before seeing the lane picker. The server records the timestamp on their player row and refuses submissions if missing.
- **How it works:** `apps/web/src/app/page.tsx:328` calls `POST /v1/identity/confirm-age` (`services/api/src/routes/identity.ts:78`), which calls `PlayersRepository.confirmAge` / `upsertGuest(..., true)` to write `players.age_confirmed_at`. `POST /v1/submissions` checks `player.age_confirmed_at` and returns 403 if null.
- **Status & %:** **Verified** (95% — works end-to-end; minor gap: `page.tsx:328` fires `.catch(() => {})` silently if offline).
- **Evidence:** `e2e-50player-memes.integration.test.ts:237-249` proves unconfirmed player gets `403` on `POST /v1/submissions` against real Postgres.
- **Config/hardcoded:** None; always enforced.
- **Gap:** None on core gate; `POST /v1/keeps` and `orbits` rely on `age_confirmed_at` indirectly if user never submitted.
- **Bugs/Risks:** `page.tsx:328` ignores failure of `confirmAge()`, which could cause a 403 on submit if initial cookie/network call failed.
- **Effort:** S (1h to await/surface error on gate).

### 2. Guest play, Google sign-in that keeps guest history
- **Plain language:** Players can play immediately as a guest (tracked by signed cookie). Later they can sign in with Google and their past guest plays merge into their account.
- **How it works:** `POST /v1/identity/guest` (`identity.ts:18`) sets signed `oddly_did`/`oddly_at` cookies. `POST /v1/auth/oauth` (`auth.ts:48`) + `POST /v1/auth/merge-guest` (`auth.ts:234`) link guest player records to `accounts`.
- **Status & %:** **Verified** (90% — `auth.test.ts` passes 18/18 against real Postgres; Google OAuth token exchange requires real Google client ID in browser).
- **Evidence:** `services/api/src/auth.test.ts` (18/18 passed).
- **Config/hardcoded:** `features.google_auth` in `app_config`.
- **Gap:** Interactive Google sign-in button in Chrome not exercised live.
- **Bugs/Risks:** `auth.test.ts` logs a non-fatal `Record to update not found` warning during merge test.
- **Effort:** S.

### 3. Lane picker as FIRST screen after 18+ tick; "Continue in <last lane>" card
- **Plain language:** After confirming 18+, the player lands on a sticker picker of subjects (Everyday, Memes, and planned lanes). Returning players see a "Continue in <last lane>" shortcut at the top.
- **How it works:** `apps/web/src/app/page.tsx:745` renders `LanePicker` (`apps/web/src/components/lanes/LanePicker.tsx:125-134`), calling `GET /v1/lanes` (`lanes.ts:48`).
- **Status & %:** **Verified** (90% — `GET /v1/lanes` returns 200 with 9 lanes; `/` renders HTTP 200; `lanes.test.ts` 11/12 pass, 1 fails only because `oddly_test` lacks a `2026-12-12` drop).
- **Evidence:** `lanes.test.ts` (11/12), live `GET http://localhost:4000/v1/lanes -> 200`, `GET http://localhost:3000/ -> 200`.
- **Config/hardcoded:** `lane.early_below` in `app_config` (500 in DB vs 200 in `docs/build-b0-config-keys.md`).
- **Gap:** Dev DB (`oddly`) only has Everyday drop on `2028-12-25` and Memes drops up to `2026-12-08`, so today (`2026-12-12`) both lanes show as resting in dev!
- **Bugs/Risks:** Dev DB dates stale.
- **Effort:** S (seed current dates).

### 4. Lanes as containers (own 5Q Drop, pool, clock, streak; admin open/close)
- **Plain language:** Each lane is an isolated daily game with its own 5 questions, player pool, twin, and streak. Admins can open or rest lanes.
- **How it works:** `lanes` table + `lane_id` FK on `drops`, `questions`, `submissions`, `matches`, `oddness_scores`, `orbits`, `telepathy_guesses`, `streak_logs`. `GET /v1/drop/today?lane=` (`drops.ts:30`) isolates by lane.
- **Status & %:** **Verified** (90% — lane isolation proven in `e2e-50player-memes.integration.test.ts` & `lanes-pipeline.test.ts` 6/6).
- **Evidence:** `lanes-pipeline.test.ts` (6/6), `e2e-50player-memes.integration.test.ts` (2/2).
- **Config/hardcoded:** `lane.min_approved_drops_to_open` (`8` in DB vs `3` in `build-b0-config-keys.md`).
- **Gap:** Admin UI to toggle lane status does not exist yet (Phase 11).
- **Bugs/Risks:** Legacy tests (`orbit`, `telepathy`, `antitwin`, `partition`, `degradation`) still try to insert `drops`/`questions`/`submissions` without `lane_id`.
- **Effort:** M (update legacy tests + build admin lane toggle).

### 5. Daily clock (07:00 IST open, 06:59:59 close, 07:05 recap)
- **Plain language:** Every day at 07:00 IST a new 5-question Drop opens, stays open until 06:59:59 the next morning, and locks/recaps at 07:00–07:05 IST.
- **How it works:** `packages/shared/src/dates.ts` (`getTwinDay`, `isDayOpen`, `secondsUntilNextDrop`) + `services/worker/src/clock.ts:48-53` (`0 1 * * *` stage, `29 1 * * *` close, `30 1 * * *` open & match-final, `35 1 * * *` recap).
- **Status & %:** **Verified** (90% — `dates.test.ts` 18/18, `pipeline.test.ts` 15/15).
- **Evidence:** `packages/shared/src/dates.test.ts` (18/18), `services/worker/src/pipeline.test.ts` (15/15).
- **Config/hardcoded:** `app_config` has `timing.drop_close_time_ist = "23:59:59"` (stale/wrong vs `06:59:59` in code).
- **Gap:** `bonus-close` cron in `scheduler.ts:98` is `"1 1 * * *"` (06:31 IST) instead of `"31 1 * * *"` (07:01 IST).
- **Bugs/Risks:** `bonus-close` UTC cron off by 30 minutes (`1 1` vs `31 1`).
- **Effort:** S.

### 6. Question formats (`pick1`, `pick2of6`, `rank3`, `slider7`, `scene`, legacy) & similarity
- **Plain language:** Questions can be single-choice, pick-2-of-6, rank-3, 7-step slider, or reaction scenes, each scored by its own similarity rule.
- **How it works:** `packages/shared/src/formats.ts` implements `pick1Similarity`, `pick2of6Similarity` (Jaccard), `rank3Similarity` (Kendall tau), `slider7Similarity` (Manhattan), `sceneSimilarity`, and `computeProductionSymmetricSimilarity`.
- **Status & %:** **Verified** (95% — all format math and UI components tested).
- **Evidence:** `formats.test.ts` (19/19), `scoring-production.test.ts` (15/15), `richer-formats.test.tsx` (11/11).
- **Config/hardcoded:** `match.weight_cap = 3.5`, `match.min_questions_compared = 3`.
- **Gap:** None significant.
- **Bugs/Risks:** Legacy `diceCoefficient` still exported in `scoring.ts` (though `submissionSimilarity` delegates to `computeProductionSymmetricSimilarity`).
- **Effort:** S.

### 7. Memes lane (meme content only there; templates; meme Drops)
- **Plain language:** Memes is its own lane with vector sticker templates and mixed-format questions. Meme content never leaks into Everyday.
- **How it works:** `packages/shared/src/memes-lane.ts` + `seeds/memes-lane-drops.ts` + `services/api/src/routes/drops.ts?lane=memes`.
- **Status & %:** **Verified** (90% — `memes-lane` math/templates & 50-player E2E pass; dev DB dates stop at `2026-12-08`).
- **Evidence:** `memes-lane.test.ts` (via shared suite), `e2e-50player-memes.integration.test.ts` (2/2).
- **Config/hardcoded:** `feature.meme_questions = true`.
- **Gap:** Dev DB Memes Drops only seeded through `2026-12-08`.
- **Bugs/Risks:** None in isolation; `feature.meme_lab` was still `"true"` in dev DB `app_config` (though `memes.ts` checks it).
- **Effort:** S.

### 8. Submission (idempotent, 1 per lane per Drop) & provisional twin ("Closest so far")
- **Plain language:** Submitting 5 answers writes once idempotently and finds the best match currently in the pool, updating every 5 minutes and labeling pools under 200 as "Closest so far".
- **How it works:** `POST /v1/submissions` (`submissions.ts:41`) + `ProvisionalRefreshWorker` (`provisional.worker.ts`) + `TwinRevealScreen.tsx:158`.
- **Status & %:** **Verified** (85% — `e2e-50player-memes.integration.test.ts` & `provisional.test.ts` 3/3 pass; `reliability.test.ts` had 2 failures due to missing `age_confirmed_at` in test setup).
- **Evidence:** `provisional.test.ts` (3/3), `e2e-50player-memes.integration.test.ts` (2/2).
- **Config/hardcoded:** `lane.closest_so_far_below` (200), `MAX_MATCH_CANDIDATES` env (default 2000).
- **Gap:** `submissions.ts:486` catches `P2002` on provisional `player_b_id` collisions (which logs `prisma:error` stderr spam 20+ times in 50-player test) because `matches` has `UNIQUE(drop_date, player_b_id)`.
- **Bugs/Risks:** `UNIQUE(drop_date, player_b_id)` prevents multiple early submitters from sharing the same provisional `player_b_id` row in Postgres.
- **Effort:** M (drop or relax provisional `player_b_id` uniqueness, keep on final).

### 9. Final twin (weights, S, tie groups, 28-day history, mutual pairing, blocks, big-pool search)
- **Plain language:** At 07:00 IST, each lane locks immutable 1:1 mutual twins using symmetric information-weighted similarity, tie groups within $\epsilon=0.01$, 28-day history agreement, country, and HMAC tie-break, excluding blocked pairs.
- **How it works:** `computeProductionSymmetricSimilarity` (`formats.ts`) -> `tie-breaker.ts` -> `executeMutualPairing` (`mutual-pairing.ts`) -> `PipelineWorker.executeMatchFinal` (`pipeline.worker.ts`).
- **Status & %:** **Partly Verified / Gap** (80% — math/pairing verified by `verify:matching` & `mutual-pairing.test.ts` 16/16; **however**, `pipeline.worker.ts` `executeMatchFinal` still calls `submissionSimilarity` without passing `questionFormats` or `answerWeights`, AND `LaneHistorySignatureJob` is not scheduled in `DailyScheduler`!).
- **Evidence:** `verify:matching` passed; `mutual-pairing.test.ts` (16/16); `e2e-50player-memes` (2/2).
- **Config/hardcoded:** `match.tie_epsilon = 0.01`, `match.neighbour_limit_k = 32`, `match.weight_cap = 3.5`.
- **Gap:** `executeMatchFinal` does not schedule `UpdateLaneHistorySignatureJob` (`P10N.02` still IN PROGRESS) and `BoundedHashBucketMatchingStrategy` is used in `submissions.ts` while `executeMatchFinal` in `pipeline.worker.ts` does chunked in-memory pairing.
- **Bugs/Risks:** History signature cron is missing from `scheduler.ts`.
- **Effort:** M.

### 10. Oddness score & tiers (`Common`/`Uncommon`/`Rare`/`Mythic`), honest "1 in N"
- **Plain language:** Measures how surprising your 5 picks are in bits, ranks you in the lane pool as a percentile and tier (or shows "Early pool" below 30 players).
- **How it works:** `oddnessScore()`, `percentile()`, `classifyTier()` (`scoring.ts:111-220`); `results.ts:135` returns `percentile: null` when `< 30` players.
- **Status & %:** **Verified** (90% — `scoring.test.ts` 43/43, `reveal-oddness.test.ts` 6/6).
- **Evidence:** `scoring.test.ts` (43/43), `results.ts:135`.
- **Config/hardcoded:** `DEFAULT_TIER_BOUNDARIES` `[0, 60, 85, 97]`; minimum pool `30` hardcoded in `results.ts`.
- **Gap:** "1 in N" copy is not explicitly computed/shown on `OddnessScreen.tsx` when `percentile` is shown.
- **Bugs/Risks:** None critical.
- **Effort:** S.

### 11. Result hub per lane (reveal, why you two, share cards 3 sizes, share link, Play another lane)
- **Plain language:** Shows your twin match, rarest shared picks ("Why you two?"), flip share card in 3 aspect ratios, short link, and a "Play another lane" prompt.
- **How it works:** `apps/web/src/app/result/[lane]/[date]/page.tsx` + `GET /v1/results/:dropId` (`results.ts:19`) + `cards.ts:42` + `ShareSheet.tsx`.
- **Status & %:** **Implemented-untested** (80% — `/result/everyday/2026-12-12` renders HTTP 200; `GET /v1/results/:dropId` tested in `e2e-50player-memes`; Satori card PNG tested in `share-cards.test.ts` 7/7; interactive browser flow not clicked through).
- **Evidence:** `share-cards.test.ts` (7/7), `e2e-50player-memes` (2/2), HTTP 200 on `/result/everyday/2026-12-12`.
- **Config/hardcoded:** None.
- **Gap:** `result/[lane]/[date]/page.tsx` reads from client `localStorage` (`getCompletedResult`) rather than fetching `GET /v1/results/:dropId` if opened directly on another device.
- **Bugs/Risks:** Direct URL visit on a new device shows empty state even if signed in, because it only checks `localStorage`.
- **Effort:** S.

### 12. Streaks per lane + days-played counter, milestones 7/30/100/365, history with lane filter
- **Plain language:** Tracks consecutive Drop days per lane plus total active days, milestones at 7/30/100/365, and a lane-filterable history archive.
- **How it works:** `GET /v1/me/streaks` (`me.ts:76`) + `calculateLongestStreak` (`dates.ts`) + `/me/streaks` + `GET /v1/history` (`history.ts:30`) + `/history`.
- **Status & %:** **Implemented-untested** (80% — unit tests `dates.test.ts` 18/18 & `result-streaks.test.ts` 4/4 pass; live DB route `/v1/me/streaks` and `/me/streaks` browser view not exercised live).
- **Evidence:** `dates.test.ts` (18/18), `result-streaks.test.ts` (4/4).
- **Config/hardcoded:** Milestones `7, 30, 100, 365` in `streaks.repo.ts`.
- **Gap:** Interactive browser verification pending.
- **Bugs/Risks:** None found.
- **Effort:** S.

### 13. Reminders & notifications (max 1 streak reminder/day), web push
- **Plain language:** Optional browser push notifications for daily drop / recap / twin upgrade, capped and respecting 22:00–07:00 IST quiet hours.
- **How it works:** `services/api/src/routes/push.ts` + `services/worker/src/workers/pipeline.worker.ts:1077` (24h dedup) + `provisional.worker.ts` (`isQuietHours`).
- **Status & %:** **Verified** (85% — `push.test.ts` 18/18 in worker, 6/6 in API; `provisional.test.ts` 3/3).
- **Evidence:** `services/worker/src/push.test.ts` (18/18), `services/api/src/push.test.ts` (6/6).
- **Config/hardcoded:** `features.push_notifications` in `app_config`; quiet hours `22:00–07:00 IST` hardcoded in `provisional.worker.ts`.
- **Gap:** Separate "Orbit" push channel template & strict global cap of 2/day across all channels not centrally enforced in one counter.
- **Bugs/Risks:** Global 2/day cap could be exceeded if recap + upgrade + orbit pushes fire on separate Redis keys.
- **Effort:** S.

### 14. Keep this twin & Orbit (1 Keep/Drop, max 3 Orbits, alias only, 1-tap end)
- **Plain language:** Send a private Keep to your locked twin; if accepted, form an anonymous alias-only Orbit (max 3 active, 1-tap end anytime).
- **How it works:** `POST /v1/keeps`, `GET /v1/keeps/incoming`, `POST /v1/keeps/:id/respond` (`keeps.ts`) -> `orbits` table -> `/orbit` & `/orbit/[id]`.
- **Status & %:** **Verified** (90% — full Keep->Orbit flow verified in `e2e-50player-memes.integration.test.ts`; `orbit.integration.test.ts` skipped due to legacy drop fixture missing `lane_id`).
- **Evidence:** `e2e-50player-memes.integration.test.ts` (2/2), `orbit-globe.test.ts` (14/14).
- **Config/hardcoded:** `orbit.max_active_per_player = 3`, `orbit.keep_expiry_hours = 48`, `orbit.cooldown_days = 30`.
- **Gap:** **48h Keep expiry sweeper job and 30-day re-request cooldown enforcement are NOT wired** (`orbit.rerequest_block_days` is unused in `keeps.ts`).
- **Bugs/Risks:** Re-request 30-day cooldown is not enforced on `POST /v1/keeps`; expired keeps are not swept by a scheduled job.
- **Effort:** M.

### 15. Expressions (the Wave) inside an Orbit
- **Plain language:** Inside an Orbit, players can send one-tap sticker expressions (no free text) with a daily cap.
- **How it works:** `POST /v1/orbits/:id/express` (`orbits.ts:290`) writes to `orbit_expressions`.
- **Status & %:** **Implemented-untested** (75% — route exists; `orbit.integration.test.ts` skipped on legacy fixture; not tested in `e2e-50player-memes`).
- **Evidence:** `services/api/src/routes/orbits.ts:290`.
- **Config/hardcoded:** `orbit.expressions` in `app_config`.
- **Gap:** Needs live integration & UI test.
- **Bugs/Risks:** None observed.
- **Effort:** S.

### 16. Telepathy and Sync score
- **Plain language:** Once both Orbit partners play today in that lane, each locks a guess of the partner's pick on one designated question; after locking, that single pick is revealed and builds a Sync score after 5 rounds.
- **How it works:** `GET /v1/orbits/:id/telepathy`, `POST /v1/orbits/:id/telepathy/guess` (`telepathy.ts:72,153`), `packages/shared/src/telepathy.ts`.
- **Status & %:** **Implemented-untested** (80% — `packages/shared/src/telepathy.test.ts` 13/13 and `apps/web/src/telepathy.test.ts` 6/6 pass; `telepathy.integration.test.ts` skipped due to legacy drop fixture).
- **Evidence:** `packages/shared/src/telepathy.test.ts` (13/13), `apps/web/src/telepathy.test.ts` (6/6).
- **Config/hardcoded:** `telepathy.min_rounds = 5` in `telepathy.ts`.
- **Gap:** Integration test needs `lane_id` on fixture drop; UI `/orbit/[id]` needs browser check.
- **Bugs/Risks:** None observed.
- **Effort:** S.

### 17. Sync by subject (statistics only)
- **Plain language:** Shows agreement percentage per neutral subject tag (e.g. Humour) inside an Orbit once at least 5 tagged questions are shared.
- **How it works:** `GET /v1/orbits/:id/subject-sync` (`orbits.ts:201`), reading `orbit_subject_sync` (min shared 5).
- **Status & %:** **Implemented-untested** (65% — API route and `orbit_subject_sync` table exist, but nightly worker job populating `orbit_subject_sync` is not scheduled in `DailyScheduler`).
- **Evidence:** `orbits.ts:201`.
- **Config/hardcoded:** `orbit.taste_sync_min_shared = 5`.
- **Gap:** Missing scheduled worker job to populate `orbit_subject_sync`.
- **Bugs/Risks:** Always returns empty until populated by a worker.
- **Effort:** S.

### 18. Chat unlock: Three Doors (Duo Trial, Streak, Sync), both confirm, `chat_ready`
- **Plain language:** To unlock chat, an Orbit passes any of 3 doors (Duo Trial quick round, 3-day co-streak, or 60% Sync), then both members tap "Start chatting" to reach `chat_ready` (no chat screen yet).
- **How it works:** `GET /v1/orbits/:id/doors`, `POST .../trial/start`, `POST .../trial/answers`, `POST .../confirm` (`orbits.ts:540-1100`) + `ChatUnlockDoorsCard.tsx`.
- **Status & %:** **Verified** (90% — full Door 1 + both-confirm -> `chat_ready` verified in `e2e-50player-memes.integration.test.ts`; `chat-unlock.test.ts` 10/10 pass; Chrome UI not clicked through).
- **Evidence:** `e2e-50player-memes.integration.test.ts`, `chat-unlock.test.ts` (10/10).
- **Config/hardcoded:** Pass mark `5 -> 3`, cooldown `10 min`, window `24h`, streak `3`, sync `0.60 / 5 rounds` are hardcoded in `orbits.ts` instead of read from `app_config`!
- **Gap:** Thresholds should be read from `app_config`; `DELETE .../chat/consent` (withdraw) & `POST .../chat/close` not implemented.
- **Bugs/Risks:** Unlock thresholds hardcoded in `orbits.ts` (violates Rule 39).
- **Effort:** S.

### 19. Twin Globe (delayed, aggregated, labelled replay)
- **Plain language:** Flat dotted SVG map showing coarse region-to-region twin arcs ($k \ge 20$ pairs) or a clearly labelled replay when quiet.
- **How it works:** `aggregateGlobeArcs()` (`globe.worker.ts`) -> Redis `oddly:globe:aggregated_arcs` -> `GET /v1/globe` (`globe.ts:79`) -> `/globe`.
- **Status & %:** **Implemented-untested** (80% — `/globe` renders HTTP 200; `globe.worker.ts` filters $k \ge 20$; `globe-aggregation` scheduled in `scheduler.ts:92`; not exercised with 20+ regional pairs in live DB).
- **Evidence:** `scheduler.ts:92`, `globe.worker.ts:55`, HTTP 200 on `/globe`.
- **Config/hardcoded:** `k >= 20` and `liveCount >= 50` hardcoded in `globe.ts` / `globe.worker.ts` (`app_config` has `privacy.k_anonymity_min_size = 5`!).
- **Gap:** Read threshold from `app_config`; verify live 20+ pair aggregation.
- **Bugs/Risks:** `app_config` has `privacy.k_anonymity_min_size = 5` while code uses `20` (mismatch, though 20 is safer).
- **Effort:** S.

### 20. Anti-twin
- **Plain language:** Shows your lowest-similarity opposite in the lane (only when pool $\ge 200$) and which of your own questions differed, with zero partner picks leaked.
- **How it works:** `GET /v1/results/:dropId/anti-twin` (`antitwin.ts:54`) + `/anti-twin`.
- **Status & %:** **Implemented-untested** (80% — `packages/shared/src/antitwin.test.ts` 6/6 & `apps/web/src/antitwin.test.ts` 4/4 pass; `antitwin.integration.test.ts` skipped due to legacy drop fixture).
- **Evidence:** `packages/shared/src/antitwin.test.ts` (6/6), `apps/web/src/antitwin.test.ts` (4/4).
- **Config/hardcoded:** `antitwin.min_pool` / `antitwin.sample_size` (`app_config` has `antitwin.min_pool_size` and `antitwin.candidate_sample_size` — **key name mismatch!** So `antitwin.ts:90-97` falls back to hardcoded `200` and `2000`!).
- **Gap:** Fix `app_config` key name mismatch (`antitwin.min_pool` vs `antitwin.min_pool_size`) and `antitwin.integration.test.ts` fixture.
- **Bugs/Risks:** Key name mismatch means config overrides in DB are silently ignored.
- **Effort:** S.

### 21. Bonus rounds for tied players (additive, never replace the twin)
- **Plain language:** When 3+ players tie for best match, they can answer 3 extra questions for an additive "Closest in your group" result that never alters their locked twin.
- **How it works:** `GET /v1/bonus/:dropId`, `POST /v1/bonus/:roundId/answers`, `GET /v1/bonus/:roundId/result` (`bonus.ts`) + `executeBonusClose()` (`pipeline.worker.ts`) + `BonusRoundSection` in `result/[lane]/[date]/page.tsx`.
- **Status & %:** **Implemented-untested** (75% — unit tests `bonus-rounds.test.ts` 5/5 pass; API/worker/UI wired and typechecked, not yet exercised in DB integration test or browser).
- **Evidence:** `bonus-rounds.test.ts` (5/5), `bonus.ts`, `pipeline.worker.ts`.
- **Config/hardcoded:** `feature.bonus_rounds` (missing from `app_config` seed -> defaults OFF); `bonus-close` cron in `scheduler.ts:98` is `"1 1 * * *"` instead of `"31 1 * * *"`.
- **Gap:** Add DB integration test, fix cron minute to `31 1 * * *` (07:01 IST), seed 40 evergreen questions per lane.
- **Bugs/Risks:** Cron time off by 30m.
- **Effort:** M.

### 22. Super twin (twin in 2+ lanes)
- **Plain language:** Recognizes a rare cross-lane alignment when the same stranger aligns with you at $\ge 80\%$ across 2 or more lanes on the same day.
- **How it works:** `GET /v1/me/super-twin` (`badges.ts:329`) calls `evaluateSuperTwin()` (`super-twin.ts`) and renders on `/me/badges`.
- **Status & %:** **Implemented-untested** (80% — `super-twin.test.ts` 3/3 pass; `/me/badges` renders HTTP 200; live DB route not yet integration-tested).
- **Evidence:** `super-twin.test.ts` (3/3), `badges.ts:329`, HTTP 200 on `/me/badges`.
- **Config/hardcoded:** `DEFAULT_SUPER_TWIN_CONFIG` (`minLanes: 2, minSimilarity: 0.80`) hardcoded in `super-twin.ts`.
- **Gap:** Read thresholds from `app_config`; add API integration test.
- **Bugs/Risks:** None observed.
- **Effort:** S.

### 23. Collector badges (private by default, opt-in sharing, honest rarity)
- **Plain language:** Private milestone badges (e.g., playing multiple lanes) with an explicit opt-in "Share" button.
- **How it works:** `GET /v1/me/collector-badges` & `POST /v1/me/collector-badges/:id/share` (`badges.ts:116,251`) + `/me/badges`.
- **Status & %:** **Implemented-untested** (75% — `collector-badges.test.ts` 3/3 pass; `/me/badges` renders HTTP 200; share landing `/badges/c/:shareId` page does not exist yet!).
- **Evidence:** `collector-badges.test.ts` (3/3), `badges.ts:116,251`, HTTP 200 on `/me/badges`.
- **Config/hardcoded:** `badge.rarity_min_population` not yet wired into UI/API response.
- **Gap:** `/badges/c/:shareId` public share route & rarity suppression check (`< 500` -> "Early badge") not built on frontend.
- **Bugs/Risks:** Sharing returns `/badges/c/${shareId}` which 404s in Next.js.
- **Effort:** S.

### 24. Safety: block, report, sever Orbit, ban tools, audit log, kill switches
- **Plain language:** Players can block or report others; ops scripts can sever Orbits or ban accounts with audit logging; feature flags act as kill switches.
- **How it works:** `blocks.ts`, `reports.ts`, `orbits.ts:458` (`POST /v1/admin/orbits/:id/sever`), `tools/ops-sever-orbit.mjs`, `tools/ops-ban-player.mjs`, `AuditLog` table.
- **Status & %:** **Verified** (85% — block exclusion proven in `e2e-50player-memes`; `safety-foundation.test.ts` 5/5; report categories `harassment`, `underage_suspected`, `contact_attempt` added).
- **Evidence:** `e2e-50player-memes.integration.test.ts`, `safety-foundation.test.ts` (5/5).
- **Config/hardcoded:** `feature.*` flags in `app_config`.
- **Gap:** `ops:pull-question` & `ops:disable-feature` CLI tools not created; `AuditLog` not written on every `doors/confirm` transition.
- **Bugs/Risks:** None critical.
- **Effort:** S.

### 25. DPDP: consent, withdraw consent, download my data, delete my data, retention/purge
- **Plain language:** Players can toggle analytics/personalisation consents, download their data as JSON, or delete their account and erase connection records.
- **How it works:** `GET/PUT /v1/consents` (`events.ts:155,214`), `POST /v1/me/export` & `DELETE /v1/me` (`me.ts:256,381`), `/me`.
- **Status & %:** **Implemented-untested** (70% — `me-settings.test.ts` 7/7 pass; **however**, `DELETE /v1/me` reads `req.cookies.oddly_session` which is not the signed `oddly_at` cookie, and does NOT erase newer B0 tables like `orbit_trials`, `bonus_answers`, `collector_badges`, `blocks`, `lane_history_signatures`!).
- **Evidence:** `me.ts:256-479`, `me-settings.test.ts` (7/7).
- **Config/hardcoded:** `signals.events_retention_days = 90`.
- **Gap:** Update `DELETE /v1/me` and `POST /v1/me/export` to use signed `oddly_at` cookie and cover all Stage B0 tables (`orbit_trials`, `bonus_answers`, `collector_badges`, `blocks`, `lane_history_signatures`), plus schedule retention purges.
- **Bugs/Risks:** **HIGH:** `DELETE /v1/me` reads `req.cookies.oddly_session` (which may be undefined/unsigned) and skips Stage B0 tables (`orbit_trials`, `bonus_answers`, `collector_badges`, `blocks`).
- **Effort:** M.

### 26. Events and analytics (consent-gated, allowlisted)
- **Plain language:** Batched gameplay events are recorded only if the player granted analytics consent, with strict allowlisted properties and no free text.
- **How it works:** `POST /v1/events` (`events.ts:35`) + `apps/web/src/lib/signals.ts`.
- **Status & %:** **Verified** (85% — `signals.integration.test.ts` 6/6, `events-signals.test.ts` 6/6).
- **Evidence:** `signals.integration.test.ts` (6/6), `events-signals.test.ts` (6/6).
- **Config/hardcoded:** `feature.signals = true`, `signals.sample_rate_l1 = 0.50`.
- **Gap:** Not all B0 event names (`unlock_door_seen`, `chat_ready_reached`, etc.) are fired from UI components yet.
- **Bugs/Risks:** None critical.
- **Effort:** S.

### 27. Admin tool (`docs/admin-panel-spec.md`)
- **Plain language:** Mission Control dashboard for managing questions, bulk imports, two-person approvals, scheduling, pulling questions, reports, lanes, and config.
- **How it works:** Backend-only admin routes exist for memes/insights/ml (`memes.ts`, `insights.ts`, `admin-ml.ts`, `submissions.ts:650`), plus `batch-importer.ts` library. **No admin web UI exists.**
- **Status & %:** **Not built** (15% — Phase 11 is 0/50 in `task.md`; only `batch-importer.ts` library & isolated admin endpoints exist).
- **Evidence:** No `/admin` route in `apps/web/src/app`.
- **Config/hardcoded:** N/A.
- **Gap:** Full Phase 11 admin panel not built (explicitly deferred after Stage C0).
- **Bugs/Risks:** Admin routes in `memes.ts` / `insights.ts` rely on `resolveAuthenticatedAdmin`.
- **Effort:** L (> 3 days).

### 28. PWA and performance budgets (159.5 KB play bundle ceiling)
- **Plain language:** Installable PWA with offline page, manifest, service worker, and tight JS bundle size limits on the play route.
- **How it works:** `apps/web/public/sw.js`, `manifest.json`, `scripts/check-bundle-budget.mjs`.
- **Status & %:** **Implemented-untested** (60% — `pwa.test.ts` 10/10 passes; **however**, `.next` currently has a dev build at `1919.6 KB` gzip so `pnpm size-limit` fails; production `next build` bundle size is **Not measured** right now).
- **Evidence:** `pwa.test.ts` (10/10); `pnpm size-limit` failed on dev `.next` (`1919.6 KB`).
- **Config/hardcoded:** `150 KB` target / `159.5 KB` approved ceiling in `check-bundle-budget.mjs`.
- **Gap:** Run production `next build` and verify play-route JS stays $\le 159.5\text{ KB}$ after Stage B0/C0 additions.
- **Bugs/Risks:** `LanePicker.tsx` imports `@oddly/shared` barrel, which previously pulled Prisma/Resvg into webpack until `next.config.mjs` aliased them out; verify production tree-shaking!
- **Effort:** S.

### 29. v1.5 flagged features (Oddly Deck, friend-invite Orbit, Friends Compare)
- **Plain language:** Collectible daily pick cards (Oddly Deck) and private friend-invite Orbits / Friends Compare groups, intended to be dark-launched behind OFF flags.
- **How it works:** `packages/shared/src/oddly-deck.ts`, `packages/shared/src/friend-orbit.ts`.
- **Status & %:** **Library-only** (20% — pure TypeScript functions and `tier-b-flags.test.ts` 7/7 exist; zero DB tables, API routes, or web pages `/deck`, `/friends`, `/invite/:code`).
- **Evidence:** `tier-b-flags.test.ts` (7/7); no routes in `services/api/src/routes/` or `apps/web/src/app/`.
- **Config/hardcoded:** Flags default `false`.
- **Gap:** Tables, API routes, and pages not built (best-effort Tier B items).
- **Bugs/Risks:** None (flags OFF).
- **Effort:** L.

### 30. NOT WANTED YET — Inventory of what exists in code or docs
- **Chat messaging screen:** **Not built** (no `/chat` page, no message table/API; `chat_ready` shows placeholder only).
- **Public profiles / bios / photos:** **Not built** (aliases & coarse region/age band only).
- **Games / party rooms:** **Not built** (only Duo Trial v0 co-op prompt round exists for Door 1).
- **Leaderboards:** **Not built** (only non-ranked collector badges & Super Twin).
- **Payments / lives / premium:** **Built in backend & docs (`subscriptions.ts`, `Plan`/`Entitlement`/`Subscription`/`PaywallEvent` models, `feature.premium = "true"` in dev DB `app_config`)**, `subscriptions-invariants.integration.test.ts` (10/10 passes), no frontend checkout UI.
- **Own AI model / ML ranker:** **Built in backend (`admin-ml.ts`, `MLModel`/`MLShadowPrediction` models, `ml-ranker.ts`, `feature.ml_ranker = "true"` in dev DB `app_config`)**, `ml-ranker-invariants.integration.test.ts` (4/4 passes).
- **Meme Lab & Insights Engine:** Backend routes exist (`memes.ts` gated 404 by `feature.meme_lab`; `insights.ts` active on `/v1/admin/insights/*`), `/memes/new` and `/featured` UI now return 404 (`P10V.25`).

---

## STEP 3: THE WHOLE PIPELINE, WALKED ONCE

1. **Open `/` (Welcome + 18+ gate):** **Works** (`apps/web/src/app/page.tsx` renders HTTP 200; tick 18+ calls `POST /v1/identity/confirm-age`).
2. **Pick a lane on `/` (`LanePicker`):** **Broken on live dev DB today (`2026-12-12`)** — `GET /v1/lanes` returns 200, **but** `oddly` dev DB only has an Everyday drop on `2028-12-25` and Memes drops up to `2026-12-08`. So **both Everyday and Memes show as Resting today**, and a real player opening the app right now cannot start 5 questions without seeding today's drop! *(First break in live dev DB!)*
3. *(Assuming today's Drop is seeded)* **Answer 5 questions & `POST /v1/submissions`:** **Works** (`e2e-50player-memes` 50/50 `200`, 18+ enforced, single idempotent write).
4. **Provisional twin (`ProvisionalRefreshWorker`):** **Works** (`provisional.test.ts` 3/3), though `UNIQUE(drop_date, player_b_id)` logs `P2002` collisions on early pools.
5. **07:00 IST Final Batch (`match-final`) & `GET /v1/results/:dropId`:** **Works** (`e2e-50player-memes`), though `UpdateLaneHistorySignatureJob` is not scheduled yet.
6. **07:05 IST Recap (`recap`):** **Works** (`pipeline.test.ts` 15/15), `recap/page.tsx` renders 200 without Meme Corner.
7. **Keep -> Orbit (`POST /v1/keeps`, `respond`):** **Works** (`e2e-50player-memes`), though 30-day re-request cooldown is not enforced.
8. **Door 1 Duo Trial -> Both Confirm -> `chat_ready`:** **Works** in API + DB (`e2e-50player-memes` 2/2); UI `ChatUnlockDoorsCard.tsx` wired to `/doors` endpoints (interactive browser click-through not yet run).

**FIRST step where the chain breaks in the live dev environment:** **Step 2 (Lane Picker -> Today's Drop)** because the dev database has no Drop rows for `2026-12-12` (Everyday is `2028-12-25`, Memes ends `2026-12-08`), causing both lanes to appear Resting.

---

## STEP 4: MATH AUDIT

1. **Information weight $I(a)$** (`packages/shared/src/formats.ts`): $I(a) = \min(-\log_2(\hat{p}(a)), 3.5)$ with Laplace smoothing (`+1 / (N + K)`); uniform $1.0$ when $N < 30$. Tested in `scoring-production.test.ts` (15/15) & `verify:matching`.
2. **Per-format similarity $s_q$** (`formats.ts:33-155`): `pick1`/`scene` exact $\{0,1\}$; `pick2of6` Jaccard $|A\cap B|/|A\cup B|$; `rank3` $1 - d_K/3$; `slider7` $1 - |v_1-v_2|/6$. Symmetric, bounded $[0,1]$, reflexive. Proven in `formats.test.ts` (19/19).
3. **Submission similarity $S(u,v)$** (`formats.ts`, `scoring.ts:268`): $S(u,v) = \frac{\sum_q w_q \cdot s_q(u,v)}{\sum_q w_q}$ where $w_q = \frac{I(a_{u,q}) + I(a_{v,q})}{2}$ (symmetric average). Proven $|S(u,v)-S(v,u)| = 0.000000$ in `verify:matching`. **Known gap:** `pipeline.worker.ts` `executeMatchFinal` calls `submissionSimilarity` without passing `questionFormats` or `answerWeights`, falling back to unweighted `pick1` unless passed.
4. **Tie-breaker** (`tie-breaker.ts`): Lexicographic inside $\epsilon = 0.01$ tie group: (1) 28-day history agreement $H(u,v)$ (min 5 shared days), (2) different country, (3) HMAC-SHA256 hash. Proven in `verify:matching` Suite 2 & `mutual-pairing.test.ts` (16/16).
5. **Mutual pairing** (`mutual-pairing.ts`): Greedy matching over top $K=32$ tie-group edges, $O(N \cdot K \log K)$, 1/2-approximation guarantee (measured 70.06% of upper bound on $N=1000$, 0 below-tie-group violations).
6. **Oddness & Tiers** (`scoring.ts:111-220`): $\text{oddness} = \frac{1}{10 M} \sum_{i=1}^M \min(-\log_2 p_i, 10)$; percentile = exclusive lower rank $\times 100$; tiers `[0,60,85,97]`. Suppressed (`null`, `"early"`) below 30 players (`results.ts:135`).
7. **Sync score** (`telepathy.ts`): $\text{matches} / \text{total\_rounds}$ vs random baseline $\sum p(a)^2$; unlocked at $\ge 5$ rounds.
8. **Anti-twin** (`antitwin.ts`): Minimum similarity over bounded sample (`2000`), hidden below `200`.
9. **Big-pool search** (`matching.ts`, `accuracy-clamping.test.ts`): Brute force for small pools; `BoundedHashBucketMatchingStrategy` (sub-hash buckets, candidate cap 2000) achieves **100.00% agreement** and **0.0000 p99 gap** up to $N=200,000$ in `accuracy-clamping.test.ts`.
10. **k-Anonymity & Rarity** (`globe.worker.ts:56`, `globe.ts`): Enforces `count >= 20` on macro-region arcs; badge rarity population threshold `500` not yet wired in UI.

**Measured `pnpm verify:matching` output (run now):**
- Symmetry: `Max |S(u, v) - S(v, u)| = 0.000000` (vs `0.495753` asymmetric).
- Greedy vs Optimal ($N=1000$): `344 mutual pairs`, `0` violations, `70.06%` of upper bound (`318.700` vs `454.867`).
- Cap audit (14-day seed, 350 options): `298` below 3.5 bits (`85.1%`), `52` clamped (`14.9%`).
- Benchmarks: $N=1,000$: `25.31 ms`; $N=10,000$: `123.30 ms`.

---

## STEP 5: SAFETY AND LAW SUMMARY

| Protection | Status | Evidence / Gap |
|---|---|---|
| **Blocked pairs excluded** | **Verified** | Bidirectional check in `submissions.ts:427`, `provisional.worker.ts:136`, `keeps.ts:152`, `e2e-50player-memes` |
| **18+ confirmation on server** | **Verified** | `players.age_confirmed_at` via `POST /v1/identity/confirm-age`; `POST /v1/submissions` returns `403` without it (`e2e-50player-memes`) |
| **Signed session on results** | **Verified** | `results.ts:34-54` enforces signed `oddly_at` cookie (`401`/`403` otherwise) |
| **Reports intake** | **Implemented-untested** | `POST /v1/reports` supports `harassment`, `underage_suspected`, `contact_attempt`, 140-char note |
| **30-day Orbit re-request cooldown** | **Not built / Gap** | `orbit.cooldown_days = 30` is in `app_config`, **not enforced** in `keeps.ts` |
| **48h Keep expiry sweeper** | **Not built / Gap** | Not scheduled in `scheduler.ts` |
| **DPDP Export (`POST /v1/me/export`)** | **Broken / Partial** | Reads `req.cookies.oddly_session || req.cookies.oddly_did` (instead of signed `oddly_at`); omits Orbits/Trials/Bonus/Badges/Blocks |
| **DPDP Erasure (`DELETE /v1/me`)** | **Broken / Partial** | Reads `req.cookies.oddly_session` (`me.ts:413`); omits `orbit_trials`, `bonus_answers`, `collector_badges`, `blocks`, `lane_history_signatures` |
| **Retention purges** | **Partial** | Raw submission partition drop exists (`partition.test.ts` fails on `chk_submissions_lane_not_null`); trial/bonus retention jobs not scheduled |

---

## STEP 6: DOCUMENT DRIFT

1. **`app_config` in dev DB vs `product.md §0` & `docs/build-b0-config-keys.md`:**
   - Dev DB has `feature.meme_lab = true`, `feature.ml_ranker = "true"`, `feature.premium = "true"`, `feature.insights_engine = true` (all should be OFF/out-of-scope in v1).
   - Dev DB has `timing.drop_close_time_ist = "23:59:59"` (product §0 is `06:59:59`).
   - Dev DB has `privacy.k_anonymity_min_size = 5` (product §0 / `globe.worker.ts` is `20`).
   - Dev DB has `antitwin.min_pool_size` / `antitwin.candidate_sample_size`, while `antitwin.ts:91-94` reads `antitwin.min_pool` / `antitwin.sample_size`.
2. **`task.md` vs reality:**
   - `task.md` shows 257/435 (`59%`) and marks Phases 10E–10K (`Meme Lab`, `Insights`, `ML Ranker`, `Premium`) `✅ COMPLETE`, even though `P10V.25` disabled Meme Lab & creator badges and `product.md §0` excludes them.
3. **`docs/build-b0-config-keys.md` vs code:**
   - Lists `unlock.*` and `bonus.*` keys as read by `orbits.ts` / `bonus.job.ts` ("Planned"), while `orbits.ts` hardcodes unlock thresholds and `bonus.job.ts` is actually `executeBonusClose()` in `pipeline.worker.ts`.

---

## STEP 7: HOW FAR ARE WE

### 7.1 All 30 Features Summary Table
| # | Feature | Status | % | Effort | Blocker? |
|---|---|---|---|---|---|
| 1 | 18+ confirmation | Verified | 95% | S | No |
| 2 | Guest play & Google merge | Verified | 90% | S | No |
| 3 | Lane picker first & Continue | Verified | 90% | S | Yes (dev DB dates stale) |
| 4 | Lanes as containers | Verified | 90% | M | No |
| 5 | Daily clock (07:00 IST) | Verified | 90% | S | No (`bonus-close` cron off by 30m) |
| 6 | Question formats & similarity | Verified | 95% | S | No |
| 7 | Memes lane | Verified | 90% | S | Yes (dev DB dates stop 2026-12-08) |
| 8 | Submission & provisional twin | Verified | 85% | M | No (`P2002` noise on provisional) |
| 9 | Final twin & mutual pairing | Verified (with gaps) | 80% | M | No (history cron & formats arg in `executeMatchFinal`) |
| 10 | Oddness & tiers | Verified | 90% | S | No |
| 11 | Result hub & share cards | Implemented-untested | 80% | S | No |
| 12 | Per-lane streaks & history | Implemented-untested | 80% | S | No |
| 13 | Reminders & web push | Verified | 85% | S | No |
| 14 | Keep & Orbit | Verified | 90% | M | Yes (30d cooldown not enforced) |
| 15 | Expressions (the Wave) | Implemented-untested | 75% | S | No |
| 16 | Telepathy & Sync | Implemented-untested | 80% | S | No |
| 17 | Sync by subject | Implemented-untested | 65% | S | No (nightly worker missing) |
| 18 | Chat unlock (Three Doors -> `chat_ready`) | Verified | 90% | S | No (read thresholds from `app_config`) |
| 19 | Twin Globe | Implemented-untested | 80% | S | No |
| 20 | Anti-twin | Implemented-untested | 80% | S | No (config key name mismatch) |
| 21 | Bonus rounds | Implemented-untested | 75% | M | No |
| 22 | Super twin | Implemented-untested | 80% | S | No |
| 23 | Collector badges & sharing | Implemented-untested | 75% | S | No (`/badges/c/:shareId` missing) |
| 24 | Safety (block, report, ops, flags) | Verified | 85% | S | No |
| 25 | DPDP (consent, export, delete) | Implemented-untested | 70% | M | Yes (`DELETE /v1/me` cookie & missing tables) |
| 26 | Events & analytics | Verified | 85% | S | No |
| 27 | Admin tool (Phase 11) | Not built | 15% | L | No (for alpha), Yes (for ops scale) |
| 28 | PWA & bundle budget | Implemented-untested | 60% | S | No (prod `next build` not measured) |
| 29 | v1.5 Deck & Friend Orbit | Library-only | 20% | L | No (deferred v1.5) |
| 30 | Not wanted yet (ML, Premium, Meme Lab) | Isolated / Gated | — | S | Yes (turn OFF in `app_config`!) |

### 7.2 Counts & Honest Overall %
- **Counts (Features 1–29):** `Verified`: 14 | `Implemented-untested`: 13 | `Library-only`: 1 | `Not built`: 1 | (`Stubbed or faked`: 0)
- **Honest % of "version 1 as wanted" (Features 1–28 excluding v1.5 & Not Wanted):** **~78%** complete (core math, DB, APIs, and 50-player E2E work; ops/DPDP gaps, legacy test drift, and live browser QA remain).

### 7.3 Must Fix Before Any Real User
1. **Fix `DELETE /v1/me` and `POST /v1/me/export`** (`me.ts`) to read signed `oddly_at` cookie and erase/export all Stage B0 tables (`orbit_trials`, `bonus_answers`, `collector_badges`, `blocks`, `lane_history_signatures`).
2. **Turn OFF out-of-scope flags in dev/prod `app_config`**: set `feature.meme_lab`, `feature.ml_ranker`, `feature.premium`, `feature.insights_engine` to `false`, fix `timing.drop_close_time_ist = "06:59:59"`, and `privacy.k_anonymity_min_size = 20`.
3. **Seed current daily Drops** for `everyday` and `memes` (so `/v1/lanes` and `/` are not Resting on launch day).
4. **Enforce 30-day Keep re-request cooldown** (`keeps.ts`) and schedule 48h Keep expiry sweeper.
5. **Pass `questionFormats` and `answerWeights`** inside `PipelineWorker.executeMatchFinal` (`pipeline.worker.ts`) so final locked twins use format-aware symmetric similarity just like `mutual-pairing.test.ts`.
6. **Fix `antitwin.ts` config key mismatch** (`antitwin.min_pool_size` vs `antitwin.min_pool`) and read `orbits.ts` unlock thresholds from `app_config`.
7. **Run production `next build` + `pnpm size-limit`** to verify play-route JS $\le 159.5\text{ KB}$.

### 7.4 Suggested Build Order
1. **Safety & DPDP fixes** (`DELETE /v1/me`, `export`, 30d Keep cooldown, `app_config` flag hygiene).
2. **Matching & Cron polish** (`executeMatchFinal` formats/weights, `bonus-close` cron `31 1 * * *`, `UpdateLaneHistorySignatureJob` schedule, `antitwin` config keys).
3. **Seed current Drops & run interactive Chrome E2E** across `/`, `/play`, `/result`, `/orbit/[id]`, `/globe`, `/me/badges` (closing `P10V.15`–`P10V.19`).
4. **Production `next build` + bundle budget check** (`pnpm size-limit`) & update legacy integration test fixtures (`chk_drops_lane_not_null`).
5. **Phase 11 Admin Panel** (`docs/admin-panel-spec.md`).

### 7.5 Questions for the Founder
1. **Provisional `player_b_id` uniqueness:** `matches` currently has `UNIQUE(drop_date, player_b_id)`. Should we drop that uniqueness for provisional rows (keeping 1:1 mutual uniqueness only for `is_provisional = false`) so early submitters don't trigger `P2002` collisions?
2. **Result URL on new device:** Should `/result/[lane]/[date]` fetch from `GET /v1/results/:dropId` for signed-in players when `localStorage` is empty?
3. **v1.5 scope:** Confirm `Oddly Deck` and `Friend-invite Orbit` stay `Library-only` (OFF) until after v1 launch.

