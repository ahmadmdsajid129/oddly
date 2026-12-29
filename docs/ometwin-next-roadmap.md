# OmeTwin — next development roadmap

Date: 2026-12-21. Status: Phases 1 and 2 implemented and locally verified. Phase 3 general no-code engine delivered as the first versioned authoring/runtime release; expanded with advanced artwork, portable components, shared live play and configurable AI authoring. Workshop ranked publishing and editable legacy adapters are implemented. Ranked Mind Sprint and Perception rotation remain Phase 4. Phase 1 Render API and Vercel player release verified for commit `21681a2`. Phase 2 Render API and Vercel player release verified for commit `8da0413`, including the public health, avatar route and Content Radar page. Authenticated production QA and continued moderation model evaluation remain open. Existing features and their verification records are in [memory.md](../memory.md) and the [PDF-derived roadmap](ghost-twin-roadmap.md).

## Product direction

OmeTwin connects strangers through a shared daily Drop, mutual Keep and Final Coincidence. Retention comes from meaningful shared discoveries, short games, challenges and conversations. Keep the daily ritual simple, and organize the larger feature set behind clearly named destinations.

The founder should be able to add content in Mission Control, approve it, and leave selection, scheduling, quality measurement, replenishment alerts and routine publication to the backend. Build on the existing schemas, UI tokens, notification services and game runtimes. Preserve existing players' histories and private QA isolation.

### Specifications

| Document | Scope |
| --- | --- |
| [Final Coincidence, chat and Telepathy](ometwin-trust-and-coincidence.md) | Automated question inventory, strict moderation, account sanctions and prediction mathematics |
| [Game Studio and competitive games](ometwin-game-studio.md) | General no-code 2D engine, Mind Sprint, expanded Twin Perception, existing game integration |
| [ML and content intelligence](ometwin-content-intelligence.md) | Sitewide model catalogue, consent-aware data, automated content planning and founder recommendations |

## Assigned implementation tasks

Engineering means the coding agent. Founder means the content owner and release decision-maker. QA means engineering for automated and fixture tests, plus the founder for real-account browser checks when needed. Production activation requires passing the applicable gates. The agent commits coherent changes, pushes main, updates memory.md, and records actual verification at each completed milestone.

| ID | Task and acceptance deliverable | Assigned | Depends on | Status |
| --- | --- | --- | --- | --- |
| FC-01 | Versioned question library, account history, atomic common-unseen assignment and migration preserving legacy rounds | Engineering | — | Local verified |
| FC-02 | Mission Control bulk import, validated approval, scheduling, unused inventory, seen coverage, depletion alerts and reserve handling | Engineering | FC-01 | Local verified, including language/topic metadata and concept-overlap duplicate suggestions |
| FC-03 | Supply and review initial 500–1,000 relatable questions, including reserve | Founder | FC-02 | Founder approved 500 authored questions, including 50 reserve. Activation verified locally |
| CS-01 | Server-enforced text/sticker policy, normalization, multilingual and cross-message detection, contact-sharing adversarial suite | Engineering | — | Local verified. Bundled multilingual classifier trained on synthetic data, model-only holds audited. Live quality evaluation pending |
| CS-02 | Account-wide 24-hour, 7-day and permanent chat sanctions, moderation dashboard, appeals and audited enforcement | Engineering | CS-01 | Local ladder and review reversal verified |
| TP-01 | Versioned Telepathy rounds, eligible options, account-wide authorization, sealed submissions and correct time windows | Engineering | — | Local verified |
| TP-02 | Individual and combined developing Sync, chance baseline, uncertainty, UI and historical reconciliation | Engineering | TP-01 | Local verified including day-cluster uncertainty and settled-baseline regression |
| UX-01 | Compact Me page, workshop detail views and accessible settings drawer/sheet, preserve every existing action | Engineering | — | Local verified |
| DATA-01 | Consent-aware events, aggregated daily metrics, retention and deletion hooks, privacy thresholds | Engineering | — | Local verified; migration 047 and Content Radar. Broader item-level instrumentation follows game-engine and ML phases. |
| ENG-01 | Declarative versioned runtime, deterministic replay, bounded execution and existing-game adapters | Engineering | — | Workshop imports for Ghost, Perception, Hidden Twin and Daily Duo. Ranked Workshop publishing is available. |
| ENG-02 | Scene canvas, drawings/assets, layers, object properties, input and responsive preview | Engineering | ENG-01 | Artwork cropping, clipping masks, flips, smooth paths and point editing. Three workspace arrangements and normalized pinch input. |
| ENG-03 | Visual rules, variables, timers, formulas, physics, animations, reusable components and debugger | Engineering | ENG-01, ENG-02 | Delayed mirror, groups, timeline and replay debugger. Projects can be imported as namespaced, reusable scene graphs. |
| ENG-04 | Puzzle generator, scoring, multiplayer primitives, validation, simulator, publish, rollback and AI-assisted editable prototypes | Engineering | ENG-03 | Solo, asynchronous and live shared Workshop games. Server proofs and scheduled publishing. Configurable OpenAI draft generation, pending production credentials. |
| MS-01 | Mind Sprint secure friend and Orbit invitations, identical pinned challenges, sealed attempts and server timings | Engineering | ENG-01, ENG-02 | TODO |
| MS-02 | Live/asynchronous race UI, accuracy-first scoring, rematches, accessible modes and consent-based share cards | Engineering | MS-01, ENG-04 | TODO |
| PE-01 | Generalized Perception game schemas, 30–50 mechanic library and authoring templates | Engineering | ENG-04 | TODO |
| PE-02 | Five-game daily rotation, fair ranked edition, practice, private results and pair comparisons | Engineering | PE-01 | TODO |
| ML-01 | Aggregations, reproducible datasets, baseline challenge/demand forecasts and owner insights | Engineering | DATA-01 | TODO |
| ML-02 | Model training, calibration, registry, shadow evaluation, drift and admin recommendations | Engineering | ML-01 | TODO |
| ML-03 | Policy-controlled automatic scheduling of approved content, deterministic fallback and override/rollback | Engineering | ML-02, FC-02, ENG-04 | TODO |
| ML-04 | Optional discovery recommendations, notification timing, content integrity, capacity and moderation/cheat assistance | Engineering | ML-02, CS-02 | TODO |
| FR-01 | Per-game friend links and separately consented Friend Orbits, revocation and capacity controls | Engineering | CS-02 | TODO |
| DU-01 | Shared co-streaks, feedback and private subject-level Sync, existing Duo/Orbit integration and consolidated Games hub | Engineering | TP-02 | TODO |
| CR-01 | Crowd Guess and Odd Pick refinements, settled aggregates and private scores | Engineering | DATA-01 | TODO |
| PR-01 | Private Twin Party and Friends Room, joins/reconnect, host handoff and sealed rounds | Engineering | CS-02, ENG-04 | TODO |
| PR-02 | Party game catalogue, scorecards, rematches, Party Hour and opt-in notifications | Engineering | PR-01 | TODO |
| CO-01 | Live cooperative split-control, complementary clue and rhythm games | Engineering | PR-01, ENG-04 | TODO |
| LG-01 | Founder decision on optional rankings/seasons, eligibility, privacy and moderation policy | Founder | PR-02, MS-02 | TODO |
| LG-02 | If approved, eligible weekly rankings and four-week seasons with cosmetic rewards | Engineering | LG-01 | TODO |
| QA-01 | Local isolated PostgreSQL, concurrency, migration and shared runtime tests at each milestone, browser desktop/mobile and load tests | QA | Continuous | TODO |
| QA-02 | Private production sign-in with two accounts, and four for parties, deployed migrations and end-to-end flow | QA | Applicable feature tasks, QA-01 | TODO |

## Release sequence

1. **Trust and correctness** — FC-01/02, CS-01/02 and TP-01/02. Build deterministic assignment immediately. Chat unlock remains one Final Coincidence after mutual Keep. Test existing and new Orbits before release.
2. **Minimal player navigation** — UX-01, then DATA-01. Begin measuring with consent and release the basic founder content dashboard.
3. **Engine foundation** — ENG-01 through ENG-04 in increments. Demonstrate a genuinely new delayed-mirror game authored entirely through Studio before calling the general engine complete. Keep current Hidden Twin, Ghost Twin, Perception and Duo experiences playable.
4. **Competitive and perception games** — MS-01/02, PE-01/02 and FR-01. Begin with verified daily and asynchronous attempts, then live racing.
5. **Content intelligence** — ML-01 through ML-04 as sufficient real data becomes available. Run model recommendations in shadow mode before delegating publishing decisions. Approved inventory and schedule constraints govern every publication.
6. **Social play** — DU-01, CR-01, PR-01/02 and CO-01. Implement private rooms before any larger social discovery. Rankings and seasons require separate founder approval.

QA-01 and QA-02 apply throughout. A task remains open until its applicable checks pass. Pending production verification is recorded separately from local results.

## Me page — minimal personal notebook

Keep the main sidebar/mobile navigation. Show one compact identity card, one current mission or milestone and a short list of destinations. The screenshot currently exposes account, every avatar control, notification settings, legal links and data controls at once. Move detailed controls into their own views.

Desktop layout:

```text
  Me                                      Settings ⚙
  ┌─────────────────────────────────────────────────┐
  │  [Avatar]  Sajid                    Edit avatar │
  │            3-day streak · 8 Drops               │
  └─────────────────────────────────────────────────┘
  ┌───────────────────────┐ ┌───────────────────────┐
  │ My journey            │ │ My workshop           │
  │ Passport & stamps   → │ │ Avatar studio       → │
  │ Game records        → │ │ Past self           → │
  │ Badges & streaks    → │ │ Secrets & capsules  → │
  └───────────────────────┘ └───────────────────────┘
  [Little mission: progress / resume]
```

Mobile uses the same compact identity and mission, then stacked journey/workshop row groups. Settings opens a mobile sheet or desktop drawer with independent Chat and Drop alerts, quiet hours, privacy choices, data receipt/export/erase, help, legal, reporting and sign out. Inbox stays reachable from notifications. History and My Orbits already have dedicated navigation entries. Keep deep links for the existing functions. Load workshop and settings data when opened, preserve unsaved changes safely, support keyboard focus, 44 px targets and narrow screens. Figures in the wireframe are illustrative only. Production displays actual records.

## Remaining PDF scope

Reconcile with [the original roadmap](ghost-twin-roadmap.md) before each implementation. Friend Compare, Ghost Twin, Twin Perception, basic authoring, chat and asynchronous Duo Challenges have implementation records. Extend them rather than creating parallel versions.

- **Friend play.** A private link can invite a friend to a specific game or race, even while the sender is offline. Single recipient claims, expiry, cancellation, no identity/contact leakage. Optional permanent Friend Orbit requires explicit mutual consent and independent safety/capacity checks.
- **Orbit retention.** Shared completion stamps, co-streaks, private feedback and topic-level Sync only with enough evidence. Preserve chat independence and asynchronous play. Avoid repeated nudges when a partner is absent.
- **Crowd games.** Crowd Guess predicts answer distributions and can score with 100 × (1 − total variation distance) after the relevant cohort settles. Odd Pick rewards predicting the least-selected option, handles ties and withholds tiny-cohort outcomes. Reuse existing Predict the Crowd and Daily Mystery surfaces. No fabricated populations.
- **Private party rooms.** Twin Party starts with up to four consenting members, Friends Room with a configurable small cap. Signed-in participants, expiring room code, join approval, account-wide block checks between every participant, host transfer, room expiry and reconnect. Lobby → ready → round → sealed reveal → score → next/finish. The server owns state and scores. Use approved stickers and preset phrases in rooms. No public stranger room or voice/media upload. Blocking during a room immediately separates conflicting members. Host can skip an unscored round or end the room. Group cohesion is the mean of the n(n−1)/2 canonical pair similarities among eligible submissions, with no official Daily Drop pair assignment.
- **Party catalogue.** Crowd Guess, Odd Pick, prediction rounds, visual races, memory rounds and cooperative rounds. Party Hour can be scheduled at 9 PM IST with opt-in reminders, adjustable by founder. Rooms also work outside that hour. Reuse shared engine, provide host controls, consent-based share cards and rematches.
- **Live cooperative games.** Crossed Pencils/Axis Duo controls one axis per player. Paper Navigator/Blind Pilot gives one player map clues and the other movement controls, with preset pings. Echo Beat/Chord requires complementary timings with latency-tolerant windows and accessible visual feedback. Each has reconnect, timeout, server replay and explicitly consensual start.
- **Games hub.** Organize ranked daily games, shared Duo activities, friend challenges, practice and private records with short instructions, tips and optional ratings. Keep Today focused on the Daily Drop and one relevant featured activity.
- **Optional competition.** If approved, verified official attempts can feed opt-in Top 50 daily/weekly rankings, roughly 30-player weekly league cohorts, consent-based duo boards and four-week seasons. Use equal competition ranks for ties and show personal position privately. Allocate leagues from prior verified performance with a newcomer pool and only activate country/world views above privacy floors. College leagues remain later work. Restrict disclosures to approved anonymous display names and cosmetic rewards. Require fair ties, cheating review, cohort privacy and account sanctions. No ranking of personal worth or IQ.
- **Remaining Ghost features.** Advanced trail collage with explicit sharing, private QA game sessions, phased rollout and real-device/engagement/load checks.

## Verification and operating constraints

- Follow product.md, rules.md and design.md. Daily lane questions are identical for all players in that lane. Blocks are absolute. Analytics are consent-only, public aggregates use existing privacy floors, and no player-screen data is invented.
- Test two signed-in users from mutual matching, Keep, Final Coincidence, chat, push, prediction, races and asynchronous activities. Include two different devices, a blocked account, reconnect, retry, expiry and an account deletion. Test four distinct accounts for rooms, including host departure and partial completion.
- Test 200 mixed concurrent players, including a 20-player lane with ten identical answer vectors yielding five mutual pairs, along with concurrent content assignment and game publication. Measure p50/p95 latency, DB queries, queue delay, memory and error rate against the existing baseline. Load test an isolated environment.
- Exercise responsive layouts at 320/390/768 px and desktop, touch/keyboard controls, reduced motion, Chrome and mobile Safari where available. Use real private QA on production after CI, deployment and migration checks.
- Keep changes backward compatible and transactional. Use migrations, version-pinned attempts, indexed access, bounded workloads and rollback switches. Keep secrets and raw moderation evidence out of general analytics. Do not claim live verification from fixture tests.

## Resume instruction

Phase 1 uses schema migrations 038–043 and 046, with starter content revisions 044–045. Founder approved immediate automatic assignment of all 500 starter questions. The [moderation model card](ometwin-moderation-model.md) records the bundled classifier, calibration, held-out evaluation and limitations. Production release verification and ongoing live model evaluation remain distinct from completed local implementation. Inventory shortages use an explicitly labeled mutual-consent fallback without earning a prediction score. Phase 2 uses migration 047 and the consent-aware Content Radar with daily snapshots and compact Me navigation. Phase 3 uses migrations 048–049 and exposes a dedicated visual Studio and standalone Workshop game catalogue. The blank-project delayed mirror proof is covered by desktop browser authoring; visual choice/rotation and two-account sealed rounds are validated. Phase 4 integrates this engine into Mind Sprint and expanded Perception on founder instruction. See [implementation details and remaining engine extensions](ometwin-game-studio.md#engine-v1-implementation-2026-12-22).
