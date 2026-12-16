# Oddly Mission Control — Design & Architecture (Stage ADM1)

Status: Canonical Admin Spec (`2026-12-16`).

## 1. Control Room Design Language
- **Single Dark Theme:** Canvas `--bg: #0F0D2E`, Surface 1 `--s1: #17154A`, Surface 2 `--s2: #201D5C`, Hover `--s3: #2A2670`, Hairline `--line: rgba(205,191,255,0.14)`, Strong line `rgba(205,191,255,0.28)`.
- **Text:** `--tx: #F4F1FF`, `--tx2: #A9A3D6`, `--tx3: #7C76B0`.
- **Accents:** Violet `#8B6CFF`, Mint `#3DDBB0`, Coral `#FF6B5E` (`#FF5D7A` for danger text on dark), Sun `#FFD23F`, Lilac `#CDBFFF`.
- **Typography (`next/font/google`):** `Bricolage Grotesque` (titles/KPIs), `Instrument Sans` (UI), `JetBrains Mono` (IDs, timestamps, JSON, `tabular-nums`).
- **Density:** Default row height `40px`, Compact `32px` (persisted in `localStorage` as UI convenience only).

## 2. Information Architecture & Redirects
Left rail (grouped: Today, Operate, Content, People, Matching, System) + Top Bar (breadcrumb, `⌘K` palette, server-synced Drop Clock chip, health dot, inbox bell, `?` help).
Old routes redirect cleanly to new homes:
- `/schedule` -> `/drops`
- `/safety` -> `/reports`
- `/resilience` -> `/incidents`
- `/ops` -> `/matching`
- `/bonus-badges` -> `/bonus`
- `/p2-surfaces` -> `/roadmap`
- `/text-safety` -> `/moderation`

## 3. Data Architecture & Scale Discipline
- **Envelope:** `{ data, page: { next_cursor, has_more }, meta: { request_id, generated_at } }`.
- **Cursor pagination only:** Keyset `(created_at, id)` base64url; zero `OFFSET`, zero unbounded `COUNT(*)`.
- **Precomputed Read Models:** `admin_rollup_daily`, `admin_rollup_hourly`, `admin_counters`, `admin_overview_snapshot`, `admin_job_state`, `admin_job`.
- **Caching (`adm:v1:*`):** Overview TTL `20s` with single-flight lock (`SET NX PX 5000`) and snapshot fallback.
- **Immutable Audit:** Monthly partitioned `admin_audit` with SHA-256 hash chain (`INSERT`/`SELECT` only for app DB role).

## 4. Defaults Chosen (`default, founder may change`)
- **Roles:** `owner`, `admin`, `editor`, `moderator`, `analyst` (mapped from legacy `approver`/`question_writer`/`support`/`developer` as needed) *(default, founder may change)*.
- **Importer max file size:** `2 MB` *(default, founder may change)*.
- **Step-up token TTL:** `120s`, minimum reason length `10` characters *(default, founder may change)*.
- **Reveal personal field TTL:** `60s` visibility window, `admin+` role required, field names audited without values *(default, founder may change)*.
- **Demo mode:** Only active when `ADMIN_DEMO=1` in non-production builds, displaying a permanent red `DEMO DATA` bar *(default, founder may change)*.

