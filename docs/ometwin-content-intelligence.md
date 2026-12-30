# OmeTwin — ML and automated content intelligence

Planning specification, 2026-12-21. Tasks DATA-01 and ML-01–04 in the [master roadmap](ometwin-next-roadmap.md).

## Goal

Give the founder an actionable Mission Control view of content quality, difficulty, unmet demand, scheduling and inventory. Once enough evidence exists, allow the backend to schedule suitable approved questions and games automatically. The system should improve through genuine feedback and measured outcomes.

Use specialized small models sharing a common analytics and model lifecycle. An existing explainable ranker, dataset extraction, shadow inference and admin ML routes provide potential infrastructure for reuse after auditing. The stranger-matching ranker remains parked unless separately authorized. Daily Drop content is shared within its lane and ranked game editions are identical for participants.

## Data foundation

Collect analytics only with player consent. Keep operational records required for play, safety and delivery separate from optional ML events. Use pseudonymous identifiers, short retention for event-level data, deletion propagation, aggregate privacy floors of at least the existing k ≥ 20 internal rule and applicable higher public disclosure thresholds. Avoid raw chat, message evidence, contact details, exact location, sensitive traits, inferred personality and IQ. The moderation system has its own restricted purpose.

| Event or fact | Inputs |
| --- | --- |
| Eligible presentation | Content revision, mode, edition, category, slot, assignment policy, decision propensity where applicable |
| Voluntary start | Eligible player starts an offered game or question |
| Completion | Valid completion, accuracy, hints, errors, verified time bucket, attempt mode, abandoned/expired state |
| Explicit feedback | Optional simple enjoyment/challenge rating, content report, replay/rematch request |
| Shared play | Both completed, time until shared reveal, voluntary follow-up activity |
| Return | Cohort-level next-day/weekly eligible return, respecting consent |
| Operation | Aggregate latency/errors, queue and capacity measurements, inventory state and publication status |

Track exposures separately from starts and completions to avoid survivor bias. Include incomplete attempts and censor time at expiry in duration modelling. Deduplicate events with stable IDs. Job-based aggregations populate indexed fact tables and cache dashboard outputs. Avoid heavy joins or model inference on every gameplay request. Use incremental rollups and bounded extraction, no unnecessary duplicate raw events.

## What the models predict

| Surface | Target and inputs | Founder/system action |
| --- | --- | --- |
| Final Coincidence | Conditional completion, comfort rating, reveal rate, report rate, eligible unseen inventory | Suggest topics and option wording, retire poor-performing content after review, rank approved unseen pool and forecast replenishment |
| Mind Sprint | Solve probability, typical time, difficulty, abandonment, rematch rate by item/template | Recommend visual/logic/reaction content, select fair five-item edition and difficulty mix |
| Twin Perception | Solve/error distribution, challenge ratings, variability and replay | Suggest new mechanics and schedule diverse daily editions |
| Hidden Twin | Discovery/solve rate, hint use, time bands and completion | Tune ticket puzzle difficulty, recommend fresh approved outcomes |
| Ghost Twin | Survival distribution, checkpoint failures, rematch and completion | Flag overly difficult geometry, calibrate course speed/obstacles and advise new levels |
| Duo and Orbit games | Both-complete rate, completion delay, voluntary replay and ratings | Suggest cooperative activities that work asynchronously and balance difficulty |
| Party/private rooms | Room fill, round completion, voluntary rematch and dropout | Recommend round mix, room capacity and suitable Party Hour scheduling |
| Lane Drop content | Option distribution, completion and explicit quality feedback by lane/version | Forecast broad demand and recommend globally shared approved lane content |
| Optional discovery | Start/finish and explicit interests within separately permitted optional content | Offer a short relevant game list, with controls and deterministic fallback |
| Notifications | Delivery, voluntary opt-in interaction, dismissals and opt-outs | Recommend bounded timing by opted-in cohort, preserve separate chat and Drop settings |
| Onboarding and layout | Aggregate progression and feature discoverability | Suggest navigation improvements and evaluate controlled UX experiments |
| Content duplicates | Normalized text and approved content embeddings | Flag duplicates, semantic overlap and underrepresented topics for owner review |
| Integrity | Impossible game inputs, repeated anomalies and aggregate distribution shifts | Flag possible cheating or broken games with review and deterministic rule enforcement |
| Chat safety | Abuse/contact evasion categories and uncertainty in restricted pipeline | Assist moderation and review, never use private messages for general ranking |
| Operations | Aggregate player/room traffic, processing time, inventory consumption | Forecast database/worker capacity, warm caches, schedule jobs and warn owner |

Existing rarity remains based on genuine settled records and privacy rules. Models can help detect anomalies and insufficient samples. Existing matching formula and block rules remain authoritative. Research on matching quality may use consented, aggregate evaluation in shadow mode, with separate founder approval before any new matching behavior.

## Modeling stages

### Stage A — reliable baselines and descriptive demand

Start with Beta-smoothed probabilities for completion and per-item solve rates, quantile summaries for duration, confidence intervals and inventory forecasts. Use explicit rating and replay counts beside completion. Protect low-sample estimates: initial owner-only recommendation threshold is 100 eligible exposures and 50 distinct participants with an applicable metric, subject to privacy floors. For ratings, show actual consenting rating count and uncertainty. These are starting operating thresholds to calibrate, never fabricated data. New content receives a bounded allocation from approved inventory for measured exploration.

For subjective prompts, measure option entropy, response balance, completion and feedback. A subjective answer has no correct choice. For deterministic puzzles, estimate success rate, independently record time/hints and use difficulty bands. Example recommendation: “Visual rotation items have strong voluntary replay; create 10 more variants targeting a 50–75% solve rate.” Display the evidence count, date window and estimated interval only when supported by data.

Begin with transparent baselines and evaluate data quality before investing in more complex models. [Google Rules of ML](https://developers.google.com/machine-learning/guides/rules-of-ml).

### Stage B — train and evaluate small models

Use regularized logistic regression or gradient-boosted trees for solve/completion/return probabilities and quantile regression for predicted solve time. Hierarchical smoothing across related mechanics improves estimates for new levels. Item difficulty models may include an optional item-response component for calibrated tasks, restricted to game-specific behavior. Do not label ability or IQ. [Item response theory overview](https://pmc.ncbi.nlm.nih.gov/articles/PMC5472621/).

Demand combines eligible-start probability, voluntary replay and explicit satisfaction while controlling for slot exposure and difficulty. Train globally with time-ordered holdouts and hold out some content revisions, ensuring features known before a decision do not contain future outcomes. Evaluate calibration, Brier score/log loss, time quantile error, ranking quality, cohort stability and performance on new content. Compare against simple baselines. Report uncertainty and the meaningful missing-data rate.

Schedule CPU-capable batch training/scoring in the existing worker or a dedicated bounded job. Store model artifacts, training window, consent-filtered dataset version, feature schema, metrics, decision policy and approvals. Cache published scores per item/version. A missing, stale or failed model automatically falls back to deterministic curated scheduling. Deployment starts with shadow estimates, followed by a small consented evaluation and a founder-approved automation policy. Monitor drift, calibration, abuse reports, resource usage and rollback thresholds. [NIST AI Risk Management Framework](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf).

### Stage C — controlled exploration and optional recommendations

For eligible optional games, a contextual bandit can eventually choose between approved options with a known probability. Log the eligible action set, chosen action, propensity, policy version, context limited to consented game signals and measured reward. Evaluate offline with propensity weighting or doubly robust estimators when overlap and logged data are sufficient. Follow with bounded randomized policy evaluation and stop conditions. [Doubly robust policy evaluation](https://arxiv.org/abs/1103.4601).

Optimize for satisfying short interactions, challenge completion, voluntary repeat and low reports/opt-outs. Respect accessibility, variety and caps on nudges. A long session is not inherently a success metric. Daily Drops and competitive editions remain globally consistent. User-controlled optional practice may adapt to difficulty preference.

## Automatic publishing

1. Founder authors/imports content into Mission Control or Studio. The system validates the item and tests generated puzzles before accepting a draft.
2. Founder reviews and approves once. The backend activates approved questions, checks game revisions and fills the eligible scheduling queue. New draft content never becomes live through a prediction.
3. A scheduled job produces candidate editions from approved, valid and unexpired inventory, considering availability, difficulty bands, diversity, novelty, constraints and content quality predictions. Deterministic baselines work from day one.
4. For Final Coincidence, account-level common-unseen eligibility and immutable Orbit assignment win over all ranking predictions. For ranked editions, constraints enforce the same published edition for every eligible player. Avoid duplicate item identities in a single race.
5. Validate solvability, options, assets, timing, thresholds and release windows. Atomically publish and pin the edition. Record policy/version, rationale, warnings and rollback pointer.
6. Daily rollups measure results and forecast inventory. Generate replenishment alerts and creator tasks with evidence. If engagement is weak, propose authoring changes or reduce future allocations under an approved policy. Existing played editions remain valid. Content requiring safety review follows the withdrawal flow.

Owner dashboard tabs:

- **Content radar** — inventory coverage, upcoming slots, predicted depletion, draft/approved/published availability.
- **What to build next** — ranked authoring suggestions by mechanic/topic, observed evidence, demand gap, predicted difficulty and confidence.
- **Difficulty lab** — solve/time/abandonment distributions, sample sizes, early-vs-settled performance, template comparison.
- **Publish queue** — candidate items and editions, schedule, reasons, validations, pause, manual override and rollback.
- **Model registry** — dataset/version, baseline and evaluation metrics, serving status, drift/quality alerts and change approval.

The founder controls the scheduling policy, approval, pause and override. Ordinary publication should require no daily manual action. Alerts are deduplicated by problem and severity; resolve when inventory recovers. Do not start paid model services or new infrastructure spending without owner authorization.

## Acceptance criteria

- Consent disabled, withdrawal/deletion and low-cohort cases are handled correctly. No raw chat or identity appears in engagement datasets. Dashboard states are based on actual evidence and say when data is insufficient.
- Re-run the same versioned training data and policy with reproducible results. Validate no future leakage, holdout quality, calibration, negative outcomes, cold start, model outage and drift.
- Simulate 1,000 approved plus draft/rejected questions, concurrent assignment, near-exhausted users, unavailable model and scheduled publication. No duplicate account exposure, no unapproved content and no change to ongoing ranked editions.
- Confirm policy rollback, paused publishing, exact decision audit and founder override. Measure training queue, DB/query cost and gameplay latency independently. Establish launch thresholds from measured baseline, local tests and observed production QA.

Treat reliable data collection, deterministic policy and owner controls as deliverables before claiming successful ML automation. Real prediction quality will be known only after collecting and assessing adequate consented traffic.

## Phase 5 implementation

Mission Control → Content Radar → Forecasts and publishing opens inventory, authoring suggestions, the Difficulty Lab, the publish queue and the model registry. Migrations 053–054 add anonymized model artifacts and dataset fingerprints, versioned publishing policy, deduplicated alerts and privacy invalidation. A bounded batch on the existing API or worker uses settled data after 07:20 IST. It runs on CPU and has no model API, additional compute service or paid dependencies.

The training features are content surface, approved category and game mode. Logistically modelled starts, completions, high-accuracy results and return have separate temporal and unseen-revision gates. The time model estimates log-duration quantiles conditional on verified completion. It compares held-out quantile loss with a pooled baseline. Incomplete attempts are reported separately. A ranked edition solve requires at least 80% accuracy. The Difficulty Lab also aggregates which ranked rounds were reached, answered and solved. Model training never reads chat text or includes account identifiers in its artifacts. Consent withdrawal or erasure invalidates older model snapshots and schedules affected daily facts for recomputation.

Shadow is the production default. An authorized administrator can select curated scheduling that fills a three-day runway from validated, approved Studio revisions in approval order with category variety. Model-assisted mode requires supported held-out evidence and uses the curated order when a current candidate forecast is unavailable. The queue allows manual holds and rollback of a future Radar publication. Rollback releases only that publication and keeps the date held for Studio. Today's editions and pinned results remain immutable. Final Coincidence uses the same approval, language, reserve and common-unseen checks it always used. In model mode a supported aggregate topic forecast can guide some assignments, while one quarter keep deterministic rotation.

Optional discovery shows the same aggregate game suggestion to players who opted into personalization. Notification timing is an advisory about observed reads among consenting recipients. Capacity and integrity indicators are aggregate. Existing moderation tools handle reviews independently. Phase 5 does not automate alert delivery changes or penalties. Party-specific models and causal experiments need those surfaces and enough real evidence.
