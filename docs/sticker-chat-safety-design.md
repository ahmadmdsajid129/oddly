# NX-15a: Sticker-Only Chat Safety Design (`chat_ready` Orbits)

**Status:** Approved for v1 (`2026-12-14`)  
**Rule Scope:** Rules 36–41, DPDP Act 2023, Zero Free-Text in Chat

## 1. Core Invariant: Zero Free Text
- Players in a `chat_ready` Orbit may send **only** pre-approved sticker keys from `ExpressionTray` (`APPROVED_EXPRESSIONS`).
- **No** custom text, URLs, phone numbers, handles, or arbitrary strings are accepted by the API or rendered by the client.
- Any request with an `expression_key` not in the server-side `APPROVED_STICKER_KEYS` allowlist is rejected with `400 INVALID_STICKER_KEY`.

## 2. Eligibility & State Gating
- Both players must have unlocked all three doors (Duo Trial, Expressions, Telepathy) and mutually confirmed `chat_ready` (`orbit.chat_state === "chat_ready"` and `orbit.status === "active"`).
- Any `Block` record between `player_a_id` and `player_b_id` immediately returns `403 FORBIDDEN` on both `GET /v1/orbits/:id/chat` and `POST /v1/orbits/:id/chat`.

## 3. Rate Limits & Anti-Spam
- Per-player, per-orbit cooldown: max **10 stickers per 60 seconds** and **60 stickers per 24 hours** (enforced server-side).
- Excess requests return `429 RATE_LIMITED`.

## 4. Safety Controls
- Every sticker chat header exposes immediate **Report** (`POST /v1/reports`) and **End Orbit / Block** actions (`POST /v1/orbits/:id/end`).
- Zero PII is stored or returned; messages carry only `{ id, from_me, expression_key, created_at }`.

