# Log: C01 — Preserve chronological input and gesture ownership
Started: 2026-10-04

## SPEC SOURCE
.sdlc/plans/swarm-command-revival-foundation.md#task-c01

## DEV
- Files: `src/input/InputEvents.ts`, `src/input/InputManager.ts`, `src/input/InputProcessor.ts`, `src/Game.ts`, `tests/integration/input-ordering.test.ts`, `reference/implementation-ledger.json`, `tools/validate-content.ts`, and the C01 roadmap/progress records.
- Result: done.
- Notes: Input events are immutable and sequence-stamped. Keyboard and pointer events preserve their own timestamps, modifiers, repeat state, source, identity, and coordinates. InputProcessor resolves each event in sequence and applies selection changes before later commands snapshot actors. Pointer capture/cancellation and exact sequence consumption prevent unrelated gestures from completing or being consumed. Game processes minimap, placement clicks, and placement hotkeys in this same chronology. Building shortcut keys are claimed before control-group dispatch. Focus loss clears transient state and interrupts active pointer gestures.
- Regression coverage: same-frame selection then order, selection then minimap order, recall then Stop, select then targeted ability, placement/double-click ownership, key-before-pointer-release ordering, number-key ownership versus a different saved group, pointer mismatch/cancel, outside-canvas drag, focus reset, and 100 interleaved events.
- Reviewed boundary amendments (PASS): retire the C01 expected-failure ledger row and let the known-failure validator pass with zero credit when there are no active reproductions. Independent reviewers confirmed the allocation and serialization edges before those paths were edited.
- Independent implementation review (PASS). Review findings led to repairs for minimap selection chronology, build-placement ordering and pointer ownership, aggregate key/release state leakage, non-minimap release fall-through, and build-number/control-group key collision.

## TEST
- Command: `npx vitest run tests/integration/input-ordering.test.ts`
- Result: PASS (15 passed, 4 unrelated TODO).
- Command: `npm test`
- Result: PASS (295 passed, 8 TODO, 1 skipped).
- Command: `npm run typecheck`
- Result: PASS.
- Command: `npm run build`
- Result: PASS; Vite reports the existing large application-chunk advisory.
- Command: `npm run test:known-failures`
- Result: PASS; no active exact reproductions and zero certification credit.
- Command: `npm run test:integration`
- Result: BLOCKED (47 passed, 8 TODO); all 8 are declared pending cases and receive no qualification credit.
- Browser: PASS (6 Chromium/Firefox production smoke checks).

## VERIFY
- Type-check/build: PASS.
- Self-review findings: None outstanding.
- Registry: zero new component, enum, tick-slot, constant, or protocol allocations; C01 expected-failure entry retired as implementation/test verified while other evidence channels remain explicitly pending.
- Boundary: exact task allocation and serialized dependencies recorded in COORDINATION and graph; changes stay within the eight-path implementation boundary and below the per-slice line cap.
- Reviewer: independent implementation review PASS; both boundary amendment reviews PASS.
