# Ghost Twin — implementation roadmap

**Status:** Not built. Proposed for OmeTwin, 2026-12-19.

## 1. The experience

Ghost Twin is a 30-second precision game. Players steer an ink dot left and right through an increasingly fast paper obstacle course. A dotted ghost trail replays a previous run alongside them. After a collision, one tap restarts the same course. A completed run becomes a private trail souvenir.

The first ghost is the player's own best run. When two real Twins have an active mutual Orbit and opt into sharing, each can race the other's saved run. Neither needs to be online together. Each ghost is a genuine recording, labelled with its owner and course date. If the Twin has yet to play, show “Your Twin hasn't left a trail yet” and offer the personal record.

Example: You survive 18.4 seconds at breakfast. Your Twin opens the game that evening, races your trail and survives 21.2 seconds. You receive an inbox note and can race the new trail later. Both earn a shared finish if they survive the full 30 seconds.

## 2. Where it lives

| Surface | Experience |
| --- | --- |
| Today | Illustrated Ghost Twin ticket in After the Five, available while daily matching is pending. |
| My Orbits | Race your Twin inside an active Orbit, with their best eligible trail and shared courses. |
| Games | Dedicated /games/ghost-twin route. A Games hub can follow once several dedicated games exist. |
| History and Me | Private trail book, records, verified play streaks and shared finishes. |
| Playground Studio | Author courses, validate seeds, preview and publish revisions. |
| Inbox | Privacy-aware link to a newly available or improved real Twin trail. |

The existing Hidden Twin ticket hunt remains a distinct activity. Ghost Twin is a solo and asynchronous Orbit game with a complete experience for players awaiting a match. The canonical Daily Drop similarity formula and Keep/chat gates continue to govern connections. Use the existing 7 AM IST boundary for each new course.

Visual direction: cream graph paper, hand-drawn track, violet player ink and coral dashed ghost. Obstacles are torn paper shapes, moving pencil lines and rotating stamps. Mark the ghost with a pattern as well as colour. Mobile uses one-finger steering without intercepting scrolling outside the game. Desktop supports mouse and keyboard. Reuse UI tokens, accessible controls, optional sound and haptics and reduced-motion transitions.

## 3. Deterministic game and scoring algorithm

1. Define a normalized logical board with integer coordinates. Generate the seed from SHA-256 of the course date, edition, revision and engine version. Use a documented deterministic PRNG. All players in a daily edition receive the same obstacle layout, rules and speed curve. Pin the published version for the day.
2. Generate a 30-second course with a minimum corridor, movement envelope and obstacle clearance. A reachability solver rejects impossible layouts. Simulate feasible paths and measure difficulty before publishing. Increase speed according to the fixed course curve.
3. Advance physics at 60 fixed ticks per second with 1,800 ticks for a complete run. Render separately using requestAnimationFrame and interpolation. Screen size and refresh rate cannot alter the simulation. Use conservative swept collision checks. Backgrounding or a prolonged stall interrupts ranked attempts and permits a practice restart.
4. Quantize pointer and keyboard input into bounded commands. Apply a maximum lateral movement per tick. Store input changes by tick, with a bounded encoding and fixed engine version. A ghost uses the same course and movement simulation, without affecting collision physics.
5. The API loads the authorized course and replays submitted commands from the initial state. Verify attempt ownership, expiry, input bounds/order, replay size and terminal result. Only server-computed results update records. Browser inputs cannot establish that a player is human; abuse monitoring is needed before any competitive expansion.

**Scoring and rarity**

- Survival time is surviving ticks divided by 60, up to 30 seconds. Compare attempts by surviving tick difference. Show truthful feedback such as “0.4 seconds farther than your best” or “You both finished”. Full finishes count equally.
- Daily best is the longest verified attempt for the account and edition. Equal scores resolve record storage deterministically without a gameplay advantage.
- Preserve the first verified attempt as a comparison cohort. Unlimited subsequent practice and personal-best attempts remain available.
- Proposed performance percentile = 100 × (number of lower scores + 0.5 × number of equal scores) / cohort size. Compute across one first verified attempt per eligible account. Publish after the 7 AM close with at least 100 eligible accounts. Below that, show the personal result and Early Explorer. This measures course performance and is independent of Daily Drop Oddness, intelligence or matching similarity.

## 4. Implementation phases

| Phase | Work | Completion gate |
| --- | --- | --- |
| 1 — Prototype | Canvas, controls, daily seed, local record, ghost and instant retry. | Playable on actual mobile and desktop. Invite 10 testers; target 7 independently retrying. Observe control comfort and whether the ghost encourages another attempt. |
| 2 — Deterministic engine | Shared simulation, reachability solver, replay codec, fixed-step timing and accessibility. | Same inputs produce the same terminal tick on server and browsers. Generated sample courses have verified routes. |
| 3 — Daily solo launch | Signed attempt tokens, migrations, server replay, idempotent submissions, first attempt and personal best, private archive and streak. Guest practice is local. | Reload and linked-device sign-in preserve records. Retries/concurrent submissions cannot duplicate rewards. |
| 4 — Real Twin replay | Active Orbit authorization, mutual sharing consent, pinned courses, asynchronous races and private results. | Two distinct signed QA accounts race at different times, see the correct real recordings and beat or tie one another. |
| 5 — Cooperative play | Shared finish stamp, rematches, seven-day trail collage and deduplicated inbox prompts. | Independent contributions persist and each eligible completion earns one reward. |
| 6 — Playground Studio | Real-time runner template with visual track timeline, obstacle palette, speed curve, safe corridor overlay, solver, mobile preview and revision publishing. | Admin creates, validates and privately playtests a new course before publishing a future edition. Existing game templates stay compatible. |
| 7 — Rarity and reliability | Daily aggregate, private history, consent-based events, bounded replay processing, caching, retention and rate limits. | A 200-account load test, delayed submissions, concurrent writes, duplicates, rollover, blocks, deletion and export all pass. |
| 8 — Controlled rollout | Enable private QA, then a limited production cohort, measure genuine engagement, expand behind a kill switch. | Real desktop and mobile production journeys pass and observed retention supports expansion. |

**Delivery estimate:** 6–10 working days for phases 1–4, followed by another 6–10 for phases 5–8. These are planning estimates subject to engine complexity, playtesting and production QA. Validate the actual game loop before investing in Studio authoring.

## 5. Backend, performance and privacy

Proposed records: immutable ghost_courses by edition/day/revision, ghost_attempts with server-issued IDs and verified outcomes, ghost_daily_records with first and best result per account/course, Orbit replay consent and shared course progress. Keep bounded input data needed for a current best or explicitly retained private artifact. Expire abandoned attempts and obsolete traces. Keep score summaries independently.

Add signed endpoints for today's course, attempt start and submission, personal history and authorized Orbit trail retrieval. Server derives identity and course selection. Use idempotent attempts, unique records and transactional comparison so two devices cannot overwrite a better run. Compute rarity once per closed course using unique verified accounts. Bound replay processing by bytes, ticks, concurrent requests and per-account submissions. Cache immutable public course descriptors by version. Keep private traces and results outside shared caches. Rendering happens on the device and makes no per-frame server calls.

Check active Orbit membership, account-wide bilateral blocks, replay-sharing consent and matching revision whenever reading or sending a trail. On block, Orbit end, consent withdrawal or deletion, revoke access and suppress queued notifications. Include ghost data in account export and erasure. Private QA seeds, attempts, notifications and aggregate rows stay separate from public statistics. Existing daily matching and chat remain governed by the server's current rules.

Public leaderboards, paid lives, advertising and stranger skill-based matching are future decisions. The current product definition excludes leaderboards in v1.

## 6. Engagement and validation

- Restart in under one second. Offer personal records, a real Twin trail or exit after a run. A gentle break suggestion may appear after sustained practice.
- Change the daily course at 7 AM IST. Weekly themes introduce new obstacles through Studio. Everyone on the same edition receives identical mechanics.
- Count private streaks on distinct days with a verified run. Shared stamps reward both players completing the same course asynchronously. Archive races stay playable without backdating streaks or rarity.
- Reuse the durable inbox, deduplication, opt-in preferences and quiet hours. Notify when a Twin first leaves or meaningfully improves a trail, with a proposed one useful update per Orbit per day and the existing global dispatch cap.
- Track consent-based first-run completion, voluntary second-run rate, median session length, asynchronous challenges, next-day and 30-day retention. Set rollout targets from actual prototype data.
- Test 320px mobile through wide desktop, keyboard/pointer access, reduced motion, throttled CPU, 30/60/120Hz displays, offline interruption, reload, malicious replay commands, repeated submissions, same-account concurrency, full-course ties and impossible seeds. Independently test database isolation, deletion, notification deduplication and server replay. Test production privately with two distinct signed accounts.

## Sources and integration context

- Founder-supplied Ghost Twin prototype discussion: 30-second obstacle course, one-finger steering, own best ghost, daily seeded courses and quick retries.
- Founder-supplied *Oddly — Features to Keep: Chat, Games, Party* PDF: short solo and duo activities, skill comparison, seeded co-op challenges, a mini-games hub and optional practice. The supplied six-page PDF predates Ghost Twin.
- [Current product definition](../product.md), [project memory](../memory.md), [Playground Studio mechanics](playground-nodes.md), and [design system](../design.md).
