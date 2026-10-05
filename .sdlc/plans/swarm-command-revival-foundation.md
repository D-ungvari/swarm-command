---
kind: plan
scope: Foundation, controls, shared mechanics and isolated engine
created: 2026-10-04
updated: 2026-10-04
status: ACTIVE
execution_status: IN_PROGRESS
advances:
  - approved-revival: Foundation, controls, shared mechanics and isolated engine
backlog_items: [SC-REVIVAL]
task_count: 33
companion_plans: [swarm-command-revival.md]
---

# Foundation, controls, shared mechanics and isolated engine

Read [the master](swarm-command-revival.md), [COORDINATION](COORDINATION.md), GAPS and graph first. All packages are pending. Large aggregate boundaries must be split into preclaimed serial children; no parent may weaken its requirements. Evidence unavailable from the chosen reference blocks certification without blocking unrelated ready tasks.

## Execution index

| ID | Task | Size | Depends on |
|---|---|---|---|
| B01 | Preserve baseline and record revival direction | S | none |
| B04 | Create failure fixtures and content completeness ledger | L | B01 |
| B05 | Add reproducible verification and browser test infrastructure | L | B04 |
| B02 | Acquire and identify the pinned SC2 reference | M | B01, B05 |
| B03 | Freeze complete ruleset and behavior evidence | L | B02, B01 |
| E01 | Extract a headless simulation seam | L | B04, B05 |
| E02 | Correct clock, pause, speed, and background behavior | M | E01 |
| E03 | Centralize entity identity and logical death | L | E01, E02, B04 |
| E04 | Introduce canonical immutable command envelopes | L | E02, E03, E01 |
| C01 | Preserve chronological input and gesture ownership | L | E04, E02, B04, E03, E01 |
| C02 | Make selection, groups, and subgroup focus session-owned | L | C01 |
| C03 | Unify interaction modes and input routing | M | C02, C01 |
| C04 | Route all player entrypoints through command gateway | L | C03, B04 |
| C05 | Add verified Standard, Grid, and Custom hotkeys | L | B03, C04 |
| C06 | Correct camera transforms, scaling, and lifecycle | M | C04 |
| E05 | Introduce semantic unit-order queues | L | C04, E04, E03 |
| E06 | Centralize order cancellation and reference cleanup | L | E05, E01, E03 |
| N01 | Separate terrain from dynamic occupancy | L | E06, E03 |
| N02 | Make path requests correct for movement classes | L | N01, E06, E03, E05 |
| N03 | Validate movement steps and deterministic separation | L | N02, E05, N01 |
| G01 | Replace single armor class with full weapon and attribute definitions | L | B03, N03, N02 |
| G02 | Centralize visibility, target legality, and ownership | L | G01, E05 |
| G03 | Introduce transactional production and research queues | L | G02, E01, N02, G01 |
| G04 | Repair worker cargo, mining, drop-off, and repair | L | G03, E06, N03, G02 |
| G05 | Repair construction and structure upgrades | L | G04, N01, G03, E06 |
| G06 | Add a shared cast/channel/effect executor | L | G05, E01, G03, G04 |
| G07 | Add status effects, summons, and transport primitives | L | G06, E06, N03 |
| E07 | Freeze tick phases and canonical simulation hashing | L | G07, E01, G02, G06 |
| E08 | Move core and navigation storage into sessions | L | E07, G06, E03, G07, N02 |
| E09 | Move economy/combat/ability storage into sessions | L | E08, G04, E07, G07, G05, G03 |
| E10 | Finish explicit session context and restart lifecycle | L | E09, C06, G02, G04, E07, C05, G01, N01, C02, N02, C04, E08, G06, G05 |
| G08 | Create executable content registry and capability seam | L | E10, B03 |
| C07 | Create shared action view model and engine/UI adapters | L | G08, C05, E10, C04 |

## Task Specs

### Task B01: Preserve baseline and record revival direction
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** S
**Depends on:** none
**Unblocks:** B04, B02, B03, Q05
**Touches shared:** .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/plans/COORDINATION.md, .sdlc/plans/GAPS.md
**Exclusive files:** .sdlc/README.md, .sdlc/designs/revival-vision-proposal.md
**Write boundary:** .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/README.md, .sdlc/designs/revival-vision-proposal.md, .sdlc/plans/COORDINATION.md, .sdlc/plans/GAPS.md
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 200 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Establish the approved product direction without discarding the existing working-tree changes.

#### Prerequisites
- Functional prerequisite tasks: none.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Inventory tracked and untracked changes and record their provenance; preserve all current patches and tests.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Make this roadmap authoritative; retain old rts.io and control-port plans as historical context.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Record the approved scope and baseline commands; record absent VISION/COORDINATION/GAPS conventions explicitly.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Create the registry/gaps skeleton before any task requires claims; reference allocations remain explicitly unfilled until B03.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Dirty working tree: never reset, clean, stash, or overwrite without an explicit reason and authorization.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Existing 225-test/build baseline is recorded with toolchain versions.
- [ ] No gameplay source or existing uncommitted fix is lost.
- [ ] Revival backlog points to this roadmap rather than rts.io.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm test
- npm run build
- git diff --stat
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task B04: Create failure fixtures and content completeness ledger
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** B01
**Unblocks:** B05, E01, E03, C01, C04
**Touches shared:** tests/integration/input-ordering.test.ts, tests/integration/lifecycle.test.ts, tests/integration/economy-entrypoints.test.ts, tests/fixtures/revival.ts
**Exclusive files:** reference/implementation-ledger.json, tools/validate-content.ts
**Write boundary:** tests/integration/input-ordering.test.ts, tests/integration/lifecycle.test.ts, tests/integration/economy-entrypoints.test.ts, tests/fixtures/revival.ts, reference/implementation-ledger.json, tools/validate-content.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Turn discovered defects and all parity requirements into measurable work.

#### Prerequisites
- Functional prerequisite tasks: B01.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: tests/integration/input-ordering.test.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add synthetic input/fake frame/tick fixtures using the production adapters rather than test-only reset shortcuts.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: tests/integration/input-ordering.test.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Encode same-frame select/order, pause/speed, EID reuse, attack-move resume, failed production, queued Zerg production, and moving-builder regressions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: tests/integration/input-ordering.test.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement an explicit known-failure reproduction lane keyed to owning task IDs: verify the assertion fails for the documented reason, mark it EXPECTED_FAILURE without certification credit, and require its owner to convert it to an ordinary passing test. Unexpected pass, unrelated failure, or a completed owner's remaining expected failure fails verification.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: tests/integration/input-ordering.test.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Create ledger fields for evidence, implementation, UI/hotkey, AI legal use, art, and tests; attach all later content tasks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Do not claim browser reproduction from static inspection.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Every audited P0 issue has an executable reproduction or clearly identified pending test.
- [x] Known-bad direct-path fallback test is marked for deliberate replacement in N02.
- [x] Completeness reports include missing source items, not just current enums.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm test
- npm run content:check
- npm run test:known-failures
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task B05: Add reproducible verification and browser test infrastructure
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** B04
**Unblocks:** B02, E01, V00, Q03, Q04
**Touches shared:** package.json, tools/qualification.ts, tests/fixtures/revival.ts, tests/helpers.ts, tests/systems/AISystem.test.ts, tests/systems/DeathSystem.test.ts, tests/systems/FogElevation.test.ts, tests/systems/ProductionSystem.test.ts, tests/systems/UpgradeSystem.test.ts, .sdlc/PROGRESS.md, .sdlc/BACKLOG.md
**Exclusive files:** playwright.config.ts, tsconfig.tests.json, tools/verify.ts, tests/browser/harness.ts, tests/integration/harness.ts, .sdlc/log/016-reproducible-verification-browser-infrastructure.md
**Write boundary:** package.json, playwright.config.ts, tsconfig.tests.json, tools/verify.ts, tools/qualification.ts, tests/browser/harness.ts, tests/integration/harness.ts, package-lock.json, tests/fixtures/revival.ts, tests/helpers.ts, tests/systems/AISystem.test.ts, tests/systems/DeathSystem.test.ts, tests/systems/FogElevation.test.ts, tests/systems/ProductionSystem.test.ts, tests/systems/UpgradeSystem.test.ts, .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/log/016-reproducible-verification-browser-infrastructure.md
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make every task gate runnable before implementation starts, with clear pass/fail/blocked results.

#### Prerequisites
- Functional prerequisite tasks: B04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Serial implementation slices
- **B05a — verification and browser infrastructure (8 files):** `package.json`, `package-lock.json`, `playwright.config.ts`, `tsconfig.tests.json`, `tools/verify.ts`, `tools/qualification.ts`, `tests/browser/harness.ts`, `tests/integration/harness.ts`.
- **B05b — legacy test type closure (7 files, after B05a):** `tests/fixtures/revival.ts`, `tests/helpers.ts`, `tests/systems/AISystem.test.ts`, `tests/systems/DeathSystem.test.ts`, `tests/systems/FogElevation.test.ts`, `tests/systems/ProductionSystem.test.ts`, `tests/systems/UpgradeSystem.test.ts`. B05's full test/tooling typecheck exposed stale fixture fields and old call signatures. This slice only repairs test metadata/types and call sites; it does not change runtime behavior. E01/E10 remain the next owners of the fixture and test paths.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: package.json plus the explicitly claimed adapters inside the write boundary.
- Change: Add lockfile-pinned development-only Playwright, DOM input fixture support and a TypeScript tool runner; keep runtime dependencies focused on the game.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: package.json plus the explicitly claimed adapters inside the write boundary.
- Change: Define all roadmap npm commands and suites, production-subpath preview fixtures, report locations and nonzero blocked-gate exit status. Include test:known-failures with strict expected-failure ownership; normal unit/fast gates remain green while audited fixes are pending.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: package.json plus the explicitly claimed adapters inside the write boundary.
- Change: Compile production, tests and tooling with explicit TypeScript checks; production-only tsc currently excludes tests.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: package.json plus the explicitly claimed adapters inside the write boundary.
- Change: Make verify combine required fast gates and qualify add reference/browser/soak/performance checks; missing future implementations report pending, not pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Dependency/browser download failure is reported; request required sandbox escalation rather than hiding failures.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Existing 225-test baseline still passes (229 current assertions pass) and production build succeeds with the existing large-chunk advisory.
- [x] Integration/browser runner infrastructure executes against production entrypoints; E01 subsequently proves the real production tick under Node. No duplicate simulation is used.
- [x] No qualification suite passes by skipping tests or silently ignoring unavailable dependencies; integration TODOs and Firefox startup return BLOCKED.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] B04 regression fixtures demonstrate the known failures; B05 preserves their exact ownership checks.
- [x] The known-failure lane gives zero certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and shared-file ordering match COORDINATION and the graph.
- [x] Final review found no unresolved implementation or requirement gap; both serial slices and their infrastructure checks are complete. Firefox runtime evidence remains explicitly blocked for this environment.

#### Test plan
- npm test
- npm run build
- npm run typecheck
- npm run test:integration
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Separate infrastructure additions from gameplay changes; keep browser fixture APIs development-only.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task B02: Acquire and identify the pinned SC2 reference
**Parent:** SC-REVIVAL
**Status:** BLOCKED
**Size:** M
**Depends on:** B01, B05
**Unblocks:** B03, Q05
**Touches shared:** .sdlc/plans/GAPS.md, tools/verify.ts, .sdlc/PROGRESS.md, .sdlc/BACKLOG.md
**Exclusive files:** tools/sc2-reference/config.ts, tools/sc2-reference/discover.ts, tools/sc2-reference/README.md, .sdlc/log/017-reference-probe-blocked.md
**Write boundary:** tools/sc2-reference/config.ts, tools/sc2-reference/discover.ts, tools/sc2-reference/README.md, .sdlc/plans/GAPS.md, tools/verify.ts, .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/log/017-reference-probe-blocked.md
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Identify a usable 5.0.15 plus hotfix reference and make unavailable evidence explicit.

#### Prerequisites
- Functional prerequisite tasks: B01, B05.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.
- Boundary amendment: `reference:probe` was initially impossible to run because its own B02-completion gate rejected it. B02 now claims `tools/verify.ts` so probing remains diagnostic while qualification stays blocked until exact evidence is pinned. Ownership is serialized B05 -> B02.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: tools/sc2-reference/config.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Check explicit SC2_PATH/configuration and standard install locations; query binary/data version when available.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: tools/sc2-reference/config.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement an API connection and reference probe using Blizzard's official protocol; require matching build/data identity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: tools/sc2-reference/config.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Try existing or officially available matching reference data; do not use old Linux binaries as the chosen ruleset.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: tools/sc2-reference/config.ts plus the explicitly claimed adapters inside the write boundary.
- Change: If the exact reference cannot run, classify blocked checks and continue unrelated engine tasks; do not certify parity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Do not install a game, accept license terms, authenticate accounts, or incur external costs silently.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Reference report includes binary build, data version, protocol revision, source hashes, and chosen Faster-time conversion.
- [ ] Wrong-version reference is rejected.
- [ ] Missing runtime is a named external blocker with an actionable configuration path.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run reference:probe
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task B03: Freeze complete ruleset and behavior evidence
**Parent:** SC-REVIVAL
**Status:** BLOCKED
**Size:** L
**Depends on:** B02, B01
**Unblocks:** C05, G01, G08, M01, V01, T01, Z01
**Touches shared:** .sdlc/plans/COORDINATION.md
**Exclusive files:** reference/sc2-5.0.15-hotfix/catalog.json, reference/sc2-5.0.15-hotfix/evidence.json, reference/sc2-5.0.15-hotfix/control-fixtures.json, tools/sc2-reference/export.ts, tools/sc2-reference/validate.ts
**Write boundary:** reference/sc2-5.0.15-hotfix/catalog.json, reference/sc2-5.0.15-hotfix/evidence.json, reference/sc2-5.0.15-hotfix/control-fixtures.json, tools/sc2-reference/export.ts, tools/sc2-reference/validate.ts, .sdlc/plans/COORDINATION.md
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Create the complete authoritative content contract before faction implementation.

#### Prerequisites
- Functional prerequisite tasks: B02.
- Hard shared-file serialization predecessors: B01.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: reference/sc2-5.0.15-hotfix/catalog.json plus the explicitly claimed adapters inside the write boundary.
- Change: Export available unit/weapon/ability/upgrade data and observe values not exposed by static API data.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: reference/sc2-5.0.15-hotfix/catalog.json plus the explicitly claimed adapters inside the write boundary.
- Change: Enumerate every Terran/Zerg melee form, summon, structure, upgrade, command card, prerequisite, refund, production yield, and victory eligibility.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: reference/sc2-5.0.15-hotfix/catalog.json plus the explicitly claimed adapters inside the write boundary.
- Change: Resolve patch-sensitive Cyclone/Raven/Infestor/Hydralisk/Liberator mechanics and standard hotkeys from this reference.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: reference/sc2-5.0.15-hotfix/catalog.json plus the explicitly claimed adapters inside the write boundary.
- Change: Freeze stable namespaced definition IDs, deterministic runtime-index mapping, source evidence, time units, and declared browser adaptations.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Patch notes are deltas, not a complete stat source; never infer the whole catalog from notes.
- Source disagreement remains blocked evidence until resolved.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every reference item has an evidence ID, expected behavior, stable definition ID, and validation status.
- [ ] No unresolved numeric/stat/ability assumption is promoted to verified.
- [ ] Runtime-index generation is deterministic and versioned; old numeric IDs have explicit migration mappings.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run reference:validate
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E01: Extract a headless simulation seam
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** B04, B05
**Unblocks:** E02, E03, E04, C01, E06, G03, G06, E07, V07
**Touches shared:** src/Game.ts, src/simulation/Simulation.ts, tests/integration/harness.ts, tests/fixtures/revival.ts, src/audio/SoundManager.ts, src/systems/GatherSystem.ts, src/systems/CommandSystem.ts, src/systems/SelectionSystem.ts, src/systems/CombatSystem.ts, src/systems/AbilitySystem.ts, src/systems/ProductionSystem.ts, src/systems/DeathSystem.ts
**Exclusive files:** src/simulation/SimulationEvents.ts, tests/integration/simulation.test.ts
**Write boundary:** src/Game.ts, src/simulation/Simulation.ts, src/simulation/SimulationEvents.ts, tests/integration/simulation.test.ts, tests/integration/harness.ts, tests/fixtures/revival.ts, src/audio/SoundManager.ts, src/systems/GatherSystem.ts, src/systems/CommandSystem.ts, src/systems/SelectionSystem.ts, src/systems/CombatSystem.ts, src/systems/AbilitySystem.ts, src/systems/ProductionSystem.ts, src/systems/DeathSystem.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Run the actual game systems without initializing DOM, Pixi, or audio.

#### Prerequisites
- Functional prerequisite tasks: B04, B05.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Extract current tick sequencing into a simulation facade with injected spawn callbacks and an event/effect sink.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep original component imports temporarily and enforce one active simulation session.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace direct simulation-to-audio/renderer calls with events in small mechanical slices.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Make test fixtures call the same step and lifecycle entry points as the browser.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### Serial implementation slices
- **E01a — facade seam (6 files):** `src/Game.ts`, `src/simulation/Simulation.ts`, `src/simulation/SimulationEvents.ts`, `tests/integration/simulation.test.ts`, `tests/integration/harness.ts`, `tests/fixtures/revival.ts`.
- **E01b — command/selection/audio effects (6 files):** `src/Game.ts`, `src/systems/CommandSystem.ts`, `src/systems/SelectionSystem.ts`, `src/audio/SoundManager.ts`, `src/simulation/SimulationEvents.ts`, `tests/integration/simulation.test.ts`.
- **E01c — combat/ability and command visuals (8 files):** `src/Game.ts`, `src/systems/CommandSystem.ts`, `src/systems/CombatSystem.ts`, `src/systems/AbilitySystem.ts`, `src/simulation/SimulationEvents.ts`, `src/simulation/Simulation.ts`, `src/audio/SoundManager.ts`, `tests/integration/simulation.test.ts`.
- **E01d1 — economy effects (6 files):** `src/Game.ts`, `src/systems/GatherSystem.ts`, `src/systems/ProductionSystem.ts`, `src/audio/SoundManager.ts`, `src/simulation/SimulationEvents.ts`, `src/simulation/Simulation.ts`.
- **E01d2 — death effects and legacy test migration (6 files):** `src/Game.ts`, `src/systems/DeathSystem.ts`, `src/simulation/SimulationEvents.ts`, `src/simulation/Simulation.ts`, `tests/integration/simulation.test.ts`, `tests/systems/DeathSystem.test.ts`.
Each slice follows the prior slice, stays within the eight-file cap, and retains the parent headless-tick/build/integration gates.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Headless tick runs under Node with no DOM/Pixi initialization.
- [x] Existing tests and live game build remain functional.
- [x] A second simultaneous session is rejected until E10 completes.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm test
- npm run build
- npm run test:integration
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Execute declared serial slices: headless tick/callback facade; command/selection/audio effects; combat/ability effects; economy effects; then death effects and legacy test migration. Each slice edits at most eight files.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E02: Correct clock, pause, speed, and background behavior
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** M
**Depends on:** E01
**Unblocks:** E03, E04, C01
**Touches shared:** src/Game.ts, src/input/InputManager.ts, src/input/InputProcessor.ts, src/rendering/TouchCommandBar.ts, src/rendering/ModeIndicatorRenderer.ts, tests/integration/harness.ts, tests/integration/input-ordering.test.ts, tests/browser/harness.ts
**Exclusive files:** src/simulation/SimulationClock.ts, tests/integration/clock.test.ts
**Write boundary:** src/Game.ts, src/simulation/SimulationClock.ts, src/input/InputManager.ts, src/input/InputProcessor.ts, src/rendering/TouchCommandBar.ts, src/rendering/ModeIndicatorRenderer.ts, tests/integration/clock.test.ts, tests/integration/harness.ts, tests/integration/input-ordering.test.ts, tests/browser/harness.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: SIM_DT=1/60; MAX_CATCHUP_TICKS=6
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Keep fixed simulation time independent of rendering frequency and wall-time pauses.

#### Prerequisites
- Functional prerequisite tasks: E01.
- Hard shared-file serialization predecessors: B05 for the browser harness and E01 for the integration harness.
- Reviewed boundary amendment: `src/input/InputProcessor.ts` gates newly generated world orders while paused while continuing to accept selection/inspection input; existing admitted commands remain queued. `src/rendering/TouchCommandBar.ts` is another command adapter and routes orders through the same gate, including pending-target modes. `InputManager` and `InputProcessor` clear stale click/double-click/control-group gesture state on pause and visibility transitions. `ModeIndicatorRenderer` synchronizes its cached mode with the visible paused label so resume hides it. The E02 clock suite is registered in `tests/integration/harness.ts`; the two E02-owned TODOs in `tests/integration/input-ordering.test.ts` become ordinary regressions. `tests/browser/harness.ts` verifies a hidden-tab transition suspends the live game until explicit resume. Shared adapter ordering is E02 -> C01; integration registration follows E01; browser coverage follows B05; renderer cleanup precedes V07 feedback work. Independent review must approve the completed implementation before E02 closes.
- **E02a — clock, pause, and command adapters (6 files):** `src/Game.ts`, `src/simulation/SimulationClock.ts`, `src/input/InputManager.ts`, `src/input/InputProcessor.ts`, `src/rendering/TouchCommandBar.ts`, `tests/integration/clock.test.ts`.
- **E02b — integration registration and assigned regressions (2 files, after E02a):** `tests/integration/harness.ts`, `tests/integration/input-ordering.test.ts`. Register the clock suite, replace both E02-owned TODOs with executable assertions, and retain C01 ownership of its remaining cases. E02b completes before C01 takes the shared input-ordering file.
- **E02c — live browser visibility regression (1 file, after E02b):** `tests/browser/harness.ts`. Start a skirmish, synthesize hidden/visible document transitions, assert the visible paused mode remains until Escape, then verify explicit resume.
- **E02d — pause-indicator resume state (1 file, after E02c):** `src/rendering/ModeIndicatorRenderer.ts`. Keep its cached rendered mode consistent when `showPaused()` writes the pause label; the next normal-mode update must hide it. E02d completes before V07's shared renderer work.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Advance each step by exactly 1/60 simulated second; multiply incoming wall time by the selected speed.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Limit catch-up to six ticks per frame; discard excess with diagnostics rather than an unbounded loop.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Pause/hidden-tab transitions clear accumulator and incomplete input; require explicit resume after background pause.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Allow camera/inspection while paused, reject new simulation actions, and retain already-admitted orders for resume.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Opening pause cancels only uncommitted targeting gestures, not authoritative unit orders.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor, or touch-control redesign. Existing touch command actions are in scope only to enforce pause command admission.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Ten wall seconds advance 5/10/15/20 simulated seconds at 0.5/1/1.5/2x.
- [x] A 30-second pause never advances economy/combat or creates a resume burst.
- [x] Countdown/modal events cannot become delayed world actions.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm test -- tests/integration/clock.test.ts
- npm run test:integration (the aggregate may remain BLOCKED by unrelated TODOs; the E02 suite must be included and pass)
- npm run test:browser (the new visibility lifecycle case must pass in each supported browser project)
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E03: Centralize entity identity and logical death
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** E01, E02, B04
**Unblocks:** E04, C01, E05, E06, N01, N02, E08
**Touches shared:** src/ecs/world.ts, src/ecs/EntityLifecycle.ts, src/ecs/components.ts, src/systems/DeathSystem.ts, src/systems/AISystem.ts, src/systems/SelectionSystem.ts, src/rendering/UnitRenderer.ts, src/simulation/Simulation.ts, tests/integration/lifecycle.test.ts, tests/integration/simulation.test.ts, reference/implementation-ledger.json
**Exclusive files:** none
**Write boundary:** src/ecs/world.ts, src/ecs/EntityLifecycle.ts, src/ecs/components.ts, src/systems/DeathSystem.ts, src/systems/AISystem.ts, src/systems/SelectionSystem.ts, src/rendering/UnitRenderer.ts, src/simulation/Simulation.ts, tests/integration/lifecycle.test.ts, tests/integration/simulation.test.ts, reference/implementation-ledger.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: EntityRef={id:number,generation:number}; no new component bits
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prevent stale entity IDs and dying visuals from participating in gameplay.

#### Prerequisites
- Functional prerequisite tasks: E01.
- Hard shared-file serialization predecessors: E02, B04.
- Reviewed boundary amendment: make `hasComponents` and entity queries exclude logically dead entities so gameplay adapters stop processing them; retain component membership for death cleanup and UnitRenderer presentation. This removes the originally listed `Game.ts` adapter; component reset became an E03b follow-up after a regression exposed stale `groupSpeed`. UnitRenderer orders E03 -> E10 -> V02.
- Reviewed boundary amendment: register AI-owned per-entity squad caches as lifecycle cleanup hooks and convert the E03 known-failure ledger entry to a passing EntityRef generation regression. The eight-file E03a slice remains within the per-slice cap; paths remain serialized after B04/E01 and before E10.
- Reviewed boundary refinement: replace the direct `CombatSystem.ts` adapter edit with `SelectionSystem.ts`; world-level live-only component queries already gate combat iteration. Register control groups as a lifecycle cleanup hook. SelectionSystem orders E03a -> C01 -> C02 -> E10.
- Reviewed E03 serial slices: **E03a (8 files)** `src/ecs/world.ts`, `src/ecs/EntityLifecycle.ts`, `src/systems/DeathSystem.ts`, `src/systems/AISystem.ts`, `src/systems/SelectionSystem.ts`, `src/rendering/UnitRenderer.ts`, `tests/integration/lifecycle.test.ts`, `reference/implementation-ledger.json`; **E03b (3 files, after E03a)** `src/ecs/components.ts`, `src/simulation/Simulation.ts`, `tests/integration/simulation.test.ts`. E03b resets component state and runs logical-death passes after command, combat, and ability phases, before later build/production/morph/gather work, retaining the end-of-step pass for same-tick morph/depletion presentation. Both slices retain the parent gates.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ecs/world.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add generation-checked EntityRef identity and a single allocation/despawn/reset authority.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ecs/world.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Invalidate logical life immediately on lethal damage; emit a presentation death event before later slot recycling.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ecs/world.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Reset all per-entity auxiliary caches and resource/cargo/order reservations through lifecycle hooks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ecs/world.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Make exhaustion, duplicate disposal, and aborted allocation leave allocator counts and free-list consistent.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- In-place transforms and one-to-one morphs preserve identity; death/despawn invalidate it.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Old references never resolve after slot reuse.
- [x] Dead entities cannot attack, gather, build, research, produce, or restore HP.
- [x] Repeated removal and capacity failure preserve allocator invariants, including malformed IDs.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- lifecycle
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E04: Introduce canonical immutable command envelopes
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E02, E03, E01
**Unblocks:** C01, E05, A01
**Touches shared:** src/simulation/Commands.ts, src/systems/CommandSystem.ts, src/Game.ts, src/input/InputProcessor.ts, src/simulation/Simulation.ts, tests/integration/simulation.test.ts
**Exclusive files:** src/input/CommandQueue.ts, src/simulation/CommandGateway.ts, tests/integration/commands.test.ts
**Write boundary:** src/input/CommandQueue.ts, src/simulation/Commands.ts, src/simulation/CommandGateway.ts, src/systems/CommandSystem.ts, tests/integration/commands.test.ts, src/Game.ts, src/input/InputProcessor.ts, src/simulation/Simulation.ts, tests/integration/simulation.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: CommandEnvelope/session/issuer/sequence/executeTick/source/actors/action and typed admission/execution results
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Give every gameplay action explicit actors, timing, identity, and outcomes.

#### Prerequisites
- Functional prerequisite tasks: E02, E03.
- Hard shared-file serialization predecessors: E01, E02, E03.
- Reviewed boundary amendment: include `src/input/InputProcessor.ts`, `src/Game.ts`, and `src/simulation/Simulation.ts`. The ingress must capture actor/target generations and world coordinates when the user issues intent; Game supplies stable session/tick/player context; Simulation validates and executes envelopes in its authoritative tick. Without these adapters, the new gateway is not on the production path. This formed the original eight-path proposal before the regression fixture expanded the parent union to nine and the LOC cap required three serial slices.
- Reviewed boundary amendment (PASS): split E04 into serial child slices to keep each slice below both caps. E04a owns seven production files; E04b owns `tests/integration/commands.test.ts`; E04c owns `tests/integration/simulation.test.ts` and updates the fixture's issuer faction. E04a precedes E04b, then E04c; all retain E04's acceptance gate.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/input/CommandQueue.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define discriminated action payloads and envelopes containing session, issuer, sequence, executeTick, actors, and source.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/input/CommandQueue.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Capture world coordinates and generation-checked actor/target identity at intent issuance.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/input/CommandQueue.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Separate admission failures from execution rejection; process commands by executeTick then sequence exactly once.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/input/CommandQueue.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add per-actor execution results and stable transaction/order tokens for cancellation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Army commands apply per eligible actor; production requests select one eligible producer deterministically; spells use their catalog allocation rule.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Selection changes after issuance never change command recipients.
- [x] Malformed, duplicate, stale-session, foreign, dead, and incapable actor cases have deterministic results.
- [x] Actions without a handler on the authoritative Simulation command route reject as unsupported instead of appearing dispatched.
- [x] Actor results distinguish deterministic route dispatch from gameplay effects and filter missing upgrades/incompatible producer structures.
- [x] A canceled/completed token never refunds or executes twice.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Serial child slices
- **E04a — Command envelope and gateway implementation:** `src/input/CommandQueue.ts`, `src/simulation/Commands.ts`, `src/simulation/CommandGateway.ts`, `src/systems/CommandSystem.ts`, `src/Game.ts`, `src/input/InputProcessor.ts`, `src/simulation/Simulation.ts`.
- **E04b — Command contract regressions:** `tests/integration/commands.test.ts` only; depends on E04a.
- **E04c — Correct the legacy cancellation fixture's issuer:** `tests/integration/simulation.test.ts` only; depends on E04b.

#### Test plan
- `npx vitest run tests/integration/commands.test.ts tests/integration/simulation.test.ts`
- `npm run test:integration` for the aggregate executable integration suite and pending-case gate.
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C01: Preserve chronological input and gesture ownership
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** E04, E02, B04, E03, E01
**Unblocks:** C02, C03
**Touches shared:** src/input/InputManager.ts, src/input/InputProcessor.ts, tests/integration/input-ordering.test.ts, src/Game.ts, src/systems/SelectionSystem.ts, reference/implementation-ledger.json, tools/validate-content.ts
**Exclusive files:** src/input/InputEvents.ts
**Write boundary:** src/input/InputManager.ts, src/input/InputProcessor.ts, src/input/InputEvents.ts, tests/integration/input-ordering.test.ts, src/Game.ts, src/systems/SelectionSystem.ts, reference/implementation-ledger.json, tools/validate-content.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Resolve each input event against the selection and modifiers that existed at that point in the event stream.

#### Prerequisites
- Functional prerequisite tasks: E04.
- Hard shared-file serialization predecessors: E02, B04, E03, E01.
- Reviewed boundary amendment (PASS): add `reference/implementation-ledger.json` so C01 can retire its exact expected-failure entry after the same-frame select/order regression becomes an ordinary passing assertion. It follows existing B04 -> E03a ownership; C01 is serialized after E03a. The resulting seven-path task remains within the aggregate path cap. Independent review also confirmed this allocation and recommended the explicit E04 serialization edge now recorded in the graph.
- Reviewed boundary amendment (PASS): include `tools/validate-content.ts` so the known-failure gate passes with zero credit when no exact reproductions remain, instead of treating an empty list as an error. It follows B04 -> C01 and brings the exact aggregate boundary to eight paths.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/input/InputManager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace authoritative pressed-key sets/frame flags with immutable ordered events carrying sequence, timestamp, coordinates, modifiers, source, repeat, and pointer identity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/input/InputManager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Process selection changes immediately before resolving later events and snapshotting actor refs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/input/InputManager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use pointer capture/cancel and focus/text-field filtering; clear held state on blur/visibility changes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/input/InputManager.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Give each gesture exactly one owner: world, minimap, or UI; do not consume the last event of a broad type.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Continuous camera keys may repeat; discrete gameplay actions suppress unintended event.repeat.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Select B then right-click in one frame commands B, not previously selected A.
- [x] Recall then Stop and select then ability sequences preserve event order.
- [x] Modifier release, drag outside canvas, focus loss, and 100 interleaved inputs cause no duplication or stuck state.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- input-ordering
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C02: Make selection, groups, and subgroup focus session-owned
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** C01
**Unblocks:** C03, E10, V06
**Touches shared:** src/systems/SelectionSystem.ts, src/input/SelectionController.ts, src/Game.ts, src/rendering/ControlGroupRenderer.ts, tests/systems/SelectionSystem.test.ts, src/rendering/InfoPanelRenderer.ts, tests/integration/lifecycle.test.ts, src/input/InputProcessor.ts
**Exclusive files:** none
**Write boundary:** src/systems/SelectionSystem.ts, src/input/SelectionController.ts, src/Game.ts, src/rendering/ControlGroupRenderer.ts, tests/systems/SelectionSystem.test.ts, src/rendering/InfoPanelRenderer.ts, tests/integration/lifecycle.test.ts, src/input/InputProcessor.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make selection one authority, preserve membership while cycling, and prevent control-group reuse bugs.

#### Prerequisites
- Functional prerequisite tasks: C01.
- Hard shared-file serialization predecessors: E03, C01.
- Reviewed boundary amendment (PASS): add `src/rendering/InfoPanelRenderer.ts` so the subgroup breadcrumb reads active focus from the matching world/session controller, and `tests/integration/lifecycle.test.ts` so generation-reuse coverage uses the explicit controller API. Independent review approved `C02 -> C04` on InfoPanelRenderer and `B04 -> E03a -> C02` on lifecycle coverage; C02 retains the graph's existing E03/C01 serialization edges. Acceptance scenarios are added to the existing registered integration suite. A second reviewed amendment (PASS) adds `src/input/InputProcessor.ts`: gameplay selection snapshots and selected-unit capability checks must use the session controller; ECS selected flags remain the derived render projection. This inserts C02 before C03 on InputProcessor and adds C02 as a C03 serialization dependency. The exact boundary is eight paths.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/SelectionSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Move selection/group/subgroup/camera-slot globals into a controller using EntityRef.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/SelectionSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Make ECS selected flags a derived rendering view; remove microtask/direct UI selection writes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/SelectionSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement replace/toggle/type/box/portrait/group operations against the pinned fixture table.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/SelectionSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Tab changes only active subgroup; group recall/center and explicit building focus use separate operations.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Basic fixtures may proceed before B03; ambiguous SC2-specific cases remain uncertified until reference verification.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Two selected building subgroups can be cycled repeatedly without losing the selected set.
- [x] Dead/reused/enemy replacements never join old groups.
- [x] Common orders use the full eligible selection and the controller exposes active subgroup. C07 owns generic card/ability adapter integration; V06 owns polished layout.
- [x] Enemy/neutral inspection is read-only and cannot create commandable mixed ownership.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm test
- npm run test:integration -- selection
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C03: Unify interaction modes and input routing
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** M
**Depends on:** C02, C01
**Unblocks:** C04
**Touches shared:** src/input/InputProcessor.ts, src/Game.ts, src/input/InputManager.ts, tests/integration/harness.ts
**Exclusive files:** src/input/InteractionMode.ts, tests/integration/targeting.test.ts
**Write boundary:** src/input/InputProcessor.ts, src/input/InteractionMode.ts, src/Game.ts, src/input/InputManager.ts, tests/integration/harness.ts, tests/integration/targeting.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: DOUBLE_CLICK_MS=300; DOUBLE_CLICK_DISTANCE_CSS_PX=6 (browser adaptations, recorded in ledger)
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prevent build menus, targeting, selection, and global shortcuts from interpreting one event multiple times.

#### Prerequisites
- Functional prerequisite tasks: C02.
- Hard shared-file serialization predecessors: C01.
- Reviewed boundary amendment (PASS): add `src/input/InputManager.ts` for the declared 300 ms / 6 CSS-pixel double-click rule, and `tests/integration/harness.ts` so the new targeting scenarios are included in the integration qualification suite. Independent review confirmed ordering preserves existing writers: InputManager `E02 -> C01 -> C03`; integration harness `B05 -> E01a -> E02b -> C03`. The six-path boundary remains within the eight-file cap.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/input/InputProcessor.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace scattered mode booleans with one union: normal, command-targeting, build-menu, build-placement, modal.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/input/InputProcessor.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Route focused UI first, then active mode, active command card, and global controls; consume exact events once.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/input/InputProcessor.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Apply Escape/right-click cancellation from the verified policy and clear pending double-click on gesture changes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/input/InputProcessor.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require double-click timing, distance, target/type identity, and absence of drag.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Build-menu keys cannot recall control groups.
- [x] A targeting cancel cannot also issue a contextual order.
- [x] Rapid clicks on distant units never become a false double-click.
- [x] HUD/minimap clicks cannot fall through into world selection.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- targeting
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C04: Route all player entrypoints through command gateway
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** C03, B04
**Unblocks:** C05, C06, E05, E10, C07
**Touches shared:** src/Game.ts, src/input/InputProcessor.ts, src/rendering/MinimapRenderer.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/BuildMenuRenderer.ts, tests/integration/economy-entrypoints.test.ts, src/input/CommandQueue.ts, src/simulation/Commands.ts, src/simulation/CommandGateway.ts, src/systems/CommandSystem.ts, src/simulation/Simulation.ts, tests/integration/commands.test.ts
**Exclusive files:** none
**Write boundary:** src/Game.ts, src/input/InputProcessor.ts, src/rendering/MinimapRenderer.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/BuildMenuRenderer.ts, tests/integration/economy-entrypoints.test.ts, src/input/CommandQueue.ts, src/simulation/Commands.ts, src/simulation/CommandGateway.ts, src/systems/CommandSystem.ts, src/simulation/Simulation.ts, tests/integration/commands.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - append-only command values: Research=47, Addon=48, BuildingUpgrade=49; retain existing 0–46 values
  - tick slot: none
  - constants: none
  - result API field: optional `CommandExecutionResult.effect?: CommandEffectResult` (internal simulation outcome; no network/replay protocol change)
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make world, minimap, buttons, keyboard, and construction use identical simulation rules.

#### Prerequisites
- Functional prerequisite tasks: C03.
- Hard shared-file serialization predecessors: B04.
- Reviewed boundary amendment (PASS): the original six-file UI boundary could not close the simulation authority gap: `BuildPlace` had no dispatch handler, research/addon/building-upgrade had no actions, minimap wrote orders directly, and final effect outcomes were unavailable. The approved 12-path aggregate is split into the following serial slices.
- C04a command contract and admission (4 paths): `src/input/CommandQueue.ts`, `src/simulation/Commands.ts`, `src/simulation/CommandGateway.ts`, `tests/integration/commands.test.ts`. Append command values 47–49 for Research, Addon, BuildingUpgrade; reuse existing BuildPlace=10. Define the final effect-result contract before executor work. Preserve the old 0–46 values. Reviewer confirmed no count/range assumptions.
- C04b authoritative execution (4 paths; boundary amendment PASS): `src/systems/CommandSystem.ts`, `src/simulation/Simulation.ts`, `src/Game.ts`, `tests/integration/commands.test.ts`. Execute construction, research, addon, and building upgrades transactionally at the simulation tick; preserve gateway ownership for production/cancel/rally and return per-command outcomes. Reject repeat Terran build placement while its SCV is committed to an unfinished structure, with a same-tick regression. Building creation callback on `SimulationStep` must be optional; reject BuildPlace if absent so existing simulation test callsites remain in scope. The command regression path is serialized C04a -> C04b.
- C04c entrypoints and feedback (6 paths): `src/Game.ts`, `src/input/InputProcessor.ts`, `src/rendering/MinimapRenderer.ts`, `src/rendering/InfoPanelRenderer.ts`, `src/rendering/BuildMenuRenderer.ts`, `tests/integration/economy-entrypoints.test.ts`. Route player entrypoints through the gateway and consume provisional/final feedback. `Game.ts` is serialized C04b -> C04c.
- C04b boundary amendment PASS: add `tests/integration/commands.test.ts` after C04a so the repeated-builder regression is executable at the authoritative command boundary. The graph and COORDINATION reflect the approved serial ownership.
- Ownership review PASS: each slice has at most 8 exact paths. `commands.test.ts` order is E04a -> E04b -> C04a -> C04b; `Game.ts` is serialized C03 -> C04a -> C04b -> C04c -> C06. Other exact owners are recorded in COORDINATION and the graph.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Remove resource spending/spawn/order component mutations from Game UI callbacks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Convert minimap coordinates to a canonical intent; ordinary empty-ground right-click is Move and A-targeting is AttackMove.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Capture producer/worker/caster refs for rally, production, research, addon, build, morph, and cancel.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Emit provisional feedback immediately and final accepted/rejected feedback after tick validation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Equivalent UI/hotkey/world/minimap actions produce equivalent normalized commands.
- [ ] No building or resource mutation occurs while paused.
- [ ] Selecting B after ordering A's production/rally affects only A.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- economy-entrypoints
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C05: Add verified Standard, Grid, and Custom hotkeys
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** B03, C04
**Unblocks:** E10, C07, V06
**Touches shared:** src/input/InputProcessor.ts
**Exclusive files:** src/input/HotkeyCatalog.ts, src/input/HotkeyResolver.ts, src/ui/ControlSettings.ts, tests/input/hotkeys.test.ts
**Write boundary:** src/input/HotkeyCatalog.ts, src/input/HotkeyResolver.ts, src/ui/ControlSettings.ts, src/rendering/HotkeyPanelRenderer.ts, src/input/InputProcessor.ts, tests/input/hotkeys.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Replace hardcoded mixed bindings with one versioned, context-aware control catalog.

#### Prerequisites
- Functional prerequisite tasks: B03, C04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/input/HotkeyCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use pinned Standard bindings as default and 5x3 Grid QWERT/ASDFG/ZXCVB as explicit alternate profile.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/input/HotkeyCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Support custom physical KeyboardEvent.code bindings, modifiers, and two chords per action.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/input/HotkeyCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Detect collisions only in simultaneously active contexts; import/export and persist profiles atomically.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/input/HotkeyCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Wire global selection, subgroup cycling, control-group steal/add/recall, camera locations, and camera keys from the same catalog.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Do not depend on overriding browser/OS reserved shortcuts; provide remapping.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] The complete frozen catalog has verified binding/card-placement data. C07 proves generic action-model integration, content tasks prove each implemented capability, and V06/V09 certify final visuals.
- [ ] Arrow keys only pan; Tab/Shift-Tab only cycle while game owns focus.
- [ ] Invalid profile imports preserve current settings; obsolete actions report migration results.
- [ ] Handled game keys suppress browser defaults only while gameplay owns focus.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- hotkeys
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C06: Correct camera transforms, scaling, and lifecycle
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** M
**Depends on:** C04
**Unblocks:** E10
**Touches shared:** src/Game.ts, src/input/CameraController.ts, tests/integration/harness.ts
**Exclusive files:** tests/integration/camera.test.ts
**Write boundary:** src/Game.ts, src/input/CameraController.ts, src/utils/DeviceDetect.ts, tests/integration/camera.test.ts, tests/integration/harness.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: Existing EDGE_SCROLL_SPEED=12/frame migrates to 720 CSS px/second at zoom1; preserve 20px edge zone
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Keep camera speed and pointer picking consistent across refresh rates, zoom, and DPR.

#### Prerequisites
- Functional prerequisite tasks: C04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use elapsed-time camera motion with pointer-hover/focus gating for edge scroll.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Convert client coordinates through canvas bounds and viewport transform at event time.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Test HUD exclusion, resize during drag, DPR changes, and minimum/default/maximum zoom.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/Game.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Expose edge-scroll, pan, zoom speed, and HUD scale settings with deterministic defaults.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] 30/60/144Hz panning traverses the same world distance within one-frame tolerance.
- [ ] Untouched pointer at startup cannot edge-scroll.
- [ ] Picking remains correct at DPR1/2 and zoom0.4/1/2.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- camera
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E05: Introduce semantic unit-order queues
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** C04, E04, E03
**Unblocks:** E06, N02, N03, G02
**Touches shared:** src/simulation/Orders.ts, src/systems/CommandSystem.ts, src/systems/MovementSystem.ts, src/simulation/Simulation.ts, src/Game.ts, tests/helpers.ts, tests/integration/harness.ts, tests/integration/commands.test.ts
**Exclusive files:** tests/integration/orders.test.ts
**Write boundary:** src/simulation/Orders.ts, src/systems/CommandSystem.ts, src/systems/MovementSystem.ts, src/simulation/Simulation.ts, src/Game.ts, tests/helpers.ts, tests/integration/orders.test.ts, tests/integration/harness.ts, tests/integration/commands.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: MAX_UNIT_ORDERS is frozen from B03 reference evidence; development fixtures may explicitly use64, and runtime must fail closed if no configured limit is available.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Separate player intent from navigation paths and temporary combat engagement.

#### Prerequisites
- Functional prerequisite tasks: C04.
- Hard shared-file serialization predecessors: E04, E03, C06, C04b, B05b.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Serial slices: E05a owns Orders/CommandSystem/MovementSystem/Simulation/Game plus tests/helpers.ts; E05b follows E05a and owns orders.test.ts, integration harness registration, and direct-command fixture setup in commands.test.ts. Parent completion requires both slices.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/Orders.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement bounded per-unit queues with stable order tokens and replace/append behavior; load the queue limit from the active session/ruleset configuration. Development fixtures may explicitly use64, but the runtime must fail closed until B03 supplies the certified release limit.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/Orders.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Activate one order at a time and resolve navigation from the then-current position.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/Orders.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Move/AttackMove/AttackTarget/Patrol/Hold/Stop transitions, preserving attack-move/patrol intent during fights.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/Orders.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Reject overflow explicitly; navigation waypoint storage is independent from order capacity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Queue overflow is deterministic at the configured reference limit; development capacity64 is not a certified SC2 behavior.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Move A then Shift Move B travels A-to-B without returning to the original position.
- [x] Shift Move from Idle activates movement.
- [x] Attack-move resumes after a kill and terminates once; patrol resumes both legs.
- [x] Stop clears active/queued orders and temporary engagement.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- orders
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E06: Centralize order cancellation and reference cleanup
**Parent:** SC-REVIVAL
**Status:** BLOCKED — E06a/E06b are complete; parent morph inheritance remains blocked on B02/B03 exact reference evidence.
**Size:** L
**Depends on:** E05, E01, E03
**Unblocks:** N01, N02, G04, G05, G07
**Touches shared:** src/simulation/OrderTransitions.ts, src/systems/GatherSystem.ts, src/systems/BuildSystem.ts, src/systems/CommandSystem.ts, src/systems/AbilitySystem.ts, src/systems/MorphSystem.ts, src/ecs/EntityLifecycle.ts, tests/integration/harness.ts
**Exclusive files:** tests/integration/order-lifecycle.test.ts
**Write boundary:** src/simulation/OrderTransitions.ts, src/systems/GatherSystem.ts, src/systems/BuildSystem.ts, src/systems/CommandSystem.ts, src/systems/AbilitySystem.ts, src/systems/MorphSystem.ts, src/ecs/EntityLifecycle.ts, tests/integration/order-lifecycle.test.ts, tests/integration/harness.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Release shared relationships exactly once when an order changes or an entity leaves play.

#### Prerequisites
- Functional prerequisite tasks: E05.
- Hard shared-file serialization predecessors: E01, E03, E05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.
- Reviewed boundary amendment (PASS, `/root/e01_v00_review`, 2026-10-04): E06a owns the seven production adapters; E06b registers and tests lifecycle regressions in the two integration paths. E06b follows E06a and both inherit the E06 parent gate. The amendment adds the actual ability/channel and morph completion adapters and registers the suite with the existing integration runner.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/OrderTransitions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add cancellation hooks for mining reservations, builder links, repair, target commitments, channels, paths, and cargo references.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/OrderTransitions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Invoke through replace/stop/death/load/morph/ownership transitions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/OrderTransitions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Convert persistent targets, resource/base/builder/cargo references to generation-checked identity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/OrderTransitions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Specify one-to-one morph identity preservation and ledger-driven inheritance for spawned pairs/summons.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Moving/stopping a builder does not resume construction or teleport it back.
- [ ] Stopping/killing/loading a miner releases its mining slot once.
- [ ] Death/reuse never transfers queued actions to a replacement entity.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- order-lifecycle
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Serial slices
- **E06a — cancellation/reference adapters (7 files):** `src/simulation/OrderTransitions.ts`, `src/systems/GatherSystem.ts`, `src/systems/BuildSystem.ts`, `src/systems/CommandSystem.ts`, `src/systems/AbilitySystem.ts`, `src/systems/MorphSystem.ts`, `src/ecs/EntityLifecycle.ts`.
- **E06b — lifecycle regressions and integration registration (2 files, after E06a):** `tests/integration/order-lifecycle.test.ts`, `tests/integration/harness.ts`.
- E06b inherits E06's full gate. Parent completion requires both slices and the required independent review. This approved amendment records adapter ownership; it does not authorize guessed reference-defined morph inheritance or release certification.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task N01: Separate terrain from dynamic occupancy
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E06, E03
**Unblocks:** N02, N03, G05, E10
**Touches shared:** src/map/MapData.ts, src/map/NavigationGrid.ts, src/map/Pathfinder.ts, src/systems/BuildSystem.ts, src/systems/DeathSystem.ts
**Exclusive files:** tests/map/occupancy.test.ts
**Write boundary:** src/map/MapData.ts, src/map/NavigationGrid.ts, src/map/Pathfinder.ts, src/systems/BuildSystem.ts, src/systems/DeathSystem.ts, tests/map/occupancy.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make construction, depletion, landing, depots, and destruction update navigation without erasing terrain.

#### Prerequisites
- Functional prerequisite tasks: E06.
- Hard shared-file serialization predecessors: E03.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/MapData.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Retain immutable terrain/elevation plus dynamic ground/air occupancy layers and revisions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/MapData.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Apply footprint reservations atomically; remove occupancy rather than replacing terrain with Ground.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/MapData.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Invalidate cached navigation only when relevant layers change.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/map/MapData.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Represent geysers/resources/destructibles and lowered/uprooted/lifted states explicitly.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Building removal restores original walkability and elevation.
- [ ] Destroyed gas structures leave the underlying geyser intact.
- [ ] Blocked addon/landing/build placement fails without resource mutation.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- occupancy
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task N02: Make path requests correct for movement classes
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** N01, E06, E03, E05
**Unblocks:** N03, G01, G03, E08, E10
**Touches shared:** src/map/Pathfinder.ts, src/map/NavigationRequests.ts, src/systems/CommandSystem.ts, src/systems/CombatSystem.ts, tests/systems/UnitCommanding.test.ts
**Exclusive files:** tests/map/navigation.test.ts
**Write boundary:** src/map/Pathfinder.ts, src/map/NavigationRequests.ts, src/systems/CommandSystem.ts, src/systems/CombatSystem.ts, tests/map/navigation.test.ts, tests/systems/UnitCommanding.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Eliminate terrain-ignoring fallback and use legal endpoints for ground, air, cliff, and burrow movement.

#### Prerequisites
- Functional prerequisite tasks: N01.
- Hard shared-file serialization predecessors: E06, E03, E05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Return explicit reached/partial/unreachable path results; never replace a failed ground path with a direct line through blockers.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Find reachable destinations/approach rings around occupied targets using movement footprint and weapon range.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use shared movement-class rules for player, AI, chase, rally, and transports.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace the current direct-fallback regression expectation deliberately.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- A blocked requested point may use the nearest reachable boundary point; unreachable target orders are rejected/failed explicitly.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Ground units cannot cross walls or corners when A* fails.
- [ ] Ground attackers reach a legal firing position around building footprints.
- [ ] Air ignores ground blockers; cliff traversal never permits crossing buildings or arbitrary water.
- [ ] Unreachable replacement orders end safely with visible feedback.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- navigation
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task N03: Validate movement steps and deterministic separation
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** N02, E05, N01
**Unblocks:** G01, G04, G07, M01
**Touches shared:** src/systems/MovementSystem.ts, src/map/NavigationGrid.ts, src/simulation/Orders.ts
**Exclusive files:** tests/integration/movement-collision.test.ts
**Write boundary:** src/systems/MovementSystem.ts, src/map/NavigationGrid.ts, src/simulation/Orders.ts, tests/integration/movement-collision.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prevent steering, separation, and stale path locals from overriding logical movement state.

#### Prerequisites
- Functional prerequisite tasks: N02.
- Hard shared-file serialization predecessors: E05, N01.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/MovementSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Refresh local path state after path activation and make arrival/completion explicit.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/MovementSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate swept steps against terrain/footprint occupancy and map bounds.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/MovementSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Respect movement eligibility for held/sieged/loaded/stunned/rooted units and separate air/ground layers.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/MovementSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Resolve exact overlap with deterministic tie-breaking; bound recovery/repath attempts.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Interrupted attack-move/patrol paths are not discarded through stale pathIdx.
- [ ] Stationary/loaded units are never pushed by generic separation.
- [ ] Dynamic blockers trigger bounded legal replanning; narrow-ramp armies make progress without teleporting.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- movement-collision
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G01: Replace single armor class with full weapon and attribute definitions
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** B03, N03, N02
**Unblocks:** G02, G03, E10
**Touches shared:** src/types.ts, src/systems/CombatSystem.ts, tests/systems/CombatSystem.damage-types.test.ts
**Exclusive files:** none
**Write boundary:** src/types.ts, src/data/units.ts, src/data/buildings.ts, src/combat/damageCalc.ts, src/systems/CombatSystem.ts, tests/systems/CombatSystem.damage-types.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Represent all ladder target attributes and independent weapons without unit-specific stat hacks.

#### Prerequisites
- Functional prerequisite tasks: B03, N03.
- Hard shared-file serialization predecessors: N02.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/types.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Introduce data-driven attribute sets, multiple weapon profiles, per-hit damage/armor/bonuses, and upgrade modifiers.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/types.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Separate physical collision/render dimensions from combat ranges and reference footprint data.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/types.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use pinned weapon timing/target layers and derived stats for transforms/upgrades.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/types.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Remove unsupported veterancy/damage modifiers from standard skirmish.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: src/types.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Measure pinned low-ground/high-ground hit/visibility rules; remove the prototype's 30% uphill miss unless the selected reference proves it. Do not label a combat rule a navigation adaptation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- No numerical balance value is guessed; uncertified reference entries cannot count as complete.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Biological/mechanical/light/armored/massive/structure combinations coexist correctly.
- [ ] Air/ground and multi-hit weapon differences match reference fixtures.
- [ ] Research affects existing/new/transformed units consistently; no unexplained bonus persists.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- weapons
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G02: Centralize visibility, target legality, and ownership
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G01, E05
**Unblocks:** G03, G04, E07, E10
**Touches shared:** src/systems/FogSystem.ts, src/systems/DetectionSystem.ts, src/systems/CombatSystem.ts, src/ecs/components.ts
**Exclusive files:** src/combat/TargetRules.ts, tests/integration/visibility.test.ts, tests/reference/elevation.test.ts
**Write boundary:** src/systems/FogSystem.ts, src/systems/DetectionSystem.ts, src/combat/TargetRules.ts, src/systems/CombatSystem.ts, src/ecs/components.ts, tests/integration/visibility.test.ts, tests/reference/elevation.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Use one legal-target rule for both factions, explicit orders, acquisition, spells, and AI.

#### Prerequisites
- Functional prerequisite tasks: G01.
- Hard shared-file serialization predecessors: E05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/FogSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Introduce PlayerId independent of race; configure two opposite-race players only for release.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/FogSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define player-known visibility/detection and ownership transitions, including temporary Neural control.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/FogSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Revalidate targets throughout approach/channel/impact according to each reference mechanic.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/FogSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Remove Terran-specific fog branches and omniscient picker/AI access.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Client inspection cannot disclose hidden enemies or effects.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] TvZ and ZvT use equivalent visibility rules.
- [ ] Loaded/dead/hidden/ineligible targets cannot be auto-acquired illegally.
- [ ] Temporary ownership restoration never leaves stale groups, orders, or supply accounting.
- [ ] Reference elevation fixtures cover acquisition with/without allied vision, air sight, blockers and hit behavior once legally targeted.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- visibility
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G03: Introduce transactional production and research queues
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G02, E01, N02, G01
**Unblocks:** G04, G05, G06, E09
**Touches shared:** src/simulation/EconomyTransactions.ts, src/systems/ProductionSystem.ts, src/systems/UpgradeSystem.ts, src/systems/CommandSystem.ts, src/types.ts
**Exclusive files:** tests/integration/production-transactions.test.ts
**Write boundary:** src/simulation/EconomyTransactions.ts, src/systems/ProductionSystem.ts, src/systems/UpgradeSystem.ts, src/systems/CommandSystem.ts, src/types.ts, tests/integration/production-transactions.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make every production request validate before payment and own its reservations/timers.

#### Prerequisites
- Functional prerequisite tasks: G02.
- Hard shared-file serialization predecessors: E01, N02, G01.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/EconomyTransactions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use discriminated queue entries for unit/research/morph jobs with stable tokens; remove research encoding in unit IDs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/EconomyTransactions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate producer identity, prerequisite, addon, resource, larva, and supply conditions before commit.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/EconomyTransactions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Represent supply in integer half-supply units with committed/reserved accounting derived from jobs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/EconomyTransactions.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use one service for UI/hotkey/AI; deterministic eligible-producer choice and reference-specific parallel slots.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Refunds/cancellation follow item-specific reference rules and execute exactly once.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Zero larva, missing tech, blocked queue, or insufficient supply changes no resources.
- [ ] Concurrent production cannot oversubscribe supply.
- [ ] UI/hotkey/AI produce identical accepted state and identical rejection costs.
- [ ] Dead producers cannot finish jobs.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- production-transactions
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G04: Repair worker cargo, mining, drop-off, and repair
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G03, E06, N03, G02
**Unblocks:** G05, G06, E09, E10
**Touches shared:** src/systems/GatherSystem.ts, src/simulation/Orders.ts, src/ecs/components.ts, src/ecs/queries.ts
**Exclusive files:** tests/integration/worker-economy.test.ts
**Write boundary:** src/systems/GatherSystem.ts, src/simulation/Orders.ts, src/ecs/components.ts, src/ecs/queries.ts, tests/integration/worker-economy.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make workers maintain a coherent order/cargo cycle under interruption, depletion, and base loss.

#### Prerequisites
- Functional prerequisite tasks: G03.
- Hard shared-file serialization predecessors: E06, N03, G02.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/GatherSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Store carried resource type/amount independently from the source entity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/GatherSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require a live reachable legal drop-off and physical arrival before deposit; retarget when a base disappears.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/GatherSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep mining assignments/reservations synchronized with cancellation/lifecycle; model reference saturation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/GatherSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement Gather/ReturnCargo/Repair transitions with queued/replacement behavior.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Gas cargo never turns into minerals when the source dies.
- [ ] A worker far from a base cannot deposit because its path disappeared.
- [ ] Depleted resources and destroyed/unreachable bases do not create stuck infinite loops.
- [ ] Repair interruption and affordability match reference fixtures.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- economy
- npm run test:integration -- worker-economy
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G05: Repair construction and structure upgrades
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G04, N01, G03, E06
**Unblocks:** G06, E09, E10
**Touches shared:** src/systems/BuildSystem.ts, src/systems/MorphSystem.ts, src/simulation/EconomyTransactions.ts, src/simulation/OrderTransitions.ts
**Exclusive files:** tests/integration/construction.test.ts
**Write boundary:** src/systems/BuildSystem.ts, src/systems/MorphSystem.ts, src/simulation/EconomyTransactions.ts, src/simulation/OrderTransitions.ts, tests/integration/construction.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Keep construction HP, builders, upgrades, and cancellation consistent with combat and player commands.

#### Prerequisites
- Functional prerequisite tasks: G04.
- Hard shared-file serialization predecessors: N01, G03, E06.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/BuildSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Advance construction only through eligible active builder/morph jobs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/BuildSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Apply reference construction HP progression incrementally without erasing received damage.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/BuildSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement resume/assist/cancel worker behaviors and deterministic consumption/return semantics.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/BuildSystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Represent in-place structure upgrades without losing identity, tech state, jobs, or occupancy.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Lethally damaged unfinished buildings never revive.
- [ ] SCV Move/Stop detaches immediately; another eligible SCV can resume.
- [ ] Drone consumption and cancellation return obey the pinned reference.
- [ ] Damaged upgrades preserve correct HP and queue legality.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:reference -- construction
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G06: Add a shared cast/channel/effect executor
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G05, E01, G03, G04
**Unblocks:** G07, E07, E08, E10, V06
**Touches shared:** src/simulation/Abilities.ts, src/systems/AbilitySystem.ts, src/systems/CommandSystem.ts, src/ecs/components.ts
**Exclusive files:** src/simulation/AbilityExecutor.ts, tests/integration/ability-lifecycle.test.ts
**Write boundary:** src/simulation/Abilities.ts, src/simulation/AbilityExecutor.ts, src/systems/AbilitySystem.ts, src/systems/CommandSystem.ts, src/ecs/components.ts, tests/integration/ability-lifecycle.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Give every ability independent cooldowns, validated targets, costs, and interruption semantics.

#### Prerequisites
- Functional prerequisite tasks: G05.
- Hard shared-file serialization predecessors: E01, G03, G04.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/Abilities.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define eligibility/target kind/range/caster allocation/queue behavior and research requirements in catalog data.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/Abilities.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Track weapon cooldown separately from per-ability cooldown and channels.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/Abilities.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Support approach/cast/channel/projectile/area/autocast effects with reference-specific payment and interruption.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/Abilities.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Emit presentation events with IDs; no animation completion callback may apply damage.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Ordinary weapon fire cannot reset or block unrelated spell cooldowns.
- [ ] Invalid/out-of-range/stale targets cannot double-charge or strand a caster.
- [ ] Queued casts, cancellation, death, transport, and ownership changes follow declared policies.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- ability-lifecycle
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G07: Add status effects, summons, and transport primitives
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G06, E06, N03
**Unblocks:** E07, E08, E09
**Touches shared:** src/ecs/EntityLifecycle.ts, src/systems/AbilitySystem.ts, src/systems/MovementSystem.ts
**Exclusive files:** src/simulation/Effects.ts, src/simulation/Transport.ts, tests/integration/effects-transport.test.ts
**Write boundary:** src/simulation/Effects.ts, src/simulation/Transport.ts, src/ecs/EntityLifecycle.ts, src/systems/AbilitySystem.ts, src/systems/MovementSystem.ts, tests/integration/effects-transport.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide reusable lifecycle rules for complete faction abilities.

#### Prerequisites
- Functional prerequisite tasks: G06.
- Hard shared-file serialization predecessors: E06, N03.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/Effects.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement typed status effects with source refs, duration, stacking/exclusion, derived-stat invalidation, and target immunity.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/Effects.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement cargo size/capacity/loading/unloading and reference-specific carrier death resolution.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/Effects.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement temporary entities/lifetimes and ownership inheritance without exposing dead visual entities to queries.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/Effects.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use legal movement/occupancy for unloading with independent simulation RNG.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] No cargo/summon/order/reference survives disposal accidentally.
- [ ] Transport capacity is cargo-size based rather than unit-count based.
- [ ] Effect expiration/removal and reapplication never permanently corrupt stats.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- effects-transport
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E07: Freeze tick phases and canonical simulation hashing
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G07, E01, G02, G06
**Unblocks:** E08, E09, E10, E11
**Touches shared:** src/simulation/Simulation.ts, src/simulation/StateHash.ts, src/ecs/SpatialHash.ts, src/systems/CombatSystem.ts, src/systems/CommandSystem.ts
**Exclusive files:** tests/integration/determinism.test.ts
**Write boundary:** src/simulation/Simulation.ts, src/simulation/StateHash.ts, src/ecs/SpatialHash.ts, src/systems/CombatSystem.ts, tests/integration/determinism.test.ts, src/systems/CommandSystem.ts, src/utils/SeededRng.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: master phases 1..9, applied verbatim in COORDINATION
  - constants: Canonical tick slots 1..9 documented in COORDINATION
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make subsystem writes observable and deterministic before storage migration.

#### Prerequisites
- Functional prerequisite tasks: G07.
- Hard shared-file serialization predecessors: E01, G02, G06.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/Simulation.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define commands/economy/movement/spatial/visibility/combat/lifecycle/objective phase boundaries.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/Simulation.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Refresh spatial data after movement/spawns and invalidate logical deaths immediately.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/Simulation.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Separate map/simulation/AI/cosmetic RNG streams and remove gameplay Math.random.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/Simulation.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Hash canonical live entity/order/economy/effect/map/RNG state; exclude view, audio, timing, and planner-only state. Include navigation request queues, incremental search/frontier progress, round-robin cursor and result-delivery state because they affect future simulation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Moved/spawned units use current-phase spatial queries.
- [ ] Rendering and cosmetic RNG cannot change hashes.
- [ ] Repeated same-seed command streams produce identical checkpoint hashes.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- determinism
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E08: Move core and navigation storage into sessions
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E07, G06, E03, G07, N02
**Unblocks:** E09, E10, Q01
**Touches shared:** src/ecs/components.ts, src/ecs/ComponentStore.ts, src/ecs/world.ts, src/simulation/Simulation.ts, src/systems/MovementSystem.ts, src/map/Pathfinder.ts, tests/integration/session-storage.test.ts, src/map/NavigationRequests.ts
**Exclusive files:** none
**Write boundary:** src/ecs/components.ts, src/ecs/ComponentStore.ts, src/ecs/world.ts, src/simulation/Simulation.ts, src/systems/MovementSystem.ts, src/map/Pathfinder.ts, tests/integration/session-storage.test.ts, src/map/NavigationRequests.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Migrate component ownership mechanically while preserving behavior.

#### Prerequisites
- Functional prerequisite tasks: E07.
- Hard shared-file serialization predecessors: G06, E03, G07, N02.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Move allocator/core/position/selection-compatibility/movement/order storage into a ComponentStore.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Move navigation caches and revisions into session context.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use a temporary single-active-store adapter for unmigrated consumers.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Compare canonical fixture hashes before/after each mechanical slice.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Core/navigation storage resets through the production session lifecycle.
- [ ] Unchanged fixture hashes match the pre-migration golden set.
- [ ] No second-session isolation claim is made while the adapter remains.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- session-storage
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E09: Move economy/combat/ability storage into sessions
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E08, G04, E07, G07, G05, G03
**Unblocks:** E10
**Touches shared:** src/ecs/components.ts, src/ecs/ComponentStore.ts, src/simulation/Simulation.ts, src/systems/GatherSystem.ts, src/systems/CombatSystem.ts, src/systems/AbilitySystem.ts, tests/integration/session-storage.test.ts, src/systems/BuildSystem.ts, src/systems/ProductionSystem.ts, src/systems/UpgradeSystem.ts, src/systems/MorphSystem.ts, src/types.ts
**Exclusive files:** none
**Write boundary:** src/ecs/components.ts, src/ecs/ComponentStore.ts, src/simulation/Simulation.ts, src/systems/GatherSystem.ts, src/systems/CombatSystem.ts, src/systems/AbilitySystem.ts, tests/integration/session-storage.test.ts, src/systems/BuildSystem.ts, src/systems/ProductionSystem.ts, src/systems/UpgradeSystem.ts, src/systems/MorphSystem.ts, src/types.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Remove remaining component-array and per-entity-cache singletons before content expansion.

#### Prerequisites
- Functional prerequisite tasks: E08.
- Hard shared-file serialization predecessors: G04, E07, G07, G05, G03.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Migrate economy/production/build/cargo state, then combat/target state, then ability/effect state in numbered mechanical slices.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Enumerate every component/cache field and its allocation/reset/disposal owner.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Preserve the event schema and behavior while switching consumers to explicit context.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ecs/components.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require storage-migration hash equivalence before merging each slice.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Every authoritative field belongs to a session and has lifecycle coverage.
- [ ] Migrations do not change gameplay hashes.
- [ ] No content task adds a new mutable global.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- session-storage
- npm test
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep changes within the task boundary; preserve existing behavior outside the acceptance criteria.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E10: Finish explicit session context and restart lifecycle
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E09, C06, G02, G04, E07, C05, G01, N01, C02, N02, C04, E08, G06, G05
**Unblocks:** G08, C07, A01, E11, M01, V01, V02, T01, Z01, M05, V07, Q01
**Touches shared:** src/simulation/MatchSession.ts, src/Game.ts, src/main.ts, src/systems/AISystem.ts, src/systems/FogSystem.ts, src/ecs/queries.ts, src/ecs/SpatialHash.ts, src/input/InputProcessor.ts, src/systems/AbilitySystem.ts, tests/systems/CombatSystem.damage-types.test.ts, src/map/MapData.ts, src/systems/CombatSystem.ts, src/systems/BuildSystem.ts, src/systems/CommandSystem.ts, src/rendering/GameOverRenderer.ts, src/systems/DeathSystem.ts, src/systems/DetectionSystem.ts, tests/systems/SelectionSystem.test.ts, tests/systems/UnitCommanding.test.ts, src/rendering/InfoPanelRenderer.ts, src/systems/GatherSystem.ts, src/rendering/MinimapRenderer.ts, src/systems/MorphSystem.ts, src/systems/MovementSystem.ts, src/systems/ProductionSystem.ts, src/systems/SelectionSystem.ts, src/systems/UpgradeSystem.ts, src/rendering/UnitRenderer.ts, src/rendering/WaypointRenderer.ts, src/ecs/components.ts, src/ecs/ComponentStore.ts, src/simulation/Simulation.ts, src/input/SelectionController.ts, src/input/CameraController.ts, src/simulation/Abilities.ts, src/simulation/Orders.ts, src/simulation/EconomyTransactions.ts, src/simulation/OrderTransitions.ts
**Exclusive files:** tests/integration/session-isolation.test.ts
**Write boundary:** src/simulation/MatchSession.ts, src/Game.ts, src/main.ts, src/systems/AISystem.ts, src/systems/FogSystem.ts, src/systems/CreepSystem.ts, tests/integration/session-isolation.test.ts, tests/helpers.ts, tests/ecs/world.test.ts, tests/systems/AbilitySystem.test.ts, tests/systems/AirGroundTargeting.test.ts, src/ecs/queries.ts, tests/systems/AISystem.test.ts, src/ecs/SpatialHash.ts, tests/systems/BuildSystem.test.ts, src/input/InputProcessor.ts, src/systems/AbilitySystem.ts, tests/systems/CombatSystem.damage-types.test.ts, src/map/MapData.ts, tests/systems/CombatSystem.test.ts, tests/systems/ControlQoL.test.ts, src/systems/CombatSystem.ts, src/systems/BuildSystem.ts, tests/systems/DeathSystem.test.ts, src/rendering/FogRenderer.ts, tests/systems/FogElevation.test.ts, src/systems/CommandSystem.ts, src/rendering/GameOverRenderer.ts, tests/systems/GatherSystem.test.ts, tests/systems/ProductionSystem.test.ts, src/systems/DeathSystem.ts, src/systems/DetectionSystem.ts, tests/systems/SelectionSystem.test.ts, tests/systems/UnitCommanding.test.ts, src/rendering/InfoPanelRenderer.ts, tests/systems/UpgradeSystem.test.ts, src/systems/GatherSystem.ts, src/rendering/MinimapRenderer.ts, tests/systems/ZergFaction.test.ts, src/systems/MorphSystem.ts, src/systems/MovementSystem.ts, src/systems/ProductionSystem.ts, src/systems/SelectionSystem.ts, src/systems/UpgradeSystem.ts, src/rendering/UnitRenderer.ts, src/rendering/WaypointRenderer.ts, src/ecs/components.ts, src/ecs/ComponentStore.ts, src/simulation/Simulation.ts, src/input/SelectionController.ts, src/input/CameraController.ts, src/simulation/Abilities.ts, src/simulation/Orders.ts, src/simulation/EconomyTransactions.ts, src/simulation/OrderTransitions.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make match creation, disposal, and retry reliable without page reload.

#### Prerequisites
- Functional prerequisite tasks: E09.
- Hard shared-file serialization predecessors: C06, G02, G04, E07, C05, G01, N01, C02, N02, C04, E08, G06, G05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/MatchSession.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Pass explicit session/context into every remaining system and remove the active-store adapter.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/MatchSession.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Move AI/planner, fog, creep, spatial, callbacks, and RNG state into their session owners.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/MatchSession.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement create/enqueue/step/read/hash/dispose and idempotent browser teardown.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/MatchSession.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace reload-based retry/menu flows only after isolation tests pass.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Stale references, invalid/repeated/canceled requests, disposal and dependency failure: use the shared contracts rather than local bypasses.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Two differently configured sessions advanced interleaved match independent hashes.
- [ ] Disposing one cannot affect the other.
- [ ] Twenty retries leave one ticker/input listener set and bounded resources.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- session-isolation
- npm run test:browser -- lifecycle
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Mechanical signature/context migration uses predeclared batches: storage/facade and fixtures; input/selection/controller; movement/navigation/spatial; economy/build/production/research/morph; combat/abilities/effects; fog/creep/detection; AI/scenarios; renderer/view consumers; test callers. Each child edits at most eight files, with unchanged fixture hashes.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task G08: Create executable content registry and capability seam
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E10, B03
**Unblocks:** C07, T01, Z01
**Touches shared:** src/content/terran/index.ts, src/content/zerg/index.ts, src/ai/LegalActions.ts, src/simulation/MatchSession.ts
**Exclusive files:** src/content/Registry.ts, src/content/ContentContext.ts, tests/content/registry.test.ts, tests/showcases/registry.ts
**Write boundary:** src/content/Registry.ts, src/content/terran/index.ts, src/content/zerg/index.ts, src/content/ContentContext.ts, src/ai/LegalActions.ts, src/simulation/MatchSession.ts, tests/content/registry.test.ts, tests/showcases/registry.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: Only B03-frozen namespaced definitions; no new component bits or tick slots.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Let isolated faction leaf modules register definitions and run through the shared engine without forbidden root edits.

#### Prerequisites
- Functional prerequisite tasks: E10, B03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/content/Registry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Bootstrap root/race registries and deterministic registration of frozen definition/action IDs.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/content/Registry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Provide content factories and session capability handlers for orders/economy/abilities/effects, including legal-action adapters.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/content/Registry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Create family reference/integration/showcase discovery and complete-ledger aggregation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/content/Registry.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require reference items to map to implementations; reject duplicate/incomplete registrations.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- No dynamically guessed registry IDs or gameplay mutation from presentation.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] An example leaf module is executable, test-discoverable and exposed through legal actions without editing shared engine files.
- [ ] Unknown/duplicate IDs and unsupported handlers fail validation.
- [ ] T/Z content tasks can satisfy their declared boundary using this seam.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run content:check
- npm run test:integration -- registry
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep data registration separate from implementation certification; examples do not certify missing content.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task C07: Create shared action view model and engine/UI adapters
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** G08, C05, E10, C04
**Unblocks:** V06, T01, Z01
**Touches shared:** src/ui/ActionCatalog.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/BuildMenuRenderer.ts, src/input/InputProcessor.ts, src/ai/LegalActions.ts
**Exclusive files:** src/ui/ActionViewModel.ts, tests/ui/action-model.test.ts
**Write boundary:** src/ui/ActionCatalog.ts, src/ui/ActionViewModel.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/BuildMenuRenderer.ts, src/input/InputProcessor.ts, src/ai/LegalActions.ts, tests/ui/action-model.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: Action model uses B03/G08 IDs; no new component bits/tick slots.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Create the action model before full content/UI consumers depend on it.

#### Prerequisites
- Functional prerequisite tasks: G08, C05.
- Hard shared-file serialization predecessors: E10, C04.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Read commands, command-card positions, costs, eligibility and caster allocation from frozen/runtime definitions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Expose an active-subgroup view model used by keyboard, generic buttons, targeting and legal-action AI adapters.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Ensure each content leaf's registered capability automatically reaches generic UI/hotkeys/tooltips/showcases.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Leave visual layout/art overhaul to V06 while certifying semantics now.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Do not claim complete roster behavior before T14/Z15 or final art before V09.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Mixed-selection active subgroup correctly controls abilities/card actions while common orders affect eligible full selection.
- [ ] Generic UI/hotkey/AI adapters normalize identical intents and disabled reasons.
- [ ] New content modules need no handwritten UI dispatch table.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- action-model
- npm run test:browser -- generic-command-card
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- One action model owns legality display; execution remains authoritative and revalidates.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.
