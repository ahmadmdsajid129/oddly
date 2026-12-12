# Brain Lane Architecture Specification (Stage L8 / Feature F39 — Documented Only)

> [!NOTE]
> **Documented Only — Unscheduled for Build:** Per Founder decision (`stage-L0-report.md` #16), the Brain lane is specified here for roadmap completeness only. No database migrations, API routes, worker jobs, or UI components are scheduled or built in v1.

---

## 1. Core Concept

Unlike Everyday, Memes, or Situations (where questions have no objectively right or wrong answers), the **Brain lane** presents 5 daily general-knowledge, logic, or curiosity questions that have a verified correct answer.

- **What "Twin" Means in Brain:** Two players are twins not just when they score similarly, but when they **made the same mistakes and got the same ones right**.
- **Zero-Shaming Invariant:** Results never rank players by IQ, intelligence, or percentile correctness. Copy highlights shared curiosity and shared tricky traps (*"You both fell for the same decoy on Q3!"*).

---

## 2. Knowledge Question Format

A Brain lane Drop uses 5 questions extending the existing `pick1` format with an optional `knowledge` metadata block (never exposed to clients before Drop close):

```json
{
  "format": "pick1",
  "render_variant": "knowledge",
  "prompt": "Which planet has the shortest day in our solar system?",
  "options": [
    { "label": "Mercury", "value": "mercury" },
    { "label": "Jupiter", "value": "jupiter" },
    { "label": "Mars", "value": "mars" },
    { "label": "Saturn", "value": "saturn" }
  ],
  "knowledge_meta": {
    "correct_value": "jupiter",
    "explanation": "Jupiter spins once roughly every 9 hours 55 minutes.",
    "source_citation": "NASA Solar System Exploration (verified public fact)"
  }
}
```

- `knowledge_meta` is stripped from `GET /v1/drop/today?lane=brain` until the Drop window closes at `06:59:59 IST` next day.

---

## 3. Right & Wrong Answer Matching Math

Brain matching reuses the canonical symmetric weighted similarity formula:

$$S(u, v) = \frac{\sum_{k=1}^{5} w_k \cdot s_k(u, v)}{\sum_{k=1}^{5} w_k}$$

where:
- $s_k(u, v) = \mathbb{I}(a_{u,k} = a_{v,k})$ (exact option match — **including matching on the same wrong decoy**).
- $w_k = \frac{I(a_{u,k}) + I(a_{v,k})}{2}$, capped at `match.weight_cap` ($3.5$ bits).
- Because $I(a) = \log_2(1 / p(a))$, two players who both pick a rare wrong decoy ($p(a) = 0.08 \Rightarrow I(a) \approx 3.5$ bits) receive a stronger alignment boost than two players who both pick an obvious correct answer ($p(a) = 0.85 \Rightarrow I(a) \approx 0.23$ bits).
- **Pool Isolation (Rule L2):** Brain submissions, matches, streaks, and Orbits stay isolated in the `brain` lane.

---

## 4. Fairness & Anti-Cheat Design

Knowledge questions introduce an incentive to look up answers online, which undermines honest mistake-based matching. Required safeguards before any future build:

1. **No Correct-Answer Reveal Before Close:** Neither `correct_value` nor `explanation` is returned by any endpoint while the Drop is `live`. They unlock only in the `07:05 IST` recap.
2. **Per-Question Response Timer:** Client records per-question focus/blur and elapsed time; server applies a soft per-question ceiling (`brain.max_question_seconds`, e.g. 20 s) and flags tab-switch/lookup patterns.
3. **No Speed/Score Leaderboard:** Removing public score rankings eliminates the primary incentive to cheat.
4. **Honest Copy for Timed-Out Questions:** A timed-out question is recorded as `skipped` and excluded from $\sum w_k$ (renormalized over answered questions, subject to `match.min_questions_compared`).

---

## 5. Copyright & Editorial Source Rules

- **Original Phrasing Only:** All prompts, decoys, and explanations must be written originally for Oddly; never copy trivia text verbatim from third-party books, quiz sites, or broadcasts.
- **Publicly Verifiable Facts:** Every question requires a `source_citation` (public scientific, historical, or reference source) verified by two reviewers before scheduling.
- **Section 9.1 Compliance:** Politics, religion, caste, health/medical advice, real living people, and brand targets remain strictly forbidden.

---

## 6. Why Brain Lane Is Unscheduled

1. **Product Focus:** Oddly v1 prioritizes instinct, humor, and social-reaction lanes (`Everyday`, `Memes`, `Situations`) where there is no "right" answer and no lookup temptation.
2. **Operational Overhead:** Knowledge questions require ongoing fact-checking, errata handling, and anti-cheat telemetry that are out of scope for Stage C0 / D1 launch readiness.

