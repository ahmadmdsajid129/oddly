# EF-07: Hindi & Hinglish UI Toggle — Docs-Only Plan & String Inventory

> **Status:** Docs-only design stage (`EF-07`). **Rule:** Never ship machine-only translations; every Hindi/Hinglish string must pass human review before going live.

## 1. String-Extraction Inventory
- **Database-backed strings (`app_content`):** 51 seeded core keys (`hero.tagline`, `lane.*.name`, `lane.*.desc`, `reveal.*`, `oddness.*`) already served via `GET /v1/content/:locale`.
- **Client UI Chrome (~110 strings):** Navigation (`Today`, `Globe`, `History`, `Me`), `TopBar` countdown (`Next Drop in ...`), `LiveStatsBadge` (`played today`, `here now`, `Be among the first today`), `AgeGateModal`, `ReviewScreen`, `ShareSheet`, `/me` settings, and `/privacy` + `/terms` legal notices (legal notices remain English-authoritative until lawyer-reviewed).

## 2. i18n Architecture
1. Extend `GET /v1/content/:locale` to support `en`, `hi` (Hindi Devanagari), and `hi-Latn` (Hinglish).
2. Store player locale preference in `localStorage` (`oddly_locale`) + `/v1/me` preferences when signed in.
3. Wrap static chrome strings in `t(key, fallback)` with `en` fallback if a key is not yet human-approved for the selected locale.

## 3. Human Translation Review Workflow
1. Export extracted keys to `packages/shared/content/locales/hi.json` and `hi-Latn.json` with `reviewed_by` and `reviewed_at` metadata.
2. CI check rejects any locale key missing `reviewed_by` when `NODE_ENV=production`.
3. Native Hinglish & Hindi reviewers verify tone parity with Oddly's warm, non-shaming brand voice (`product.md §5.3`).

