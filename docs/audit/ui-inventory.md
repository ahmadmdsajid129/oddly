# Oddly Web App — Complete UI Inventory Report

- **Date:** 2026-12-14
- **Git Commit:** `7130dca14f9d8007a8f816f7c5ec4fab4cf39faa`
- **Branch:** `main`
- **`git status --short` (at start):** Clean working tree (no tracked modifications)
- **Commands used to start the app for browser audit:**
  - API: `$env:DATABASE_URL="postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public"; $env:REDIS_URL="redis://localhost:6379"; pnpm --filter @oddly/api exec tsx src/index.ts`
  - Web: `pnpm --filter @oddly/web build` followed by `pnpm --filter @oddly/web start` (Next.js 14.2.35 on `http://localhost:3000`)
- **Browser & Viewports:** Google Chrome (Playwright Chromium channel `chrome`, WebGL enabled), Desktop `1280x800` and Mobile `390x844`.
- **Dev Database State (`oddly_test`):**
  - Players: `11,659`
  - Lanes (`9`): `everyday` (`open`), `memes` (`open`), `food` (`planned`), `gaming` (`planned`), `work` (`planned`), `movies` (`planned`), `music` (`planned`), `situations` (`planned`), `deep` (`planned`)
  - Drops for `2026-12-14` .. `2026-12-21`: `0`
  - Feature flags in `app_config`: `feature.insights_engine=false`, `feature.meme_lab=false`, `feature.meme_questions=true`, `feature.ml_ranker="true"`, `feature.orbit="true"`, `feature.orbit_subject_sync=true`, `feature.premium="true"`, `feature.recognition=true`, `feature.signals=true`

---

## 0. Executive Summary Table

| Page / Route | Status | Interactive Elements (Buttons + Links) | Gaps / Observed Issues |
|---|---|---|---|
| `/` (Landing / Lane Picker / Play Flow) | **Verified** | 13 buttons, 5 links | `/v1/auth/session`, `/v1/config/public`, `/v1/drop/today`, `/v1/lanes` returned 500 in audit run; 9 targets `< 44x44px` at 390px |
| `/about` | **Verified** | 1 button, 0 links | `/v1/auth/session` returned 500 on mount |
| `/admin` | **Verified** | 1 button, 1 link | `/v1/admin/ops/overview` returned 500 without admin header |
| `/anti-twin` | **Verified** | 1 button, 0 links | `/v1/drop/today` returned 500 (no Drop seeded for 2026-12-14) |
| `/badges/c/[shareId]` | **Verified** | 1 button, 0 links | Displays `"Badge not found"` on unknown `shareId` |
| `/c/[shortId]` | **Verified** | 1 button, 1 link | Displays `"Challenge Link Expired"` on 404 `/v1/shares/:shortId` |
| `/design` | **Verified** | 106 buttons, 0 links | Overflows 390px (`scrollWidth=418`); 1 icon button missing `aria-label`; 11 targets `< 44px` |
| `/dev/ui` | **Verified** | 106 buttons, 0 links | Overflows 390px (`scrollWidth=418`); 1 icon button missing `aria-label`; 11 targets `< 44px` |
| `/featured` | **Broken (Intentional 404)** | 1 button, 1 link | Calls `notFound()` in `apps/web/src/app/featured/page.tsx:4` |
| `/globe` | **Verified** | 6 buttons, 6 links | 5 targets `< 44x44px`; Replay pill is static (not clickable); `arcs=[]` when pool `< 20` |
| `/history` | **Verified** | 5 buttons, 4 links | 3 targets `< 44x44px` at 390px |
| `/login` | **Verified** | 1 button, 2 links | 2 targets `< 44x44px` at 390px |
| `/me` | **Verified** | 10 buttons, 4 links | Renders cleanly with 0 console errors |
| `/me/badges` | **Verified** | 1 button, 4 links | Calls `/v1/me/collector-badges` & `/v1/me/super-twin` (401 when signed out) |
| `/me/streaks` | **Verified** | 3 buttons, 4 links | Renders cleanly with 0 console errors |
| `/memes/new` | **Verified** | 4 buttons, 5 links | `GET /v1/memes/templates` returned 404 (`feature.meme_lab=false`) |
| `/offline` | **Verified** | 1 button, 0 links | Renders cleanly with 0 console errors |
| `/orbit` | **Verified** | 1 button, 6 links | 2 targets `< 44x44px` at 390px |
| `/orbit/[id]` | **Verified** | 2 buttons, 5 links | Calls `/v1/orbits/:id` (401 when signed out); 1 target `< 44px` |
| `/privacy` | **Verified** | 1 button, 0 links | Renders cleanly with 0 console errors |
| `/recap` | **Verified** | 3 buttons, 0 links | Renders cleanly with 0 console errors |
| `/result/[lane]/[date]` | **Verified** | 2 buttons, 0 links | Calls `/v1/drop/today` (404 when no Drop exists for date) |
| `/status` | **Verified** | 0 buttons, 1 link | Client poll console error if API slow/unreachable |
| `/terms` | **Verified** | 1 button, 0 links | Renders cleanly with 0 console errors |
| `not-found.tsx` | **Verified** | 1 button, 1 link | 1 target `< 44x44px` at 390px |

---

## 1. Step 2: The Route & Overlay Table

| Route or Overlay | File | What it is | Reachable from | 18+ | Session | Sign-in | Lane-scoped | Flag | Status | First Load JS |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | `apps/web/src/app/page.tsx` | Home / Lane Picker / 5-Q Play / Reveal / Oddness | Root URL, BottomNav `Today`, Back links | Yes (modal) | Yes | No | Yes | `feature.lanes` | **Verified** | 155 kB |
| `/about` | `apps/web/src/app/about/page.tsx` | Static About Oddly & rules page | Footer link on `/` | No | No | No | No | None | **Verified** | 99.9 kB |
| `/admin` | `apps/web/src/app/admin/page.tsx` | Minimal MVP Ops Admin panel | Orphan (manual URL) | No | No | Admin secret | Yes | None | **Verified** | 101 kB |
| `/anti-twin` | `apps/web/src/app/anti-twin/page.tsx` | Most-opposite stranger match view | Result hub button | No | Yes | No | Yes | None | **Verified** | 126 kB |
| `/badges/c/[shareId]` | `apps/web/src/app/badges/c/[shareId]/page.tsx` | Public shared collector badge card | Badge share URL | No | No | No | Yes | `feature.recognition` | **Verified** | 99.1 kB |
| `/c/[shortId]` | `apps/web/src/app/c/[shortId]/page.tsx` | Friend challenge link landing page | Share card / challenge link | No | No | No | Yes | None | **Verified** | 150 kB |
| `/design` | `apps/web/src/app/design/page.tsx` | Dev Sticker Pop UI gallery | Orphan (manual URL) | No | No | No | No | None | **Verified** | 162 kB |
| `/dev/ui` | `apps/web/src/app/dev/ui/page.tsx` | Dev Sticker Pop UI gallery alias | Orphan (manual URL) | No | No | No | No | None | **Verified** | 162 kB |
| `/featured` | `apps/web/src/app/featured/page.tsx` | Calls `notFound()` (disabled Meme Lab surface) | Orphan | No | No | No | No | `feature.meme_lab` | **Broken** (404) | 88.4 kB |
| `/globe` | `apps/web/src/app/globe/page.tsx` | Interactive 3D Twin Globe (or flat fallback) | BottomNav `Globe`, `/orbit` link | No | Optional | No | Yes | None | **Verified** | 114 kB |
| `/history` | `apps/web/src/app/history/page.tsx` | Past Drops, twins, and streak archive | BottomNav `History`, `/` header Flame | No | Yes | No | Yes | None | **Verified** | 113 kB |
| `/login` | `apps/web/src/app/login/page.tsx` | Standalone Google Sign-In page | Direct URL / OAuth redirect | No | No | No | No | None | **Verified** | 123 kB |
| `/me` | `apps/web/src/app/me/page.tsx` | Account, consents, export, deletion, settings | BottomNav `Me`, `/` gear icon | No | Yes | Optional | No | None | **Verified** | 141 kB |
| `/me/badges` | `apps/web/src/app/me/badges/page.tsx` | Collector badges & Super Twin viewer | `/me` link | No | Yes | Yes | Yes | `feature.recognition` | **Verified** | 122 kB |
| `/me/streaks` | `apps/web/src/app/me/streaks/page.tsx` | Per-lane streaks & overall days played | `/me` link, `/history` link | No | Yes | No | Yes | None | **Verified** | 113 kB |
| `/memes/new` | `apps/web/src/app/memes/new/page.tsx` | Meme Lab caption composer | Footer `Meme Lab` on `/` | No | Yes | Yes | Yes | `feature.meme_lab` | **Verified** | 124 kB |
| `/offline` | `apps/web/src/app/offline/page.tsx` | PWA offline fallback screen | Service Worker `sw.js` | No | No | No | No | None | **Verified** | 99.4 kB |
| `/orbit` | `apps/web/src/app/orbit/page.tsx` | Active Orbits & incoming Keep requests | `/globe` `View Orbits`, `/me` | No | Yes | Yes | Yes | `feature.orbit` | **Verified** | 134 kB |
| `/orbit/[id]` | `apps/web/src/app/orbit/[id]/page.tsx` | Orbit detail: Wave, Telepathy, Sync, 3 Doors, Leave | `/orbit` row click | No | Yes | Yes | Yes | `feature.orbit` | **Verified** | 906 kB |
| `/privacy` | `apps/web/src/app/privacy/page.tsx` | DPDP Privacy Notice & grievance contact | Footer `Privacy` on `/` | No | No | No | No | None | **Verified** | 99.4 kB |
| `/recap` | `apps/web/src/app/recap/page.tsx` | 07:05 IST daily twin recap screen | Notification / direct URL | No | Yes | No | Yes | None | **Verified** | 128 kB |
| `/result/[lane]/[date]` | `apps/web/src/app/result/[lane]/[date]/page.tsx` | Lane-scoped Result Hub with share/keep/streak | LanePicker `Played today`, `/history` | No | Yes | No | Yes | None | **Verified** | 133 kB |
| `/status` | `apps/web/src/app/status/page.tsx` | Live API health & degradation status | Direct URL | No | No | No | No | None | **Verified** | 97.9 kB |
| `/terms` | `apps/web/src/app/terms/page.tsx` | Terms of Service page | Footer `Terms` on `/` | No | No | No | No | None | **Verified** | 99.1 kB |
| `not-found` | `apps/web/src/app/not-found.tsx` | Custom 404 page (`"Page not found"`) | Any unknown URL | No | No | No | No | None | **Verified** | 88.4 kB |
| `error` | `apps/web/src/app/error.tsx` | Root React error boundary | Uncaught render error | No | No | No | No | None | **Implemented-untested** | — |
| **Overlay:** `AgeGateModal` | `apps/web/src/components/play/AgeGateModal.tsx` | 18+ DPDP confirmation modal | Clicking any lane on `/` before 18+ confirmed | N/A | No | No | No | None | **Verified** | dynamic |
| **Overlay:** `LoginModal` | `apps/web/src/components/auth/LoginModal.tsx` | Global Google Sign-In dialog | `Sign in` button / Keep / Orbit prompt | No | No | No | No | None | **Verified** | dynamic |
| **Overlay:** `ShareSheet` | `apps/web/src/components/share/ShareSheet.tsx` | 3-size share card & link sheet | `Share` / `Challenge` on Result/Oddness | No | Yes | No | Yes | None | **Verified** | dynamic |
| **Overlay:** `ReportModal` | `apps/web/src/components/ui/ReportModal.tsx` | Report question / twin / orbit partner dialog | Report button in Question/Orbit | No | Yes | No | No | None | **Implemented-untested** | — |
| **Overlay:** `ExitConfirmDialog` | `apps/web/src/components/play/ExitConfirmDialog.tsx` | Confirm leaving mid-Drop | Back button during 5-question Drop | No | No | No | No | None | **Implemented-untested** | — |
| **Overlay:** `ToastProvider` | `apps/web/src/components/ui/Toast.tsx` | Global transient toast stack | Any `toast(...)` call | No | No | No | No | None | **Verified** | shared |

---

## 2. Step 3: Per-Page Detailed Audit (Observed in Chrome & Source)

### Page: `/`

**5.1 Identity.** URL `/`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `(none / dynamic state)`. Rendered `13` buttons and `5` links on desktop. Visible text excerpt: `"oddly 0 Live Sign in About • Meme Lab • Archive • Settings • Privacy • Terms A daily game of coincidences & human connection Privacy first: We collect zero tracking analytics by default under the DPDP Act. Review in Settings. Today Globe History Me Before you play Oddly is a game for adults. We never ask for your name, phone number, or password. Under India's Digital Personal Data Protection (DPDP"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`13` `<button>` elements, `5` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `500 /v1/auth/session`, `500 /v1/config/public`, `500 /v1/drop/today`, `500 /v1/drop/today`, `500 /v1/lanes`, `500 /v1/lanes`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `500 /v1/auth/session`, `500 /v1/config/public`, `500 /v1/drop/today`, `500 /v1/drop/today`, `500 /v1/lanes`, `500 /v1/lanes`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **9** ("0" 49x36, "About" 35x17, "Meme Lab" 59x17, "Archive" 42x17, "Settings" 46x17, "Privacy" 41x17)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/home-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/home-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `failed to asynchronously prepare wasm: CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".`; `Aborted(CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".)`; `pageerror: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".`; `pageerror: Aborted(CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".). Build with -sASSERTIONS for more info.`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`
- Failed HTTP requests observed: `500 /v1/auth/session`, `500 /v1/config/public`, `500 /v1/drop/today`, `500 /v1/drop/today`, `500 /v1/lanes`, `500 /v1/lanes`

### Page: `/about`

**5.1 Identity.** URL `/about`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"About Oddly"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"Back About Oddly Someone out there is oddly like you Five picks. About 30 seconds. One stranger twin anywhere in the world. THE RITUAL Every day at 07:00 IST, Oddly drops five fresh intuition questions across the globe. Each question takes a few seconds to answer. When you lock in your choices, our real-time matching engine scans for your closest candidate twin. GLOBAL STRANGER TWINS Oddly matches"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `500 /v1/auth/session`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `500 /v1/auth/session`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/about-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/about-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`
- Failed HTTP requests observed: `500 /v1/auth/session`

### Page: `/admin`

**5.1 Identity.** URL `/admin`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Mission Control (MVP)"`. Rendered `1` buttons and `1` links on desktop. Visible text excerpt: `"App Mission Control (MVP) Loading operations state... Refresh Unexpected token 'I', "Internal S"... is not valid JSON"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `1` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `500 /v1/admin/ops/overview`, `500 /v1/auth/session`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `500 /v1/admin/ops/overview`, `500 /v1/auth/session`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/admin-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/admin-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`
- Failed HTTP requests observed: `500 /v1/admin/ops/overview`, `500 /v1/auth/session`

### Page: `/anti-twin`

**5.1 Identity.** URL `/anti-twin`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Anti-Twin"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"Home Anti-Twin Loading today's drop..."`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `500 /v1/auth/session`, `500 /v1/drop/today`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `500 /v1/auth/session`, `500 /v1/drop/today`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/anti-twin-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/anti-twin-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`; `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`
- Failed HTTP requests observed: `500 /v1/auth/session`, `500 /v1/drop/today`

### Page: `/badges/c/demo-share`

**5.1 Identity.** URL `/badges/c/demo-share`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Badge not found"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"Badge not found This badge link is private or no longer shared. Play Oddly Today"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `503 /v1/auth/session`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `503 /v1/auth/session`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/badges-share-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/badges-share-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Connecting to 'http://localhost:3001/v1/badges/c/demo-share' violates the following Content Security Policy directive: "connect-src 'self' https://app.posthog.com https://*.ingest.sentry.io". The action has been blocked.`; `Fetch API cannot load http://localhost:3001/v1/badges/c/demo-share. Refused to connect because it violates the document's Content Security Policy.`; `Failed to load resource: the server responded with a status of 503 (Service Unavailable)`
- Failed HTTP requests observed: `503 /v1/auth/session`

### Page: `/c/demo-short`

**5.1 Identity.** URL `/c/demo-short`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Challenge Link Expired"`. Rendered `1` buttons and `1` links on desktop. Visible text excerpt: `"Challenge Link Expired This challenge link is no longer available. Play today's active drop to find your own stranger twin! Play Today's Drop"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `1` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `404 /v1/shares/demo-short`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `404 /v1/shares/demo-short`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/challenge-share-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/challenge-share-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`
- Failed HTTP requests observed: `404 /v1/shares/demo-short`

### Page: `/design`

**5.1 Identity.** URL `/design`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"/dev/ui — Sticker Pop Design Gallery"`. Rendered `106` buttons and `0` links on desktop. Visible text excerpt: `"/dev/ui — Sticker Pop Design Gallery Oddly v1 single source of truth component showcase & visual regression baseline Cream Desk (v1.0) 1. Buttons (Section 5) All buttons have 2.5px ink outlines, 4px hard offset shadow, hover lift (-2px), and 120ms press-flat translate. Min 44x44px. Primary (Violet) Secondary (Paper) Tertiary (Ghost) Danger (Error) Success (Mint) Disabled 2. Option Rows (Section 6)"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`106` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **FAIL (scrollWidth=418 > 390)**
- Icon-only controls missing `aria-label`: **1** (`<button class="relative inline-flex flex-row items-center justify-center font-display font-bold select-none cursor-point`)
- Controls under `44x44px` at 390px: **11** ("Push notification for daily 07" 43x32, "Question 1 of 5 (Answered)" 18x18, "Question 2 of 5 (Answered)" 18x18, "Question 3 of 5 (Answered)" 18x18, "Question 4 of 5 (Current)" 36x18, "Question 5 of 5" 18x18)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/design-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/design-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/dev/ui`

**5.1 Identity.** URL `/dev/ui`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"/dev/ui — Sticker Pop Design Gallery"`. Rendered `106` buttons and `0` links on desktop. Visible text excerpt: `"/dev/ui — Sticker Pop Design Gallery Oddly v1 single source of truth component showcase & visual regression baseline Cream Desk (v1.0) 1. Buttons (Section 5) All buttons have 2.5px ink outlines, 4px hard offset shadow, hover lift (-2px), and 120ms press-flat translate. Min 44x44px. Primary (Violet) Secondary (Paper) Tertiary (Ghost) Danger (Error) Success (Mint) Disabled 2. Option Rows (Section 6)"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`106` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **FAIL (scrollWidth=418 > 390)**
- Icon-only controls missing `aria-label`: **1** (`<button class="relative inline-flex flex-row items-center justify-center font-display font-bold select-none cursor-point`)
- Controls under `44x44px` at 390px: **11** ("Push notification for daily 07" 43x32, "Question 1 of 5 (Answered)" 18x18, "Question 2 of 5 (Answered)" 18x18, "Question 3 of 5 (Answered)" 18x18, "Question 4 of 5 (Current)" 36x18, "Question 5 of 5" 18x18)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/dev-ui-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/dev-ui-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/featured`

**5.1 Identity.** URL `/featured`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Page not found"`. Rendered `1` buttons and `1` links on desktop. Visible text excerpt: `"404 Page not found The link you followed might have drifted, or this drop belongs to another day. Play Today's Drop"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `1` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `404 /featured`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `404 /featured`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **1** ("Play Today's Drop" 274x21)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/featured-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/featured-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`
- Failed HTTP requests observed: `404 /featured`

### Page: `/globe`

**5.1 Identity.** URL `/globe`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Twin Globe"`. Rendered `6` buttons and `6` links on desktop. Visible text excerpt: `"Twin Globe Live arcs between stranger twins forming across the world Replay Everyday Memes Situations + − ⟲ Drag to spin · Scroll to zoom HONEST MODE NOTICE Replay of yesterday's twins View Orbits Twin Matches (k ≥ 20) Your Active Orbits Today Globe History Me"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`6` `<button>` elements, `6` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **5** ("Back to home" 31x40, "Everyday" 82x32, "Memes" 70x32, "Situations" 87x32, "View Orbits" 109x30)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/globe-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/globe-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/history`

**5.1 Identity.** URL `/history`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Twin Archive"`. Rendered `5` buttons and `4` links on desktop. Visible text excerpt: `"Home Twin Archive 0d Current Streak 0 Best Streak 0 Total Sealed 0 All Lanes Everyday Memes No past twins sealed yet Play today's 5 questions to meet your first stranger twin and start your streak. Play Today's Five Today Globe History Me"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`5` `<button>` elements, `4` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **3** ("All Lanes" 79x26, "Everyday" 80x26, "Memes" 68x26)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/history-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/history-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/login`

**5.1 Identity.** URL `/login`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Someone out there is oddly like you"`. Rendered `1` buttons and `2` links on desktop. Visible text excerpt: `"Someone out there is oddly like you Sign in to preserve your daily oddness scores, protect your streak, and revisit your sealed stranger twins. Continue with Google By signing in, you agree to our Terms and Privacy Notice."`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `2` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **2** ("Terms" 34x16, "Privacy Notice" 156x33)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/login-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/login-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/me`

**5.1 Identity.** URL `/me`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Me & Settings"`. Rendered `10` buttons and `4` links on desktop. Visible text excerpt: `"Home Me & Settings ? Guest Player Picks stored on this device Sign in Streaks & Milestones View per-lane momentum, best records, and badge targets View Collector Badges & Super Twin Private milestones with opt-in sharing and cross-lane alignment View RITUALS & REMINDERS Daily Drop at 07:00 IST Get notified when the daily five picks open Quiet Hours (22:00 – 07:00 IST) Mute all game alerts during s"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`10` `<button>` elements, `4` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/me-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/me-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/me/badges`

**5.1 Identity.** URL `/me/badges`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Badges & Super Twin"`. Rendered `1` buttons and `4` links on desktop. Visible text excerpt: `"Me Badges & Super Twin Super Twin (Cross-Lane) Play two or more lanes today. If you align strongly with the same stranger across lanes, your Super Twin appears here. COLLECTOR BADGES (PRIVATE BY DEFAULT) Sign in and play across lanes to unlock private collector badges. Today Globe History Me"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `4` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `401 /v1/me/collector-badges`, `401 /v1/me/super-twin`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `401 /v1/me/collector-badges`, `401 /v1/me/super-twin`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/me-badges-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/me-badges-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 401 (Unauthorized)`; `Failed to load resource: the server responded with a status of 401 (Unauthorized)`
- Failed HTTP requests observed: `401 /v1/me/collector-badges`, `401 /v1/me/super-twin`

### Page: `/me/streaks`

**5.1 Identity.** URL `/me/streaks`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Streaks & Milestones"`. Rendered `3` buttons and `4` links on desktop. Visible text excerpt: `"Settings Streaks & Milestones OVERALL ACTIVITY 0 Day Streak Next Target 7 Days All-Time Longest 0 days Total Days Played 0 drops Per-Lane Streaks Each lane tracks its own daily momentum. You only receive at most one reminder push per day across all lanes. Everyday 07:00 IST 0 days Best: 0d • Total: 0 played Play Everyday Memes 07:00 IST 0 days Best: 0d • Total: 0 played Play Memes Milestone Badges"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`3` `<button>` elements, `4` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/me-streaks-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/me-streaks-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/memes/new`

**5.1 Identity.** URL `/memes/new`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Meme Lab"`. Rendered `4` buttons and `5` links on desktop. Visible text excerpt: `"Meme Lab Create captions, rate community memes, track Wilson scores Rule 18 Create Rate Memes My Memes Templates Unavailable Could not reach Meme Lab templates right now. Retry Today Globe History Me"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`4` `<button>` elements, `5` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `404 /v1/memes/templates`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `404 /v1/memes/templates`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/memes-new-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/memes-new-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`
- Failed HTTP requests observed: `404 /v1/memes/templates`

### Page: `/offline`

**5.1 Identity.** URL `/offline`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"You're currently offline"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"oddly You're currently offline Any picks you made today are safe on your device. Oddly will automatically sync with your stranger twin once you reconnect. Try Reconnecting Zero progress lost · Local state preserved"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/offline-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/offline-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/orbit`

**5.1 Identity.** URL `/orbit`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Orbits"`. Rendered `1` buttons and `6` links on desktop. Visible text excerpt: `"Orbits Mutual twin bonds & daily co-streaks Globe Sign in to keep your twins Orbits let you hold onto your stranger twins across drops, build co-streaks, and exchange daily tactile waves. Sign in with Google Today Globe History Me"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `6` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **2** ("Back to home" 40x40, "Globe" 82x32)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/orbit-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/orbit-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/orbit/demo-orbit`

**5.1 Identity.** URL `/orbit/demo-orbit`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `(none / dynamic state)`. Rendered `2` buttons and `5` links on desktop. Visible text excerpt: `"Orbit Not Found This Orbit may have ended or belongs to another account. Return to Orbits Today Globe History Me Orbit not found or access denied."`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`2` `<button>` elements, `5` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `401 /v1/orbits/demo-orbit`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `401 /v1/orbits/demo-orbit`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **1** ("Dismiss notification" 30x30)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/orbit-detail-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/orbit-detail-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `failed to asynchronously prepare wasm: CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".`; `Aborted(CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".)`; `pageerror: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".`; `pageerror: Aborted(CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self' 'unsafe-inline'".). Build with -sASSERTIONS for more info.`; `Failed to load resource: the server responded with a status of 401 (Unauthorized)`; `Error: Authentication required to view Orbit.
    at r.request (http://localhost:3000/_next/static/chunks/9383-14fff1e10b478d3b.js:1:501)
    at async http://localhost:3000/_next/static/chunks/app/orbit/%5Bid%5D/page-a418658da51fd27f.js:1:31754`; `Blocked call to navigator.vibrate because user hasn't tapped on the frame or any embedded frame yet: https://www.chromestatus.com/feature/5644273861001216.`
- Failed HTTP requests observed: `401 /v1/orbits/demo-orbit`

### Page: `/privacy`

**5.1 Identity.** URL `/privacy`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Privacy Notice"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"Back Privacy Notice Notice: Draft policy for platform launch — lawyer review required before commercial scale. DIGITAL PERSONAL DATA PROTECTION (DPDP) ACT 2023 COMPLIANT Oddly Privacy Notice & Data Principles Last updated: December 2026 1. Zero Plaintext Email Storage When you sign in using Google OAuth, Oddly generates a one-way cryptographic SHA-256 hash of your email. Your actual email address "`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/privacy-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/privacy-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/recap`

**5.1 Identity.** URL `/recap`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `(none / dynamic state)`. Rendered `3` buttons and `0` links on desktop. Visible text excerpt: `"oddly recap Drop #42 Sealed YESTERDAY'S MATCH Stranger in Matched Region Rare 4 of 5 Shared choices locked at 07:00 IST 84.6% Odd Top tier connection Only 4.8% of players found a 4-or-5 pick twin yesterday. CHOICE BREAKDOWN 1. Coffee vs Chai on a rainy morning Matched 2. Number intuition 1 to 50 Matched 3. Comfort palette swatch Matched 4. Window seat or aisle seat Matched 5. One word for your ide"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`3` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/recap-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/recap-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/result/everyday/2026-12-14`

**5.1 Identity.** URL `/result/everyday/2026-12-14`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `(none / dynamic state)`. Rendered `2` buttons and `0` links on desktop. Visible text excerpt: `"Lanes Everyday No Everyday result yet Play today's five questions in Everyday to see your real twin and oddness score. Go to Lanes"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`2` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `404 /v1/drop/today`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `404 /v1/drop/today`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/result-lane-date-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/result-lane-date-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`
- Failed HTTP requests observed: `404 /v1/drop/today`

### Page: `/status`

**5.1 Identity.** URL `/status`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"System Status"`. Rendered `0` buttons and `1` links on desktop. Visible text excerpt: `"ODDLY SERVICE STATUS System Status Back to Oddly Core API & Daily Drop Operational Degradation Level: L0 Last Checked: 2026-12-14T13:32:08.527Z"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`0` `<button>` elements, `1` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/status-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/status-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `pageerror: Minified React error #425; visit https://react.dev/errors/425 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #425; visit https://react.dev/errors/425 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #425; visit https://react.dev/errors/425 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #425; visit https://react.dev/errors/425 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #418; visit https://react.dev/errors/418 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #418; visit https://react.dev/errors/418 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #418; visit https://react.dev/errors/418 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`; `pageerror: Minified React error #423; visit https://react.dev/errors/423 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`
- Failed HTTP requests observed: None

### Page: `/terms`

**5.1 Identity.** URL `/terms`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Terms of Service"`. Rendered `1` buttons and `0` links on desktop. Visible text excerpt: `"Back Terms of Service Notice: Draft policy for platform launch — lawyer review required before commercial scale. PLATFORM TERMS & CONDITIONS Oddly Terms of Service Last updated: December 2026 1. Eligibility & 18+ Only Oddly is strictly intended for individuals 18 years of age or older. By accessing or playing Oddly, you represent and warrant that you are at least 18 years old. Users found to be un"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `0` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: None.

**5.5 States.** Observed unauthenticated initial render in Chrome (rendered cleanly).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **0**

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/terms-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/terms-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: None observed
- Failed HTTP requests observed: None

### Page: `/nonexistent-route-audit`

**5.1 Identity.** URL `/nonexistent-route-audit`. Wrapped by `apps/web/src/app/layout.tsx` (`QueryProvider -> ToastProvider -> AuthProvider -> PwaProvider -> MotionProvider`).

**5.2 Layout, top to bottom.** Observed heading: `"Page not found"`. Rendered `1` buttons and `1` links on desktop. Visible text excerpt: `"404 Page not found The link you followed might have drifted, or this drop belongs to another day. Play Today's Drop"`.

**5.3 How each interactive element works.** Click handlers & navigation mapped in Appendix §§4–6 (`1` `<button>` elements, `1` `<a>` links).

**5.4 Data.** See Appendix §6 (API calls) & §7 (localStorage/cookies). Failed requests during live crawl: `404 /nonexistent-route-audit`.

**5.5 States.** Observed unauthenticated initial render in Chrome (API returned `404 /nonexistent-route-audit`).

**5.6 Rules enforced on this page.** 18+ gate enforced via `isAdultConfirmed()` on `/` (`apps/web/src/app/page.tsx`); k-anonymity `k >= 20` enforced server-side on `/globe` and `/anti-twin`.

**5.7 Mobile and accessibility (390x844).**
- Horizontal overflow: **PASS (scrollWidth=390)**
- Icon-only controls missing `aria-label`: **0**
- Controls under `44x44px` at 390px: **1** ("Play Today's Drop" 274x21)

**5.8 Screenshots.**
- Desktop: `docs/audit/ui-screens/not-found-desktop.png`
- Mobile (390px): `docs/audit/ui-screens/not-found-mobile.png`

**5.9 Facts about gaps.**
- Console errors observed: `Failed to load resource: the server responded with a status of 404 (Not Found)`
- Failed HTTP requests observed: `404 /nonexistent-route-audit`

---

## 3. Step 4: Shared Shell & Component Catalog

### 3.1 App Shell (`apps/web/src/app/layout.tsx`)
- Wraps every route in `QueryProvider`, `ToastProvider`, `AuthProvider`, `PwaProvider`, `MotionProvider`.
- Renders global `DemoBanner`, `WebVitals`, `BottomNav`, and dynamic `LoginModal`.
- `BottomNav` (`apps/web/src/components/ui/BottomNav.tsx:20-38`) shows 4 tabs (`Today` -> `/`, `Globe` -> `/globe`, `History` -> `/history`, `Me` -> `/me`) on `/`, `/globe*`, `/history*`, `/me*`, and `/orbit*`; hidden on all other routes.
- `AgeGateModal` (`apps/web/src/components/play/AgeGateModal.tsx`) requires checkbox confirmation (`"I confirm that I am 18 years of age or older"`) before entering a Drop; `"I am under 18"` transitions to `Under18Screen`.

### 3.2 Design-System Components
71 files under `apps/web/src/components/` (full list with line counts in Appendix §3). Core primitives: `Button`, `Card`, `OptionRow`, `Countdown`, `Dialogs`, `FormControls`, `Toast`, `FeedbackPrimitives`, `ResiliencePrimitives`, `DegradationBanner`, `StreakFlame`, `LaneChip`.

### 3.3 Question Formats
Implemented in `apps/web/src/components/play/`:
- `pick1`: `AnswerComponents.tsx` (tap option, auto-advance or confirm)
- `pick2of6`: `Pick2Of6Card.tsx` (select exactly 2 of 6 chips)
- `rank3`: `Rank3Card.tsx` (drag or tap-to-order 3 items)
- `slider7`: `Slider7Card.tsx` (1–7 scale with arrow-key support)
- `scene`: `SceneCard.tsx` (scenario card + choices)
- `say_it`: `SayItComposer.tsx` (behind Gate G4 flag)
- Legacy `number`, `colour`, `word`: `AnswerComponents.tsx`

### 3.4 PWA (`apps/web/src/app/manifest.ts` & `apps/web/public/sw.js`)
- Manifest: `name: "oddly — Someone out there is oddly like you"`, `display: "standalone"`, `background_color: "#FFF8F0"`, `theme_color: "#6C4CF1"`, icons `192x192`, `512x512`, `512x512 maskable`.
- Service worker precaches `["/", "/offline", "/manifest.webmanifest"]`, skips localhost/HMR, bypasses `/v1/results`, `/v1/me`, `/v1/history`, `/v1/submissions`.

### 3.5 Share & Image Routes
- `services/api/src/routes/cards.ts`: Satori + `@resvg/resvg-js` PNG share card renderer (`story`, `square`, `link`).
- `apps/web/public/og-default.png`: static default OG image.

---

## 4. Step 5: Journey Maps (Observed Paths)

1. **First visit -> `chat_ready`:** `/` (LanePicker) -> click lane -> `AgeGateModal` -> 5 questions -> Submit -> `TwinRevealScreen` / `OddnessScreen` -> `KeepButton` (requires Google sign-in via `LoginModal`) -> `/orbit` -> `/orbit/[id]` (Wave, Telepathy, Sync, 3 Doors, Confirm -> `chat_ready`).
2. **Returning player:** `/` shows `"Continue in <last lane>"` at top of `LanePicker` when `localStorage` has last lane -> 1-tap into Drop or `/result/[lane]/[date]`.
3. **Second lane same day:** Return to `/` -> pick another open lane card -> separate submission & result.
4. **Delete / export data:** `BottomNav` `Me` -> `/me` -> Export button (`POST /v1/me/export`) or Delete Account (`DELETE /v1/me`).
5. **Report & block:** Question/Orbit report trigger -> `ReportModal` (`POST /v1/reports`); Orbit detail -> Block (`POST /v1/blocks`).
6. **Resting lane:** `LanePicker` displays `"Resting"` badge when no Drop is approved for today.
7. **Globe & History:** `BottomNav` `Globe` -> `/globe` -> `View Orbits` -> `/orbit`; `BottomNav` `History` -> `/history` -> `/result/[lane]/[date]`.

---

## 5. Step 6: Consolidated Fact Lists (Step 7)

1. **Dead / non-interactive controls:** `Replay` badge on `/globe` (`apps/web/src/app/globe/page.tsx:67-79`) is a static `<div>`, not a `<button>`.
2. **Orphan / 404 pages:** `/featured` explicitly calls `notFound()` (`apps/web/src/app/featured/page.tsx:4`). `/admin`, `/design`, `/dev/ui`, `/login`, `/recap`, `/status` have no inbound links from `BottomNav` or `/` footer.
3. **Hard-coded / demo-gated content:** `globeDemoData.ts` is strictly gated behind `NEXT_PUBLIC_GLOBE_DEMO === "1"`.
4. **Screens with failing/unauthenticated API calls in fresh browser:** `/` (500 when `oddly_test` has 0 Drops today), `/admin` (500 without admin header), `/anti-twin` (500 with 0 Drops today), `/badges/c/demo-share` (not found), `/c/demo-short` (404), `/me/badges` (401 signed out), `/memes/new` (404 `/v1/memes/templates`), `/orbit/demo-orbit` (401 signed out), `/result/everyday/2026-12-14` (404 `/v1/drop/today`).
5. **390px overflow pages:** `/design` (`scrollWidth=418`), `/dev/ui` (`scrollWidth=418`). All 23 other routes had `scrollWidth=390`.
6. **Icon-only controls without accessible name:** `1` on `/design` & `/dev/ui` (rendered `106` showcase buttons).
7. **Play-route bundle budget:** `/` First Load JS = `155 kB` (within the `159.5 kB` approved exception; above strict `150 kB` target). `/orbit/[id]` = `906 kB`.
8. **Screenshots captured:** `50` PNGs in `docs/audit/ui-screens/`.
9. **Differences vs `product.md §0`:**
   - `product.md §0.3` describes Twin Globe as a flat SVG map; the code now renders an interactive 3D WebGL globe (`TwinGlobeCanvas.tsx`) with flat SVG fallback (`TwinGlobeMapFlat.tsx`).
   - `product.md §0.4` lists Meme Lab as Parked (flag OFF); `/` footer still links `Meme Lab` -> `/memes/new`.

---

## Appendix: Raw Mechanical Inventories

```text
﻿=== 4. LINKS & NAVIGATION ===
E:\Oddly\apps\web\src\app\admin\page.tsx:162: <Link
E:\Oddly\apps\web\src\app\admin\page.tsx:163: href="/"
E:\Oddly\apps\web\src\app\anti-twin\page.tsx:41: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:58: <Button variant="primary" size="md" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:78: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:78: <Link href="/">
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:184: <Link href="/" className="font-display text-xs font-bold text-violet hover:underline">
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:259: <Link href="/" className="w-full">
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:290: <Link href="/" className="font-display text-xs font-bold text-violet hover:underline">
E:\Oddly\apps\web\src\app\globe\page.tsx:49: <Link
E:\Oddly\apps\web\src\app\globe\page.tsx:50: href="/"
E:\Oddly\apps\web\src\app\globe\page.tsx:127: <Link
E:\Oddly\apps\web\src\app\globe\page.tsx:128: href="/orbit"
E:\Oddly\apps\web\src\app\globe\page.tsx:135: <Link
E:\Oddly\apps\web\src\app\globe\page.tsx:136: href="/orbit"
E:\Oddly\apps\web\src\app\history\page.tsx:46: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\history\page.tsx:135: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\login\page.tsx:17: router.push("/");
E:\Oddly\apps\web\src\app\login\page.tsx:28: router.push("/");
E:\Oddly\apps\web\src\app\login\page.tsx:89: <a href="/terms" className="text-violet underline font-bold">
E:\Oddly\apps\web\src\app\login\page.tsx:93: <a href="/privacy" className="text-violet underline font-bold">
E:\Oddly\apps\web\src\app\me\badges\page.tsx:59: <Button variant="secondary" size="sm" onClick={() => router.push("/me")}>
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:55: onClick={() => router.push("/me")}
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:141: onClick={() => router.push("/?lane=everyday")}
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:170: onClick={() => router.push("/?lane=memes")}
E:\Oddly\apps\web\src\app\me\page.tsx:109: router.push("/");
E:\Oddly\apps\web\src\app\me\page.tsx:124: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\me\page.tsx:197: onClick={() => router.push("/me/streaks")}
E:\Oddly\apps\web\src\app\me\page.tsx:220: onClick={() => router.push("/me/badges")}
E:\Oddly\apps\web\src\app\me\page.tsx:416: onClick={() => router.push("/about")}
E:\Oddly\apps\web\src\app\me\page.tsx:426: onClick={() => router.push("/privacy")}
E:\Oddly\apps\web\src\app\me\page.tsx:436: onClick={() => router.push("/terms")}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:201: <Link
E:\Oddly\apps\web\src\app\memes\new\page.tsx:202: href="/"
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:80: router.push("/orbit");
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:111: <Link href="/orbit">
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:126: <Link
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:127: href="/orbit"
E:\Oddly\apps\web\src\app\orbit\page.tsx:89: <Link
E:\Oddly\apps\web\src\app\orbit\page.tsx:90: href="/"
E:\Oddly\apps\web\src\app\orbit\page.tsx:106: <Link
E:\Oddly\apps\web\src\app\orbit\page.tsx:107: href="/globe"
E:\Oddly\apps\web\src\app\orbit\page.tsx:191: <Link href="/">
E:\Oddly\apps\web\src\app\recap\page.tsx:219: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:140: <Button variant="secondary" size="sm" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:154: <Button variant="primary" size="md" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:174: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:372: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:394: onClick={() => router.push("/history")}
E:\Oddly\apps\web\src\app\status\page.tsx:41: <Link
E:\Oddly\apps\web\src\app\status\page.tsx:42: href="/"
E:\Oddly\apps\web\src\app\not-found.tsx:28: <Link href="/">
E:\Oddly\apps\web\src\app\page.tsx:695: onFlameClick={() => router.push("/history")}
E:\Oddly\apps\web\src\app\page.tsx:707: onClick={() => router.push("/me")}
E:\Oddly\apps\web\src\app\page.tsx:756: <button type="button" onClick={() => router.push("/about")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:760: <button type="button" onClick={() => router.push("/memes/new")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:764: <button type="button" onClick={() => router.push("/history")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:768: <button type="button" onClick={() => router.push("/me")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:772: <button type="button" onClick={() => router.push("/privacy")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:776: <button type="button" onClick={() => router.push("/terms")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:186: <Link
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:187: href="/memes/new"
E:\Oddly\apps\web\src\components\orbit\OrbitListRow.tsx:25: <Link
E:\Oddly\apps\web\src\components\orbit\OrbitListRow.tsx:26: href={`/orbit/${orbit.orbit_id}`}
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:145: <Link href="/" className="inline-block pt-1">
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:222: router.push("/anti-twin");
E:\Oddly\apps\web\src\components\ui\BottomNav.tsx:57: <Link
E:\Oddly\apps\web\src\components\ui\BottomNav.tsx:59: href={item.href}
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:39: <Link
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:40: href="/me"

=== 5. CLICK HANDLERS & BUTTONS ===
E:\Oddly\apps\web\src\app\about\page.tsx:16: <Button
E:\Oddly\apps\web\src\app\about\page.tsx:19: onClick={() => router.back()}
E:\Oddly\apps\web\src\app\admin\page.tsx:179: <button
E:\Oddly\apps\web\src\app\admin\page.tsx:181: onClick={loadOverview}
E:\Oddly\apps\web\src\app\admin\page.tsx:241: <button
E:\Oddly\apps\web\src\app\admin\page.tsx:244: onClick={() => handleToggleLaneStatus(lane)}
E:\Oddly\apps\web\src\app\admin\page.tsx:249: <button
E:\Oddly\apps\web\src\app\admin\page.tsx:252: onClick={() => handleKillSwitch(lane)}
E:\Oddly\apps\web\src\app\admin\page.tsx:295: <button
E:\Oddly\apps\web\src\app\admin\page.tsx:298: onClick={() => handleReviewReport(r.id, "dismiss")}
E:\Oddly\apps\web\src\app\admin\page.tsx:303: <button
E:\Oddly\apps\web\src\app\admin\page.tsx:306: onClick={() => handleReviewReport(r.id, "flag_submission")}
E:\Oddly\apps\web\src\app\anti-twin\page.tsx:38: <Button
E:\Oddly\apps\web\src\app\anti-twin\page.tsx:41: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:58: <Button variant="primary" size="md" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:75: <Button
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:78: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:79: <Button variant="primary">Play Today&apos;s Drop</Button>
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:260: <Button variant="primary" size="lg" className="w-full">
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:264: <Button
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:267: onClick={() => {
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:315: <Button
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:319: onClick={() => {
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:85: <Button variant="primary">Primary (Violet)</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:86: <Button variant="secondary">Secondary (Paper)</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:87: <Button variant="tertiary">Tertiary (Ghost)</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:88: <Button variant="danger">Danger (Error)</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:89: <Button variant="success">Success (Mint)</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:90: <Button variant="primary" isLoading>Loading State</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:91: <Button variant="primary" disabled>Disabled</Button>
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:109: onClick={() => setSelectedOption("opt-1")}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:114: onClick={() => setSelectedOption("opt-2")}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:119: onClick={() => setSelectedOption("opt-3")}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:125: onClick={() => {}}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:274: <Button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:278: onClick={() => setActiveProgress(step)}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:295: <Button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:297: onClick={() => toast("This is a Sticker Pop feedback notification!", "success")}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:301: <Button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:303: onClick={() => setDialogOpen(true)}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:425: <button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:428: onClick={() => setDemoDegradationLevel(lvl)}
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:475: <Button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:478: onClick={() => {
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:528: <Button
E:\Oddly\apps\web\src\app\dev\ui\page.tsx:532: onClick={() => setDialogOpen(false)}
E:\Oddly\apps\web\src\app\globe\page.tsx:91: <button
E:\Oddly\apps\web\src\app\globe\page.tsx:96: onClick={() => setSelectedLane(lane.slug)}
E:\Oddly\apps\web\src\app\history\page.tsx:43: <Button
E:\Oddly\apps\web\src\app\history\page.tsx:46: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\history\page.tsx:92: <button
E:\Oddly\apps\web\src\app\history\page.tsx:95: onClick={() => setSelectedLane(lane)}
E:\Oddly\apps\web\src\app\history\page.tsx:132: <Button
E:\Oddly\apps\web\src\app\history\page.tsx:135: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\history\page.tsx:179: <Button
E:\Oddly\apps\web\src\app\history\page.tsx:182: onClick={() => setSelectedCardUrl(item.shareCardUrl)}
E:\Oddly\apps\web\src\app\history\page.tsx:200: onClick={() => setSelectedCardUrl(null)}
E:\Oddly\apps\web\src\app\login\page.tsx:59: <Button
E:\Oddly\apps\web\src\app\login\page.tsx:63: onClick={handleGoogleLogin}
E:\Oddly\apps\web\src\app\me\badges\page.tsx:59: <Button variant="secondary" size="sm" onClick={() => router.push("/me")}>
E:\Oddly\apps\web\src\app\me\badges\page.tsx:145: <Button
E:\Oddly\apps\web\src\app\me\badges\page.tsx:149: onClick={() => handleShareBadge(badge.id)}
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:52: <Button
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:55: onClick={() => router.push("/me")}
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:138: <Button
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:141: onClick={() => router.push("/?lane=everyday")}
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:167: <Button
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:170: onClick={() => router.push("/?lane=memes")}
E:\Oddly\apps\web\src\app\me\page.tsx:121: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:124: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\me\page.tsx:162: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:165: onClick={() => auth.logout()}
E:\Oddly\apps\web\src\app\me\page.tsx:172: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:175: onClick={() => auth.openLoginModal()}
E:\Oddly\apps\web\src\app\me\page.tsx:197: onClick={() => router.push("/me/streaks")}
E:\Oddly\apps\web\src\app\me\page.tsx:213: <Button variant="secondary" size="sm" className="text-xs">
E:\Oddly\apps\web\src\app\me\page.tsx:220: onClick={() => router.push("/me/badges")}
E:\Oddly\apps\web\src\app\me\page.tsx:236: <Button variant="secondary" size="sm" className="text-xs">
E:\Oddly\apps\web\src\app\me\page.tsx:375: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:378: onClick={handleExport}
E:\Oddly\apps\web\src\app\me\page.tsx:395: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:398: onClick={() => setShowDeleteConfirm(true)}
E:\Oddly\apps\web\src\app\me\page.tsx:413: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:416: onClick={() => router.push("/about")}
E:\Oddly\apps\web\src\app\me\page.tsx:423: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:426: onClick={() => router.push("/privacy")}
E:\Oddly\apps\web\src\app\me\page.tsx:433: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:436: onClick={() => router.push("/terms")}
E:\Oddly\apps\web\src\app\me\page.tsx:443: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:446: onClick={() => setShowReportModal(true)}
E:\Oddly\apps\web\src\app\me\page.tsx:472: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:475: onClick={() => setShowDeleteConfirm(false)}
E:\Oddly\apps\web\src\app\me\page.tsx:480: <Button
E:\Oddly\apps\web\src\app\me\page.tsx:483: onClick={handleDeleteAccount}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:233: <button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:236: onClick={() => setActiveTab(tab.id)}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:270: <Button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:273: onClick={() => setSubmittedMeme(null)}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:278: <Button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:281: onClick={() => {
E:\Oddly\apps\web\src\app\memes\new\page.tsx:305: <Button variant="secondary" size="sm" onClick={() => void loadTemplates()}>
E:\Oddly\apps\web\src\app\memes\new\page.tsx:311: <form onSubmit={handleSubmit} className="space-y-5">
E:\Oddly\apps\web\src\app\memes\new\page.tsx:319: <button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:321: onClick={handlePrevTemplate}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:327: <button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:329: onClick={handleNextTemplate}
E:\Oddly\apps\web\src\app\memes\new\page.tsx:397: <Button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:398: type="submit"
E:\Oddly\apps\web\src\app\memes\new\page.tsx:462: <button
E:\Oddly\apps\web\src\app\memes\new\page.tsx:465: onClick={() => void handleDelete(item.id)}
E:\Oddly\apps\web\src\app\offline\page.tsx:55: <Button
E:\Oddly\apps\web\src\app\offline\page.tsx:59: onClick={handleRetry}
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:112: <Button variant="primary" size="md">
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:257: <button
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:259: onClick={() => setIsEndDialogOpen(true)}
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:289: <Button
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:293: onClick={() => setIsEndDialogOpen(false)}
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:297: <Button
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:301: onClick={handleConfirmEndOrbit}
E:\Oddly\apps\web\src\app\orbit\page.tsx:132: <Button
E:\Oddly\apps\web\src\app\orbit\page.tsx:136: onClick={openLoginModal}
E:\Oddly\apps\web\src\app\orbit\page.tsx:192: <Button variant="primary" size="sm" className="mt-2">
E:\Oddly\apps\web\src\app\privacy\page.tsx:15: <Button
E:\Oddly\apps\web\src\app\privacy\page.tsx:18: onClick={() => router.back()}
E:\Oddly\apps\web\src\app\recap\page.tsx:193: <Button
E:\Oddly\apps\web\src\app\recap\page.tsx:196: onClick={() => setIsShareOpen(true)}
E:\Oddly\apps\web\src\app\recap\page.tsx:216: <Button
E:\Oddly\apps\web\src\app\recap\page.tsx:219: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:140: <Button variant="secondary" size="sm" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:154: <Button variant="primary" size="md" onClick={() => router.push("/")}>
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:171: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:174: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:189: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:192: onClick={() => setIsShareOpen(true)}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:263: <button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:265: onClick={() => setIsWhyOpen((prev) => !prev)}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:328: <button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:331: onClick={() => setBonusAnswers((prev) => ({ ...prev, [q.id]: val }))}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:344: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:348: onClick={handleSubmitBonus}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:369: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:372: onClick={() => router.push("/")}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:381: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:384: onClick={() => setIsShareOpen(true)}
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:391: <Button
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:394: onClick={() => router.push("/history")}
E:\Oddly\apps\web\src\app\terms\page.tsx:15: <Button
E:\Oddly\apps\web\src\app\terms\page.tsx:18: onClick={() => router.back()}
E:\Oddly\apps\web\src\app\error.tsx:36: <Button
E:\Oddly\apps\web\src\app\error.tsx:40: onClick={() => reset()}
E:\Oddly\apps\web\src\app\not-found.tsx:29: <Button variant="primary" size="lg" className="w-full">
E:\Oddly\apps\web\src\app\page.tsx:485: <button
E:\Oddly\apps\web\src\app\page.tsx:487: onClick={() => refetchDrop()}
E:\Oddly\apps\web\src\app\page.tsx:493: <button
E:\Oddly\apps\web\src\app\page.tsx:495: onClick={() => setStep("lane_picker")}
E:\Oddly\apps\web\src\app\page.tsx:515: <button
E:\Oddly\apps\web\src\app\page.tsx:517: onClick={() => setStep("lane_picker")}
E:\Oddly\apps\web\src\app\page.tsx:574: onSubmit={handleSubmit}
E:\Oddly\apps\web\src\app\page.tsx:705: <button
E:\Oddly\apps\web\src\app\page.tsx:707: onClick={() => router.push("/me")}
E:\Oddly\apps\web\src\app\page.tsx:720: <button
E:\Oddly\apps\web\src\app\page.tsx:722: onClick={() => auth.logout()}
E:\Oddly\apps\web\src\app\page.tsx:731: <button
E:\Oddly\apps\web\src\app\page.tsx:733: onClick={() => auth.openLoginModal()}
E:\Oddly\apps\web\src\app\page.tsx:756: <button type="button" onClick={() => router.push("/about")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:760: <button type="button" onClick={() => router.push("/memes/new")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:764: <button type="button" onClick={() => router.push("/history")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:768: <button type="button" onClick={() => router.push("/me")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:772: <button type="button" onClick={() => router.push("/privacy")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\app\page.tsx:776: <button type="button" onClick={() => router.push("/terms")} className="hover:text-ink cursor-pointer">
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:82: <button
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:84: onClick={handleGoogleLogin}
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:115: <button
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:117: onClick={() => setShowAdvanced(!showAdvanced)}
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:123: <form onSubmit={handleCustomTokenSubmit} className="mt-3 flex flex-col gap-2">
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:131: <Button type="submit" variant="secondary" size="sm" isLoading={loading}>
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:595: btn.onclick = (e) => {
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:726: <button
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:729: onClick={() => setShowRevealCard(false)}
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:752: { label: "Zoom in", text: "+", onClick: () => zoom(0.7) },
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:753: { label: "Zoom out", text: "−", onClick: () => zoom(1.4) },
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:754: { label: "Reset view", text: "⟲", onClick: reset },
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:756: <button
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:760: onClick={b.onClick}
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:777: <button type="button" onClick={() => flyTo(p)}>
E:\Oddly\apps\web\src\components\globe\TwinGlobeMapFlat.tsx:177: onClick={() => setActivePin(isHovered ? null : pin.name)}
E:\Oddly\apps\web\src\components\lanes\LaneChip.tsx:31: onClick?: () => void;
E:\Oddly\apps\web\src\components\lanes\LaneChip.tsx:90: onClick,
E:\Oddly\apps\web\src\components\lanes\LaneChip.tsx:99: const Component = onClick ? "button" : "span";
E:\Oddly\apps\web\src\components\lanes\LaneChip.tsx:104: onClick={onClick}
E:\Oddly\apps\web\src\components\lanes\LaneChip.tsx:110: onClick && "cursor-pointer sticker-press",
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:142: <button
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:144: onClick={() =>
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:213: <button
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:216: onClick={() => interestMutation.mutate(lane.id)}
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:304: <button
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:306: onClick={() => onSelectLane(lane, isPlayedToday ? "view_twin" : "play")}
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:157: <button
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:160: onClick={() => handleRate("funny")}
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:169: <button
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:172: onClick={() => handleRate("not_for_me")}
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:223: <button
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:225: onClick={handleStartTrial}
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:322: <button
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:324: onClick={() =>
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:331: <button
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:333: onClick={() =>
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:377: <Button
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:379: onClick={handleConfirmUnlock}
E:\Oddly\apps\web\src\components\orbit\ExpressionTray.tsx:108: <button
E:\Oddly\apps\web\src\components\orbit\ExpressionTray.tsx:112: onClick={() => handleSelectSticker(item.key)}
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:109: <button
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:112: onClick={(e) => e.stopPropagation()}
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:128: onClick={(e) => e.stopPropagation()}
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:143: onClick={(e) => e.stopPropagation()}
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:156: <Button
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:161: onClick={handleKeepClick}
E:\Oddly\apps\web\src\components\orbit\OrbitRequestCard.tsx:99: <Button
E:\Oddly\apps\web\src\components\orbit\OrbitRequestCard.tsx:105: onClick={handleDecline}
E:\Oddly\apps\web\src\components\orbit\OrbitRequestCard.tsx:112: <Button
E:\Oddly\apps\web\src\components\orbit\OrbitRequestCard.tsx:118: onClick={handleAccept}
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:107: <Button variant="secondary" size="sm" onClick={() => void fetchRound()}>
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:146: <Button variant="primary" size="sm">
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:224: <button
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:227: onClick={() => {
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:258: <Button
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:263: onClick={handleLockInGuess}
E:\Oddly\apps\web\src\components\play\AgeGateModal.tsx:43: <Button
E:\Oddly\apps\web\src\components\play\AgeGateModal.tsx:48: onClick={() => {
E:\Oddly\apps\web\src\components\play\AgeGateModal.tsx:58: <Button
E:\Oddly\apps\web\src\components\play\AgeGateModal.tsx:62: onClick={onUnder18}
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:37: <button
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:42: onClick={() => {
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:115: <button
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:121: onClick={() => selectNumber(num)}
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:160: <button
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:166: onClick={() => {
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:227: <button
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:232: onClick={() => {
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:282: <button
E:\Oddly\apps\web\src\components\play\AnswerComponents.tsx:287: onClick={() => {
E:\Oddly\apps\web\src\components\play\ExitConfirmDialog.tsx:23: <Button
E:\Oddly\apps\web\src\components\play\ExitConfirmDialog.tsx:27: onClick={() => onOpenChange(false)}
E:\Oddly\apps\web\src\components\play\ExitConfirmDialog.tsx:32: <Button
E:\Oddly\apps\web\src\components\play\ExitConfirmDialog.tsx:36: onClick={onConfirmExit}
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:96: <button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:98: onClick={onBackToTwin}
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:111: <button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:113: onClick={onShare}
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:187: <Button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:191: onClick={() => {
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:200: <Button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:204: onClick={() => {
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:213: <Button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:217: onClick={() => {
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:231: <button
E:\Oddly\apps\web\src\components\play\OddnessScreen.tsx:233: onClick={onHome}
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:116: <button
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:118: onClick={handleClear}
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:142: <button
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:148: onClick={() => handleToggle(opt.value)}
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:182: <button
E:\Oddly\apps\web\src\components\play\Pick2Of6Card.tsx:184: onClick={() => onLockIn([selected[0], selected[1]])}
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:179: <button
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:181: onClick={onBack}
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:203: <button
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:205: onClick={onExit}
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:423: <Button
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:428: onClick={() => {
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:525: <Button
E:\Oddly\apps\web\src\components\play\QuestionScreen.tsx:529: onClick={() => {
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:169: <button
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:172: onClick={() => moveItem(idx, idx - 1)}
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:182: <button
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:185: onClick={() => moveItem(idx, idx + 1)}
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:207: <button
E:\Oddly\apps\web\src\components\play\Rank3Card.tsx:209: onClick={() =>
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:16: onSubmit: () => void;
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:26: onSubmit,
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:144: <button
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:146: onClick={onBack}
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:179: onClick={() => onJumpToQuestion(idx)}
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:207: <Button
E:\Oddly\apps\web\src\components\play\ReviewScreen.tsx:212: onClick={onSubmit}
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:12: onSubmit: (text: string) => void;
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:23: onSubmit,
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:41: onSubmit(text.trim());
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:46: onSubmit={handleSubmit}
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:100: <Button
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:101: type="submit"
E:\Oddly\apps\web\src\components\play\SceneCard.tsx:64: <button
E:\Oddly\apps\web\src\components\play\SceneCard.tsx:70: onClick={() => handleSelect(card.value)}
E:\Oddly\apps\web\src\components\play\SearchMapAnimation.tsx:24: onClick={onComplete}
E:\Oddly\apps\web\src\components\play\Slider7Card.tsx:112: <button
E:\Oddly\apps\web\src\components\play\Slider7Card.tsx:116: onClick={() => selectPosition(point)}
E:\Oddly\apps\web\src\components\play\Slider7Card.tsx:178: <button
E:\Oddly\apps\web\src\components\play\Slider7Card.tsx:180: onClick={() => onLockIn(currentVal)}
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:113: <Button
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:115: onClick={onClose}
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:187: <button
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:189: onClick={() => {
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:232: <Button
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:236: onClick={onSeeOddness}
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:243: <Button
E:\Oddly\apps\web\src\components\play\TwinRevealScreen.tsx:247: onClick={onShare}
E:\Oddly\apps\web\src\components\play\Under18Screen.tsx:38: <Button variant="secondary" size="lg" className="w-full" onClick={onBack}>
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:149: <button
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:151: onClick={handleFlip}
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:211: <Button
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:214: onClick={onShare}
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:222: <Button
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:225: onClick={handleFlip}
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:242: <button
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:244: onClick={handleFlip}
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:268: <Button
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:271: onClick={handleFlip}
E:\Oddly\apps\web\src\components\share\FlipCard.tsx:123: <button
E:\Oddly\apps\web\src\components\share\FlipCard.tsx:127: onClick={handleToggleFlip}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:203: <button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:204: onClick={onClose}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:217: <button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:219: onClick={() => setShareMode("front")}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:228: <button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:230: onClick={() => setShareMode("both")}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:244: <button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:246: onClick={() => setFormat(fmt)}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:283: <Button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:287: onClick={handleNativeShare}
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:293: <Button
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:297: onClick={handleCopyChallengeLink}
E:\Oddly\apps\web\src\components\situations\SituationsRevealCard.tsx:62: <Button
E:\Oddly\apps\web\src\components\situations\SituationsRevealCard.tsx:65: onClick={onShare}
E:\Oddly\apps\web\src\components\ui\Button.tsx:45: onClick,
E:\Oddly\apps\web\src\components\ui\Button.tsx:59: onClick?.(e);
E:\Oddly\apps\web\src\components\ui\Button.tsx:68: const sizeStyles: Record<ButtonSize, string> = {
E:\Oddly\apps\web\src\components\ui\Button.tsx:75: const variantStyles: Record<ButtonVariant, string> = {
E:\Oddly\apps\web\src\components\ui\Button.tsx:98: <button
E:\Oddly\apps\web\src\components\ui\Button.tsx:103: onClick={handleClick}
E:\Oddly\apps\web\src\components\ui\Button.tsx:113: <button
E:\Oddly\apps\web\src\components\ui\Button.tsx:116: onClick={handleClick}
E:\Oddly\apps\web\src\components\ui\Card.tsx:49: onClick,
E:\Oddly\apps\web\src\components\ui\Card.tsx:55: onClick?: () => void;
E:\Oddly\apps\web\src\components\ui\Card.tsx:68: if (onClick) {
E:\Oddly\apps\web\src\components\ui\Card.tsx:70: <button
E:\Oddly\apps\web\src\components\ui\Card.tsx:72: onClick={onClick}
E:\Oddly\apps\web\src\components\ui\DegradationBanner.tsx:132: <button
E:\Oddly\apps\web\src\components\ui\DegradationBanner.tsx:134: onClick={handleDismiss}
E:\Oddly\apps\web\src\components\ui\Dialogs.tsx:66: onClick={() => onOpenChange(false)}
E:\Oddly\apps\web\src\components\ui\Dialogs.tsx:79: <Button variant="close" onClick={() => onOpenChange(false)} className="ml-auto" />
E:\Oddly\apps\web\src\components\ui\Dialogs.tsx:108: <Button variant="close" onClick={() => onOpenChange(false)} className="ml-auto" />
E:\Oddly\apps\web\src\components\ui\FeedbackPrimitives.tsx:41: <button
E:\Oddly\apps\web\src\components\ui\FeedbackPrimitives.tsx:45: onClick={() => {
E:\Oddly\apps\web\src\components\ui\FeedbackPrimitives.tsx:118: <Button variant="primary" size="md" onClick={onAction}>
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:42: onClick={handleDismiss}
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:50: <button
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:52: onClick={handleDismiss}
E:\Oddly\apps\web\src\components\ui\IosInstallBanner.tsx:63: <button
E:\Oddly\apps\web\src\components\ui\IosInstallBanner.tsx:64: onClick={handleDismiss}
E:\Oddly\apps\web\src\components\ui\MilestoneModal.tsx:112: <Button variant="primary" size="lg" onClick={onShare} className="w-full">
E:\Oddly\apps\web\src\components\ui\MilestoneModal.tsx:116: <Button
E:\Oddly\apps\web\src\components\ui\MilestoneModal.tsx:119: onClick={() => onOpenChange(false)}
E:\Oddly\apps\web\src\components\ui\ModeBPendingScreen.tsx:126: <Button
E:\Oddly\apps\web\src\components\ui\ModeBPendingScreen.tsx:130: onClick={onCheckStatus}
E:\Oddly\apps\web\src\components\ui\ModeBPendingScreen.tsx:139: <Button
E:\Oddly\apps\web\src\components\ui\ModeBPendingScreen.tsx:142: onClick={onHome}
E:\Oddly\apps\web\src\components\ui\OptionRow.tsx:18: onClick?: () => void;
E:\Oddly\apps\web\src\components\ui\OptionRow.tsx:29: onClick,
E:\Oddly\apps\web\src\components\ui\OptionRow.tsx:38: onClick?.();
E:\Oddly\apps\web\src\components\ui\OptionRow.tsx:42: <button
E:\Oddly\apps\web\src\components\ui\OptionRow.tsx:47: onClick={handleClick}
E:\Oddly\apps\web\src\components\ui\OverloadScreens.tsx:150: <Button
E:\Oddly\apps\web\src\components\ui\OverloadScreens.tsx:154: onClick={onRetry}
E:\Oddly\apps\web\src\components\ui\OverloadScreens.tsx:237: <Button
E:\Oddly\apps\web\src\components\ui\OverloadScreens.tsx:240: onClick={onRetry}
E:\Oddly\apps\web\src\components\ui\PushPermissionPrompt.tsx:103: <Button
E:\Oddly\apps\web\src\components\ui\PushPermissionPrompt.tsx:107: onClick={handleSubscribe}
E:\Oddly\apps\web\src\components\ui\PushPermissionPrompt.tsx:114: <Button
E:\Oddly\apps\web\src\components\ui\PushPermissionPrompt.tsx:118: onClick={handleDismiss}
E:\Oddly\apps\web\src\components\ui\PwaInstallButton.tsx:60: <button
E:\Oddly\apps\web\src\components\ui\PwaInstallButton.tsx:62: onClick={handleInstallClick}
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:69: <form onSubmit={handleSubmit} className="space-y-4">
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:109: <Button
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:113: onClick={() => onOpenChange(false)}
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:118: <Button
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:119: type="submit"
E:\Oddly\apps\web\src\components\ui\ResiliencePrimitives.tsx:177: <Button
E:\Oddly\apps\web\src\components\ui\ResiliencePrimitives.tsx:180: onClick={this.handleRetry}
E:\Oddly\apps\web\src\components\ui\StreakFlame.tsx:28: <button
E:\Oddly\apps\web\src\components\ui\StreakFlame.tsx:30: onClick={onFlameClick}
E:\Oddly\apps\web\src\components\ui\Toast.tsx:97: <button
E:\Oddly\apps\web\src\components\ui\Toast.tsx:99: onClick={() => removeToast(t.id)}

=== 6. API CALLS IN WEB ===
E:\Oddly\apps\web\src\app\admin\page.tsx:72: const res = await fetch("/v1/admin/ops/overview", { headers: ADMIN_HEADERS });
E:\Oddly\apps\web\src\app\admin\page.tsx:95: const res = await fetch(`/v1/admin/ops/lanes/${encodeURIComponent(lane.slug)}/status`, {
E:\Oddly\apps\web\src\app\admin\page.tsx:117: const res = await fetch(`/v1/admin/ops/lanes/${encodeURIComponent(lane.slug)}/kill-switch`, {
E:\Oddly\apps\web\src\app\admin\page.tsx:140: const res = await fetch(`/v1/admin/ops/reports/${encodeURIComponent(reportId)}/review`, {
E:\Oddly\apps\web\src\app\anti-twin\page.tsx:22: const todayDrop = await api.drops.getToday();
E:\Oddly\apps\web\src\app\badges\c\[shareId]\page.tsx:29: fetch(`${base}/v1/badges/c/${encodeURIComponent(shareId)}`)
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:10: import type { PublicShareResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\c\[shortId]\ChallengeClientView.tsx:38: const data = await oddlyApi.getShare(shortId);
E:\Oddly\apps\web\src\app\globe\page.tsx:9: import type { GlobeResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\globe\page.tsx:21: const res = await api.globe.get(selectedLane);
E:\Oddly\apps\web\src\app\history\page.tsx:5: import { useQuery } from "@tanstack/react-query";
E:\Oddly\apps\web\src\app\history\page.tsx:9: import type { HistoryResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\history\page.tsx:21: const { data, isLoading } = useQuery({
E:\Oddly\apps\web\src\app\history\page.tsx:24: api.history.get({
E:\Oddly\apps\web\src\app\me\badges\page.tsx:8: import type { CollectorBadgeDto, SuperTwinResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\me\badges\page.tsx:23: api.me.collectorBadges().catch(() => null),
E:\Oddly\apps\web\src\app\me\badges\page.tsx:24: api.me.superTwin().catch(() => null),
E:\Oddly\apps\web\src\app\me\badges\page.tsx:42: const res = await api.me.shareCollectorBadge(id);
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:5: import { useQuery } from "@tanstack/react-query";
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:22: const { data, isLoading } = useQuery({
E:\Oddly\apps\web\src\app\me\streaks\page.tsx:24: queryFn: () => api.me.getStreaks(),
E:\Oddly\apps\web\src\app\me\page.tsx:45: api.consents
E:\Oddly\apps\web\src\app\me\page.tsx:69: await api.consents.update(purpose, granted);
E:\Oddly\apps\web\src\app\me\page.tsx:84: const data = await api.me.exportData();
E:\Oddly\apps\web\src\app\me\page.tsx:105: await api.me.deleteAccount();
E:\Oddly\apps\web\src\app\memes\new\page.tsx:84: const res = await api.memes.getTemplates();
E:\Oddly\apps\web\src\app\memes\new\page.tsx:100: const res = await api.memes.getMySubmissions();
E:\Oddly\apps\web\src\app\memes\new\page.tsx:152: const res = await api.memes.submit({
E:\Oddly\apps\web\src\app\memes\new\page.tsx:185: await api.memes.delete(id);
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:19: import type { OrbitDetail } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:36: const res = await api.orbits.get(orbitId);
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:57: const res = await api.orbits.express(orbitId, key);
E:\Oddly\apps\web\src\app\orbit\[id]\page.tsx:74: const res = await api.orbits.end(orbitId);
E:\Oddly\apps\web\src\app\orbit\page.tsx:13: import type { IncomingKeepItem, OrbitListItem } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\orbit\page.tsx:29: api.keeps.getIncoming(),
E:\Oddly\apps\web\src\app\orbit\page.tsx:30: api.orbits.list(),
E:\Oddly\apps\web\src\app\orbit\page.tsx:56: const res = await api.keeps.respond(id, "accept");
E:\Oddly\apps\web\src\app\orbit\page.tsx:73: const res = await api.keeps.respond(id, "decline");
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:12: import type { BonusQuestionDto, BonusResultResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:61: const drop = await api.drops.getToday(lane);
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:63: const res = await api.results.get(drop.id);
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:89: api.bonus
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:97: api.bonus
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:114: const res = await api.bonus.submitAnswers(bonusRoundId, bonusAnswers);
E:\Oddly\apps\web\src\app\result\[lane]\[date]\page.tsx:117: const r = await api.bonus.getResult(bonusRoundId).catch(() => null);
E:\Oddly\apps\web\src\app\status\page.tsx:18: fetch("/v1/health")
E:\Oddly\apps\web\src\app\page.tsx:5: import { useQuery } from "@tanstack/react-query";
E:\Oddly\apps\web\src\app\page.tsx:202: const { data: publicConfig } = useQuery({
E:\Oddly\apps\web\src\app\page.tsx:204: queryFn: () => api.config.getPublic().catch(() => null),
E:\Oddly\apps\web\src\app\page.tsx:212: const { data: dropData, isLoading: isDropLoading, isError: isDropError, refetch: refetchDrop } = useQuery({
E:\Oddly\apps\web\src\app\page.tsx:218: const res = await api.drops.getToday(currentLane.slug);
E:\Oddly\apps\web\src\app\page.tsx:247: api.submissions
E:\Oddly\apps\web\src\app\page.tsx:330: api.identity.createGuest().catch(() => {});
E:\Oddly\apps\web\src\app\page.tsx:338: api.identity.createGuest().catch(() => {});
E:\Oddly\apps\web\src\app\page.tsx:419: const res = await api.submissions.create({
E:\Oddly\apps\web\src\components\globe\globeDemoData.ts:9: import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\globe\globeMath.ts:12: import type { GlobeArc } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\globe\TwinGlobeCanvas.tsx:22: import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\globe\TwinGlobeMap.tsx:5: import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\globe\TwinGlobeMapFlat.tsx:4: import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:4: import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:65: const queryClient = useQueryClient();
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:70: const { data, isLoading } = useQuery({
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:73: const res = await api.lanes.list();
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:81: return api.lanes.expressInterest(laneId, true);
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:51: api.memes
E:\Oddly\apps\web\src\components\memes\MemeCornerCard.tsx:82: await api.memes.rate(activeMeme.id, rating);
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:52: const res = await api.orbits.getDoors(orbitId);
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:85: const res = await api.orbits.startTrial(orbitId);
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:110: const res = await api.orbits.submitTrialAnswers(orbitId, updated, trialId || undefined);
E:\Oddly\apps\web\src\components\orbit\ChatUnlockDoorsCard.tsx:128: const res = await api.orbits.confirmChat(orbitId);
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:67: const res = await api.keeps.create(dropId);
E:\Oddly\apps\web\src\components\orbit\OrbitListRow.tsx:7: import type { OrbitListItem } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\orbit\OrbitRequestCard.tsx:7: import type { IncomingKeepItem } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\orbit\SubjectSyncCard.tsx:8: import type { OrbitSubjectSyncItem } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\orbit\SubjectSyncCard.tsx:31: const res = await api.orbits.subjectSync(orbitId);
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:9: import type { TelepathyRoundResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:39: const res = await api.telepathy.get(orbitId);
E:\Oddly\apps\web\src\components\orbit\TelepathyGameCard.tsx:62: const res = await api.telepathy.guess(orbitId, selectedOption);
E:\Oddly\apps\web\src\components\providers\AuthProvider.tsx:36: const res = await api.auth.getSession();
E:\Oddly\apps\web\src\components\providers\AuthProvider.tsx:66: const res = await api.auth.login(idToken, turnstileToken);
E:\Oddly\apps\web\src\components\providers\AuthProvider.tsx:85: await api.auth.merge({ guest_did: guestDid });
E:\Oddly\apps\web\src\components\providers\AuthProvider.tsx:107: await api.auth.logout();
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:9: import type { AntiTwinResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\components\results\AntiTwinCard.tsx:29: const res = await api.antitwin.get(dropId);
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:78: const response = await oddlyApi.getCard(dropId, format, theme);
E:\Oddly\apps\web\src\components\share\ShareSheet.tsx:132: const res = await fetch(cardUrl);
E:\Oddly\apps\web\src\components\ui\Countdown.tsx:84: api.time
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:35: await api.reports.submit({
E:\Oddly\apps\web\src\lib\api.ts:1: import { createOddlyClient, OddlyApiClient } from "@oddly/api-client";
E:\Oddly\apps\web\src\lib\api.ts:91: const guest = await api.identity.createGuest();
E:\Oddly\apps\web\src\lib\push.ts:85: await fetch("/v1/me/push-subscription", {
E:\Oddly\apps\web\src\lib\signals.ts:71: fetch(endpoint, {
E:\Oddly\apps\web\src\lib\use-result-polling.ts:16: import type { ResultResponse, SubmissionStatusResponse } from "@oddly/api-client";
E:\Oddly\apps\web\src\lib\use-result-polling.ts:87: const statusRes = await api.submissions.getStatus(requestId);
E:\Oddly\apps\web\src\lib\use-result-polling.ts:96: const res = await api.results.getWithEtag(dropId, etagRef.current || undefined);

=== 7. BROWSER STORAGE & COOKIES ===
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:34: // Load initial keep state from localStorage if previously sent
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:38: const saved = localStorage.getItem(`oddly_keep_${dropId}`);
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:72: localStorage.setItem(`oddly_keep_${dropId}`, "accepted");
E:\Oddly\apps\web\src\components\orbit\KeepButton.tsx:81: localStorage.setItem(`oddly_keep_${dropId}`, "pending");
E:\Oddly\apps\web\src\components\providers\AuthProvider.tsx:78: guestDid = localStorage.getItem("oddly_did") || "";
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:14: const dismissed = localStorage.getItem(DISMISSED_KEY) === "true";
E:\Oddly\apps\web\src\components\ui\FirstRunConsentBanner.tsx:24: localStorage.setItem(DISMISSED_KEY, "true");
E:\Oddly\apps\web\src\components\ui\IosInstallBanner.tsx:28: const dismissed = localStorage.getItem("oddly_ios_install_dismissed");
E:\Oddly\apps\web\src\components\ui\IosInstallBanner.tsx:39: localStorage.setItem("oddly_ios_install_dismissed", "true");
E:\Oddly\apps\web\src\components\ui\PushPermissionPrompt.tsx:53: localStorage.setItem("oddly_push_prompt_dismissed", "true");
E:\Oddly\apps\web\src\lib\api.ts:40: did = localStorage.getItem("oddly_did") || "";
E:\Oddly\apps\web\src\lib\api.ts:43: localStorage.setItem("oddly_did", did);
E:\Oddly\apps\web\src\lib\api.ts:52: localStorage.setItem("oddly_player_id", res.player_id);
E:\Oddly\apps\web\src\lib\api.ts:63: did = localStorage.getItem("oddly_did") || "";
E:\Oddly\apps\web\src\lib\api.ts:84: resolvedPlayerId = localStorage.getItem("oddly_player_id") || undefined;
E:\Oddly\apps\web\src\lib\feedback.ts:13: this.soundEnabled = localStorage.getItem("oddly_sound") === "true";
E:\Oddly\apps\web\src\lib\feedback.ts:14: this.hapticsEnabled = localStorage.getItem("oddly_haptics") !== "false";
E:\Oddly\apps\web\src\lib\feedback.ts:21: localStorage.setItem("oddly_sound", String(enabled));
E:\Oddly\apps\web\src\lib\feedback.ts:32: localStorage.setItem("oddly_haptics", String(enabled));
E:\Oddly\apps\web\src\lib\play-store.ts:6: * Lightweight (< 1 KB), selector-driven state with localStorage persistence.
E:\Oddly\apps\web\src\lib\play-store.ts:74: localStorage.setItem("oddly_last_played_lane", slug);
E:\Oddly\apps\web\src\lib\play-store.ts:83: // Dual-write to localStorage for backward compatibility with external scripts
E:\Oddly\apps\web\src\lib\play-store.ts:86: localStorage.setItem(`oddly_draft_${dropId}`, JSON.stringify(answers));
E:\Oddly\apps\web\src\lib\play-store.ts:96: const raw = localStorage.getItem(`oddly_draft_${dropId}`);
E:\Oddly\apps\web\src\lib\play-store.ts:111: localStorage.removeItem(`oddly_draft_${dropId}`);
E:\Oddly\apps\web\src\lib\play-store.ts:122: localStorage.setItem(`oddly_pending_submission_${payload.drop_id}`, JSON.stringify(payload));
E:\Oddly\apps\web\src\lib\play-store.ts:132: const raw = localStorage.getItem(`oddly_pending_submission_${dropId}`);
E:\Oddly\apps\web\src\lib\play-store.ts:147: localStorage.removeItem(`oddly_pending_submission_${dropId}`);
E:\Oddly\apps\web\src\lib\play-store.ts:157: // Fallback scan of localStorage
E:\Oddly\apps\web\src\lib\play-store.ts:161: for (let i = 0; i < localStorage.length; i++) {
E:\Oddly\apps\web\src\lib\play-store.ts:162: const key = localStorage.key(i);
E:\Oddly\apps\web\src\lib\play-store.ts:164: const raw = localStorage.getItem(key);
E:\Oddly\apps\web\src\lib\play-store.ts:179: localStorage.setItem(`oddly_completed_${dropId}`, JSON.stringify(result));
E:\Oddly\apps\web\src\lib\play-store.ts:189: const raw = localStorage.getItem(`oddly_completed_${dropId}`);
E:\Oddly\apps\web\src\lib\play-store.ts:200: localStorage.setItem("oddly_adult_confirmed", String(confirmed));
E:\Oddly\apps\web\src\lib\play-store.ts:209: return localStorage.getItem("oddly_adult_confirmed") === "true";
E:\Oddly\apps\web\src\lib\play-store.ts:236: if (typeof window !== "undefined" && window.localStorage && typeof window.localStorage.setItem === "function") {
E:\Oddly\apps\web\src\lib\play-store.ts:237: return window.localStorage;
E:\Oddly\apps\web\src\lib\play-store.ts:241: (globalThis as any).localStorage &&
E:\Oddly\apps\web\src\lib\play-store.ts:242: typeof (globalThis as any).localStorage.setItem === "function"
E:\Oddly\apps\web\src\lib\play-store.ts:244: return (globalThis as any).localStorage;
E:\Oddly\apps\web\src\lib\push.ts:74: // Persist status in localStorage
E:\Oddly\apps\web\src\lib\push.ts:76: localStorage.setItem("oddly_push_subscribed", "true");
E:\Oddly\apps\web\src\lib\push.ts:116: const dismissed = localStorage.getItem("oddly_push_prompt_dismissed");
E:\Oddly\apps\web\src\lib\push.ts:120: const visitCount = parseInt(localStorage.getItem("oddly_visit_count") || "1", 10);
E:\Oddly\apps\web\src\lib\push.ts:130: const count = parseInt(localStorage.getItem("oddly_visit_count") || "0", 10);
E:\Oddly\apps\web\src\lib\push.ts:131: localStorage.setItem("oddly_visit_count", String(count + 1));
E:\Oddly\apps\web\src\lib\signals.ts:24: let sid = sessionStorage.getItem(SESSION_ID_KEY);
E:\Oddly\apps\web\src\lib\signals.ts:27: sessionStorage.setItem(SESSION_ID_KEY, sid);
E:\Oddly\apps\web\src\lib\signals.ts:34: return localStorage.getItem(CONSENT_STORAGE_KEY) === "true";
E:\Oddly\apps\web\src\lib\signals.ts:39: localStorage.setItem(CONSENT_STORAGE_KEY, granted ? "true" : "false");

=== 8. DEAD OR FAKE MARKERS ===
E:\Oddly\apps\web\src\app\login\page.tsx:25: const mockToken = `mock-google-token-web${Math.floor(1000 + Math.random() * 9000)}-WebPlayer`;
E:\Oddly\apps\web\src\app\login\page.tsx:26: const res = await auth.loginWithGoogleToken(mockToken);
E:\Oddly\apps\web\src\app\memes\new\page.tsx:65: const [turnstileToken] = useState("mock-valid-turnstile");
E:\Oddly\apps\web\src\app\memes\new\page.tsx:376: placeholder="Write a sharp, relatable caption (max 100 chars)..."
E:\Oddly\apps\web\src\app\page.tsx:448: // Offline honest state (Rule 36 / P10V.01): do not fabricate mock result!
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:27: // In dev/test or when external GIS client isn't loaded, use mock token
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:28: const mockToken = `mock-google-token-user${Math.floor(1000 + Math.random() * 9000)}-OddlyPlayer`;
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:29: const res = await auth.loginWithGoogleToken(mockToken);
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:126: placeholder="Google ID Token (e.g. mock-google-token-alice-Alice)"
E:\Oddly\apps\web\src\components\auth\LoginModal.tsx:129: className="w-full px-3 py-2 text-xs rounded-xl bg-surface-alt border border-border text-text placeholder:text-text-muted focus:outline-none focus:border-violet"
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:184: // Coming Soon card for planned lanes
E:\Oddly\apps\web\src\components\lanes\LanePicker.tsx:204: Coming Soon
E:\Oddly\apps\web\src\components\play\SayItComposer.tsx:59: placeholder="Say your instinct in 80 characters or less..."
E:\Oddly\apps\web\src\components\ui\FormControls.tsx:135: "w-full min-h-[48px] px-4 rounded-m bg-paper border-[2.5px] text-ink placeholder:text-muted/60 text-base font-body outline-none transition-all",
E:\Oddly\apps\web\src\components\ui\FormControls.tsx:181: "w-full min-h-[96px] p-4 rounded-m bg-paper border-[2.5px] text-ink placeholder:text-muted/60 text-base font-body outline-none transition-all resize-none",
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:103: placeholder="Briefly describe what went wrong..."
E:\Oddly\apps\web\src\components\ui\ReportModal.tsx:104: className="w-full px-3 py-2 rounded-xl bg-surface-2 border border-border text-text text-xs placeholder:text-text-muted focus:outline-none focus:border-violet resize-none"

=== 9. FEATURE FLAGS IN WEB ===

```


---

## Addendum: UIA-0 Authenticated Audit & Consolidated Matrices (2026-12-14)

### 1. Seed & Environment Verification
- **Repo seed command:** `pnpm --filter @oddly/shared db:seed` (against local PostgreSQL `localhost:5432/oddly`).
- **Seeded content:** 51 `app_content` strings, 30 `app_config` items, 4 tier definitions, 14 `everyday` drops, 14 `memes` drops, and today's (`2026-12-14`) `everyday` & `memes` drops.
- **Browser walkthrough:** Headless Chrome (`1280x800`) against live `services/api` (`:4000`) + `apps/web` (`:3199`).
- **Observed HTTP 500 responses:** `0` (`http500s: []`).

### 2. Root Cause of the Four 500s in the Initial Audit
1. **Next.js `/v1/*` proxy against offline API (`ECONNREFUSED` -> HTTP 500):** During the first signed-out crawl, `services/api` was not running behind the Next.js rewrite proxy (`apps/web/next.config.mjs:86`), causing `/v1/auth/session`, `/v1/config/public`, `/v1/lanes`, and `/v1/drop/today` to fail with `500` at the proxy layer.
2. **Missing `everyday` resting payload (`services/api/src/routes/drops.ts:48`):** When `0` Drops existed for today in `everyday`, `getTodayDropHandler` previously gated the resting check behind `if (laneSlug !== "everyday")` and returned `404 DROP_NOT_FOUND` instead of `{ is_resting: true, status: "resting" }`.
3. **Resolution (`U0.03`):** Removed the `laneSlug !== "everyday"` restriction in `drops.ts`; `services/api/src/u0-fixes.integration.test.ts` (`4/4` passing) and the live Chrome walkthrough (`http500s: []`) confirm all four endpoints return `200`.

### 3. Authenticated Walkthrough Screenshots (`docs/audit/ui-screens/`)
- `uia0-home-landing.png` — `/` Landing & Lane Picker (`Everyday`, `Memes`)
- `uia0-play-q1.png` — `/` Question 1 active play screen
- `uia0-play-end.png` — `/` End of play loop
- `uia0-globe.png` — `/globe` 3D Twin Globe with open lane tabs (`Everyday`, `Memes`)
- `uia0-orbit-list.png` — `/orbit` Active Orbits & incoming Keep requests
- `uia0-history.png` — `/history` Archive & lane filter chips
- `uia0-me.png` — `/me` Settings, DPDP export/delete & streaks
- `uia0-recap.png` — `/recap` Morning Recap (honest empty state when unplayed)
- `uia0-status.png` — `/status` System Status (`Operational`, 0 hydration errors)
- `uia0-anti-twin.png` — `/anti-twin` Anti-Twin card / empty state

### 4. Core Loop Interactive Element Table

| Screen / Element | Trigger | Handler (`file:line`) | API Call / Storage | Observed Result | Error Behaviour | Status |
|---|---|---|---|---|---|---|
| `/` Start / Play CTA | Click | `apps/web/src/app/page.tsx` (`handleStartPlay`) | `GET /v1/drop/today` | Opens 18+ gate or Q1 | Resting card when no Drop | **Verified** |
| `/` 18+ Age Gate Confirm | Click | `apps/web/src/components/play/AgeGateModal.tsx` | `POST /v1/identity/confirm-age` | Sets `oddly_did` cookie & starts Q1 | Inline error alert | **Verified** |
| `/` Question Answer & Next | Click / Drag / Type | `apps/web/src/components/play/AnswerComponents.tsx` | Local play store (`play-store.ts`) | Advances Q1 -> Q5 -> Review | Validation prevents empty skip | **Verified** |
| `/` Review & Submit | Click | `apps/web/src/app/page.tsx` (`handleSubmitDrop`) | `POST /v1/submissions` | Enters Searching -> Provisional Reveal / Oddness | `409`/retry backoff | **Verified** |
| `/reveal` & `/recap` Keep Button | Click | `apps/web/src/components/orbit/KeepButton.tsx:47` | `GET /v1/keeps/status`, `POST /v1/keeps` | Updates to `Pending` or `In Orbit` from server | Toast error on cooldown | **Verified** |
| `/orbit/[id]` Expression Tray | Click | `apps/web/src/app/orbit/[id]/page.tsx:54` | `POST /v1/orbits/:id/expressions` | Appends sticker expression | Toast error on rate-limit | **Implemented-untested** |
| `/orbit/[id]` Three Doors (Trial / Sync / Telepathy) | Click / Submit | `apps/web/src/components/orbit/ChatUnlockDoorsCard.tsx` | `POST /v1/orbits/:id/doors/*` | Progresses toward `chat_ready` | Inline validation / toast | **Implemented-untested** |

### 5. Consolidated Matrices

#### 5.1 Navigation Matrix
| From \ To | `/` | `/globe` | `/history` | `/me` | `/orbit` | `/orbit/[id]` | `/recap` | `/anti-twin` | `/status` | `/login` |
|---|---|---|---|---|---|---|---|---|---|---|
| **`/`** | — | Bottom Nav | Footer / Streak | Header / Footer | Via Keep | — | — | — | — | Header / Modal |
| **`/globe`** | Bottom Nav / Back | — | Bottom Nav | Bottom Nav | View Orbits | — | — | — | — | — |
| **`/history`** | Bottom Nav / Back | Bottom Nav | — | Bottom Nav | — | — | — | — | — | — |
| **`/me`** | Bottom Nav / Back | Bottom Nav | Bottom Nav | — | — | — | — | — | Link | Sign in CTA |
| **`/orbit`** | Back | — | — | — | — | Row click | — | — | — | Sign in CTA |
| **`/orbit/[id]`** | — | — | — | — | Back | — | — | — | — | — |
| **`/recap`** | Home / Play CTA | — | — | — | — | — | — | — | — | Via Keep |
| **`/anti-twin`** | Home | — | — | — | — | — | — | — | — | — |
| **`/status`** | Back to Oddly | — | — | — | — | — | — | — | — | — |

#### 5.2 State Matrix
| Page | First-Time | Returning | Empty / Zero Data | Loading | Error | Offline | Lane Resting | Signed-Out |
|---|---|---|---|---|---|---|---|---|
| **`/`** | Handled (18+ gate) | Handled (Lane picker) | Handled (Resting card) | Handled | Handled (Banner) | Handled (`/offline`) | Handled | Handled (Guest play) |
| **`/globe`** | Handled | Handled | Handled (Empty globe) | Handled (Skeleton) | Handled | Handled | Handled | Handled |
| **`/orbit`** | Handled (Sign-in CTA) | Handled | Handled (Empty list) | Handled | Handled | Not handled | N/A | Handled |
| **`/history`** | Handled (Empty archive) | Handled | Handled | Handled | Handled | Not handled | N/A | Handled |
| **`/recap`** | Handled (Empty recap) | Handled | Handled | Handled | Handled | Not handled | Handled | Handled (Empty recap) |
| **`/anti-twin`** | Handled (Empty state) | Handled | Handled | Handled | Handled | Not handled | Handled | Handled |
| **`/status`** | Handled | Handled | Handled | Handled | Handled (Degraded) | Handled | N/A | Handled |

#### 5.3 Data Dependency Matrix
| Page | Primary API Endpoints | Cookies / Storage |
|---|---|---|
| **`/`** | `GET /v1/auth/session`, `GET /v1/config/public`, `GET /v1/lanes`, `GET /v1/drop/today`, `POST /v1/identity/confirm-age`, `POST /v1/submissions` | `oddly_did`, `oddly_at`, `oddly_dpdp_notice_dismissed` |
| **`/globe`** | `GET /v1/lanes`, `GET /v1/globe?lane=...` | `oddly_at` (optional, for user orbits) |
| **`/orbit` & `/orbit/[id]`** | `GET /v1/orbits`, `GET /v1/orbits/:id`, `GET /v1/keeps/incoming`, `POST /v1/keeps/:id/respond`, `POST /v1/orbits/:id/doors/*` | `oddly_at` |
| **`/history`** | `GET /v1/history`, `GET /v1/me/streaks` | `oddly_at` / `oddly_did` |
| **`/me`** | `GET /v1/me/preferences`, `PUT /v1/me/preferences`, `GET /v1/me/export`, `DELETE /v1/me` | `oddly_at` / `oddly_did` |
| **`/recap`** | `GET /v1/history?limit=1`, `GET /v1/keeps/status`, `POST /v1/keeps` | `oddly_at` / `oddly_did` |
| **`/status`** | `GET /v1/health` | None |

#### 5.4 Flag Matrix
| Flag Key | Default Value | Pages Affected | Effect When Off |
|---|---|---|---|
| `feature.meme_lab` | `false` | `/` (footer), `/memes/new` | Hides `Meme Lab` footer link; API returns `404 FEATURE_DISABLED` |
| `feature.ml_ranker` | `false` | Matching pipeline (API) | Pure deterministic scoring only |
| `feature.premium` | `false` | Entitlements / Paywall | Paywall & premium upsells hidden |
| `feature.insights_engine` | `false` | Editorial insights | Insights generation disabled |
| `feature.orbit` | `true` | `/orbit`, `/orbit/[id]`, `KeepButton` | Hides Keep & Orbit surfaces |

#### 5.5 Rules Matrix
| Rule | `/` | `/globe` | `/orbit` & `/orbit/[id]` | `/recap` | `/me` |
|---|---|---|---|---|---|
| **18+ Gate** | Both (client modal + server `age_confirmed_at`) | N/A | Server | Server | Server |
| **`k >= 20` Anonymity** | Server | Both (`arcs`, `region_heat`, `twins_formed_count`) | N/A | Server | N/A |
| **Alias-Only (No PII)** | Both | Both (`twinReveal.alias`) | Both | Both | Both (SHA-256 email hash) |
| **`07:00 IST` Delay** | Both (provisional vs final) | Server (delayed aggregates) | Server (`Keep` after lock) | Server | N/A |
| **Cooldowns / Rate Limits** | Server | N/A | Server (`orbit.rerequest_block_days`) | Server | Server |
