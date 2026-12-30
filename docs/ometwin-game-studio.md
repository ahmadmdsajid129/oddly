# OmeTwin Game Studio — no-code engine and competitive games

Planning specification, 2026-12-21. Tasks ENG-01–04, MS-01–02 and PE-01–02 in the [master roadmap](ometwin-next-roadmap.md).

## The studio

Evolve Playground Studio into an extensible 2D game and interactive-question engine. Authors create rules as well as levels, then playtest and publish approved versions. Existing Hidden Twin, Ghost Twin, Twin Perception and Duo editors become templates/adapters. Genuinely new low-level capabilities can be added to the shared engine once and reused in many games.

```text
 Project / Edition    Undo Redo    ▶ Play   Validate   Publish
 ┌───────────────┬───────────────────────┬───────────────────┐
 │ Scenes        │                       │ Inspector         │
 │ Object tree   │    Interactive canvas │ Transform         │
 │ Assets/tools  │    (desktop/mobile)   │ Appearance        │
 │ Components    │                       │ Physics / rules   │
 ├───────────────┴───────────────────────┴───────────────────┤
 │ Visual logic  │ Timeline │ Variables │ Debugger │ Results  │
 └───────────────────────────────────────────────────────────┘
```

Desktop supports dockable/resizable panels and keyboard shortcuts. Tablet and mobile provide canvas-first playtesting and accessible inspector sheets. Use the existing admin shell, design tokens and a clear distinction between editing and running. The founder can switch between a simple question editor and the full engine without losing work.

| Workspace | Author capabilities |
| --- | --- |
| Projects and scenes | Scene hierarchy, reusable templates, transitions, branching tasks, menus, variants, version history, undo/redo and autosave |
| Drawing canvas | Pencil, line, polygon, ellipse, curves, eraser, fill, grids, snapping, selection, group, transform, crop, masks, alignment, layers and reusable hand-drawn symbols |
| Assets | Existing stickers, shapes, approved local sprites and sounds, author-uploaded sanitized artwork with size/type bounds, deterministic naming and previews |
| Objects | Text, images, shapes, buttons, answer areas, drag targets, particles, paths, counters, grids, interactive tokens, groups and component instances |
| Inspector | Position, scale, rotation, pivot, color token, visibility, hit area, collision shapes, constraints, anchors, responsive layout and object-specific properties |
| Rules | Typed events, conditions, actions, expressions, local/player/scene/round state, comparisons, branches, bounded loops, lists, counter and timer nodes |
| Inputs | Click/tap, drag, swipe, keyboard, hold, release, pointer movement, multi-touch when supported, selection and accessible alternative controls |
| Motion and physics | Velocity, acceleration, gravity, bounce, friction, overlap/collision, path following, constraints and deterministic fixed-step updates |
| Timeline | Keyframes for transforms, visibility, animation, timers and staged memory/reaction displays, preview/scrub, reduced-motion setting |
| Procedural content | Seeded shuffle, weighted choice, constrained placement, arithmetic, sequences, grids, graphs, symmetry, generated distractors and bounded solver checks |
| Answers and scoring | Choice, multi-choice, ordered sequence, hotspot, matching, numeric tolerance, drawn/dragged path, state predicate, time budget, accuracy and custom win condition |
| Multiplayer | Sealed per-player inputs, synchronized start, turn-taking, shared state, role-restricted controls, reveal rules and reconnection |
| Debugging | Breakpoints, event trace, inspect state/variables, step tick, replay seeded inputs, compare client/server results and mobile simulation |
| Validation | Schema/type checks, unreachable states, loops/time/memory bounds, impossible puzzles, duplicate distractors, missing accessibility alternatives and scoring invariants |
| AI assistant | Create editable draft scene/logic/template from a description, suggest variants and validate them. Approval remains with the owner. External AI service is optional and requires configured credentials and budget approval |
| Publishing | Draft → validated → approved → scheduled → published → retired, immutable version, changelog and rollback of future editions |

### Engine architecture

Use a typed declarative scene and rules schema with stable IDs and explicit schema versions. The compiler validates references, event types, effects, permitted properties and execution bounds. The browser renders and collects bounded input events, while a shared deterministic runtime validates and replays authoritative attempts on the server. Ranked games cannot execute arbitrary author JavaScript, network requests or untrusted scripts. Cap geometry, assets, events, object counts, timer count, iterations, memory, total replay duration and multiplayer state size. Invalid or timed-out games fail validation with actionable errors.

Use seeded PRNG, deterministic time steps, explicit input sequence numbers, canonical serialization and pinned engine/rule revisions. Content migrations introduce new versions while preserving replay support for previous ones. Keep rendering flexible with a responsive logical canvas, pointer coordinate normalization and accessible keyboard/tap alternatives. Use spatial indexing for many-object collision/hit testing when benchmarks justify it, incremental state updates and bounded queues. Avoid retaining full runtime objects per disconnected player. Server replay and score updates are transactional and idempotent.

Authoring example: draw five abstract faces on the canvas, attach a rotate action to a slider, use a match rule checking angular tolerance, add seeded distractors, create a timer and bind success to accuracy. Save this as a reusable Visual Rotation template. Publish a fixed edition for competitive play and generate fresh seeds for practice. The server evaluates the angle independently of the drawing UI.

Engine milestone proof: build a delayed-mirror puzzle entirely in Studio. Create two objects, record a bounded player input history, replay reflected moves after a timer delay, detect an obstacle collision, require both objects on target and compute accuracy. Then author a visual Mind Sprint item and a Perception variant with the same primitives. Validate and replay on desktop/mobile without new game-specific code.

## Engine v1 implementation (2026-12-22)

Mission Control → Playground Studio → Game Engine (`/studio/engine`) provides a visual canvas, scene/object tree, inspector, asset library, rule columns, variables, timeline, playtest/debug controls and publication history. The newly authored game catalogue is reached from the player Game Desk → Workshop games (`/games/workshop`). Games are verified but unranked. Private playtest proofs stay in Mission Control.

1. Create a blank project or start with an editable template. Set the game mode, seed and time budget.
2. Place shapes, text, buttons, hand-drawn paths or bounded PNG/JPEG artwork. Drag and snap pieces, edit transform/appearance, group anchors and collision/physics settings.
3. Add a visual WHEN event, IF conditions and DO actions. References can read input, object properties and variables. Actions support arithmetic, seeded random numbers, delayed/repeated assignments, scene transitions, sound cues and a custom score/outcome finish. Timeline keyframes can step or interpolate properties. Pointer, keyboard, hold and swipe events are replayed from the same bounded inputs.
4. Playtest, pause, step tick-by-tick, select a breakpoint, inspect values and scrub the replay. Record a winning proof for each role. The bounded short-solution search can suggest a proof; absence of a result does not establish impossibility. For a Duo project, define the shared goal and record two compatible winning proofs.
5. Save a draft, validate on the server, approve, and publish for a chosen IST day. Future revisions can be rolled back. Each real attempt keeps its immutable revision. New publications never modify submitted results; a current edition cannot be replaced mid-day.

The deterministic engine supports 800×500 logical coordinates, 20 Hz ticks, up to eight scenes, 48 objects per scene, 24 numeric variables, a bounded action queue and event/operation budgets. Scene definitions are typed JSON only. Server replay owns game scores, outcome stamps and completion. Two-player rooms require active mutual Orbit membership and separate signed attempts, reveal the peer score only after both seal and honor account-wide blocking. Solo and Twin results are integrated into the account data export/erasure and consented Content Radar. Local unfinished checkpoints can be replayed on the same browser within the server deadline.

The delayed mirror acceptance example uses a Right movement action, a four-tick delayed reflected property assignment, obstacle collision, and a win predicate requiring both pieces on their targets. It is authored from a blank scene using Studio controls. The same primitives implement the visual symbol and rotation examples. Existing Hidden Twin weekly, Ghost and Perception level workflows and Daily Duo implementations stay playable and retain their original formats. The new engine can publish its own Workshop games now. Direct legacy-mechanic conversion and embedding custom engine games into ranked Mind Sprint, Perception and Hidden Twin editions are follow-up integration work. The first v1 release used a local description-to-template helper. The extensions below add shared live rounds, pinch input, advanced artwork tools, scene-graph reuse and optional provider-backed authoring.

## Phase 3 Studio extensions

- **Artwork and layout.** Edit path points, insert or erase points, switch straight lines to smooth curves, open or close shapes and mirror artwork. Object artwork can be flipped, cropped by percentage and clipped with a rectangle, triangle or ellipse mask. Choose a workspace arrangement, duplicate scenes and import exported projects as reusable scene graphs with isolated variables, asset IDs and scene links.
- **Input.** Pinch events use normalized logical coordinates and a signed distance change exposed as the `dx` input field. Pinch buttons provide an alternative to a two-finger gesture. The same input format drives playtests and authoritative replay.
- **Live Workshop.** Pick Live shared Twin in Studio. A reusable split-control example demonstrates two role-specific controls and one win condition. Switch roles during the same Studio proof. In the player Workshop, two confirmed members of an active Orbit join the same pinned edition. Migration 049 stores a synchronized start and a bounded, idempotent event log. The server assigns each event a tick and role, verifies the single shared result and rechecks Orbit membership and blocks on state reads and inputs. Visible clients refresh snapshots at 750 ms intervals and resume from the authoritative room after a reload. This cadence is aimed at cooperative puzzles. Existing asynchronous games still seal separate contributions.
- **Legacy practice.** Export a Ghost or Perception level from Level Workshop and import it in Game Engine. Ghost openings become a sequential, editable course map. Perception level parameters become five editable short challenges. These are unranked Workshop adaptations. Hidden Twin project exports and Daily Duo recipes import as editable Workshop practice. Studio can approve and publish ranked solo Workshop editions.
- **AI game designer.** An owner or admin can send a game description to the server’s OpenAI Responses integration. Set `STUDIO_AI_ENABLED=true`, `STUDIO_AI_MODEL` and `OPENAI_API_KEY` on the API service after arranging credentials and budget. Only the submitted description and reference schema examples go to the provider. The bounded, validated JSON result opens as an editable draft. Playtesting, server proof, approval and publication still apply. Local editable templates are available without provider configuration.

### Free local AI on Windows

From the repository root run `pwsh -File .\scripts\studio-local.ps1`, then open [local Game Studio](http://127.0.0.1:3138/studio/engine). The launcher uses the installed Ollama for Windows or a portable `ollama.exe` under `.local-studio/ollama`. It pulls `qwen2.5-coder:1.5b` once (about 1 GB). Ollama binds to loopback, disables cloud features and receives CPU-only requests. No Render configuration or API key is needed. [Ollama for Windows](https://docs.ollama.com/windows)

In the local **AI game designer**, describe a short solo game and select **Generate with local Ollama**. The small model proposes a bounded blueprint for choice, sequence, memory and maze rounds. Studio compiles it into editable native scenes and rules, rejects invalid or unsolvable layouts, and records a verified winning replay. You can add new mechanics in the regular visual editor after generation. If you change the rules, record a fresh winning proof.

Select **Export** in local Studio, then **Import** in the deployed Game Engine. Successful proof validation carries the original proof into the draft. Use Save draft, review, approve and publish through Mission Control when ready. Model inference and prompts stay on this device. Only the JSON you choose to transfer reaches deployed Studio.

### Ranked Workshop and private live QA

Select **Ranked edition** on a solo project, prove it, save and approve the draft, then publish for a Drop date. An official attempt pins the revision, counts once per account and closes by the next 7 AM IST cutoff. Ranks use the server-replayed score and share a place for equal scores. The player sees their own place and the total verified finishers. Published game rules are visible to the browser, so Workshop ranks measure valid replay performance. Ranked Mind Sprint and rotating Perception editions use their own roadmap.

Export a Hidden Twin project from its Studio and open the file in Game Engine for five editable stamp routes. In the Game Engine template library, choose a Daily Duo mechanic and seed to import its two boards. These preserve the source recipe as practice material, with a fixed circuit path and editable role instructions.

In a two-invite Test Playground room, each signed tester selects **Join private live game**. Player one moves right and player two moves left. Both views verify the same shared score from the room's event log. The test expires with the private room and contributes no public stats.

## Mind Sprint

A short competition with a real friend or kept Twin. Five identical challenges per race, with accuracy primary and verified elapsed time secondary. Each challenge has a published version, deterministic seed, allowed input schema, official solution and time budget.

### Mechanic catalogue for expanded Studio

These 48 candidate mechanics provide a concrete target for reusable authoring primitives. Some become Mind Sprint items, others Perception or shared game templates.

| Family | Mechanics |
| --- | --- |
| Visual search | Odd symbol, missing object, spot difference, hidden shape, visual crowding, matching silhouettes |
| Geometry | Rotation match, symmetry fold, angle estimate, paper balance, thread length, area comparison |
| Memory | Flash sequence, reverse sequence, tile location, color memory, object recall, change blindness |
| Logic | Number sequence, missing rule, matrix pattern, truth puzzle, grid deduction, path constraint |
| Movement | Reaction signal, moving target, endpoint prediction, rhythm sequence, timing estimate, pursuit path |
| Spatial | Maze route, shortest path, mental folding, block arrangement, shape fit, perspective/occlusion |
| Observation | Shade ordering, quantity estimation, pattern completion, proportional size, mirrored pair, distance estimation |
| Cooperative | Complementary map, split-axis movement, delayed mirror, two-part cipher, shared tile arrangement, synchronized beat |

Support static text, illustrated questions, author-drawn puzzles, timed reveals, interactive canvas challenges and combinations. Each mechanic needs accessible controls. Color-only or sound-only clues need equivalent cues. Calibration measures task performance, with no IQ label or psychological diagnosis.

### Race lifecycle

1. Friend Compare invitation or an active Orbit challenge creates a private race, scoped to two distinct accounts. Invites expire, are revocable, single-claim and rate-limited. Both agree to participate. Blocks override invitations and races.
2. The server pins five identical items, revisions, mode and seed. Both players receive the same conditions. No opponent answers or solutions before they are sealed.
3. Asynchronous race issues each player one official attempt with server start/deadline per item. Live race uses a server readiness barrier and countdown, input ordering and reconnectable room state. Allow time to load assets before starting. Reject repeated, late or out-of-order inputs. Practice attempts and rematches are separate and do not overwrite official results.
4. Compare correct counts first. If equal, compare verified elapsed times using a tolerance calibrated against measured network/device variation. Declare a tie within the tolerance. Timeouts receive the published scoring rule. If a ranked session loses timing integrity, record a no-contest or allow an equivalent fresh attempt under bounded policy.
5. Reveal once both submit, notify opted-in participants, offer a rematch with a new edition/seed. A predictive Sprint variant asks Twins to predict each other's puzzle answers with no access to their partner's submissions.

Time measurements use server-controlled start/receipt, ordered events and replay validation. Network time cannot establish exact human reaction time, so timing-sensitive puzzles use appropriate tolerance and separate modes for poor connections/accessibility. Do not use a client-reported elapsed number as authoritative. Detect repeated implausible results, impossible event sequences and reused attempts, with review for uncertain anomalies.

Illustrative share card:

```text
        OMETWIN MIND SPRINT
    [Your sticker]    [Friend sticker]
          5/5              4/5
         18.4s            15.2s
                YOU WON
```

Share cards use actual verified result data, anonymized names and both users' sharing permissions. Omit answers, contact details and private identifiers. Provide winner/tie/pending states. Render the familiar paper-ticket style with a compact mobile layout. Accuracy wins even if the other user is faster.

## Twin Perception

Phase 4 connects the Game Engine to both daily competitions. In Studio, load a Mind Sprint or Twin Perception edition template and edit its five scenes. Each scene needs two to six labeled tap choices and exactly one winning rule. Add canvas artwork, descriptive instructions and an optional memory clue. Approve the revision and schedule a Drop date. After the date passes, the edition can also be selected for private challenges. An official edition stays pinned once the first player starts. Studio projects intended for these editions are excluded from the public Workshop catalogue to keep their solutions private.

Twin Perception picks five of six families from 36 seeded puzzle rules. Each rule appears five times over a 36-Drop rotation. The server stores each day's generated board, and an approved Studio publication can supply that edition instead. The existing Mind Sprint rotation keeps its 30 templates. Daily ranks use accuracy with shared competition ranks for ties. Private timed Mind Sprint compares correct counts, then server-measured time outside a 750 ms tolerance. A player has 30 seconds per timed round, and a late selection scores zero for that round. Live races begin with a shared six-second countdown after both players are ready. Accuracy-only and Twin Prediction modes remove the time tiebreaker. Prediction scores count correct guesses about the actual choices a Twin sealed.

Perception accuracy compares answers with the puzzle targets. Sync compares the two players' answers using exact agreement or normalized distance for ordered choices. Daily Sync requires separate consent for that Orbit and edition. Private race cards require both players' permission and omit answers and identifiers. Two friends can separately consent to a Friend Orbit after a completed race, subject to the existing Orbit limit, blocks and chat unlock.

Five ranked mini-games rotate every 7 AM IST from an expandable 30–50 mechanic library. All users in a ranked edition receive the same five puzzle revisions and conditions. Weekly/daily scheduling selects new mechanics and levels from approved content, with bounded repetition. Keep archived attempts on their original scoring versions.

| Mode | Experience |
| --- | --- |
| Daily edition | Five identical ranked challenges for everyone in the edition |
| Twin comparison | Compare the same edition's sealed results asynchronously with consent |
| Practice | Fresh authorized seeds, optional adaptive difficulty and unlimited practice within resource limits |
| Private challenge | Friend or Twin invitation to a pinned separate edition |

Treat individual accuracy and perception similarity separately. Normalize per-mechanic error into a documented bounded scale. Compare each partner's actual response to the other on the same task/version. For example, normalized absolute error on a positional estimate can yield similarity 100 × (1 − absolute difference / allowed range). For categorical tasks, use agreement; for sequences, use an explicit normalized sequence distance. Aggregate only common completed items with versioned weights, report sample size and show coverage. Speed is a separate dimension. Do not infer personality, intelligence or relationship quality from game scores.

The model in the [content intelligence spec](ometwin-content-intelligence.md) can estimate difficulty and predict demand, suggest new templates and schedule approved daily editions with diversity and fairness constraints. Practice may adapt if users opt in.

### Verification

- Test at least 1,000 seeded generated instances per relevant template, invalid graphs, cycles, impossible target constraints, event limits, server/client replay agreement, old version loading and rollback.
- Exercise canvas creation, drawing, editing, undo/redo, mobile playtesting, asset security, permission checks, approval and production publication. Verify generated templates are editable and validated before use.
- Test race invites, simultaneous claims, late requests, duplicate input, disconnect, compromised timers, equal score/time, block/consent, no-show and asynchronous completion. Ensure private QA and practice cannot pollute official scores.
- Test identical ranked puzzle delivery, option and coordinate validation, accuracy/Sync bounds, no-common-game state, archived results and share consent. Run throughput and memory benchmarks before enabling simultaneous live rooms.
