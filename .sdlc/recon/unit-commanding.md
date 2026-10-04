---
subsystem: Unit Commanding - Movement, Auto-Attack, Pathfinding
last_verified: 2026-05-01
created_for: Unit commanding sophistication - group movement, auto-attack, individual pathfinding
files_in_scope: src/systems/MovementSystem.ts, src/systems/CommandSystem.ts, src/systems/CombatSystem.ts, src/ecs/components.ts, src/input/InputProcessor.ts, tests/systems/UnitCommanding.test.ts
---

## Recon: Unit Commanding

**Codebase patterns:** ECS with SoA TypedArrays in `components.ts`, fixed-timestep game loop at 60Hz, and system-to-system communication through shared component state. Commands flow from `InputProcessor` to `CommandSystem`, then movement follows paths and combat reads `commandMode` for auto-acquire eligibility.

### Files in scope
| File | Purpose | Key patterns |
|------|---------|-------------|
| `src/systems/MovementSystem.ts` | Path following, separation steering, patrol/attack-move resumption | Iterates `POSITION | MOVEMENT`, 8px arrival threshold, 1.5s stuck detection, resets completed Move paths to Idle |
| `src/systems/CommandSystem.ts` | Command dispatch, smart right-click reclassification, `issuePathCommand()` | Switch on `CommandType`, per-unit path assignment, `setPath()` vs `appendPath()` for shift queue |
| `src/systems/CombatSystem.ts` | Target acquisition, attack execution, chase, retaliation | Auto-acquire skips Move/Gather/Build; cooldown via `nextAutoAcquireTime` |
| `src/ecs/components.ts` | All SoA TypedArrays for ECS state | `commandMode`, `paths[]`, `movePathIndex`, `targetEntity`, `nextAutoAcquireTime` |
| `tests/systems/UnitCommanding.test.ts` | Focused regression coverage for this plan | Use `tests/helpers.ts`, component arrays, `movementSystem()`, `combatSystem()`, `issuePathCommand()` |

### Architecture context
- System order in `Game.ts`: `commandSystem()` runs before `movementSystem()`, and `combatSystem()` runs after movement, so arrival-state changes are visible to auto-acquire in the same tick.
- `issuePathCommand()` is the single group movement entry point. It computes formation offsets, assigns paths per unit, and preserves shift-queue semantics with `appendPath()`.
- `CombatSystem` skips auto-acquire and retaliation for `CommandMode.Move`, so plain Move commands must reset to `Idle` when movement ends.
- `MovementSystem` path completion and failed stuck-repath paths are the correct places to reset Move to Idle and clear `nextAutoAcquireTime`.
- `nextAutoAcquireTime` is shared ECS state exported from `components.ts`, written by CombatSystem and MovementSystem.

### Adjacent files (DO NOT MODIFY)
- `src/systems/SelectionSystem.ts` - selection logic only.
- `src/systems/AISystem.ts` - AI decision-making.
- `src/systems/GatherSystem.ts` - worker mining state machine.
- `src/map/Pathfinder.ts` - A* implementation; use as-is.

### Existing test coverage
- `tests/systems/CombatSystem.test.ts` covers combat targeting and attack behavior.
- Movement and command pathing are partially covered indirectly by ability/control tests.
- This task needs focused regression tests for arrival reset, immediate post-arrival auto-acquire, and per-unit group paths.
- Test command: `npm test`

### Changelog
- 2026-04-05: Initial recon for unit commanding sophistication.
- 2026-05-01: Re-verified after later SC2 feature work; `nextAutoAcquireTime` now lives in `components.ts`, MovementSystem arrival reset coverage was tightened, and CommandSystem stale lead-path precheck was removed.
