# Log: E04 — Introduce canonical immutable command envelopes
Started: 2026-10-04

## SPEC SOURCE
.sdlc/plans/swarm-command-revival-foundation.md#task-e04

## DEV
### E04a: Command envelope and gateway implementation
- Files: `src/input/CommandQueue.ts`, `src/simulation/Commands.ts`, `src/simulation/CommandGateway.ts`, `src/systems/CommandSystem.ts`, `src/Game.ts`, `src/input/InputProcessor.ts`, `src/simulation/Simulation.ts`
- Result: done
- Notes: Immutable command envelopes freeze session, issuer, sequence, tick, actors and target identities at issue time. The authoritative simulation gateway validates admission and supported dispatch, and records per-actor route outcomes. Commit `e4064b4`.

### E04b: Command contract regressions
- Files: `tests/integration/commands.test.ts`
- Result: done
- Notes: Covers stable actor/target identity, malformed and stale commands, ownership/capability checks, unsupported routes, producer eligibility and idempotent cancellation. Commit `8b22f49`.

### E04c: Correct legacy cancellation fixture issuer
- Files: `tests/integration/simulation.test.ts`
- Result: done
- Notes: The fixture now issues cancellation as the Zerg player who owns the construction. Independent boundary amendment review PASS; implementation review PASS.

## TEST
- Command: `npx vitest run tests/integration/commands.test.ts tests/integration/simulation.test.ts`
- Result: PASS (32 tests)
- Command: `npm test`
- Result: PASS (285 passed, 9 TODO, 1 skipped); aggregate integration remains BLOCKED by the nine declared pending cases, with 37 executable cases passing.
- Command: `npm run typecheck`
- Result: PASS
- Command: `npm run build`
- Result: PASS
- Command: `npm run test:known-failures`
- Result: PASS; one exact C01 reproduction, zero qualification credit.
- Browser: PASS (6/6 Chromium and 6/6 Firefox on isolated runs).

## VERIFY
- Type-check: PASS
- Self-review findings: None outstanding.
- Registry updates: E04 parent and E04c status COMPLETE; the nine-path aggregate boundary is represented by serial slices E04a/E04b/E04c within path and line caps.
- Reviewer: Independent implementation review PASS; independent boundary amendment review PASS.
