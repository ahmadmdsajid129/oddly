# Oddly Mission Control — Current State Inventory (Stage A0)

Generated: `2026-12-16` from `apps/admin/src/` and `services/api/src/routes/admin-*.ts`.

## 1. Existing Routes & API Calls

| Route | File | API Endpoints Called | Client-Side Privileged Headers (`grep` proof) | Primary DB Tables Read/Written | First Load JS |
|---|---|---|---|---|---|
| `/` | `apps/admin/src/app/page.tsx` | `/api/auth/session` (GET/POST/DELETE) | None | None (cookie-signed session) | `99 kB` |
| `/questions` | `apps/admin/src/app/questions/page.tsx` | `/v1/admin/ops/overview`, question CRUD | `x-admin-role: owner`, `x-admin-id: admin_ui` | `questions`, `answer_options` | `99 kB` |
| `/import` | `apps/admin/src/app/import/page.tsx` | `/v1/admin/ops/drops/import` | `x-admin-role: owner`, `x-admin-id: admin_importer_ui` | `drops`, `questions`, `answer_options`, `audit_logs` | `98.7 kB` |
| `/schedule` | `apps/admin/src/app/schedule/page.tsx` | `/v1/admin/ops/schedule`, `/v1/admin/ops/audit-logs`, `/v1/admin/ops/drops/:id/{approve,extend}` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `drops`, `audit_logs` | `99.2 kB` |
| `/users` | `apps/admin/src/app/users/page.tsx` | `/v1/admin/ops/users`, `/:id/{reveal,suspend}` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `players`, `accounts`, `submissions`, `audit_logs` | `98.8 kB` |
| `/lanes` | `apps/admin/src/app/lanes/page.tsx` | `/v1/admin/ops/lanes-ops`, `taxonomy-templates`, `insights-signals`, `tags/:id/retire` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `lanes`, `tags`, `lane_parameters`, `audit_logs` | `98.6 kB` |
| `/ops` | `apps/admin/src/app/ops/page.tsx` | `/v1/admin/ops/command-center`, `matching`, `comms`, `orbits/:id/sever` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `matches`, `orbits`, `push_notifications`, `audit_logs` | `99.1 kB` |
| `/resilience` | `apps/admin/src/app/resilience/page.tsx` | `/v1/admin/ops/resilience`, `degradation`, `incident-mode` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `app_config`, `audit_logs` | `98.7 kB` |
| `/safety` | `apps/admin/src/app/safety/page.tsx` | `/v1/admin/ops/reports-sla`, `dpdp`, `reports/:id/review` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `reports`, `dpdp_requests`, `audit_logs` | `98.3 kB` |
| `/config` | `apps/admin/src/app/config/page.tsx` | `/v1/admin/ops/config-bundle`, `config/:key`, `rollback`, `content`, `pages/:slug` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `app_config`, `app_content`, `pages`, `audit_logs` | `98.8 kB` |
| `/bonus-badges` | `apps/admin/src/app/bonus-badges/page.tsx` | `/v1/admin/bonus/pool`, `bonus-monitoring`, `collector-badges/*` | `ADMIN_HEADERS` (`x-admin-role: owner`) | `bonus_rounds`, `collector_badges`, `audit_logs` | `98.8 kB` |
| `/panel-test` | `apps/admin/src/app/panel-test/page.tsx` | `/v1/admin/ops/panel-test` | `x-admin-role: editor` | `questions`, `answer_stats` | `98.5 kB` |
| `/text-safety` | `apps/admin/src/app/text-safety/page.tsx` | `/v1/admin/ops/super-twin-stats`, `held-texts`, `text-safety`, `notifications-ops` | `x-admin-role: admin/moderator/owner/editor` | `say_it_answers`, `super_twin_results` | `99.3 kB` |
| `/p2-surfaces` | `apps/admin/src/app/p2-surfaces/page.tsx` | `/v1/admin/ops/p2-surfaces` | `x-admin-role: admin` | `meme_submissions`, `editorial_insights`, `plans` | `98.3 kB` |

## 2. Observed Security & UX Problems
1. **Client-side privileged headers:** 13 of 14 pages declare hardcoded `ADMIN_HEADERS` / `x-admin-role` in client components. Server-side `/v1/[...path]/route.ts` now injects `x-admin-secret` from `ADMIN_OPS_SECRET` when a signed session exists, so client headers must be removed completely.
2. **Clashing visual themes:** `/` and `/schedule` use dark navy, while `/text-safety` and `/p2-surfaces` render cream (`#FFF8F0`) Sticker Pop cards.
3. **No operator inbox or shell:** Tile-only home screen, no sidebar, no `⌘K` command palette, no Drop Clock, no empty/loading skeletons, and ticket IDs (`P11.xx`) used as page titles.
4. **Hard-coded fallback values:** `/p2-surfaces` falls back to `Matching isolation guardrail: CHECK` and `false` when unauthenticated or when fetch fails silently.

