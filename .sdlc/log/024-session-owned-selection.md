# 024 — Session-owned selection, groups, and subgroup focus

**Date:** 2026-10-04
**Task:** C02
**Status:** COMPLETE
**Commit:** recorded after closeout

## Outcome

Selection membership, control groups, subgroup focus, and camera-center requests now belong to a per-world `SelectionController`. Group and selection members use generation-stamped `EntityRef`s, so an entity-ID reuse cannot join a previous actor's group. The ECS `selected` bitset is maintained as a render projection; InputProcessor and Game's gameplay adapters obtain eligible actors from the controller.

Visible enemy and neutral entities can be selected for read-only inspection. Controller command snapshots contain only living, selectable entities owned by the player. Production, research, addon, and building-upgrade callbacks also confirm that their target belongs to the current commandable selection before mutating resources or building state. Tab changes subgroup focus while preserving the whole selected set and does not move the camera; explicit building focus remains a separate operation.

## Review

The first independent implementation review identified missing visible-enemy inspection and several Game gameplay reads from the derived selection bitset. Those paths were corrected within the approved eight-path boundary. A follow-up review returned **PASS**. A final targeted review of the four InfoPanel mutation guards also returned **PASS**. The reviewer noted that InputProcessor retains a bitset fallback for test/legacy adapters; Game injects the controller callback on the production path.

The approved boundary amendment adds `src/input/InputProcessor.ts`; C02 now precedes C03 in the InputProcessor coordination chain, and C02 is a C03 serialization dependency. The other reviewed additions are `src/rendering/InfoPanelRenderer.ts` for session-specific subgroup display and `tests/integration/lifecycle.test.ts` for explicit generation-reuse coverage.

## Verification

- `npm test` — PASS, 300 passed, 8 TODO, 1 skipped.
- Focused selection/lifecycle/input-ordering suites — PASS, 42 passed, 4 TODO.
- `npm run typecheck` — PASS.
- `npm run build` — PASS; existing advisory remains for the main bundle exceeding 500 kB.
- `npm run test:browser` — PASS, 6/6 across Chromium and Firefox.
- `npm run test:known-failures` — PASS; zero active exact reproductions and zero certification credit.
- `npm run test:integration` — expected BLOCKED by 8 declared TODO cases; 49 executable tests passed and pending tests receive no qualification credit.
- `git diff --check` — PASS.

## Remaining constraints

The blocked integration gate is unchanged from the roadmap baseline. B02 remains blocked pending an exact-version reference client, and the known source-content gaps remain uncertified. C03 is now unblocked.
