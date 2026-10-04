---
kind: plan
scope: Port refined unit-control mechanics from rts.io fork back to swarm-command (stances, stutter-step, lead-path reuse, control-group metadata, global hotkeys)
created: 2026-05-01
updated: 2026-05-01
status: ACTIVE
backlog_items: []
task_count: 5
companion_plans:
  - unit-commanding-sophistication.md (orthogonal: pathfinding/auto-attack bugfixes)
  - sc2-skirmish-audit.md (siege-mode + acquire fixes)
---

## Evaluation: rts.io vs swarm-command unit control

rts.io was forked from swarm-command and accreted SC2-grade refinements on top. Most of the **selection layer** was kept (Ctrl+0..9 control groups, Tab subgroup cycle, double-click select-type, drag-box unit-priority, shift-additive, double-tap camera center). The diff sits almost entirely in the **command + combat layer**.

### Capability matrix

| Capability | swarm-command | rts.io | Port? |
|---|---|---|---|
| Single-click / drag-box / shift-additive | ✅ | ✅ | already shipped |
| Double-click select-type on-screen | ✅ | ✅ | already shipped |
| Ctrl+click select-type / select all buildings | ✅ | ✅ | already shipped |
| Control groups (10) + double-tap centre | ✅ count + breakdown | ✅ + HP-ratio + dominant-type | **YES (small UI win)** |
| Tab subgroup cycle (units) | ✅ | ✅ | already shipped |
| Tab subgroup cycle (buildings, individual + camera) | ❌ | ✅ | **YES** |
| Shift-queue waypoints (≤64) + visualisation | ✅ | ✅ | already shipped |
| Right-click smart-cast (move/attack/rally) | ✅ | ✅ | already shipped |
| Smart-cast hero / small-target click forgiveness (2-tile buffer) | ❌ | ✅ | **YES** |
| Attack-move (A + click) | ✅ | ✅ + lead-path reuse | base shipped; add lead-path |
| Patrol (P + click) | ✅ | ✅ | already shipped |
| Stop / Hold Position keys (S / H) | ✅ | ✅ | already shipped |
| **Stance system** (Hold/Guard/Aggressive/Flee) + Guard anchor leash | ❌ | ✅ G/J/L | **YES — biggest gap** |
| **Attack windup + stutter-step micro** (Move/Stop/Hold cancels windup) | ❌ | ✅ `attackWindupEnd[eid]` | **YES — second biggest gap** |
| **Lead-path reuse on group moves** (LEAD_PATH_REUSE_DIST_SQ) | ❌ (per-unit A*) | ✅ ~6-tile radius reuse | **YES — perf + look** |
| Compact formation (offset compression) | ✅ basic | ✅ adaptive 1.5–4 tile | already shipped |
| Rally points on production buildings | ✅ | ✅ + multi-zone batch | base shipped; multi-zone is arena-only, skip |
| F2/F3/Space global selection (army / workers / town) | ⚠️ panel mentions, not wired | ⚠️ F1 zone-only | **YES — finish stub** |
| Cursor feedback modes (attack/move/no-go) | ❌ | ❌ | both missing — out of scope here |
| Edge-scroll | ✅ | ✅ + sentinel jitter fix | minor; skip unless needed |
| Minimap click-to-jump + drag-pan | ✅ | ✅ | already shipped |
| Unit ability hotkeys (Stim/Siege/Snipe/Yamato etc) | ✅ ~15 abilities wired | ✅ generic Q/W/E + hero slots | already shipped (different design) |
| Multiplayer-ready replay buffer + networked mode bypass | ⚠️ has `CommandRecorder.ts` stub | ✅ full | **out of scope** (single-player portfolio) |
| Hero ability targeting (HERO bit + slots) | ❌ no hero concept | ✅ | **out of scope** (no heroes in swarm) |
| Zone box-select / zone production UI | ❌ | ✅ | **out of scope** (arena-only) |

### Headline findings

1. **Stances are the single biggest UX gap.** rts.io's 4-stance model with Guard anchor leashing gives players control over engagement decisions; swarm-command currently only has "Hold Position" (no auto-acquire) vs default (auto-acquire unlimited). No middle ground, no flee.
2. **Stutter-step micro is missing.** rts.io ties an `attackWindupEnd[eid]` field to combat; manual Move/Stop/Hold cancels windup, enabling A,S,A reposition micro. Swarm-command's CombatSystem fires immediately, so micro feels mushy.
3. **Lead-path reuse is the cheap perf win.** rts.io's CommandSystem has the "first unit A*s, others within 6 tiles translate offset" pattern. Swarm-command currently does per-unit A* for groups >24 (with the bugged blend in `unit-commanding-sophistication.md`) — porting lead-path reuse simplifies AND speeds up group moves.
4. **Control-group metadata** (HP-ratio + dominant-type) is a 30-LOC SelectionSystem extension that lights up the existing ControlGroupRenderer with health bars.
5. **F2/F3/Space hotkey stubs** are listed in `HotkeyPanelRenderer.ts` but not wired in `InputProcessor`. Trivial finish.

### Scope decisions

- **Skip multiplayer + replay determinism.** Swarm-command is a single-player portfolio piece; the existing `CommandRecorder.ts` is enough to demo replay capability.
- **Skip hero abilities + zones.** No hero concept in swarm-command; zones are arena-mode only.
- **Skip cursor-mode feedback.** Both projects miss it; address in a separate UX-polish plan.

### Companion plan coordination

- `unit-commanding-sophistication.md` (Task 1: commandMode reset on path-end) is a **prerequisite for stutter-step** (Task R2 below) — windup cancellation is meaningless if units never re-enter Idle to acquire targets. Recommend shipping that plan first, OR rolling its Task 1 into R2 if it's still unshipped.
- `sc2-skirmish-audit.md` siege-mode work is independent.

---

## Plan: 5 atomic tasks (R1–R5)

### Dependency graph

```
R1 (control-group metadata: HP-ratio + dominant-type)   ─── independent
R2 (stutter-step: attackWindupEnd + Move/Stop/Hold cancel) ── depends on unit-commanding-sophistication Task 1
R3 (4-stance system: Hold/Guard/Aggressive/Flee + G/J/L) ── depends on R2 (shares CombatSystem auto-acquire path)
R4 (lead-path reuse for group moves)                     ── independent
R5 (F2/F3/Space global selection + Tab building cycle camera) ── independent
```

R1, R4, R5 parallel. R2 → R3 serial. Critical path R2→R3.

### Execution order

| # | Task | Size | Depends on | Touches shared |
|---|------|------|-----------|----------------|
| R1 | Control-group HP-ratio + dominant-type | S | none | SelectionSystem.ts, ControlGroupRenderer.ts |
| R4 | Lead-path reuse on group moves | M | unit-commanding-sophistication T2 (or merge) | CommandSystem.ts |
| R5 | F2/F3/Space + Tab building cycle camera | S | none | InputProcessor.ts, SelectionSystem.ts, HotkeyPanelRenderer.ts |
| R2 | Attack-windup + stutter-step | M | companion T1 | components.ts, CombatSystem.ts, CommandSystem.ts |
| R3 | 4-stance system (Hold/Guard/Aggressive/Flee) | M | R2 | components.ts, constants.ts, CommandSystem.ts, CombatSystem.ts, InputProcessor.ts, HotkeyPanelRenderer.ts |

### Risk register

| Risk | Impact | Mitigation |
|------|--------|------------|
| R3 stance changes break existing AISystem expectations | Med | Default new units to `Guard` stance; AI player uses `Aggressive`; existing scenarios untouched |
| R2 windup field added to all units bloats SoA | Low | One Float32Array, ~4N bytes; negligible at 200-unit cap |
| R4 lead-path reuse interacts with companion plan T2 (individual pathfinding) | High | Sequence: ship companion T2 first OR fold R4 into T2's "individual + reuse" hybrid |
| Stutter-step exposes existing CombatSystem timing bugs | Med | Add unit tests asserting windup → fire → cooldown sequence before refactor |
| Stance hotkeys (G/J/L) collide with existing keybinds | Low | swarm-command currently uses G=Yamato, J=unbound, L=lower depot. Re-map: keep G=Yamato (BC ability), use **K** for Guard, **J** for aggressive, keep **L** for lower depot. Document in COORDINATION |

---

## Task Specs

### R1: Control-group HP-ratio + dominant-type metadata
**Size:** S · **Depends on:** none · **Touches shared:** `src/systems/SelectionSystem.ts`, `src/rendering/ControlGroupRenderer.ts` · **Max LOC:** 150

#### Goal
Extend control-group info struct with averaged HP ratio + dominant unit type. Surface in ControlGroupRenderer as a thin health bar across the slot tile. Matches rts.io SelectionSystem.ts:28-66 behaviour. Pure additive; no input behaviour change.

#### Changes
1. **SelectionSystem.ts** — extend the per-slot info object returned by `getControlGroupInfo(idx)`:
   - Add `hpRatio: number` (sum of `hpCurrent[eid] / hpMax[eid]` over alive members / count, 0..1)
   - Add `dominantType: number | undefined` (argmax of unitType frequency map already computed for tooltip)
2. **ControlGroupRenderer.ts** — render a 2-px bar at the bottom of each slot tile, width scaled by `hpRatio`, colour interpolated red→yellow→green. Hide when count = 0.
3. Lazy cleanup of dead entities already runs on info query — no separate sweep needed.

#### Acceptance
- Bind a control group, kill half its members in scenario test → bar drops to ≈0.5
- Mixed-type group displays the most-common unit type in tooltip header
- `npm test` green

---

### R2: Attack-windup + stutter-step micro
**Size:** M · **Depends on:** companion `unit-commanding-sophistication.md` Task 1 (commandMode reset on path-end) · **Touches shared:** `src/ecs/components.ts`, `src/systems/CombatSystem.ts`, `src/systems/CommandSystem.ts`, `src/constants.ts` · **Max LOC:** 400

#### Goal
Introduce SC2-style attack windup: a unit firing is rooted for a per-unit windup duration; manual Move/Stop/Hold/AttackMove commands during the windup window cancel the shot. Unlocks stutter-step micro (A,S,A reposition).

#### Changes
1. **components.ts** — add `attackWindupEnd: Float32Array` (game-time when current shot's windup ends; 0 = not in windup). Init in `world.ts` allocate.
2. **constants.ts** — add `ATTACK_WINDUP_MS` per `UnitType` (default 200ms; tune per-unit later — Marine 100, Tank 400, etc.). One ms-keyed const map.
3. **CombatSystem.ts** —
   - When acquiring a target and entering attack: set `attackWindupEnd[eid] = gameTime + windup`. Mark `rooted` (skip MovementSystem application — easiest: set `velX/Y = 0` and gate movement on `attackWindupEnd[eid] > gameTime`).
   - Fire-and-cooldown branch: only fire if `gameTime >= attackWindupEnd[eid]` and `attackWindupEnd[eid] > 0`. Reset `attackWindupEnd[eid] = 0` on fire.
4. **CommandSystem.ts** — in handlers for `Move`, `Stop`, `HoldPosition`, `AttackMove`, `Patrol`, clear `attackWindupEnd[eid] = 0` for affected units. This is the cancel.
5. **MovementSystem.ts** — gate path-following on `attackWindupEnd[eid] === 0` to avoid sliding mid-windup.

#### Edge cases
- Cooldown > 0 + windup pending: prefer windup gate (don't reset cooldown)
- AttackMove auto-acquire mid-stutter: should re-enter windup on next acquire
- Units with `windup = 0` config behave exactly as today (regression-free)

#### Acceptance
- Test: 1 Marine, 1 enemy target. Issue Attack-Move; assert `attackWindupEnd > 0` between acquire and fire. Issue Stop during windup; assert `attackWindupEnd = 0`, no fire.
- Test: stutter-step pattern A → 50ms → S → 50ms → A produces 0 fires (correctly cancelled)
- Test: standing unit fires normally, dps unchanged (regression)
- `npm test` green

---

### R3: 4-stance system (Hold / Guard / Aggressive / Flee)
**Size:** M · **Depends on:** R2 · **Touches shared:** `src/ecs/components.ts`, `src/constants.ts`, `src/systems/CommandSystem.ts`, `src/systems/CombatSystem.ts`, `src/input/InputProcessor.ts`, `src/rendering/HotkeyPanelRenderer.ts`, `src/rendering/UnitRenderer.ts` (small) · **Max LOC:** 600

#### Goal
Replace the binary "Hold Position vs default" auto-acquire with rts.io's 4-stance model. Default `Guard` (chase ≤4 tiles from anchor, return); `Hold` (no chase); `Aggressive` (unlimited chase); `Flee` (never auto-acquire, run away).

#### Changes
1. **constants.ts** — `enum UnitStance { Hold=0, Guard=1, Aggressive=2, Flee=3 }`, `GUARD_LEASH_TILES = 4`, `FLEE_RADIUS_TILES = 6`.
2. **components.ts** — `unitStance: Uint8Array`, `guardHomeX: Float32Array`, `guardHomeY: Float32Array`. Default new units to `Guard`; AI player units default `Aggressive`.
3. **CommandSystem.ts** — handle `CommandType.SetStance`: write `unitStance[eid] = stanceVal`. If `Guard`, snapshot `guardHomeX/Y[eid] = posX/Y[eid]`. If `Hold`, also clear path/velocity (existing behaviour).
4. **InputProcessor.ts** — bind `K` → SetStance(Guard), `J` → SetStance(Aggressive), `L` → SetStance(Flee). (Keep H = HoldPosition single-shot, distinct from stance.) **Note keybind audit**: confirm K/J free in current map.
5. **CombatSystem.ts** — auto-acquire branch:
   - `Hold`: skip
   - `Guard`: acquire only if target ≤ atkRange + small margin AND `dist(eid, guardHome) ≤ leash`. If chasing exceeds leash, drop target and issue Move-to-home.
   - `Aggressive`: existing behaviour
   - `Flee`: never acquire; if any enemy within `FLEE_RADIUS_TILES`, issue Move command directly away (vector negate)
6. **HotkeyPanelRenderer.ts** — append rows for K/J/L stances under a "Stances" section.
7. **UnitRenderer.ts** — optional 1-pixel stance indicator (4 colour codes) on selected units. Skip if budget tight.
8. **COORDINATION.md / `.sdlc` registries** — record stance enum + keybinds + components.

#### Edge cases
- Setting Guard while unit is mid-AttackMove: keep current target until killed/path-end, then leash applies
- Flee + cornered (no escape vector): pick farthest-from-mean-enemy direction
- AI scenario units: explicitly set Aggressive at spawn

#### Acceptance
- Test: Guard unit chases enemy 4 tiles then returns home
- Test: Hold unit doesn't chase even when target is in atkRange + 1
- Test: Flee unit moves away when enemy enters 6-tile radius
- Test: stance persists across save/load (if save infra exists)
- HotkeyPanel shows stances; UI smoke check
- `npm test` green

---

### R4: Lead-path reuse on group moves
**Size:** M · **Depends on:** companion `unit-commanding-sophistication.md` Task 2 OR merge with it · **Touches shared:** `src/systems/CommandSystem.ts`, `src/constants.ts` · **Max LOC:** 350

#### Goal
On any group Move / Attack-Move command, the first unit pathfinds A* once. Units within `LEAD_PATH_REUSE_DIST_SQ` (6 tiles²) reuse the lead's waypoint backbone, with the final waypoint translated by relative offset. Units beyond fallback to own A*. Matches rts.io CommandSystem.ts:687-743. Reduces A* calls and produces tighter, more deliberate group moves.

**Coordination with companion plan:** `unit-commanding-sophistication.md` Task 2 is "Individual pathfinding for all group sizes". Lead-path reuse is the *opposite* default (share the spine, individualise only when far). Recommend folding the two: lead-path reuse becomes the new group-move algorithm; remove the bugged blend at CommandSystem.ts:1340-1357 in the same change. Confirm with whoever owns the companion plan before starting.

#### Changes
1. **constants.ts** — `LEAD_PATH_REUSE_DIST_SQ = (6 * TILE_SIZE) ** 2`.
2. **CommandSystem.ts** — in `issuePathCommand` group branch:
   - Pick lead = closest unit to clicked target (or first selected, deterministic).
   - A* from lead.pos to target → `leadWorldPath`. Apply via `setPath(lead, ...)` or `appendPath` for shift-queue.
   - For each remaining unit `eid`:
     - `dx = posX[eid] - posX[lead]`, `dy = posY[eid] - posY[lead]`, `d2 = dx² + dy²`
     - If `d2 ≤ LEAD_PATH_REUSE_DIST_SQ`: copy `leadWorldPath`; set last waypoint to `target + (dx, dy) * compressionFactor` (reuse compaction from existing formation step). Apply.
     - Else: own A* (existing path).
3. Remove the inverted-offset blend at lines ~1340-1357 (companion plan T2 territory; coordinate the diff).

#### Acceptance
- Test: 12 Marines tight cluster + click distant point. Assert only 1 A* call (instrument with counter). All 12 share waypoint backbone.
- Test: 12 Marines spread across map + click point. Assert lead does A*; far units (>6 tiles from lead) compute own A*.
- Visual: group arrives in formation, no convergence-then-spread artefact
- `npm test` green

---

### R5: F2/F3/Space global selection + Tab building-cycle camera
**Size:** S · **Depends on:** none · **Touches shared:** `src/input/InputProcessor.ts`, `src/systems/SelectionSystem.ts`, `src/rendering/HotkeyPanelRenderer.ts` · **Max LOC:** 250

#### Goal
Wire the `HotkeyPanelRenderer` stub hotkeys that aren't actually implemented:
- **F2** → select all military units (player faction, !Worker !Building)
- **F3** → select all workers (player faction, Worker tag)
- **Space** → camera to last alert position (if no alerts: camera to nexus/CC). For now: camera to player's first Town Hall.
- **Tab on multi-building same-type selection** → cycle individual building focus + centre camera (rts.io SelectionSystem.ts:393-419 behaviour). swarm-command has Tab cycling but doesn't centre camera on building cycle.

#### Changes
1. **InputProcessor.ts** — bind F2/F3/Space. Emit `CommandType.SelectAllOfTag(tag)` and a new `CommandType.CenterOnLastAlert` (fallback to home).
2. **SelectionSystem.ts** —
   - Handle `SelectAllOfTag`: clear `selected`, set `selected[eid] = 1` for all `faction[eid] === playerFaction && hasTag(eid, tag)`. Tag = either `MILITARY` (existing bit?) or runtime predicate `unitType in militaryTypes[]`.
   - In existing Tab subgroup branch, when all selected are same building type: focus next individual building AND `controlGroupCenterFrame++` style signal so Game.ts moves viewport.
3. **HotkeyPanelRenderer.ts** — verify panel matches reality (it already lists these — fix any drift).

#### Edge cases
- Player has no military: F2 = no-op (don't break selection)
- Multiple Town Halls: Space cycles them on repeat-press
- Tab on single-building selection: no-op (already focussed)

#### Acceptance
- F2 selects all non-worker non-building player units
- F3 selects all workers
- Space jumps camera to first Town Hall (and cycles on repeat)
- Tab on 4 selected Barracks centres camera on each in sequence
- `npm test` green

---

## Cross-cutting concerns

- **No new patterns introduced.** All changes extend existing ECS / system / input patterns.
- **Companion-plan coordination required.** R2 stutter-step assumes the path-completion → Idle reset from `unit-commanding-sophistication.md` Task 1 has shipped (or rolled into R2). R4 lead-path reuse should land alongside or supersede that plan's Task 2 to avoid two competing group-move algorithms.
- **Constants registry.** Add to swarm-command's COORDINATION (or PLAN.md if no coord file) the new constants: `ATTACK_WINDUP_MS map`, `GUARD_LEASH_TILES`, `FLEE_RADIUS_TILES`, `LEAD_PATH_REUSE_DIST_SQ`, `UnitStance` enum.
- **Component bits.** New components `unitStance`, `guardHomeX/Y`, `attackWindupEnd` — append to component definitions, no bitmask changes (these are SoA fields, not query bits, unless a future query needs them).
- **Audio hooks.** Stance-change voice line (e.g. "Aggressive stance!") would polish R3 — defer to follow-up.
- **AI player.** `AISystem.ts` should opt into `Aggressive` stance for its units explicitly. One-line change at AI spawn.
- **Total LOC budget:** ~1750 LOC across 5 tasks. Realistic 1.5–2 week solo sprint.

## Out of scope (explicit non-goals)

- Multiplayer determinism / replay buffer (already adequate for single-player demo)
- Hero ability system (no heroes in swarm-command)
- Zone production UI / multi-zone rally / `Ctrl+drag` zone select (arena-mode only)
- Cursor-mode visual feedback (separate UX-polish plan)
- Touch input enhancements (rts.io has them; not needed for desktop portfolio piece)
- Networked-mode bypass in Game tick (single-player only)

## Recommended next step

1. Confirm R3 keybinds (K/J/L) don't collide with existing — quick `grep` in InputProcessor before R3 starts.
2. Decide R4 vs companion-plan T2 sequencing — pick one owner.
3. Ship R1 + R5 first (independent, low-risk) for quick wins.
4. Then R2 → R3 (windup → stances) as a single-developer arc.
5. Then R4 (lead-path), gated on companion-plan T2 status.
