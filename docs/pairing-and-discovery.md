# Pairing and discovery

## Deployment

Apply migrations 024 and 025 in order with the API and workers paused, regenerate the shared Prisma client, then deploy matching API, worker and web versions together. Existing final Drops are marked locked. No migration changes an existing pairing. Check the closing timestamps of already scheduled Drops because older seeds used a midnight cutoff. New Drops use 07:00 IST through the millisecond before the next opening.

## Invariants

- Compare submissions within a Drop. A signed player can submit once per Drop and send one Keep per lane that day. History and Telepathy resolve the actual Drop.
- The scheduled finalizer replaces provisional rows and claims a Drop in one transaction. The same lock clears optional response timings. An odd remaining player may receive a non-mutual comparison. The recipient still sees their own mutual match.
- Timing is off by default. The web client omits interrupted samples, and only durations from 250 ms to 30 seconds are accepted. Log durations are centered by question and by player. A pair needs four common observations, each with five or more participants. Missing timing uses a neutral score. Timing never changes visible similarity.
- The daily sixth choice can be made before pairing. A partner's choice stays private until both have answered and have a final mutual pair. Crowd results wait for the privacy floor and final lock. Memory, shared building and other cooperative rounds require active Orbit membership. A capsule opens after seven days from the later pick.
- Discovery responses are private and uncached. Players can export and delete them. A block stops pair comparisons and shared Orbit play.

## Verification

Use an isolated database whose name contains oddly_pairing_qa for the guarded worker and API suites. The fixture has 200 unique players. Twenty enter the first lane and the remaining 180 enter the second. Two also play the second lane to exercise same-day overlap. Ten identical first-lane vectors must yield five distinct mutual pairs, including when one edge is blocked. Tests also rerun the worker and check persisted IDs.

The browser test uses an isolated API fixture. PostgreSQL integration tests cover the actual endpoints and finalizer separately. No load benchmark is implied.
