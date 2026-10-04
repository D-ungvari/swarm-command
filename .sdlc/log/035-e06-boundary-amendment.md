# E06 boundary amendment proposal

**Status:** APPROVED for implementation by independent review (`/root/e01_v00_review`, 2026-10-04).

E06's original six-path claim omitted two adapters required by its own contract: `src/systems/AbilitySystem.ts` owns persistent cast/channel target state, and `src/systems/MorphSystem.ts` owns morph completion and source-entity retirement. The new `tests/integration/order-lifecycle.test.ts` also cannot run under the registered integration gate until `tests/integration/harness.ts` adds it.

Current evidence is visible in `src/systems/AbilitySystem.ts` channel processing (persistent target arrays and completion/break conditions), `src/systems/MorphSystem.ts` (spawn target then kill source), and `tools/verify.ts`/`tests/integration/harness.ts` (registered-suite selection). `EntityLifecycle.ts` already handles a subset of raw-EID cleanup directly, while `GatherSystem.ts`, `BuildSystem.ts`, and `CommandSystem.ts` mutate mining, builder, cargo, path, target, and channel-adjacent state independently. These paths must converge on a single transition authority.

The proposed exact aggregate write boundary is nine paths:

- E06a, seven implementation paths: `src/simulation/OrderTransitions.ts`, `src/systems/GatherSystem.ts`, `src/systems/BuildSystem.ts`, `src/systems/CommandSystem.ts`, `src/systems/AbilitySystem.ts`, `src/systems/MorphSystem.ts`, and `src/ecs/EntityLifecycle.ts`.
- E06b, two test paths after E06a: `tests/integration/order-lifecycle.test.ts` and `tests/integration/harness.ts`.

Each slice is within the eight-path boundary. E06b depends on E06a, E05b, and C06 (existing harness ownership). The complete E06 gate remains on the parent. The coordination registry and graph record E06a before dependent system owners; E06b follows existing harness owners. No component bit, enum, tick slot, constant, or protocol field is allocated.

The amendment adds adapter ownership only. It does not authorize inferring patch-sensitive rules or ledger-driven morph inheritance without B03's required reference evidence. If E06's scope cannot be completed without that blocked evidence, retain an explicit blocker and continue only independent roadmap work.

**Independent review:** PASS. Review confirmed the two requested registry corrections, the exact nine-path parent union, the seven-file/two-file serial split, and coherent serialization dependencies. No further paths are required for the E06 scope. The reviewer confirmed that B03 morph-inheritance/reference evidence remains blocked and must not be inferred.

## Session checkpoint

2026-10-04: Approved boundary committed as `74732eb`. No E06 source edits have started. Resume with E06a; the first implementation concerns are exact-once mining reservation release, builder unlink on replacement/stop, generation-checked persistent relationships, and lifecycle cleanup. E06b and parent acceptance remain pending. Morph inheritance remains blocked by B03 reference evidence. Planning-only validation passed (graph JSON parse and `git diff --check`); code tests were not rerun. Preserve the pre-existing local changes in `CombatSystem.ts`, `input-ordering.test.ts`, `artifacts/`, and `debug.log`.
