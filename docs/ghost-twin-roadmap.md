# Ghost Twin — implementation roadmap

**2026-12-21 update:** [The next OmeTwin roadmap](ometwin-next-roadmap.md) contains the current assigned implementation tasks and Phase 1 verification status, including remaining PDF scope, the expanded Game Studio, safety, content intelligence and ML. This document retains the original feature roadmap and implementation history.

**Status:** Player-side daily games implemented (2026-12-20). Ghost Twin uses a 30-second deterministic paper-gate runner; Twin Perception uses all five tests. Signed daily results, practice, private archives, mutual Orbit sharing, notifications and a settled performance percentile are implemented. Visual course authoring is implemented in Playground Studio for both games. Advanced trail collage, private QA-specific game room, limited cohort rollout and production engagement/load testing remain future work.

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

## Studio authoring update (2026-12-20)

The daily level workshop at `/studio/daily` supports editable Ghost Twin track timelines, gap and drift controls, pace settings, an exact reachability overlay, and the five Twin Perception visual geometry/sequence inspectors. Admins can generate/edit, save drafts, validate, approve, publish or restore an earlier future-day publication. Each level is bound to a game and date, becomes immutable at the 7 AM IST boundary, and is used by the same player rendering and scoring engine. Preview runs use the existing unranked Playground preview with no data writes. Existing automatic editions remain available where no authored publication exists.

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

## 7. Expanded social and game roadmap — founder discussion

**Status:** Proposed. The founder requested a roadmap for the complete PDF, with individual game selection deferred. The current product already documents the Three Doors, Keep, Orbit, Wave/sticker chat, subject Sync and co-streaks. Recent code also includes asynchronous Orbit Studio, private workshops, Hidden Twin games and inbox notifications. Reuse those foundations and audit existing endpoints before building each extension. Friend Compare, full chat, new game modes, private parties and competitive boards require their own release decisions and acceptance tests.

### Product placement

| Surface | Social and game experience |
| --- | --- |
| Today | Daily Drop, Twin result, After the Five, Crowd Guess and the day's featured game. |
| My Orbits | Private conversations, trust progress, co-streak, joint record, asynchronous games, rematch and party invitation. |
| Games (/games) | Daily solo and duo games, unranked practice, friend challenges, private personal records and future opt-in competition. |
| History | Prior comparisons, past game rounds, jointly earned memories and shareable spoiler-free results. |
| Me | Invitations, privacy controls, personal achievements, season cosmetics, inbox and block management. |
| Party room | Invite-only lobby, secret rounds, collective reveals and host controls. |
| Mission Control | Game authoring, schedule/revision management, moderation, abuse reviews, safety flags, participation analytics and private QA. |

Guest players can try short games after the existing 18+ gate and receive local practice progress. Signed accounts are required for persistent online records, friend invitations, Orbit interactions and parties. Preserve age confirmation before play, the 7 AM IST Drop boundary, mutual Keep, lane isolation and the canonical weighted matching formula. All game interfaces use the existing hand-drawn paper design and work at 320px mobile width as well as desktop.

## 8. Chat trust ladder and social connections

### Chat levels

The PDF proposes three levels. Implement these as a separate, server-authoritative capability policy over the existing Orbit state and Three Doors. Evaluate both accounts, consent, blocks, safety status and feature gates on every send and read. Keep the incumbent Three Doors available. The proposed requirement for typed chat is stricter than chat_ready alone and needs founder approval before altering the current product contract.

| Level | Proposed eligibility | Experience |
| --- | --- | --- |
| 0 — First contact | A final mutual Twin for that Drop. | Limited preset reactions and stickers. Signing in is required to send persistent interactions; both can still choose Keep. |
| 1 — Familiar | Mutual Keep, active Orbit, and one verified shared Duo game completed by both. | Private preset phrases, reactions, context-aware icebreakers, visible trust progress, game invitations and rematches. |
| 2 — Conversation | Level 1, both independently consent, existing chat_ready, plus either three qualifying shared active days or five eligible rounds meeting the configured Sync threshold (initially 0.60). | Rate-limited one-to-one text, subject to Gate G4 and a distinct chat release flag. |

- Show the next unmet requirement in a short illustrated checklist. A completed shared game is a server-verified two-person result, so repeated submissions and unranked solo practice cannot advance trust. Show authentic pending states and permit one nudge per Orbit per day under existing notification preferences.
- At Level 1 create preset icebreakers only from genuinely shared answers or verified game results, using allowlisted templates. For example, “You both chose a quiet evening. What surprised you about your Twin?” Restrict the available choices and never expose sealed, unshared or private answers.
- Store messages in an Orbit-scoped conversation with server sequence IDs, immutable sender identity, delivery status, client idempotency keys, cursor pagination and read position. Start with efficient incremental polling, reuse the existing inbox for offline alerts and adopt real-time transport if measured need warrants it. Provide accessible composer, block, report and end-Orbit controls. Mobile conversation should remain usable while the keyboard is open.
- At Level 2 apply server-side content screening and configured rate limits. Prevent delivery of abusive or prohibited content, URLs, phone numbers, contact handles and personal-information requests. Allow an edit/confirm step for low-risk ambiguous wording only. The proposed sanctions are warning, 24-hour conversation cooldown and chat ban; severe abuse can receive immediate restriction. Moderators review flagged items with reasons, audit history and an appeal path.
- Reports should attach the flagged message and up to 20 relevant recent messages to a permissioned case, with explicit retention and access controls. Block or revoke consent immediately to stop sends, reads, invitations and pending notification delivery. Account deletion/export and case retention must reflect the applicable privacy policy. Gate G4 and the new conversation flag stay off until moderation tooling, independent safety testing, founder approval and legal review are complete. Voice, images, links and contact exchange remain deferred.

### Friend Compare, co-streak and Sync history

- Create a private comparison link for the same pinned Drop or game edition. Use a cryptographically random, hashed, expiring and revocable invite token. Bind each accepted invitation to the intended account or signed guest; exclude self-acceptance and blocked users, rate-limit creation and prohibit silent public discovery. Reveal the same canonical format-weighted answer similarity after both finish. Friend comparisons are a distinct relationship/result, not additional stranger-pair assignments. A permanent friend connection requires mutual consent and the applicable Orbit capacity and safety rules.
- Track shared streak days once per eligible pair and day, using the existing Drop boundary and server evidence. Each participant can contribute asynchronously. Show individual completion marks, current and best streaks, milestone stickers and a joint calendar. No paid lives or backdated wins.
- Extend pair Sync history with subject-wise sample counts, chance-adjusted existing Telepathy results, separate perception similarity, past differences and weekly shared discoveries. Only reveal what both submitted and are permitted to see. Insufficient observations show a waiting state. Do not mix recreational game scores into the canonical stranger matchmaking formula.
- Offer one-tap private feedback after meaningful interaction (good connection, neutral, uncomfortable) and immediate report/block access. With consent, aggregate feedback to evaluate matching and retention. Any change to canonical matching weights or tie-breakers needs an explicit, tested product decision; there are no public ratings of people.

## 9. Candidate game catalogue — selection deferred

The following are original game specifications for evaluation. Start with two or three prototypes before committing to the game portfolio. Scores and course versions are server-checked wherever persistent comparisons are offered.

### Twin Perception (five short tests, asynchronous)

Each player completes the same five daily seeded tasks in approximately two minutes. Measure individual accuracy against a known target and similarity between the two answers independently. Seal the second player's answers until both finish. Offer unlimited unranked practice with separate seeds.

| Test | Original mechanic |
| --- | --- |
| Paper Balance | Slide a counterweight to balance a crooked pencil on a marked fulcrum. The server calculates the actual torque-balance position. |
| Missing Fold | Inspect a paper silhouette and place the missing crease where the halves would align. Score line position and orientation error. |
| Echo Steps | Reconstruct a brief irregular sequence of illustrated footprints by tapping the remembered order. Measure edit distance and rhythm separately. |
| Thread Measure | Inspect a winding thread and choose a straightened length using a movable ruler. The server knows the path length. |
| Shadow Shift | Place the predicted endpoint of an animated shadow after a short scene is hidden. Score against the deterministic scene geometry. |

For numeric test i, define Truth_i = 100 × max(0, 1 − dist(answer, target) / tolerance_i) and Sync_i = 100 × max(0, 1 − dist(A, B) / syncTolerance_i). Use a test-specific distance (absolute error, normalized circular distance, edit distance or 2D position). Publish tolerances before play and average the five valid tests equally. Display both scores and their difference. Proposed S/A/B/C/D/F Sync cutoffs are 90/80/70/60/50, with F below 50. Hard Friday can use a separately published tighter tolerance or harder seeded tasks. Neither timing nor perception scores estimate IQ. Keep this new perception score distinct from the existing chance-adjusted Telepathy chat-door Sync unless explicitly approved.

### Solo games and daily asynchronous Duo Challenge

| Game | Core loop and outcome |
| --- | --- |
| Crowd Guess | Predict the real distribution of answers to one sealed Drop question. Score = 100 × (1 − 0.5 × sum of absolute differences between predicted and actual proportions). Actual distribution and privacy floors come from the settled server cohort. |
| Odd Pick | Select which answer will be chosen least often. Award the relevant calibrated rarity using observed settled counts, with ties treated equally and early-pool states for insufficient data. |
| Paper Circuit | Each Twin sees a different half of a circuit grid. Independently route their half around numbered obstacles. The server joins the two sections and checks the completed path. |
| Mirror Message | A sees a miniature target arrangement, B receives different spatial clues. Each places a few paper pieces independently; joining the halves reveals a coherent pattern when solved. |
| One Missing Rule | Both receive complementary clues to a small logic sequence. Submit one deduction each. A synchronized reveal shows the answer and shared reasoning after both finish. |
| Twin Word Relay | Five sealed rounds. Both independently submit one word or choose from a curated vocabulary. Matching normalized words earn a point; when different, the revealed words seed the next round. Use Unicode normalization, case folding and exact comparison. Typed submissions pass the configured text gate and moderation before becoming revealable. Offer a curated-word version first. |
| Ghost Twin | The saved-replay precision game defined in sections 1–6. |

Daily Duo Challenge is implemented with Paper Circuit, Mirror Message, One Missing Rule and Twin Word Relay rotating daily. Each Orbit has a pinned private board for the day, and each player completes their own half independently. Five curated word choices are sealed in one contribution; a later mutually accepted rematch uses a fresh seed derived from the original choices. Daily completion earns a shared stamp and streak only within the 7 AM IST cycle, with a 90-day playable archive and one optional rematch per day, available for 48 hours after completion. The shared score is private.

The original design aims for a 60-second contribution per player and a shared result when both complete their independent parts. Asynchronous puzzle seeds remain pinned until the challenge deadline, with an archive mode afterward. Store each participant's immutable input, validate the combined solution on the server, compute a shared score and reveal a spoiler-free grid. Add rematch invitations (deduplicated, expiring, mutual opt-in), while fresh ranked rounds use the published daily seed. Existing Crowd Guess/Predictions and Telepathy should be extended through their live entry points instead of duplicating their logic.

### Live split-control games (later)

| Game | Experience |
| --- | --- |
| Axis Duo / Crossed Pencils | A controls horizontal motion and B controls vertical motion of a shared ink marker. Collect stamps by passing through gates. Score gate completion, collision count and elapsed authoritative simulation ticks. |
| Blind Pilot / Paper Navigator | A sees the obstacle map and can send preset pings. B steers the cursor with a restricted view. Score objective completion and verified control performance. Offer an accessible partial-visibility mode. |
| Chord / Echo Beat | A taps the beat and B taps syncopated off-beats. The shared server/room timeline judges timing offsets with bounded latency compensation and separate practice mode. |

Prototype Axis Duo with private invite links first. Use an authoritative server room with numbered input events, bounded simulation ticks, snapshots, reconnect grace period, cancellation on disconnect and per-round result validation. Render locally with interpolation to keep interaction smooth. Shared communication uses the eight-emote wheel, preset directions and ping marks. Free text is available only to pairs with the eligible Level 2 capability and never in group rooms. Match players only when both opt into live play; the daily co-op games remain playable asynchronously.

These concepts preserve the general inspiration of short perception challenges and pair comparison while creating an original OmeTwin game catalogue and visual language.

## 10. Private parties and Party Hour

**2026-12-30 implementation update.** Open the party desk from Games or an Orbit. Party Hour opens for 20 minutes at the configured time and pins a rotating three-round edition when a private room is created. Free play remains available throughout the day. Room play and recaps are available for two hours. Both room types enforce approved seats, consent before scorecard download, and allowlisted table notes. Live co-op uses bounded server replay with active-tab polling.

- Twin Party: host invites up to three eligible members of their existing Orbit circle (up to four including host). Friends Room: host creates a scoped private invitation link with configured capacity, expiry, revocation and join approval. Both require age-confirmed signed accounts and room-level membership checks. Any bilateral block among participants prevents a conflicting join; blocking during play immediately separates the blocked members.
- Room lifecycle: lobby, locked question, submission window, reveal, next question and finished. Participants submit once per round, answers stay sealed until the scheduled reveal or all are ready. Host can start, skip with an unscored round or end, with automatic expiry, reconnect grace and a host-transfer rule on disconnect. Enforce transitions, roster and timers on the server. Only stickers and allowlisted phrases are used in rooms.
- Reveal authentic question overlap with a small animated connection card. For n eligible submissions, group cohesion is the mean of the n(n−1)/2 pair similarities, using the canonical per-format scoring for that prompt. Show each player's lawful comparison and score; a party comparison never assigns an official daily stranger Twin. Hide unrevealed answers on reconnect and invalidate canceled rounds.
- Party Hour: configurable scheduled slot (proposed 9 PM IST), countdown and opt-in reminder. Participants start the scheduled edition inside their own private room. Public stranger rooms, open chat and voice remain deferred. Use the existing scheduler, inbox deduplication and notification preferences. Rooms expire automatically and have a participant cap and rate limits.
- Save private room results and a spoiler-free share card. Participants opt in individually before their alias or score appears on a shared artifact. Host cannot inspect unrevealed picks or override ranking/rewards.

## 11. Competition, seasons and sharing — separate approval

Founder approved game rankings and seasons on 2026-12-30. The Games desk exposes opt-in Top 50 daily, weekly and four-week boards to signed, age-confirmed players. Solo boards sum one verified daily score per game, with Mind Sprint normalized to 100 points per day. Duo uses the best verified on-time score in the period after both players opt in. Ties share rank, with a stable cut at 50. Pseudonyms are scoped to the board period, and blocked accounts are filtered. Weekly skill cohorts and geography-specific boards remain future expansions.

The first season opens 2026-12-28 and advances every four Mondays at 7 AM IST. Settlement stores private stamps once for seven days of solo play, improvement of at least 10 accuracy points across the two halves with two attempts in each half of one game, or three days of eligible on-time Duo play. Calendar windows and scoring remain server-controlled.

- Top 50 daily and weekly boards display only real eligible opt-in game scores. A board with fewer players displays the actual count; tied scores receive equal competition ranks with a transparent boundary policy. Show the player's own position privately. Use one verified official attempt per game/day for fair comparison, with unlimited practice excluded. Choose game-specific ordering before publishing and avoid ranking personality, rarity or social popularity.
- Weekly leagues can form cohorts of approximately 30 from prior verified game skill/performance bands, with a separate placement pool for newcomers. Use deterministic assignment from published rules and stable weekly resets. Combine smaller cohorts or wait for enough players. Pair-only duo boards use both players' consent and the best verified shared score of the week. Provide opt-out and abuse review. Country/world boards activate only after configured population and privacy floors; college leagues are later work.
- Seasons last four weeks and award cosmetic stamps for participation, improvements, shared games and optional competition. Pin edition and scoring versions, close the season with audited aggregate jobs and retain private earned badges. No paid-life advantage or variable difficulty in ranked tasks.
- Share cards display game, date, score, grade, personal-best difference and approved alias where applicable; omit exact answers and puzzle solutions. Friend challenge links let recipients play the same pinned edition privately. One-screen instructions, tips and optional one-tap game ratings support every game.

## 12. Engineering delivery order for PDF features

**2026-12-20 implementation update:** S1 and the core S2/S6 conversation features now use the founder-approved Final Coincidence flow, mutual consent, screened chat, live delivery and independent chat alerts. Private QA and Orbit Studio cover the same core flows. Daily Drop Friend Compare (S3) now supports signed private invitations, asynchronous five-pick replay and a shared weighted reveal. Per-game invitations and permanent friend Orbits remain future work. Ghost Twin and Twin Perception player games are implemented, including server-side scoring and asynchronous Orbit sharing. Daily Duo Challenges now include four rotating cooperative games, immutable private contributions, shared results, archives and mutually accepted rematches. Per-game invitations, private parties and Party Hour, live split-control play, opt-in competition/seasons, and final production/load readiness remain pending. The three-level ladder described above is retained as the original PDF proposal; it was superseded by Final Coincidence.

| Phase | Proposed delivery | Acceptance gate |
| --- | --- | --- |
| S1 — Connection foundation | Audit signed Google entry, mutual Keep, Orbit permissions, blocks, Three Doors, notification preferences and existing stickers. Reliable session and production QA setup. | Two signed QA accounts pass final pairing, Keep and chat_ready without waiting for the 7 AM schedule. Existing history remains intact. |
| S2 — Familiar interactions | Preset chat Level 0/1, shared trust progress, icebreaker templates, verified Duo completion event, nudge/rematch, unread inbox and co-streak/sync history. | Both accounts progress independently, receive one eligible event and cannot bypass trust or read a blocked/ended conversation. |
| S3 — Friends and invitations | Private Friend Compare, per-game friend links, consent, invitation lifecycle, comparison UI and share cards. | Valid links reveal only mutually eligible completed results; expired, revoked, reused, self and blocked invites fail safely. |
| S4 — Daily games foundation | Games hub, versioned deterministic run API, first attempt and personal records, practice, game catalogue and weekly Studio publishing. Integrate chosen solo/duo prototypes only after founder selection. | Two real browser sessions on desktop/mobile complete the selected games in their own time, with identical seeded content and server-checked outcomes. |
| S5 — Private parties | Invite room state machine, secret rounds, host controls, reconnect, group reveal and scheduled Party Hour. | Four-account QA verifies admission, block conflicts, secrecy, host departure, timeout, duplicate inputs and spoiler-free recap. |
| S6 — Free-text conversation | Moderation queue, reports, sanctions/appeals, text composer, retention/export/deletion, Level 2 trust checks, G4 and conversation release flags. | Independent safety, permission, load and two-account production QA pass; founder and legal review approve activation. |
| S7 — Live co-op | Prototype selected split-control game, authoritative room transport, command wheel and latency/reconnect handling. | Both participants can coordinate on mobile/desktop; fabricated inputs, disconnects and repeated terminal events cannot earn false scores. |
| S8 — Competition and seasons | Optional gated launch of daily/weekly boards, leagues, season cosmetics and duo boards. | Real unique-account counts, coarse/opt-in privacy floors, fair tie/reset rules, abuse review and founder approval. |
| S9 — Launch readiness | Production deployment and migrations, private QA, accessibility, 200 simultaneous users across active rooms and games, latency/error monitoring, retention measurement and rollback. | Real reachable flows pass; no unresolved critical security, privacy or blocking defects. |

Phase S1 and S2 can progress independently of the final game selection by using existing verified Duo/Orbit activities. Production Google sign-in currently reports an unconfigured handler, so fix that entry point and verify two distinct signed accounts before live social QA. S3 and text-safety foundations can proceed next. S4 and S7 need game selection before implementation. Suggested first social release scope is S1–S3 (rough planning range 5–9 working days); S4–S9 require separate estimates once game choices, transport, review capacity and release approvals are settled.

### Common storage, performance and QA

Plan account/Orbit-scoped conversation threads and idempotent messages, moderation cases and sanctions, private invites and acceptances, immutable game editions/attempts/results, shared progress, room members/rounds/submissions and aggregated ranking/season records. Reuse existing entities and services where possible. Pin editions and policy revisions, index membership/account/creation keys, cap result page sizes and payloads, and serialize finalization in transactions. Use the worker queue for scheduled rollover, recap, nudge, room expiry and aggregate computation. Cache published content and aggregates, keep private data out of shared caches, render animations locally and avoid continuous database queries for live physics.

Acceptance must cover two distinct age-confirmed signed accounts, separate private QA fixtures, multiple devices for one account, bilateral blocks, unauthorized access, concurrent completion, reconnect, closed Orbit, moderation and consent withdrawal, 7 AM IST rollover, notification deduplication, retries, account export/erasure, mobile Safari/Chrome and desktop Chrome, keyboard access and reduced motion. Measure throughput and latency against 200 simultaneous participants with mixed activity types. Analytics require consent and should measure voluntary replay, meaningful shared completions, retention and ratings without fabricated activity. Record exact test and deployed reachability status before marking a feature Working.

## Sources and integration context

- Founder-supplied Ghost Twin prototype discussion: 30-second obstacle course, one-finger steering, own best ghost, daily seeded courses and quick retries.
- Founder-supplied *Oddly — Features to Keep: Chat, Games, Party* PDF: chat trust ladder, Friend Compare, shared streaks, perception comparisons, Telepathy, solo and duo activities, split-control co-op, private parties, leaderboards, seasons, sharing and optional practice. The supplied six-page PDF predates Ghost Twin.
- [Current product definition](../product.md), [project memory](../memory.md), [Playground Studio mechanics](playground-nodes.md), [Mission Control specification](admin-panel-spec.md), and [design system](../design.md).
