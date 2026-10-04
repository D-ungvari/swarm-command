# 025 — C03 interaction modes and targeting

**Date:** 2026-10-04
**Task:** C03
**Status:** COMPLETE

## Outcome

Player interaction state now uses one per-game `InteractionModeController` union for normal play, command targeting, build menu, build placement, and modal UI. Ordered input routing gives claimed UI and active modes ownership of their events; Escape/right-click cancellation cannot fall through into a contextual world order. Double-click recognition requires the same pointer source, a nonnegative interval under 300 ms, no more than 6 CSS pixels of movement, and the same live generation-stamped entity and unit type. A drag, canceled gesture, UI-claimed pointer, or mode transition clears the sequence.

Independent review found a stale held-pointer case: a pointer press could begin in normal mode and be released after entering targeting or build mode. InputProcessor now clears all in-flight world pointer gestures whenever an ordered event changes the mode. Game also associates build-placement starts with the exact mode object that owned the down edge and discards releases after a transition. Regressions cover both targeting and build placement. Independent review PASS, including the generalized guard for mode changes from key and pointer routing callbacks.

## Verification

- Focused targeting/input-ordering/clock tests — PASS, 33 passed, 4 existing TODO.
- `npm test` — PASS, 307 passed, 8 TODO, 1 skipped.
- `npm run typecheck` — PASS.
- `npm run build` — PASS; existing main bundle >500 kB advisory remains.
- `npm run test:browser` — PASS, 6/6 Chromium/Firefox.
- `npm run test:known-failures` — PASS; no active exact reproductions and zero qualification credit. Source inventory remains blocked pending B02/B03.
- `npm run test:integration` — BLOCKED as expected by 8 declared TODOs; 56 executable cases passed and TODO cases receive no qualification credit.
- Registry and shared-file ordering remain aligned with COORDINATION; no new allocations.

## Remaining constraints

B02 is still externally blocked on exact-version reference client availability. The integration gate retains eight TODOs. C04 is the next dependency-ready gameplay task.
