# Log: failure fixtures and content completeness ledger
Started: 2026-10-04

## SPEC SOURCE
`.sdlc/plans/swarm-command-revival-foundation.md` — B04

## DEV
- Added production-adapter input-frame and lifecycle fixtures for same-frame select/order loss and raw-EID reuse.
- Added explicit pending tests for pause/speed, attack-move, transactional production, Zerg queues, builder interruption, and entity lifecycle cases.
- Added a machine-readable requirement ledger covering evidence, implementation, public action, hotkeys, AI legal use, tests, and art/audio.
- Added source-gap inventory entries from the approved roadmap; it is explicitly non-exhaustive until B02/B03 provide the pinned reference roster.
- Added exact known-failure registrations. The gate checks owner state, rejects unexpected/unrelated results and completed owners, requires every exact registered test title to pass, and awards zero certification credit.
- B05 will add the stable npm command aliases; B04's equivalent direct validation command is recorded below.

## TEST
- `node --experimental-strip-types tools/validate-content.ts` — PASS; reports 11 tracked requirements and 7 explicit known source gaps.
- `node --experimental-strip-types tools/validate-content.ts --known-failures` — PASS; exact C01 and E03 reproducers verified, zero certification credit.
- `npm test` — PASS (20 files passed, 1 skipped; 229 passed, 13 todo).
- `npm run build` — PASS; existing Vite main-chunk-size advisory remains.

## VERIFY
- Independent review confirmed the production paths, strict owner handling, exact test-title verification, and zero-credit result.
- B04 is complete. Reference inventory remains intentionally blocked/non-exhaustive pending B02/B03.
