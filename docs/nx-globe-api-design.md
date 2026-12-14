# NX-16a & NX-17a: Globe Answer Map & Yesterday's Pulse API Design

**Status:** Approved for v1 (`2026-12-14`)  
**Privacy Rules:** `k >= 20` anonymity floor, delayed aggregates only, zero individual picks.

## 1. `GET /v1/globe/answer-map?lane=<slug>` (`NX-16a`)
- **Window:** Yesterday's locked twin day (`getTwinDay(yesterday)`), never live today.
- **Aggregation:** For each `region` with `>= 20` distinct submissions (`k >= 20`) on yesterday's Drop in that lane, computes the top winning option/answer label and share percentage (`top_pct`).
- **Privacy Guard:** Any region with `< 20` submissions is omitted completely. Returns `{ ok: true, drop_date, lane, regions: [{ region, coords, top_label, top_pct, count }] }`.

## 2. `GET /v1/globe/pulse?lane=<slug>` (`NX-17a`)
- **Window:** Yesterday's locked twin day (`getTwinDay(yesterday)`).
- **Fields:**
  - `twins_formed`: total mutual matches (`count >= 20 ? count : null`)
  - `active_regions`: count of regions with `>= 20` players
  - `busiest_pair`: `{ from_region, to_region, count }` only when `count >= 20`, else `null`
- **Privacy Guard:** Never exposes individual players, aliases, or sub-20 buckets.

