# E01 implementation checkpoint — headless simulation seam

Date: 2026-10-04

## Outcome

The five serial implementation slices are committed. The production simulation tick can run under Node without initializing DOM, Pixi, or browser audio. `Game` still owns clock accumulation and presentation; `Simulation` owns the production system sequence and a single active-session lease. Command, selection, combat, ability, gathering, production, and death effects cross a bounded data-only event queue before `Game` forwards them to audio/render adapters.

The queue drops the oldest cosmetic event if overloaded, and reports its cumulative drop count. Damage and death render-event retention now belongs to `Game`, not gameplay systems. Independent review found that the initial after-gather stats callback read damage from the lossy cosmetic queue. The follow-up fix accumulates dealt and taken damage per tick before queue retention and passes those totals to Game, preserving the original post-gather, pre-death stats timing.

## Files and commits

The per-slice path boundaries are in the graph and foundation plan. Implementation commits:

- `0347379` — extract headless simulation facade and production tick test
- `6a414ef` — route command and selection audio through events
- `eb83006` — route command/combat/ability visuals and audio through events
- `b069128` — route gathering and production sounds through events
- `fa55382` — route death presentation through events and migrate death-system tests

No registry bits, enum IDs, tick slots, or protocol fields were allocated.

## Verification

- `npm run typecheck` — PASS
- `npm test` — PASS, 236 passed and 13 pre-existing TODO cases
- `npm run build` — PASS; existing Vite advisory remains for the 782 KiB main chunk
- `npm run test:known-failures` — PASS; two exact reproductions verified with zero qualification credit
- E01 integration scenarios — PASS, eight cases
- `npm run test:integration` — BLOCKED by 13 existing TODO cases in other integration suites; the E01 simulation suite itself passes
- `git diff --check` — PASS at each implementation commit

The integration tests execute the production facade under Node, assert no `window` or `document`, test synchronous selection state, exercise Stim and combat event emission, validate bounded overflow, verify production completion and death events, and confirm gameplay entity removal follows simulation time.

## Review and blockers

The implementation owner reviewed the committed paths for remaining direct sound, projectile, camera-shake, command-ping, damage-indicator, and death-render-store writes in the systems; none remain. No behavior or data-identity change was observed in the tick order. After the fix and regression passed independent review, E01's review acceptance item is complete. E02 is now unblocked.

B02 remains BLOCKED_EXTERNAL because an authorized exact 5.0.15 hotfix reference installation and build/data identity are unavailable. No alternate ruleset is substituted.

## Independent review closeout

The implementation follow-up is committed as `db44a82`, which accumulates per-tick dealt/taken damage before the cosmetic queue can drop presentation events. It preserves the original post-gather, pre-death statistics timing.

- The independent reviewer verified production tick order and found no remaining direct presentation writes in gameplay systems.
- The reviewer found the lossy damage-stat path, then rechecked the correction and passed it.
- `npm test` passes with 240 passing tests and 13 pre-existing TODO cases; `npm run typecheck` and `npm run build` pass.
- The 9-case E01 simulation suite includes 600 damage events with a two-entry cosmetic queue and confirms complete damage totals.
