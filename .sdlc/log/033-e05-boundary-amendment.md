# E05 boundary amendment

**Status:** APPROVED for implementation by independent review (`/root/e01_v00_review`, 2026-10-04).

E05's exact write boundary is amended to nine paths: `src/simulation/Orders.ts`, `src/systems/CommandSystem.ts`, `src/systems/MovementSystem.ts`, `src/simulation/Simulation.ts`, `src/Game.ts`, `tests/helpers.ts`, `tests/integration/orders.test.ts`, `tests/integration/harness.ts`, and `tests/integration/commands.test.ts`. The original `src/ecs/components.ts` and `tests/systems/UnitCommanding.test.ts` allocations are removed because the existing separate waypoint arrays need no edit and the new integration suite owns the E05 regressions. Since the aggregate exceeds eight paths, the task has two serial slices: E05a (six production/helper paths) followed by E05b (the three integration/test-fixture paths).

The harness allocation registers `orders.test.ts` in the standard integration gate. The helper allocation configures the 64-item development fixture explicitly. Simulation and Game allocations pass the active order-limit configuration into the session and fail closed if no configuration exists outside development. The direct command fixture in `commands.test.ts` also explicitly configures its development store. The 64-item fixture value is not a release fallback; B03 remains responsible for the reference-certified limit.

Shared-file order is recorded as `C06 -> E05b` for `tests/integration/harness.ts`, `B05b -> E05a -> E10` for `tests/helpers.ts`, `C06 -> E05a -> E10` for `src/Game.ts`, `C04b -> E05a -> E07` for `src/simulation/Simulation.ts`, and `C04b -> E05b` for `tests/integration/commands.test.ts`. The E05a/E05b child slices each meet the eight-path and 1,000-added-LOC caps. Independent review approved the boundary and split on 2026-10-04.
