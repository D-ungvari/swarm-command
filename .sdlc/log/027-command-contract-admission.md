# 027 — C04a command contract and admission

**Date:** 2026-10-04
**Task:** C04a (serial slice of C04)
**Status:** COMPLETE

## Outcome

Appended `Research=47`, `Addon=48`, and `BuildingUpgrade=49`; existing command IDs 0–46 remain unchanged. The gateway now admits BuildPlace and those three economy actions, validates required payload fields at both admission and execution, captures actor refs, and revalidates actor capabilities at the authoritative tick. Building progression checks accept Hatchery→Lair and Lair→Hive; Hatchery→Hive is rejected. Selection and control-group commands remain outside the simulation gateway.

Defined the optional `CommandEffectResult` union on execution results so C04b can report whether a dispatched action applied or rejected, with a typed domain rejection reason. This preserves the distinction between gateway dispatch and final simulation effect.

Independent review initially caught the Hatchery/Lair progression asymmetry and a duplicate command-test ownership row. Both were corrected; follow-up review PASS. Values 47–49 were independently checked as collision-free append-only additions.

## Verification

- `npx vitest run tests/integration/commands.test.ts` — PASS, 21/21.
- `npm test` — PASS, 309 passed, 8 TODO, 1 skipped.
- `npm run typecheck` — PASS.
- `npm run build` — PASS; existing main bundle >500 kB advisory remains.
- `git diff --check` — PASS.
- Added no component bits, tick slots, or network/replay protocol fields. The internal effect-result API field and command ID allocation are recorded in the task registry and COORDINATION ownership chains.

## Next

C04b implements the tick-authoritative effects and final per-command outcomes. The building factory callback remains optional on SimulationStep and BuildPlace must reject when it is absent.
