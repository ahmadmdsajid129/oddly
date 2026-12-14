# Twin Globe API Design Extensions (`GL-07`, `GL-09a`–`GL-13a`) [LAW]

**Endpoint:** `GET /v1/globe?lane=<slug>` (extends existing `GlobeResponse`, `GlobeArc`, `UserOrbitLine` backward-compatibly).

## 1. Privacy & Delay Rules (`[LAW]`)

- **k-anonymity (`k >= 20`):** Every aggregated arc (`arcs`, `super_twin_arcs`, `region_heat`), every `twins_formed_count` counter, and every revealed region coordinate (`twin_reveal.twin_coords`, `anti_twin_arc`) is suppressed (`null` / omitted) unless the region / count is `>= 20`.
- **Anti-twin floor (`< 200`):** `anti_twin_arc` is strictly `null` whenever `liveCount < 200` in that lane (and suppressed if either region `< 20`). Zero partner picks or player IDs are returned.
- **Delay:** Public aggregates use the 5–10 minute delayed batch / yesterday's final locked matches (`mode: "replay"` when `< 50` live submissions).
- **Alias-only:** `twin_reveal.alias` uses the Orbit/match alias (`twin_token` / anonymous label), never real name, photo, or player UUID.

## 2. Backward-Compatible Schema Extensions

- **`GlobeArc`:** optional `kind?: "twin" | "super_twin" | "anti_twin"`.
- **`UserOrbitLine`:** optional `is_keep?: boolean` (`GL-13`: active/pending Keep connections drawn stronger than ordinary matches).
- **`GlobeResponse`:**
  - `twins_formed_count?: number | null` (`GL-11`: `null` if `< 20`)
  - `twins_formed_window?: "today" | "yesterday"` (`GL-11`)
  - `region_heat?: Array<{ region: string; coords: [number, number]; count: number }>` (`GL-12`: strictly `count >= 20`)
  - `super_twin_arcs?: GlobeArc[]` (`GL-09`: gold star arcs for caller's `SuperTwinResult` pairs when regions `>= 20`)
  - `anti_twin_arc?: GlobeArc | null` (`GL-10`: dotted far-side arc when lane pool `>= 200` and regions `>= 20`)
  - `twin_reveal?: { alias: string; similarity: number; twin_region: string | null; twin_coords: [number, number] | null; me_coords: [number, number] | null } | null` (`GL-07`)

