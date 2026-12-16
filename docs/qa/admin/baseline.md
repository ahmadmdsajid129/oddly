# Oddly Mission Control — Stage A0 Baseline (`2026-12-16`)

Branch: `admin/mission-control` (from `main` `21f64da`).

## Checks
| Check | Result | Notes |
|---|---|---|
| `pnpm --filter @oddly/admin typecheck` | **PASS** (`0` errors) | `tsc --noEmit` |
| `pnpm --filter @oddly/admin test` | **PASS** (`2` files, `6/6` tests) | `auth.test.ts` (5), `questions-preview.test.tsx` (1) |
| `pnpm --filter @oddly/admin lint` | **UNCONFIGURED** (exit 1) | Prompted for ESLint config; will add `.eslintrc.json` in A1 |
| `pnpm --filter @oddly/admin build` | **PASS** (`18/18` static pages) | Shared JS `87.3 kB` |

## Baseline Route Bundle Sizes (`next build`)

| Route | Size | First Load JS |
|---|---|---|
| `/` | `2.94 kB` | `99 kB` |
| `/bonus-badges` | `2.76 kB` | `98.8 kB` |
| `/config` | `2.76 kB` | `98.8 kB` |
| `/import` | `2.64 kB` | `98.7 kB` |
| `/lanes` | `2.52 kB` | `98.6 kB` |
| `/ops` | `3.11 kB` | `99.1 kB` |
| `/p2-surfaces` | `2.27 kB` | `98.3 kB` |
| `/panel-test` | `2.46 kB` | `98.5 kB` |
| `/questions` | `2.98 kB` | `99 kB` |
| `/resilience` | `2.7 kB` | `98.7 kB` |
| `/safety` | `2.25 kB` | `98.3 kB` |
| `/schedule` | `3.13 kB` | `99.2 kB` |
| `/text-safety` | `3.22 kB` | `99.3 kB` |
| `/users` | `2.73 kB` | `98.8 kB` |

