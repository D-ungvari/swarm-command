# Log: unit-commanding-sophistication.md
Started: 2026-05-01T16:20:00+02:00

## SPEC SOURCE
`.sdlc/plans/unit-commanding-sophistication.md`

## DEV
### Step 1: Re-verify recon and spec drift
- Files: `.sdlc/recon/unit-commanding.md`
- Result: done
- Notes: Existing implementation already covered most of the plan. Recon was stale, so it was refreshed for the current component ownership and command/movement paths.

### Step 2: Tighten movement and component reset behavior
- Files: `src/systems/MovementSystem.ts`, `src/ecs/components.ts`
- Result: done
- Notes: The stale/null waypoint path-complete branch now resets `CommandMode.Move` to `Idle` and clears `nextAutoAcquireTime`. `resetComponents()` now resets component-owned `nextAutoAcquireTime`.

### Step 3: Remove stale lead-path gate from group commands
- Files: `src/systems/CommandSystem.ts`
- Result: done
- Notes: `issuePathCommand()` no longer computes a lead path or exits early when the lead A* fails. The formation center still snaps to nearest walkable terrain when the clicked tile is blocked, and every unit computes or falls back to its own path.

### Step 4: Add focused regression tests
- Files: `tests/systems/UnitCommanding.test.ts`
- Result: done
- Notes: Added coverage for Move arrival reset, stale waypoint completion, immediate auto-acquire after arrival, component reset, large-group per-unit paths, and no-path direct fallback.

## TEST
- Command: `npx tsc --noEmit`
- Result: PASS
- Command: `npx vitest run tests/systems/UnitCommanding.test.ts`
- Result: PASS (6 tests)
- Command: `npm test`
- Result: PASS (225 tests)

## VERIFY
- Type-check: PASS
- Self-review findings: no scope creep; all runtime changes trace to the existing task spec; existing untracked `.sdlc/plans/port-rts-control-refinements.md` left untouched.
- Registry updates: none; no new enums, component bits, systems, protocol fields, or named constants.

## CRITIC
Skipped: `.claude/commands/critic.md` does not exist in this repo.
