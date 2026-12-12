# Stage C0 — Batch 3 Report (`P10V.15`–`P10V.19`)

**Date:** 2026-12-12  
**Branch:** `stage-B0-build`  
**Overall Batch Status:** **Partly working** (All 6 workspace packages typecheck cleanly; shared/web/worker unit tests pass; live PostgreSQL/Redis integration tests and browser verification are blocked until Docker Desktop / Postgres 5432 & Redis 6379 are running).

---

## Per-Task Breakdown

### `P10V.15` — Chat unlock backend & server-driven UI
- **Status:** **Partly working** (code & typecheck complete; unit tests pass; live DB route & browser verification pending Docker).
- **Files changed:**
  - [services/api/src/routes/orbits.ts](file:///e:/Oddly/services/api/src/routes/orbits.ts) — Added `GET /v1/orbits/:id/doors`, `POST /v1/orbits/:id/doors/trial/start`, `POST /v1/orbits/:id/doors/trial/answers`, `POST /v1/orbits/:id/doors/confirm` using `calculateSyncScore` (`total_rounds`), `scoreDuoTrial`, and `transitionChatConfirm`.
  - [packages/api-client/src/index.ts](file:///e:/Oddly/packages/api-client/src/index.ts) — Added `OrbitDoorsResponse`, `StartTrialResponse`, `SubmitTrialAnswersResponse`, `ConfirmChatResponse`, and client methods.
  - [apps/web/src/lib/api.ts](file:///e:/Oddly/apps/web/src/lib/api.ts) — Wired `api.orbits.getDoors`, `startTrial`, `submitTrialAnswers`, `confirmChat`.
  - [apps/web/src/components/orbit/ChatUnlockDoorsCard.tsx](file:///e:/Oddly/apps/web/src/components/orbit/ChatUnlockDoorsCard.tsx) — Replaced local fake pass/unlock fallbacks with server calls and honest error messages.
  - [apps/web/src/app/orbit/[id]/page.tsx](file:///e:/Oddly/apps/web/src/app/orbit/%5Bid%5D/page.tsx) — Removed hardcoded `syncScorePct={70}`.
- **Tests:** `packages/shared/src/chat-unlock.test.ts` (10/10 passed).
- **Not verified:** Real Postgres/Redis `orbits` door endpoints and `/orbit/[id]` in browser (Docker stopped).

### `P10V.16` — Per-lane streaks & overall days played
- **Status:** **Partly working** (code & typecheck complete; shared unit tests pass; live DB route & browser verification pending Docker).
- **Files changed:**
  - [packages/shared/src/dates.ts](file:///e:/Oddly/packages/shared/src/dates.ts) — Added `calculateLongestStreak()`.
  - [packages/shared/src/dates.test.ts](file:///e:/Oddly/packages/shared/src/dates.test.ts) — Added `calculateLongestStreak` unit tests.
  - [services/api/src/routes/me.ts](file:///e:/Oddly/services/api/src/routes/me.ts) — Dynamic per-lane streak calculation across all active DB lanes.
  - [services/api/src/db/streaks.repo.ts](file:///e:/Oddly/services/api/src/db/streaks.repo.ts) — Uses `calculateLongestStreak`.
- **Tests:** `packages/shared/src/dates.test.ts` (18/18 passed).
- **Not verified:** `GET /v1/me` streaks response against Postgres and `/me/streaks` in browser.

### `P10V.17` — Twin Globe (`k >= 20`, scheduled aggregation, coarse regions)
- **Status:** **Partly working** (code & typecheck complete; worker scheduler test passes; live DB aggregation & `/globe` browser check pending Docker).
- **Files changed:**
  - [services/api/src/routes/globe.ts](file:///e:/Oddly/services/api/src/routes/globe.ts) — Enforced $k \ge 20$ filter and coarse regions.
  - [services/worker/src/workers/globe.worker.ts](file:///e:/Oddly/services/worker/src/workers/globe.worker.ts) — Enforced $k \ge 20$ filter and discarded `UNKNOWN`/missing regions without invented fallback arcs.
  - [services/worker/src/scheduler.ts](file:///e:/Oddly/services/worker/src/scheduler.ts) & [services/worker/src/index.ts](file:///e:/Oddly/services/worker/src/index.ts) — Registered and wired `globe-aggregation` job.
  - [services/worker/src/pipeline.test.ts](file:///e:/Oddly/services/worker/src/pipeline.test.ts) — Updated scheduled job count check to 8 and coarse location formatting expectations.
- **Tests:** `services/worker/src/pipeline.test.ts` (15/15 passed).
- **Not verified:** `aggregateGlobeArcs()` against live Postgres/Redis and `/globe` in browser.

### `P10V.18` — Bonus rounds, Super Twin & Collector Badges with opt-in share
- **Status:** **Partly working** (code & typecheck complete; shared unit tests & worker scheduler test pass; live DB & browser check pending Docker).
- **Files changed:**
  - [services/api/src/routes/bonus.ts](file:///e:/Oddly/services/api/src/routes/bonus.ts) & [services/api/src/server.ts](file:///e:/Oddly/services/api/src/server.ts) — Added `GET /v1/bonus/:dropId`, `POST /v1/bonus/:roundId/answers`, `GET /v1/bonus/:roundId/result` using `evaluateBonusRound`.
  - [services/worker/src/workers/pipeline.worker.ts](file:///e:/Oddly/services/worker/src/workers/pipeline.worker.ts), [scheduler.ts](file:///e:/Oddly/services/worker/src/scheduler.ts), [index.ts](file:///e:/Oddly/services/worker/src/index.ts) — Added `executeBonusClose()` and `bonus-close` cron (`1 1 * * *` UTC / 07:01 IST).
  - [services/api/src/routes/badges.ts](file:///e:/Oddly/services/api/src/routes/badges.ts) — Fixed `lane_id` typing, added `GET /v1/me/super-twin` using `evaluateSuperTwin`, alongside `GET /v1/me/collector-badges` and `POST /v1/me/collector-badges/:id/share`.
  - [packages/api-client/src/index.ts](file:///e:/Oddly/packages/api-client/src/index.ts) & [apps/web/src/lib/api.ts](file:///e:/Oddly/apps/web/src/lib/api.ts) — Added bonus, Super Twin, and collector badge API methods.
  - [apps/web/src/app/me/badges/page.tsx](file:///e:/Oddly/apps/web/src/app/me/badges/page.tsx) & [apps/web/src/app/me/page.tsx](file:///e:/Oddly/apps/web/src/app/me/page.tsx) — Created Badges & Super Twin page with opt-in share button and linked from `/me`.
  - [apps/web/src/app/result/[lane]/[date]/page.tsx](file:///e:/Oddly/apps/web/src/app/result/%5Blane%5D/%5Bdate%5D/page.tsx) — Removed hardcoded fallback twin/oddness literals (`"Midnight Instant Noodles"`, etc.) and wired additive `BonusRound` UI.
- **Tests:** `bonus-rounds.test.ts` (5/5), `super-twin.test.ts` (3/3), `collector-badges.test.ts` (3/3), `pipeline.test.ts` (15/15).
- **Not verified:** Live API/worker execution with Postgres/Redis and browser UI walkthrough.

### `P10V.19` — Report categories & coarse twin location
- **Status:** **Partly working** (code & typecheck complete; `pipeline.test.ts` & `honesty-rule36.test.ts` pass; live API route check pending Docker).
- **Files changed:**
  - [services/api/src/routes/reports.ts](file:///e:/Oddly/services/api/src/routes/reports.ts) — Added `harassment`, `underage_suspected`, and `contact_attempt` to `POST /v1/reports` schema.
  - [services/worker/src/pipeline.test.ts](file:///e:/Oddly/services/worker/src/pipeline.test.ts) — Verified coarse-only `formatTwinLocation` behavior.
- **Tests:** `apps/web/src/honesty-rule36.test.ts` (8/8 passed), `services/worker/src/pipeline.test.ts` (15/15 passed).

---

## Verification Command Output Summary
- `pnpm -r typecheck`: **Passed** across all 6 workspace packages (`@oddly/ui-tokens`, `@oddly/shared`, `@oddly/api-client`, `@oddly/worker`, `@oddly/api`, `@oddly/web`).
- `pnpm --filter @oddly/shared test -- src/scoring-production.test.ts src/mutual-pairing.test.ts src/dates.test.ts src/bonus-rounds.test.ts src/super-twin.test.ts src/collector-badges.test.ts src/chat-unlock.test.ts`: **70/70 passed**.
- `pnpm --filter @oddly/web test -- src/honesty-rule36.test.ts`: **8/8 passed**.
- `pnpm --filter @oddly/worker test -- src/pipeline.test.ts`: **15/15 passed**.
- `services/worker/src/provisional.test.ts` and `services/api/src/server.test.ts`: **Failed / skipped** due to `Can't reach database server at localhost:5432` (Docker Desktop `docker-desktop` WSL distro is stopped).
- `node scripts/docs-visuals/build.mjs`: **Passed** (regenerated all 10 SVG assets).

## Next Step to Mark Batch 3 Done (Rule 41)
Start Docker Desktop (`oddly-postgres` on 5432 and `oddly-redis` on 6379), run the API & worker integration tests against a throwaway DB, verify `/orbit/[id]`, `/me/streaks`, `/globe`, `/me/badges`, and `/result/[lane]/[date]` in the browser, then proceed to Batch 4 (`P10V.20` & `P10V.25`).

