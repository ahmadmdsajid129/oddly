# Stage C0 — Batch 4 Report (`P10V.20`, `P10V.25`)

**Date:** 2026-12-12  
**Branch:** `stage-B0-build`  
**Overall Batch Status:** **Working** (Both Batch 4 tasks `P10V.20` and `P10V.25` implemented and verified against throwaway `oddly_test` Postgres 16 + Redis 7, workspace typecheck, and live Next.js/API HTTP endpoints; interactive Chrome DevTools click-through was not run because Chrome DevTools remote debugging was not active).

---

## Per-Task Breakdown

### `P10V.20` — 50-player Memes lane E2E on real Postgres & Redis (`submit -> chat_ready`)
- **Status:** **Working**
- **Files changed:**
  - [services/api/src/e2e-50player-memes.integration.test.ts](file:///e:/Oddly/services/api/src/e2e-50player-memes.integration.test.ts) — Full 50-player Memes lane integration suite testing `POST /v1/submissions` (including 18+ confirmation gate), `executeMutualPairing` with Rule 38 block exclusion & Rule 40 single-pool cross-age-band matching, `GET /v1/results/:dropId` with signed `oddly_at` cookie, `POST /v1/keeps`, `GET /v1/keeps/incoming`, `POST /v1/keeps/:id/respond`, `GET /v1/orbits/:id/doors`, `POST /v1/orbits/:id/doors/trial/start`, `POST /v1/orbits/:id/doors/trial/answers`, and both-confirm `POST /v1/orbits/:id/doors/confirm` -> `chat_ready`.
  - [services/api/src/db/submissions.repo.ts](file:///e:/Oddly/services/api/src/db/submissions.repo.ts) — Fixed missing `lane_id` on `createSubmission` (was violating `chk_submissions_lane_not_null`).
  - [services/api/src/db/matches.repo.ts](file:///e:/Oddly/services/api/src/db/matches.repo.ts) — Fixed missing `lane_id` fallback on `createMatch` (was violating `chk_matches_lane_not_null`).
  - [services/api/src/routes/submissions.ts](file:///e:/Oddly/services/api/src/routes/submissions.ts) — Added `P2002` guard around provisional `MatchesRepository.createMatch` so provisional `player_b_id` collisions do not 500 `POST /v1/submissions`.
  - [services/worker/src/provisional.worker.ts](file:///e:/Oddly/services/worker/src/provisional.worker.ts) — Added `lane_id: drop.lane_id` and `P2002` guard on provisional match creation/update.
- **Tests:** `e2e-50player-memes.integration.test.ts` (**2/2 passed** against throwaway `oddly_test` DB & Redis); `provisional.test.ts` (**3/3 passed** against `oddly_test` DB & Redis); `server.test.ts` (**8/8 passed** against `oddly_test` DB & Redis).

### `P10V.25` — Remove or switch off documented-only features
- **Status:** **Working**
- **Files changed:**
  - Deleted `apps/web/src/components/ui/ThemeProvider.tsx`.
  - [apps/web/src/app/recap/page.tsx](file:///e:/Oddly/apps/web/src/app/recap/page.tsx) — Removed `<MemeCornerCard />`.
  - [apps/web/src/app/memes/new/page.tsx](file:///e:/Oddly/apps/web/src/app/memes/new/page.tsx) & [apps/web/src/app/featured/page.tsx](file:///e:/Oddly/apps/web/src/app/featured/page.tsx) — Replaced with `notFound()` (HTTP 404).
  - [services/api/src/routes/memes.ts](file:///e:/Oddly/services/api/src/routes/memes.ts) — Gated `/v1/memes/*` player routes behind `feature.meme_lab` (`404 FEATURE_DISABLED` when off).
  - [services/api/src/routes/badges.ts](file:///e:/Oddly/services/api/src/routes/badges.ts) — Gated `/v1/badges/mine` behind `feature.creator_badges` (`404 FEATURE_DISABLED` when off).
  - [apps/web/next.config.mjs](file:///e:/Oddly/apps/web/next.config.mjs) — Added webpack `extensionAlias` (`.js` -> `.ts`/`.tsx`), `NormalModuleReplacementPlugin(/^node:/, ...)`, and client-side server-module fallbacks so Next.js SSR/client bundles compile `@oddly/shared` cleanly without 500 errors.

---

## Live HTTP Probe Output (`localhost:4000` & `localhost:3000`)
- `http://localhost:4000/health` -> `200`
- `http://localhost:4000/v1/lanes` -> `200`
- `http://localhost:4000/v1/memes/featured` -> `404`
- `http://localhost:3000/` -> `200`
- `http://localhost:3000/globe` -> `200`
- `http://localhost:3000/me` -> `200`
- `http://localhost:3000/me/badges` -> `200`
- `http://localhost:3000/recap` -> `200`
- `http://localhost:3000/result/everyday/2026-12-12` -> `200`
- `http://localhost:3000/memes/new` -> `404`
- `http://localhost:3000/featured` -> `404`

## Not Verified
- Interactive Chrome DevTools click-through was not executed (`DevToolsActivePort` not found because Chrome remote debugging was not running). Batch 3 tasks (`P10V.15`–`P10V.19`) remain `🟡 IN PROGRESS` in `task.md` pending interactive Chrome verification.

