# Final Coincidence, chat safety and Telepathy

Planning specification, 2026-12-21. Implementation tasks FC-01–03, CS-01–02 and TP-01–02 in the [master roadmap](ometwin-next-roadmap.md).

## Final Coincidence

Final Coincidence remains the single chat-unlock activity after mutual Keep. Each Twin chooses an answer, predicts the other's answer and consents to chat. Reveal only after both finish. Correctness has no effect on chat access. Users may participate hours or days apart.

### Mission Control — Final Coincidence Questions

Build a dedicated owner-managed library with the following views:

| View | Function |
| --- | --- |
| Add questions | Add one, paste a batch, or import CSV/JSON of 1,000+ questions with row-specific validation |
| Review | Preview wording and options, approve individually or in a reviewed batch, reject duplicates and unsafe content |
| Ready to use | Approved eligible versions, language, tags, age policy, reserve flag and status |
| Used / exposure | Number of eligible accounts reached, per-account seen coverage (restricted to authorized support), assignments and completion aggregates |
| Inventory health | Common-unseen availability, low-stock alerts, estimated days of coverage and stock by language and category |
| Archived | Retired versions, reasons, revision history and audited emergency withdrawal |
| Recommendations | Suggested topics and formats from approved aggregate analytics |

Each question has a stable identity and immutable revisions, two distinct valid options, language, topic, content status and timestamps. Normalize text and option order for duplicate detection, flag semantic near-duplicates for review. Validate length, age suitability, abuse, sensitive topics and contact details. Content remains pending until an owner approves. Approved content automatically joins the eligible pool at its activation time. No manual assignment or daily posting is needed.

Example content: “Your friend sends 37 reels” (Watch all / React without watching), “Your social battery runs out” (Go home / Stay for the plot), “The group chat makes a last-minute plan” (I'm in / I need notice). Founder supplies and approves the real initial library. Avoid stereotypes, invasive questions, politics and sensitive inference.

### Server assignment and safety

The current selector hashes an Orbit identifier into five predefined prompts. Replace that path with:

1. Confirm an active mutually kept Orbit and distinct eligible accounts, including account-wide blocks.
2. Lock account assignment state in stable account-ID order and check whether this Orbit already has a question revision. Reuse the existing revision on retries.
3. Select from active approved questions unseen and unreserved by either account. Use indexed exclusion against account-question identity and a bounded candidate strategy with an exact fallback. Diversify topic and use a stable random tie-break. Ranking can later incorporate aggregate completion/quality signals.
4. Atomically persist the Orbit's question revision and both account reservations. Record delivery exposure separately from reservation. Reserved questions count as unavailable for future Orbits to avoid parallel duplicates.
5. Return the same prompt and option identifiers to each Twin, validate submissions against the pinned revision, seal both responses, and reveal atomically. Consent and mutual Keep remain mandatory. Blocks override previous unlocks.

Logical storage includes question/revision, account-question reservation/exposure, and Orbit assignment with unique account/question and Orbit keys. Index status/language and account/question lookups. Preserve every existing legacy round and answer, record its stable question identity when known and safely treat unknown older exposures conservatively. Never reinterpret old responses through edited wording.

The library is reusable between unrelated people. A question seen by one account remains eligible for other accounts. Inventory health therefore measures eligible common-unseen coverage, not a globally consumed-question counter. Track low availability among active accounts and real/potential eligible pairs using bounded sampled cohorts. Start with stock warnings at 50 remaining per monitored account and a critical warning at 10, plus a projected coverage warning seven days ahead. Calibrate these operational defaults with real consumption. Use a reserved approved pool when ordinary inventory runs low, deduplicate alerts and surface them through Mission Control and configured owner alerts.

**Exhaustion policy proposal.** No silent repetition. Try the approved reserve using the same unseen rules. If both pools are exhausted, reveal availability honestly and offer a mutual one-tap Final Coincidence consent fallback so a shortage cannot indefinitely prevent conversation. Audit fallback use and alert the owner immediately. Founder should confirm this exceptional policy before activation. If an assigned question is unsafe and withdrawn, preserve audit history, revoke unrevealed prompts, clear affected pending responses and assign a fresh eligible revision with renewed consent.

Tests cover 1,000-question imports, duplicate reorder/edit, disjoint histories, multiple Orbits sharing an account, concurrent assignments and retries, inventory exhaustion, invalid answers, blocked accounts, legacy histories and both users completing on different days. Private QA may use its own library fixture and must never consume real account inventory.

## Chat safety

Support screened typed text, approved emojis and first-party stickers/presets. All media upload types, files, audio, videos, external links and contact exchange are forbidden. Backend schemas accept only specific message kinds with bounded length and valid catalogue IDs. Reject unexpected fields and unsupported message kinds. Apply identical rules to all chat entry points, including real-time transport and retries.

### Screening pipeline

| Stage | Required behavior |
| --- | --- |
| Authorization | Real signed-in eligible account, active mutual consent, no block or sanction, rate and size limits |
| Canonicalization | Unicode NFKC/case-fold, confusable mappings, zero-width/bidi control handling, whitespace/punctuation variants and common leetspeak |
| Contact detection | URLs, email, phone numbers, spelled-out numbers, spaced digits, social handles, platform invitations, QR references and common multilingual contact-exchange phrasing |
| Abuse detection | Threats, harassment, sexual coercion, slurs, stalking, spam and targeted multilingual abuse, including Hindi and Hinglish |
| Context | Inspect a bounded recent message window by sender and conversation, including attempts spanning messages or speakers. Detect cumulative contact patterns and evasion without storing raw text in analytics |
| Contextual classifier | Calibrated multilingual moderation model for disguised language and meaning, with category scores and uncertainty. Combine with deterministic blocks |
| Decision | Permit eligible content, reject violations before delivery, or hold uncertain content for review. If screening is unavailable, fail closed for arbitrary text and explain retry. Approved stickers remain subject to authorization |
| Enforcement | Record a redacted reason and idempotent violation identifier, update account strike state transactionally, notify relevant clients and moderation queue |

Use allowlisted IDs for structured content and server-side semantic validation for text. Prevent malicious markup by rendering messages as text, limit expensive normalization/model work and audit all routes. Keep the approved sticker catalogue closed to arbitrary uploads. [OWASP input validation guidance](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html).

Contextual moderation should use the smallest useful on-server model or isolated inference service, with timeouts, bounded batches and a circuit breaker. Evaluate English, Hindi, Hinglish and supported scripts on founder-reviewed adversarial and ordinary conversation examples. A model's uncertain classification can hold a message, and a moderator can confirm/reverse the event. No claim of detecting every conceivable private code.

### Sanction ladder

| Confirmed violation | Account-wide restriction |
| --- | --- |
| First | 24 hours |
| Second | 7 days |
| Third | Permanent chat/contact ban |

Enforce using account identity across devices, sessions and all relevant Orbits/rooms. Use server timestamps and account-level strike history, with atomic deduplication so retries cannot escalate twice. A restriction prevents new chat, invites/contact attempts and other moderated messaging surfaces. Existing account-wide block and report semantics remain. Serious threats may trigger immediate protective suspension and review. A platform-wide account ban or restoration after appeal is an explicit moderator action under founder policy.

The dashboard displays severity/category, language, minimal necessary contextual evidence, history, sanctions and expiry, appeal/review status, operator attribution and audit trail. Role-limit evidence access, enforce retention/deletion policies and keep chat data out of general engagement models. Users receive a clear reason, duration and appeal route. Confirmed sanctions survive sign-out and device changes. Rejected text never reaches the other user's inbox or push message.

Tests include benign multilingual expressions, punctuation and Unicode evasion, split contact details across messages, concurrent offending submissions, repeated retries, multilingual false positives, all three sanctions, expiry/appeal, block races, attachment payloads, model outage, push exclusion and restricted accounts attempting alternate Orbits.

## Telepathy — prediction and Sync

Telepathy asks each Twin to independently predict the other's actual answer over repeated rounds. Personal accuracy measures successful guesses. Pair Sync describes prediction agreement beyond chance over accumulated rounds. Both partners can play asynchronously. Passive Orbit activities, Ghost Twin performance and Perception accuracy remain distinct metrics.

### Current gaps and required fixes

| Gap | Fix |
| --- | --- |
| Score withheld until five guesses | Show count and developing raw accuracy from the first resolved guess, with wider uncertainty at low counts |
| Personal-only summary | Both directions plus pair aggregate, each with genuine resolved counts |
| Simplistic population baseline | Use the settled distribution for the actual chosen option, smoothed when eligible |
| Ineligible fallback question | Select only questions with supported, distinct, validated choices and both relevant answers |
| Arbitrary submitted string | Validate guess option ID against the round's pinned option IDs |
| Missing target choice counted incorrect | Keep unresolved or expire unscored |
| Player-level blocks alone | Check active Orbit, mutual Keep, age eligibility and account-wide bilateral blocks for every read/write/notification |
| Past-day submission possible | Server-issued current round/time window, prevent backdated guesses and after-reveal submissions |
| Arbitrary lane when unspecified | Pin the intended lane and question revision, with an explicit eligible-only fallback |

The audit found these issues in the existing shared Telepathy logic and API repository, including option-count fallback and missing active-Orbit authorization. Existing targeted tests passed but did not exercise all of these cases.

### Mathematics proposal

For resolved prediction i, define x_i = 1 when the guessed option equals the target's actual answer, else 0. Let K_i be the actual count of eligible answer options and p_i(g_i) the settled smoothed population probability of the guessed option.

- Raw accuracy = 100 × sum(x_i) / n. Show 0% if zero correct and n > 0. Display “waiting for a resolved round” if n = 0.
- Chance baseline for this specific guess = p_i(g_i). This accounts for a user always choosing the most popular option. Use (count(g_i) + alpha) / (N_i + K_i × alpha), with initial alpha = 1, from eligible settled data. If the cohort falls below the existing privacy floor, use 1/K_i internally and label the score as an estimate.
- Chance-adjusted score = 100 × (sum(x_i) − sum(p_i(g_i))) / sum(1 − p_i(g_i)). A zero denominator is insufficient evidence. Keep negative values available for diagnostics, display the product Sync on a 0–100 scale (clamp only the displayed score).
- Also show the majority-choice benchmark when eligible. The baseline for two independent draws from the same distribution, sum(p_i(k)^2), can be used for answer coincidence statistics, while prediction uses the specific guessed option baseline above.
- Compute both directional scores from actual resolved guesses. Pair score pools resolved observations in both directions, using the same formula. Show each directional count and a separate confidence label. Require predictions in both directions to label a result shared Sync.
- Show a Wilson interval for individual raw accuracy, and cluster uncertainty by round/day for combined and chance-adjusted scores when data is adequate. Label small samples as developing. Five predictions are an initial confidence milestone and do not control chat access.

Freeze settled round option distributions and scoring version when resolving. A provisional result may be labeled pending settlement and subsequently refreshed once. Preserve the historical formula for legacy records or migrate only when source inputs are complete. Never invent missing counts.

Example with two binary rounds: if popular option chances are 0.8 and 0.2 and both predictions are correct, raw and adjusted scores are 100%. If only the popular guess is correct, raw accuracy is 50% and adjusted score is 0% because the sum of expected successes is 1. Dates, n and confidence explain why a developing score can change.

### Round lifecycle

Pin one authorized current game-day round per Orbit/lane and question version at the 7 AM IST boundary. Give each user a sealed guess before the actual answer is exposed. If a target has played and their answer is already visible, exclude that round. Check expiry and eligibility transactionally with submissions. A missing partner leaves a pending/expired round rather than a failed prediction. Historical reads require current permission, and completed results cannot be overwritten. Validate concurrent, duplicate, invalid and cross-lane attempts, actual two-or-more-option distributions, sparse data, zero correctness, blocks, expiration and archive preservation.
