---
kind: plan
scope: Complete Terran and Zerg ladder mechanics
created: 2026-10-04
updated: 2026-10-04
status: ACTIVE
execution_status: PLANNED_NOT_IMPLEMENTED
advances:
  - approved-revival: Complete Terran and Zerg ladder mechanics
backlog_items: [SC-REVIVAL]
task_count: 29
companion_plans: [swarm-command-revival.md]
---

# Complete Terran and Zerg ladder mechanics

Read [the master](swarm-command-revival.md), [COORDINATION](COORDINATION.md), GAPS and graph first. All packages are pending. Large aggregate boundaries must be split into preclaimed serial children; no parent may weaken its requirements. Evidence unavailable from the chosen reference blocks certification without blocking unrelated ready tasks.

## Execution index

| ID | Task | Size | Depends on |
|---|---|---|---|
| T01 | Certify SCV economy and construction | L | E10, B03, C07, G08 |
| T02 | Implement Command Center, Orbital, Planetary, and MULE | L | T01 |
| T03 | Implement physical Terran structures and Bunker | L | T02 |
| T04 | Implement physical Tech Lab/Reactor and swaps | L | T03 |
| T05 | Certify Marine, Marauder, and Reaper | L | T04 |
| T06 | Complete Ghost casting and nuclear lifecycle | L | T05 |
| T07 | Complete Hellion/Hellbat and Siege Tank forms | L | T06 |
| T08 | Complete Widow Mine and pinned Cyclone variant | L | T07 |
| T09 | Complete Thor and Viking modes | L | T08 |
| T10 | Complete Medivac healing and transport | L | T09 |
| T11 | Complete Banshee and Liberator | L | T10 |
| T12 | Implement complete Raven spell set | L | T11 |
| T13 | Complete Battlecruiser weapons and abilities | L | T12 |
| T14 | Close all Terran research and content coverage | L | T13 |
| Z01 | Implement Larva, eggs, parallel production, and pair yields | L | E10, B03, C07, G08 |
| Z02 | Complete Drone conversion and structure morphs | L | Z01 |
| Z03 | Implement creep sources and Tumor propagation | L | Z02 |
| Z04 | Complete Overlord, Overseer, and transport forms | L | Z03 |
| Z05 | Complete Queen weapons and casts | L | Z04 |
| Z06 | Complete Zergling and Baneling | L | Z05 |
| Z07 | Complete Roach and Ravager | L | Z06 |
| Z08 | Complete Hydralisk and Lurker | L | Z07 |
| Z09 | Complete Infestor and Viper spell sets | L | Z08 |
| Z10 | Complete Mutalisk, Corruptor, and Brood Lord | L | Z09 |
| Z11 | Implement Swarm Host and Locusts | L | Z10 |
| Z12 | Complete Ultralisk and generic burrow coverage | L | Z11 |
| Z13 | Complete Spine/Spore rooted and mobile forms | L | Z12 |
| Z14 | Implement Nydus Network and Worm | L | Z13 |
| Z15 | Close all Zerg research and content coverage | L | Z14 |

## Task Specs

### Task T01: Certify SCV economy and construction
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E10, B03, C07, G08
**Unblocks:** T02
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/scv.ts, tests/reference/terran/scv.test.ts, tests/integration/terran/scv.test.ts, tests/showcases/terran/scv.ts, reference/implementation-ledger/terran/scv.json
**Write boundary:** src/content/terran/scv.ts, src/content/terran/index.ts, tests/reference/terran/scv.test.ts, tests/integration/terran/scv.test.ts, tests/showcases/terran/scv.ts, reference/implementation-ledger/terran/scv.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Finish SCV harvest, build, resume, assist, repair, and autocast behavior.

#### Prerequisites
- Functional prerequisite tasks: E10, B03, C07.
- Hard shared-file serialization predecessors: G08.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/scv.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/scv.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement reference harvesting/cargo/mineral-gas/drop-off timing and construction assistance/resume rules.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/scv.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify repair cost/rate/autocast and job interruption/queue behavior.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/scv.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/scv.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Worker death, resource depletion, destroyed drop-off, and move/stop during build or repair.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/scv
- npm run test:integration -- terran/scv
- npm run test:browser -- showcase/terran/scv
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T02: Implement Command Center, Orbital, Planetary, and MULE
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T01
**Unblocks:** T03
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/command-centers.ts, tests/reference/terran/command-centers.test.ts, tests/integration/terran/command-centers.test.ts, tests/showcases/terran/command-centers.ts, reference/implementation-ledger/terran/command-centers.json
**Write boundary:** src/content/terran/command-centers.ts, src/content/terran/index.ts, tests/reference/terran/command-centers.test.ts, tests/integration/terran/command-centers.test.ts, tests/showcases/terran/command-centers.ts, reference/implementation-ledger/terran/command-centers.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Complete Terran base variants and their economy/defense abilities.

#### Prerequisites
- Functional prerequisite tasks: T01.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement CC-to-Orbital/Planetary morph jobs, energy/supply and correct lift eligibility.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement MULE lifetime/harvest and all pinned Orbital abilities, including Scan and supply call-down if present.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Planetary weapon/armor/repair and applicable research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/command-centers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Morph under attack, supply call-down on destroyed depot, Scan detection lifetime, MULE cargo at expiry.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/command-centers
- npm run test:integration -- terran/command-centers
- npm run test:browser -- showcase/terran/command-centers
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T03: Implement physical Terran structures and Bunker
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T02
**Unblocks:** T04
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/structures.ts, tests/reference/terran/structures.test.ts, tests/integration/terran/structures.test.ts, tests/showcases/terran/structures.ts, reference/implementation-ledger/terran/structures.json
**Write boundary:** src/content/terran/structures.ts, src/content/terran/index.ts, tests/reference/terran/structures.test.ts, tests/integration/terran/structures.test.ts, tests/showcases/terran/structures.ts, reference/implementation-ledger/terran/structures.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Complete lift/land, construction, defense, and Bunker mechanics.

#### Prerequisites
- Functional prerequisite tasks: T02.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement eligible building flight/landing footprint legality and rally/queue continuity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Bunker cargo, per-occupant firing eligibility/range, unload/salvage and reference research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify turrets, supply depots, structure burning/repair rules, and all remaining structure state changes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Blocked land, mixed lifted/ground rally, carrier destruction, ineligible occupants, burning threshold.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/structures
- npm run test:integration -- terran/structures
- npm run test:browser -- showcase/terran/structures
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T04: Implement physical Tech Lab/Reactor and swaps
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T03
**Unblocks:** T05
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/addons.ts, tests/reference/terran/addons.test.ts, tests/integration/terran/addons.test.ts, tests/showcases/terran/addons.ts, reference/implementation-ledger/terran/addons.json
**Write boundary:** src/content/terran/addons.ts, src/content/terran/index.ts, tests/reference/terran/addons.test.ts, tests/integration/terran/addons.test.ts, tests/showcases/terran/addons.ts, reference/implementation-ledger/terran/addons.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace instantaneous addon flags with reference physical addon/production/research behavior.

#### Prerequisites
- Functional prerequisite tasks: T03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement addon build jobs/costs/footprints/detached identity and blocked placement rejection.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Disconnect on lift, attach on valid landing, and swap between eligible structures.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep addon research independent from main production; implement Reactor parallel production slots.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/addons.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Addon destroyed during research, producer lift during jobs, wrong attachment type, simultaneous addon requests.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/addons
- npm run test:integration -- terran/addons
- npm run test:browser -- showcase/terran/addons
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T05: Certify Marine, Marauder, and Reaper
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T04
**Unblocks:** T06
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/infantry.ts, tests/reference/terran/infantry.test.ts, tests/integration/terran/infantry.test.ts, tests/showcases/terran/infantry.ts, reference/implementation-ledger/terran/infantry.json
**Write boundary:** src/content/terran/infantry.ts, src/content/terran/index.ts, tests/reference/terran/infantry.test.ts, tests/integration/terran/infantry.test.ts, tests/showcases/terran/infantry.ts, reference/implementation-ledger/terran/infantry.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Finish infantry weapons, passives, abilities, and their research.

#### Prerequisites
- Functional prerequisite tasks: T04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement verified Stim allocation/recast/HP and concussion eligibility.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Reaper cliff traversal/regen and KD8 projectile, delay, damage, and displacement.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify combat shield, Stim/concussion research locations, tech/addon requirements, and standard bindings.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/infantry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stim when HP too low, mixed subgroup casts, regen reset in transport, invalid cliff jump.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/infantry
- npm run test:integration -- terran/infantry
- npm run test:browser -- showcase/terran/infantry
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T06: Complete Ghost casting and nuclear lifecycle
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T05
**Unblocks:** T07
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/ghost.ts, tests/reference/terran/ghost.test.ts, tests/integration/terran/ghost.test.ts, tests/showcases/terran/ghost.ts, reference/implementation-ledger/terran/ghost.json
**Write boundary:** src/content/terran/ghost.ts, src/content/terran/index.ts, tests/reference/terran/ghost.test.ts, tests/integration/terran/ghost.test.ts, tests/showcases/terran/ghost.ts, reference/implementation-ledger/terran/ghost.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Implement channel-correct Ghost abilities and complete nuclear manufacture/storage/launch.

#### Prerequisites
- Functional prerequisite tasks: T05.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Cloak/energy, pinned Snipe channel/interruption and EMP legality/effects.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement nuclear manufacture and storage at the pinned reference facility; no invented standalone silo.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement nuclear targeting warning/channel/projectile/area damage and cancellation/stock consumption.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/ghost.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Caster damage/death/load/ownership during channel, stock destroyed, hidden targeting warning policy.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/ghost
- npm run test:integration -- terran/ghost
- npm run test:browser -- showcase/terran/ghost
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T07: Complete Hellion/Hellbat and Siege Tank forms
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T06
**Unblocks:** T08
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/ground-modes.ts, tests/reference/terran/ground-modes.test.ts, tests/integration/terran/ground-modes.test.ts, tests/showcases/terran/ground-modes.ts, reference/implementation-ledger/terran/ground-modes.json
**Write boundary:** src/content/terran/ground-modes.ts, src/content/terran/index.ts, tests/reference/terran/ground-modes.test.ts, tests/integration/terran/ground-modes.test.ts, tests/showcases/terran/ground-modes.ts, reference/implementation-ledger/terran/ground-modes.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make mode changes preserve identity while applying exact weapon/attribute/production rules.

#### Prerequisites
- Functional prerequisite tasks: T06.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement independently trainable Hellbat where the pinned catalog requires it, transformation gates, and healing/cargo eligibility.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement line/cone weapons and transition timing; apply correct target attributes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify Tank mobile/siege weapons, minimum range, splash/friendly-fire, pack/unpack, and remove obsolete SiegeTech if absent.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/ground-modes.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Transform under attack, queued orders during transitions, minimum-range targets, mixed transport cargo.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/ground-modes
- npm run test:integration -- terran/ground-modes
- npm run test:browser -- showcase/terran/ground-modes
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T08: Complete Widow Mine and pinned Cyclone variant
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T07
**Unblocks:** T09
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/mine-cyclone.ts, tests/reference/terran/mine-cyclone.test.ts, tests/integration/terran/mine-cyclone.test.ts, tests/showcases/terran/mine-cyclone.ts, reference/implementation-ledger/terran/mine-cyclone.json
**Write boundary:** src/content/terran/mine-cyclone.ts, src/content/terran/index.ts, tests/reference/terran/mine-cyclone.test.ts, tests/integration/terran/mine-cyclone.test.ts, tests/showcases/terran/mine-cyclone.ts, reference/implementation-ledger/terran/mine-cyclone.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace unspecified hardcoded behavior with the chosen ladder ruleset.

#### Prerequisites
- Functional prerequisite tasks: T07.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement explicit Mine burrow/unburrow, acquisition/launch warning, cooldown visibility, splash and research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement the pinned Cyclone weapons/Lock-On/moving-fire/target-break rules and current research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep ability cooldown separate from normal attacks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/mine-cyclone.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Target leaves detection/range before impact, burrow while moving, ownership changes, cooldown recast.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/mine-cyclone
- npm run test:integration -- terran/mine-cyclone
- npm run test:browser -- showcase/terran/mine-cyclone
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T09: Complete Thor and Viking modes
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T08
**Unblocks:** T10
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/thor-viking.ts, tests/reference/terran/thor-viking.test.ts, tests/integration/terran/thor-viking.test.ts, tests/showcases/terran/thor-viking.ts, reference/implementation-ledger/terran/thor-viking.json
**Write boundary:** src/content/terran/thor-viking.ts, src/content/terran/index.ts, tests/reference/terran/thor-viking.test.ts, tests/integration/terran/thor-viking.test.ts, tests/showcases/terran/thor-viking.ts, reference/implementation-ledger/terran/thor-viking.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify dual weapons, transform states, targeting, and upgrades.

#### Prerequisites
- Functional prerequisite tasks: T08.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Thor anti-air modes/ground weapon using separate verified profiles.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Viking ground/air form motion, transition, target layers, and order continuation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Apply form-specific attributes, transport capacity/eligibility and research modifiers.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/thor-viking.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Target layer changes during transform, queued attack target dies, health/energy persistence.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/thor-viking
- npm run test:integration -- terran/thor-viking
- npm run test:browser -- showcase/terran/thor-viking
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T10: Complete Medivac healing and transport
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T09
**Unblocks:** T11
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/medivac.ts, tests/reference/terran/medivac.test.ts, tests/integration/terran/medivac.test.ts, tests/showcases/terran/medivac.ts, reference/implementation-ledger/terran/medivac.json
**Write boundary:** src/content/terran/medivac.ts, src/content/terran/index.ts, tests/reference/terran/medivac.test.ts, tests/integration/terran/medivac.test.ts, tests/showcases/terran/medivac.ts, reference/implementation-ledger/terran/medivac.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace area-wide free healing with reference single-target energy-limited behavior.

#### Prerequisites
- Functional prerequisite tasks: T09.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement manual/autocast heal/follow, eligibility, energy use, and reference research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement cargo-size based loading/unloading, boost and legal unload placement.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify carrier death, loaded unit isolation and heal/boost/order interactions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/medivac.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- No energy, full cargo, mixed cargo sizes, healer target becomes mechanical/loaded, unload into blocked ramp.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/medivac
- npm run test:integration -- terran/medivac
- npm run test:browser -- showcase/terran/medivac
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T11: Complete Banshee and Liberator
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T10
**Unblocks:** T12
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/banshee-liberator.ts, tests/reference/terran/banshee-liberator.test.ts, tests/integration/terran/banshee-liberator.test.ts, tests/showcases/terran/banshee-liberator.ts, reference/implementation-ledger/terran/banshee-liberator.json
**Write boundary:** src/content/terran/banshee-liberator.ts, src/content/terran/index.ts, tests/reference/terran/banshee-liberator.test.ts, tests/integration/terran/banshee-liberator.test.ts, tests/showcases/terran/banshee-liberator.ts, reference/implementation-ledger/terran/banshee-liberator.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Finish cloaked air combat and Liberator zone deployment.

#### Prerequisites
- Functional prerequisite tasks: T10.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Banshee cloak/energy/research and multiple weapon hits.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Liberator AA/ground-zone forms, placement/range preview, transition and zone-limited target acquisition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify redeploy/retarget/visibility/overlap and all pinned range/other upgrades.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/banshee-liberator.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Zone target leaves area, morph while commanded, no detection, queue deploy then move.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/banshee-liberator
- npm run test:integration -- terran/banshee-liberator
- npm run test:browser -- showcase/terran/banshee-liberator
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T12: Implement complete Raven spell set
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T11
**Unblocks:** T13
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/raven.ts, tests/reference/terran/raven.test.ts, tests/integration/terran/raven.test.ts, tests/showcases/terran/raven.ts, reference/implementation-ledger/terran/raven.json
**Write boundary:** src/content/terran/raven.ts, src/content/terran/index.ts, tests/reference/terran/raven.test.ts, tests/integration/terran/raven.test.ts, tests/showcases/terran/raven.ts, reference/implementation-ledger/terran/raven.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make Raven more than a detector with patch-verified support abilities.

#### Prerequisites
- Functional prerequisite tasks: T11.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement every pinned Raven spell, including Auto-Turret/Interference Matrix/Anti-Armor where present.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use shared temporary-entity/effect/channel services for lifetimes, target restrictions, armor changes, and energy.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify reference research and all command-card/hotkey access.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/raven.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Spell effect overlap/expiration, target immune/loaded, turret footprint blocked, caster death after projectile.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/raven
- npm run test:integration -- terran/raven
- npm run test:browser -- showcase/terran/raven
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T13: Complete Battlecruiser weapons and abilities
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T12
**Unblocks:** T14
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/battlecruiser.ts, tests/reference/terran/battlecruiser.test.ts, tests/integration/terran/battlecruiser.test.ts, tests/showcases/terran/battlecruiser.ts, reference/implementation-ledger/terran/battlecruiser.json
**Write boundary:** src/content/terran/battlecruiser.ts, src/content/terran/index.ts, tests/reference/terran/battlecruiser.test.ts, tests/integration/terran/battlecruiser.test.ts, tests/showcases/terran/battlecruiser.ts, reference/implementation-ledger/terran/battlecruiser.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify moving-fire and independent Yamato/Tactical Jump lifecycles.

#### Prerequisites
- Functional prerequisite tasks: T12.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement separate ground/air weapons and pinned fire-while-moving policy.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Yamato windup/channel/cooldown/impact target policy.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Tactical Jump channel/destination/interruption/cooldown and applicable research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/battlecruiser.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Channel replacement, target dies or loses visibility, map-edge jump, warp after carrier/cargo transitions.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/battlecruiser
- npm run test:integration -- terran/battlecruiser
- npm run test:browser -- showcase/terran/battlecruiser
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task T14: Close all Terran research and content coverage
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** T13
**Unblocks:** A02, M05, V03, V09
**Touches shared:** src/content/terran/index.ts
**Exclusive files:** src/content/terran/research-closure.ts, tests/reference/terran/research-closure.test.ts, tests/integration/terran/research-closure.test.ts, tests/showcases/terran/research-closure.ts, reference/implementation-ledger/terran/research-closure.json
**Write boundary:** src/content/terran/research-closure.ts, src/content/terran/index.ts, tests/reference/terran/research-closure.test.ts, tests/integration/terran/research-closure.test.ts, tests/showcases/terran/research-closure.ts, reference/implementation-ledger/terran/research-closure.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prove that the whole Terran ladder inventory is complete.

#### Prerequisites
- Functional prerequisite tasks: T13.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify all infantry/vehicle/ship attack and armor tracks, levels, costs/times, facilities/addon gates.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify every unit/structure/passive upgrade in the pinned reference, including any not named in prior family tasks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Remove historical/unsupported research and false inherited tech gates.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate no Terran catalog item lacks engine/UI/control/AI/legal-use/art requirement coverage.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 7: Certify completion**
- File: src/content/terran/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Upgrade applied to existing/new/transformed/loaded units; facility death/cancel; repeated queued research.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- terran/research-closure
- npm run test:integration -- terran/research-closure
- npm run test:browser -- showcase/terran/research-closure
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z01: Implement Larva, eggs, parallel production, and pair yields
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E10, B03, C07, G08
**Unblocks:** Z02
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/larva-eggs.ts, tests/reference/zerg/larva-eggs.test.ts, tests/integration/zerg/larva-eggs.test.ts, tests/showcases/zerg/larva-eggs.ts, reference/implementation-ledger/zerg/larva-eggs.json
**Write boundary:** src/content/zerg/larva-eggs.ts, src/content/zerg/index.ts, tests/reference/zerg/larva-eggs.test.ts, tests/integration/zerg/larva-eggs.test.ts, tests/showcases/zerg/larva-eggs.ts, reference/implementation-ledger/zerg/larva-eggs.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace serial Hatchery shortcuts with the reference Zerg production model.

#### Prerequisites
- Functional prerequisite tasks: E10, B03, C07.
- Hard shared-file serialization predecessors: G08.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Larva identity/natural spawn/inject and independent egg production jobs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement pair yield for Zerglings, supply reservations, cancellation/death, and selection/group inheritance from verified fixtures.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep Queen production on its actual producing facility and queue model.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/larva-eggs.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- No larva rejection, simultaneous egg completion, killed/canceled egg, base upgrade during larvae/production.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/larva-eggs
- npm run test:integration -- zerg/larva-eggs
- npm run test:browser -- showcase/zerg/larva-eggs
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z02: Complete Drone conversion and structure morphs
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z01
**Unblocks:** Z03
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/drone-structures.ts, tests/reference/zerg/drone-structures.test.ts, tests/integration/zerg/drone-structures.test.ts, tests/showcases/zerg/drone-structures.ts, reference/implementation-ledger/zerg/drone-structures.json
**Write boundary:** src/content/zerg/drone-structures.ts, src/content/zerg/index.ts, tests/reference/zerg/drone-structures.test.ts, tests/integration/zerg/drone-structures.test.ts, tests/showcases/zerg/drone-structures.ts, reference/implementation-ledger/zerg/drone-structures.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make consumed workers and building upgrades follow ladder lifecycle rules.

#### Prerequisites
- Functional prerequisite tasks: Z01.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Drone-to-structure morph, correct cargo/supply consumption, HP progression and cancel-return behavior.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Hatchery/Lair/Hive and Spire/Greater Spire jobs preserving identity and reference production/research availability.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify all static Zerg structure prerequisites, footprints, costs, and creep requirements.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/drone-structures.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Building damage during morph, upgrade killed/canceled, supply blocked, upgrade's tech continuity.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/drone-structures
- npm run test:integration -- zerg/drone-structures
- npm run test:browser -- showcase/zerg/drone-structures
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z03: Implement creep sources and Tumor propagation
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z02
**Unblocks:** Z04
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/creep.ts, tests/reference/zerg/creep.test.ts, tests/integration/zerg/creep.test.ts, tests/showcases/zerg/creep.ts, reference/implementation-ledger/zerg/creep.json
**Write boundary:** src/content/zerg/creep.ts, src/content/zerg/index.ts, tests/reference/zerg/creep.test.ts, tests/integration/zerg/creep.test.ts, tests/showcases/zerg/creep.ts, reference/implementation-ledger/zerg/creep.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace broad building-based creep approximation with reference sources and restrictions.

#### Prerequisites
- Functional prerequisite tasks: Z02.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement source-driven gradual spread/recede and per-unit movement effects.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Queen Tumor placement, tumor states/propagation/visibility/detection/reuse rules.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Overlord creep generation and placement legality with occupancy revisions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/creep.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Source killed, tumor hidden/detected, building loses creep, disconnected patches, spread during pause.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/creep
- npm run test:integration -- zerg/creep
- npm run test:browser -- showcase/zerg/creep
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z04: Complete Overlord, Overseer, and transport forms
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z03
**Unblocks:** Z05
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/overlords.ts, tests/reference/zerg/overlords.test.ts, tests/integration/zerg/overlords.test.ts, tests/showcases/zerg/overlords.ts, reference/implementation-ledger/zerg/overlords.json
**Write boundary:** src/content/zerg/overlords.ts, src/content/zerg/index.ts, tests/reference/zerg/overlords.test.ts, tests/integration/zerg/overlords.test.ts, tests/showcases/zerg/overlords.ts, reference/implementation-ledger/zerg/overlords.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Complete Zerg supply, transport, detection and utility forms.

#### Prerequisites
- Functional prerequisite tasks: Z03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement transport morph/research, cargo, creep toggle and supply retention/loss.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Overseer stationary/mobile modes, Contaminate, Changeling spawn/disguise/lifetime.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify speed/research and all legal source/target contexts.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/overlords.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Transport killed/loaded/morphing, production contamination expiration, disguise ownership/inspection.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/overlords
- npm run test:integration -- zerg/overlords
- npm run test:browser -- showcase/zerg/overlords
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z05: Complete Queen weapons and casts
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z04
**Unblocks:** Z06
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/queen.ts, tests/reference/zerg/queen.test.ts, tests/integration/zerg/queen.test.ts, tests/showcases/zerg/queen.ts, reference/implementation-ledger/zerg/queen.json
**Write boundary:** src/content/zerg/queen.ts, src/content/zerg/index.ts, tests/reference/zerg/queen.test.ts, tests/integration/zerg/queen.test.ts, tests/showcases/zerg/queen.ts, reference/implementation-ledger/zerg/queen.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify Queen movement, energy, range, Inject, Transfuse, and Tumors.

#### Prerequisites
- Functional prerequisite tasks: Z04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement separate weapon profiles and creep-dependent movement.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Inject range/queue/stack policy and verified Transfuse eligibility/instant-over-time components.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Route tumor creation through shared creep/ability services and expose all actions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/queen.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Caster far from Hatchery, injured/full-health target, no creep restrictions, duplicate inject requests.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/queen
- npm run test:integration -- zerg/queen
- npm run test:browser -- showcase/zerg/queen
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z06: Complete Zergling and Baneling
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z05
**Unblocks:** Z07
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/ling-baneling.ts, tests/reference/zerg/ling-baneling.test.ts, tests/integration/zerg/ling-baneling.test.ts, tests/showcases/zerg/ling-baneling.ts, reference/implementation-ledger/zerg/ling-baneling.json
**Write boundary:** src/content/zerg/ling-baneling.ts, src/content/zerg/index.ts, tests/reference/zerg/ling-baneling.test.ts, tests/integration/zerg/ling-baneling.test.ts, tests/showcases/zerg/ling-baneling.ts, reference/implementation-ledger/zerg/ling-baneling.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify paired production, morphing, burrow, detonations, and upgrades.

#### Prerequisites
- Functional prerequisite tasks: Z05.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement reference Zergling speed/attack upgrades and burrow eligibility.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Baneling morph/cancel/contact attack/manual detonation/building attack.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify splash/friendly-fire, HP/speed upgrades, and delayed effect behavior.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/ling-baneling.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Killed morph cocoon, manual detonate with no target, hidden burrow attack, pair selection/groups.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/ling-baneling
- npm run test:integration -- zerg/ling-baneling
- npm run test:browser -- showcase/zerg/ling-baneling
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z07: Complete Roach and Ravager
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z06
**Unblocks:** Z08
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/roach-ravager.ts, tests/reference/zerg/roach-ravager.test.ts, tests/integration/zerg/roach-ravager.test.ts, tests/showcases/zerg/roach-ravager.ts, reference/implementation-ledger/zerg/roach-ravager.json
**Write boundary:** src/content/zerg/roach-ravager.ts, src/content/zerg/index.ts, tests/reference/zerg/roach-ravager.test.ts, tests/integration/zerg/roach-ravager.test.ts, tests/showcases/zerg/roach-ravager.ts, reference/implementation-ledger/zerg/roach-ravager.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify burrow/regen/movement and independent Corrosive Bile.

#### Prerequisites
- Functional prerequisite tasks: Z06.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Roach burrow movement/regen and reference speed/burrow research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Ravager morph and Bile target layers, launch/impact, damage and special destruction interactions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use independent cooldown/channel state and canonical area previews.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/roach-ravager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Burrow while moving, hit during regeneration, caster dies after Bile, overlapping delayed impacts.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/roach-ravager
- npm run test:integration -- zerg/roach-ravager
- npm run test:browser -- showcase/zerg/roach-ravager
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z08: Complete Hydralisk and Lurker
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z07
**Unblocks:** Z09
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/hydra-lurker.ts, tests/reference/zerg/hydra-lurker.test.ts, tests/integration/zerg/hydra-lurker.test.ts, tests/showcases/zerg/hydra-lurker.ts, reference/implementation-ledger/zerg/hydra-lurker.json
**Write boundary:** src/content/zerg/hydra-lurker.ts, src/content/zerg/index.ts, tests/reference/zerg/hydra-lurker.test.ts, tests/integration/zerg/hydra-lurker.test.ts, tests/showcases/zerg/hydra-lurker.ts, reference/implementation-ledger/zerg/hydra-lurker.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make Lurkers controllable and all pinned Hydralisk abilities reachable.

#### Prerequisites
- Functional prerequisite tasks: Z07.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement verified Hydralisk attacks, current active/passive abilities and research.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Lurker cocoon, burrow/unburrow, line weapon, hold-fire/ambush, and upgrades.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify target line ordering, multiple hit policy, transition/order behavior and command cards.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/hydra-lurker.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Deploy under attack, queued move during burrow, hidden enemies, line clipping at buildings, target dies.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/hydra-lurker
- npm run test:integration -- zerg/hydra-lurker
- npm run test:browser -- showcase/zerg/hydra-lurker
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z09: Complete Infestor and Viper spell sets
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z08
**Unblocks:** Z10
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/infestor-viper.ts, tests/reference/zerg/infestor-viper.test.ts, tests/integration/zerg/infestor-viper.test.ts, tests/showcases/zerg/infestor-viper.ts, reference/implementation-ledger/zerg/infestor-viper.json
**Write boundary:** src/content/zerg/infestor-viper.ts, src/content/zerg/index.ts, tests/reference/zerg/infestor-viper.test.ts, tests/integration/zerg/infestor-viper.test.ts, tests/showcases/zerg/infestor-viper.ts, reference/implementation-ledger/zerg/infestor-viper.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Implement all patch-verified spells with safe ownership/channel state.

#### Prerequisites
- Functional prerequisite tasks: Z08.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Infestor burrow movement and all current spells/research, including Fungal/Neural and Shroud where present.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Viper Abduct/Cloud/Bomb/Consume with verified energy/channel/target restrictions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use shared effect/ownership primitives and certify every cast cancellation/expiration.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/infestor-viper.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Controlled unit loaded/dies, caster dies mid-Neural, consume reaches reference minimum HP/energy, overlapping spell zones.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/infestor-viper
- npm run test:integration -- zerg/infestor-viper
- npm run test:browser -- showcase/zerg/infestor-viper
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z10: Complete Mutalisk, Corruptor, and Brood Lord
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z09
**Unblocks:** Z11
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/air-combat.ts, tests/reference/zerg/air-combat.test.ts, tests/integration/zerg/air-combat.test.ts, tests/showcases/zerg/air-combat.ts, reference/implementation-ledger/zerg/air-combat.json
**Write boundary:** src/content/zerg/air-combat.ts, src/content/zerg/index.ts, tests/reference/zerg/air-combat.test.ts, tests/integration/zerg/air-combat.test.ts, tests/showcases/zerg/air-combat.ts, reference/implementation-ledger/zerg/air-combat.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Finish bounce attacks, channels, Brood Lord ammunition and temporary Broodlings.

#### Prerequisites
- Functional prerequisite tasks: Z09.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement reference Mutalisk bounce selection/damage and air regeneration/movement.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Corruptor Caustic Spray buildup/channel/target legality.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Greater-Spire-gated Brood Lord morph, ammunition/launch/spawn behavior, and Broodling lifecycle.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/air-combat.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Bounce target dies or becomes hidden, channel target morphs, caster dies after launch, temporary units expire.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/air-combat
- npm run test:integration -- zerg/air-combat
- npm run test:browser -- showcase/zerg/air-combat
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z11: Implement Swarm Host and Locusts
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z10
**Unblocks:** Z12
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/swarm-host.ts, tests/reference/zerg/swarm-host.test.ts, tests/integration/zerg/swarm-host.test.ts, tests/showcases/zerg/swarm-host.ts, reference/implementation-ledger/zerg/swarm-host.json
**Write boundary:** src/content/zerg/swarm-host.ts, src/content/zerg/index.ts, tests/reference/zerg/swarm-host.test.ts, tests/integration/zerg/swarm-host.test.ts, tests/showcases/zerg/swarm-host.ts, reference/implementation-ledger/zerg/swarm-host.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make the currently inert Swarm Host a complete production/combat unit.

#### Prerequisites
- Functional prerequisite tasks: Z10.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement spawn ability/cooldown/burrow contexts and Locust forms.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement airborne movement, swoop/landing, attacks, target restrictions and lifetime.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Ensure Locusts use no ordinary army supply but remain counted in entity/performance limits.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/swarm-host.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Host dies after spawn, Locust expires during attack, invalid landing, ownership change, queue spawn/move.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/swarm-host
- npm run test:integration -- zerg/swarm-host
- npm run test:browser -- showcase/zerg/swarm-host
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z12: Complete Ultralisk and generic burrow coverage
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z11
**Unblocks:** Z13
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/ultralisk-burrow.ts, tests/reference/zerg/ultralisk-burrow.test.ts, tests/integration/zerg/ultralisk-burrow.test.ts, tests/showcases/zerg/ultralisk-burrow.ts, reference/implementation-ledger/zerg/ultralisk-burrow.json
**Write boundary:** src/content/zerg/ultralisk-burrow.ts, src/content/zerg/index.ts, tests/reference/zerg/ultralisk-burrow.test.ts, tests/integration/zerg/ultralisk-burrow.test.ts, tests/showcases/zerg/ultralisk-burrow.ts, reference/implementation-ledger/zerg/ultralisk-burrow.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Certify cleave, collision, immunity, and the full research-driven burrow roster.

#### Prerequisites
- Functional prerequisite tasks: Z11.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Ultralisk weapon geometry/attributes/status immunities and upgrades.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Apply reference burrow eligibility/movement/attack/regen per unit rather than a universal toggle.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate all eligible Zerg unit forms have correct commands and detection behavior.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/ultralisk-burrow.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Large-unit choke movement, transport restrictions, slow/control immunity, unburrow occupied location.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/ultralisk-burrow
- npm run test:integration -- zerg/ultralisk-burrow
- npm run test:browser -- showcase/zerg/ultralisk-burrow
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z13: Complete Spine/Spore rooted and mobile forms
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z12
**Unblocks:** Z14
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/crawlers.ts, tests/reference/zerg/crawlers.test.ts, tests/integration/zerg/crawlers.test.ts, tests/showcases/zerg/crawlers.ts, reference/implementation-ledger/zerg/crawlers.json
**Write boundary:** src/content/zerg/crawlers.ts, src/content/zerg/index.ts, tests/reference/zerg/crawlers.test.ts, tests/integration/zerg/crawlers.test.ts, tests/showcases/zerg/crawlers.ts, reference/implementation-ledger/zerg/crawlers.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make crawler movement, root placement, weapons, and detection coherent.

#### Prerequisites
- Functional prerequisite tasks: Z12.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement uproot/root jobs, move speed, footprint/creep requirements and damage rules.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Enable weapons/detection only in eligible states.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify cancel/replace/root-order behavior and faction upgrades.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/crawlers.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Loses creep during root, place on occupied terrain, damaged while moving, queued root.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/crawlers
- npm run test:integration -- zerg/crawlers
- npm run test:browser -- showcase/zerg/crawlers
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z14: Implement Nydus Network and Worm
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z13
**Unblocks:** Z15
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/nydus.ts, tests/reference/zerg/nydus.test.ts, tests/integration/zerg/nydus.test.ts, tests/showcases/zerg/nydus.ts, reference/implementation-ledger/zerg/nydus.json
**Write boundary:** src/content/zerg/nydus.ts, src/content/zerg/index.ts, tests/reference/zerg/nydus.test.ts, tests/integration/zerg/nydus.test.ts, tests/showcases/zerg/nydus.ts, reference/implementation-ledger/zerg/nydus.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Complete Zerg network transport and emergence mechanics.

#### Prerequisites
- Functional prerequisite tasks: Z13.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Network construction and verified Worm spawn range/vision/cost/channel/emergence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement shared network cargo and throughput with stable identities.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement entrance/Network death, no-exit, unload placement and last-network rules.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/nydus.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Spawn canceled/killed, exit destroyed with cargo, no legal unload area, multiple worms, final entrance loss.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/nydus
- npm run test:integration -- zerg/nydus
- npm run test:browser -- showcase/zerg/nydus
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Z15: Close all Zerg research and content coverage
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Z14
**Unblocks:** A03, M05, V04, V09
**Touches shared:** src/content/zerg/index.ts
**Exclusive files:** src/content/zerg/research-closure.ts, tests/reference/zerg/research-closure.test.ts, tests/integration/zerg/research-closure.test.ts, tests/showcases/zerg/research-closure.ts, reference/implementation-ledger/zerg/research-closure.json
**Write boundary:** src/content/zerg/research-closure.ts, src/content/zerg/index.ts, tests/reference/zerg/research-closure.test.ts, tests/integration/zerg/research-closure.test.ts, tests/showcases/zerg/research-closure.ts, reference/implementation-ledger/zerg/research-closure.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: No new component bits/enums/tick slots. Register only B03-approved namespaced definition/action IDs; use frozen generated runtime-index mapping.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prove that the whole Zerg ladder inventory is complete.

#### Prerequisites
- Functional prerequisite tasks: Z14.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read the frozen reference entries/evidence for this family; import verified definitions, forms, costs, prerequisites, weapons, command cards, and research. Never reuse current constants as evidence.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify melee/missile/ground armor/flyer attack/flyer armor levels and facility/tech gates.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify complete burrow/mobility/transport/morph/spell/passive research inventory and unlisted reference entries.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate all forms/summons/structures/actions are covered in the ledger; eliminate stale Spire/Brood Lord gates.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Register every exposed action through the generic command/ability/economy services; make command card, hotkey, tooltip, AI legal-action adapter, and showcase fixture use the same definition.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 6: Certify completion**
- File: src/content/zerg/research-closure.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Update the implementation ledger only after positive, negative, interruption/death/cancel, browser-showcase, and differential reference checks pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Upgrades on new/morphed/loaded/burrowed units, facility loss/cancel, duplicated research requests.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item in this family is represented, reachable, and certified; omitted/placeholder behavior fails content validation.
- [ ] Shared services own payment, reservations, orders, targeting, and lifecycle; no UI/AI/content shortcut mutates them directly.
- [ ] Reference-led timing/stat/legality tests and one deterministic browser demonstration pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- zerg/research-closure
- npm run test:integration -- zerg/research-closure
- npm run test:browser -- showcase/zerg/research-closure
- npm run content:check
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- A family may require serial capability slices to stay within the eight-file/1000-LOC limit; retain its aggregate completion gate.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

