---
kind: plan
scope: AI, replay, maps, presentation and release qualification
created: 2026-10-04
updated: 2026-10-04
status: ACTIVE
execution_status: PLANNED_NOT_IMPLEMENTED
advances:
  - approved-revival: AI, replay, maps, presentation and release qualification
backlog_items: [SC-REVIVAL]
task_count: 26
companion_plans: [swarm-command-revival.md]
---

# AI, replay, maps, presentation and release qualification

Read [the master](swarm-command-revival.md), [COORDINATION](COORDINATION.md), GAPS and graph first. All packages are pending. Large aggregate boundaries must be split into preclaimed serial children; no parent may weaken its requirements. Evidence unavailable from the chosen reference blocks certification without blocking unrelated ready tasks.

## Execution index

| ID | Task | Size | Depends on |
|---|---|---|---|
| V00 | Make reference-independent art direction and proof sheets | L | B05 |
| A01 | Migrate all AI and scenario decisions to commands | L | E10, E04 |
| E11 | Implement replay v2 and diagnostic exports | L | A01, E10, E07 |
| M01 | Build versioned map validation and deterministic templates | L | N03, E10, B03 |
| V01 | Freeze art bible, manifest, and sprite proof | L | B03, E10, V00 |
| V02 | Replace procedural entity drawing behind renderer interface | L | V01, E10 |
| V06 | Unify HUD, command card, and selection view models | L | C05, V02, G06, C07, C02 |
| M02 | Polish Plains as the default launch map | M | M01 |
| M03 | Polish Crossfire as an open aggressive map | M | M02 |
| M04 | Polish Fortress as a defensive macro map | M | M03 |
| A02 | Build reliable Terran opening and macro | L | A01, T14, M01 |
| A03 | Build reliable Zerg opening and macro | L | A01, Z15, M01, A02 |
| A04 | Add army intent, tactical ability use, and difficulty | L | A02, A03 |
| A05 | Certify live AI separately from replay | M | A04, E11 |
| M05 | Make outcomes and practice scenarios simulation-owned | L | A01, M04, T14, Z15, E10 |
| V03 | Produce Terran unit/form sprites and icons | L | V02, T14 |
| V04 | Produce Zerg unit/form sprites and icons | L | V03, Z15 |
| V05 | Produce structures, addons, resources, and terrain | L | V04, M04 |
| V07 | Complete command feedback, spell VFX, and sound | L | V05, V06, M05, E10, E01 |
| V08 | Finish desktop layout, menus, loading, and persistence | L | V07, E11, V06 |
| V09 | Certify art and gameplay readability | M | V08, T14, Z15 |
| Q01 | Replace cloned-grid A* with bounded reusable navigation | L | A05, M05, V09, E08, E10 |
| Q02 | Enforce rendering, asset, and input performance budgets | L | Q01, V02, V08 |
| Q03 | Run cross-browser controls, soak, and fidelity qualification | L | Q02, E11, B05 |
| Q04 | Add CI and prepare GitHub Pages release artifact | M | Q03, B05 |
| Q05 | Review release evidence and package handoff | S | Q04, B01, B02, Q03 |

## Task Specs

### Task V00: Make reference-independent art direction and proof sheets
**Parent:** SC-REVIVAL
**Status:** COMPLETE
**Size:** L
**Depends on:** B05
**Unblocks:** V01
**Touches shared:** assets/source/style-guide.md, assets/proof/, tools/verify.ts
**Exclusive files:** assets/proof/manifest.json, tools/assets/proof-preview.ts, tests/assets/proof.test.ts
**Write boundary:** assets/source/style-guide.md, assets/proof/, assets/proof/manifest.json, tools/assets/proof-preview.ts, tests/assets/proof.test.ts, tools/verify.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: Proof IDs only; no gameplay registry allocation.
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Allow useful art direction/proof work while reference data is unavailable, without claiming final roster coverage.

#### Prerequisites
- Functional prerequisite tasks: B05.
- Hard shared-file serialization predecessors: none.
- `tools/verify.ts` already contains B02's committed reference-gate work. V00 adds a proof-only route after that committed edit; do not make V00 functionally depend on B02, whose external reference acquisition remains blocked.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Produce original Marine/Zergling/Tank/Medivac, one building per race, resources and terrain proof assets from the approved style.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Use independent preview scenes/contact sheets and mock read-only positions, never a duplicate gameplay engine.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Freeze baseline frame/pivot/scale/light/team-mask rubric and measure projected dense-scene atlas/network cost.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Label all proofs noncertifying; V01 reconciles form IDs/counts against the frozen full catalog.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Runner boundary amendment:** `tools/verify.ts` is shared with B05/B02. Preserve the existing no-argument qualification path; route only `assets:preview proof` and `assets:validate proof` to the proof validator, passing `--preview` only for the preview command. Keep V00 independent of B02's blocked external acquisition.

#### Edge cases
- Art source may use imagegen skill; release physics/stat data is not inferred from images.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [x] Proof visuals and contact-sheet review are available without B03 or E10.
- [x] No draft claims final mechanics/form coverage.
- [x] Memory/download extrapolation detects an infeasible asset plan before full production.
- [x] Existing ordinary tests and required type/build gates pass.
- [x] Meaningful regression evidence covers unsafe paths, malformed capacity, and hostile preview labels.
- [x] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [x] Registry allocations and all shared-file claims match COORDINATION.
- [x] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- `npm run assets:preview -- proof` — PASS; writes `assets/proof/preview.html` after successful validation.
- `npm run assets:validate -- proof` — PASS; confirms proof metadata and reports the illustrative capacity warning.
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Keep proof preview independent from reference/runtime certification.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task A01: Migrate all AI and scenario decisions to commands
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** E10, E04
**Unblocks:** E11, A02, A03, M05
**Touches shared:** src/systems/AISystem.ts, src/scenarios/ScenarioManager.ts, src/simulation/Commands.ts
**Exclusive files:** src/ai/PlayerView.ts, tests/integration/ai-commands.test.ts
**Write boundary:** src/systems/AISystem.ts, src/scenarios/ScenarioManager.ts, src/simulation/Commands.ts, src/ai/PlayerView.ts, tests/integration/ai-commands.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Remove the remaining alternative mutation paths before replay and AI tuning.

#### Prerequisites
- Functional prerequisite tasks: E10.
- Hard shared-file serialization predecessors: E04.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/systems/AISystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Give AI a player-known observation/action interface and command gateway.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/systems/AISystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Replace direct spawns, payments, order writes, upgrades, and abilities with the same transactions as human commands.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/systems/AISystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Represent scenario wave spawns/resource grants as privileged scripted commands; keep objective evaluation deterministic.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/systems/AISystem.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Separate planner-only RNG/state from authoritative simulation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Scenario-only grants/spawns are rejected in normal skirmish.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Terran AI construction uses an eligible SCV and makes real progress.
- [ ] AI never bypasses tech, resources, supply, vision, energy, or cooldown.
- [ ] All external human/AI/scenario decisions are recordable canonical commands.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- ai-commands
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task E11: Implement replay v2 and diagnostic exports
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A01, E10, E07
**Unblocks:** A05, V08, Q03
**Touches shared:** src/simulation/StateHash.ts, src/main.ts
**Exclusive files:** src/replay/ReplayPlayer.ts, src/ui/Diagnostics.ts, tests/integration/replay.test.ts
**Write boundary:** src/replay/CommandRecorder.ts, src/replay/ReplayPlayer.ts, src/simulation/StateHash.ts, src/main.ts, src/ui/Diagnostics.ts, tests/integration/replay.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: Replay v2 config/content identities, admitted commands, expected outcomes, hashes, endTick/result
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make every reported gameplay bug reproducible without relying on viewer selection.

#### Prerequisites
- Functional prerequisite tasks: A01, E10.
- Hard shared-file serialization predecessors: E07.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/replay/CommandRecorder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Store complete config/ruleset/map/content identities, all admitted normalized external commands, scheduled ticks/sequences, expected execution outcomes, checkpoints and end tick/result.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/replay/CommandRecorder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: During playback disable AI/scenario command generators, replay commands through ordinary validation, and keep objective evaluation enabled.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/replay/CommandRecorder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Record later-execution rejections too; never force recorded outcomes into state or record internal consequences twice.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/replay/CommandRecorder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Export versioned replay plus recent command trace and diagnostics locally; guard malformed/oversized/incompatible data.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Admission failures are diagnostic-only; per-actor outcomes are assertions, not state mutations.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Non-default maps/settings, buildings, production, spells, quiet endings, and AI replay to equal hashes.
- [ ] Viewer camera/selection/pacing cannot affect authoritative state.
- [ ] Old v1/incompatible replays are preserved but explicitly unsupported; corrupt input leaves the menu usable.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- replay
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task M01: Build versioned map validation and deterministic templates
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** N03, E10, B03
**Unblocks:** M02, A02, A03
**Touches shared:** src/map/MapData.ts
**Exclusive files:** src/map/MapDefinition.ts, src/map/validateMap.ts, tools/map-validation.ts, tests/map/templates.test.ts
**Write boundary:** src/map/MapDefinition.ts, src/map/MapData.ts, src/map/validateMap.ts, tools/map-validation.ts, tests/map/templates.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Give original launch maps correct topology/economy and deterministic identities.

#### Prerequisites
- Functional prerequisite tasks: N03, E10, B03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/MapDefinition.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Separate authored topology/resource fixtures from cosmetic variation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/MapDefinition.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate spawn footprints, worker resource approach/drop-off, expansion spacing, ramps, elevation LOS, destructibles and tech-capable build space.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/MapDefinition.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define 180-degree spawn symmetry and equal economy/path costs for opposite spawns.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/map/MapDefinition.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Assign map IDs/versions/content hashes used by replay.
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
- [ ] Both races have legal complete openings and access to all planned expansions.
- [ ] No ramp gap/diagonal bypass or unapproachable resource exists.
- [ ] Same map version/config regenerates identical authoritative topology.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run maps:validate
- npm run test:integration -- templates
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V01: Freeze art bible, manifest, and sprite proof
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** B03, E10, V00
**Unblocks:** V02
**Touches shared:** assets/source/style-guide.md, assets/proof/
**Exclusive files:** assets/manifest.json, tools/assets/validate.ts, src/rendering/AssetManifest.ts, tests/assets/manifest.test.ts, tools/assets/pack.ts, tools/assets/preview.ts
**Write boundary:** assets/source/style-guide.md, assets/manifest.json, tools/assets/validate.ts, src/rendering/AssetManifest.ts, tests/assets/manifest.test.ts, assets/proof/, tools/assets/pack.ts, tools/assets/preview.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Establish the new stylized sci-fi art direction and measurable asset contracts before generating the full roster.

#### Prerequisites
- Functional prerequisite tasks: B03, E10, V00.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Use angled top-down 2D, coherent light/perspective/scale, angular Terran and organic Zerg silhouettes, restrained terrain contrast.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Create proof sheets for Marine/Zergling/Tank/Medivac, one building per race, minerals/gas and terrain.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Define eight facings for mobile units, idle/move/attack/death and required form transitions, stable pivots/ground anchors and ownership masks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Version source/provenance/review status and deterministic atlas manifests; review proof at zoom0.4/1/2 against a fixed contact-sheet rubric.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 5: Certify completion**
- File: assets/source/style-guide.md plus the explicitly claimed adapters inside the write boundary.
- Change: Freeze high/low resolution tiers and per-state frame/direction counts after catalog-wide capacity extrapolation and projected battle-density proof; pass the 192/96MiB and32MiB budgets before V03/V04 mass production.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Image generation may create drafts; cleaned/verified source assets and packed atlases are the release authority.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] Proof scenes show recognizable units, aligned animation and readable ownership at every supported zoom.
- [ ] Manifest rejects missing required forms/actions, bad pivots/frame refs and unreviewed assets.
- [ ] Artwork does not change simulation footprint or timing.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run assets:validate
- npm run assets:preview
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V02: Replace procedural entity drawing behind renderer interface
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V01, E10
**Unblocks:** V06, V03, Q02
**Touches shared:** src/rendering/UnitRenderer.ts, src/rendering/SpriteRenderer.ts, src/rendering/AssetLoader.ts
**Exclusive files:** tests/rendering/sprites.test.ts
**Write boundary:** src/rendering/UnitRenderer.ts, src/rendering/SpriteRenderer.ts, src/rendering/TextureGenerator.ts, src/rendering/AssetLoader.ts, tests/rendering/sprites.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Support new sprites without coupling artwork to gameplay.

#### Prerequisites
- Functional prerequisite tasks: V01, E10.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/rendering/UnitRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep development procedural fallback behind a debug flag; add pooled batched/culling sprite renderer.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/rendering/UnitRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Consume a read-only render view, interpolation buffers and simulation events; full diagnostic snapshots are explicit operations, not per-frame clones.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/rendering/UnitRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Load required match assets before play with progress/retry and explicit error recovery.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/rendering/UnitRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use shared team masks/outlines/shadows/selection rings, never bake them into source frames.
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
- [ ] New renderer changes no authoritative replay hashes.
- [ ] No essential unit fetch occurs during a running match.
- [ ] Missing required release assets produce a useful startup error rather than silent placeholders.
- [ ] Projected full-roster/battle-density proof stays within frame/texture budgets before mass asset production.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:browser -- sprite-proof
- npm run assets:validate
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V06: Unify HUD, command card, and selection view models
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** C05, V02, G06, C07, C02
**Unblocks:** V07, V08
**Touches shared:** src/ui/ActionCatalog.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/HudRenderer.ts, src/rendering/BuildMenuRenderer.ts, src/rendering/ControlGroupRenderer.ts
**Exclusive files:** tests/ui/command-card.test.ts
**Write boundary:** src/ui/ActionCatalog.ts, src/rendering/InfoPanelRenderer.ts, src/rendering/HudRenderer.ts, src/rendering/BuildMenuRenderer.ts, src/rendering/ControlGroupRenderer.ts, tests/ui/command-card.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Polish the established C07 shared action model into a coherent desktop HUD without reimplementing semantics.

#### Prerequisites
- Functional prerequisite tasks: C05, V02, G06, C07.
- Hard shared-file serialization predecessors: C02.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use top resources/supply/time, bottom-left minimap, center selection/jobs, right 5x3 command card and group strip.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Render active-subgroup actions for mixed selections and aggregated production with stable cancel tokens.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add cost/prerequisite/research/cooldown/range tooltips and deterministic rejection messages.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ui/ActionCatalog.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use dirty-state updates rather than per-frame DOM reconstruction.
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
- [ ] Every exposed action has matching button/hotkey semantics and correct disabled reason.
- [ ] Selected multiple production buildings display all jobs and cancel the intended token.
- [ ] Enemy inspection reveals only allowed known stats.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- command-card
- npm run test:browser -- hud
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task M02: Polish Plains as the default launch map
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** M01
**Unblocks:** M03
**Touches shared:** none
**Exclusive files:** src/map/maps/plains.ts, tests/map/plains.test.ts, tests/showcases/maps/plains.ts
**Write boundary:** src/map/maps/plains.ts, tests/map/plains.test.ts, tests/showcases/maps/plains.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Create a clean original standard 1v1 map for primary qualification.

#### Prerequisites
- Functional prerequisite tasks: M01.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/maps/plains.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Retain the original Plains concept but author deterministic main/natural/third/central routes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/maps/plains.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use pinned base resource counts and geometries; keep spawn travel symmetry.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/maps/plains.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Provide readable ramp/elevation/buildable boundaries and a representative combat choke.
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
- [ ] TvZ/ZvT openings, worker saturation, expansions and 200-supply fights pass.
- [ ] All map validation constraints pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run maps:validate -- plains
- npm run test:browser -- maps/plains
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task M03: Polish Crossfire as an open aggressive map
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** M02
**Unblocks:** M04
**Touches shared:** none
**Exclusive files:** src/map/maps/crossfire.ts, tests/map/crossfire.test.ts, tests/showcases/maps/crossfire.ts
**Write boundary:** src/map/maps/crossfire.ts, tests/map/crossfire.test.ts, tests/showcases/maps/crossfire.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide a distinct original map with flanking routes and contestable expansions.

#### Prerequisites
- Functional prerequisite tasks: M02.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/maps/crossfire.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Author multiple legal attack routes with equal spawn advantages.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/maps/crossfire.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep comparable base economy but expose flanking/harassment opportunities.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/maps/crossfire.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate air routes, ground chokes and late-game large-unit connectivity.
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
- [ ] Every ground roster footprint can traverse at least one main route.
- [ ] All deterministic/economy/symmetry gates pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run maps:validate -- crossfire
- npm run test:browser -- maps/crossfire
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task M04: Polish Fortress as a defensive macro map
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** M03
**Unblocks:** M05, V05
**Touches shared:** none
**Exclusive files:** src/map/maps/fortress.ts, tests/map/fortress.test.ts, tests/showcases/maps/fortress.ts
**Write boundary:** src/map/maps/fortress.ts, tests/map/fortress.test.ts, tests/showcases/maps/fortress.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide a third original map with defensive terrain and expansion choices.

#### Prerequisites
- Functional prerequisite tasks: M03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/maps/fortress.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Author elevated bases/ramp defenses and sufficient legal addon/creep/large-building space.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/maps/fortress.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep at least two strategic exits/counterplay routes so the map cannot softlock standard armies.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/maps/fortress.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Validate both-race expansion, Nydus/transport/air interactions.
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
- [ ] No race is prevented from normal tech progression or expansion.
- [ ] All topology, symmetry, worker and roster movement gates pass.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run maps:validate -- fortress
- npm run test:browser -- maps/fortress
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task A02: Build reliable Terran opening and macro
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A01, T14, M01
**Unblocks:** A03, A04
**Touches shared:** src/ai/build-orders.ts, src/systems/AISystem.ts
**Exclusive files:** src/ai/terran.ts, tests/ai/terran.test.ts
**Write boundary:** src/ai/terran.ts, src/ai/build-orders.ts, src/systems/AISystem.ts, tests/ai/terran.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Give ZvT skirmish a legal and resilient Terran opponent.

#### Prerequisites
- Functional prerequisite tasks: A01, T14, M01.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ai/terran.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement verified opening scripts using shared workers/build/production/addon/research commands.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ai/terran.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add supply/resource/gas/expansion/worker replacement and rebuild priorities.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ai/terran.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use state-driven transitions and stall diagnostics rather than waves or free production.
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
- [ ] Across all launch maps/seeds Terran can build every tech branch in showcase tests.
- [ ] Opening has no permanent builder/queue/supply stall when resources and legal space exist.
- [ ] Repeated invalid commands are bounded and explain their cause.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:ai -- terran
- npm run test:soak -- ai-openings
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task A03: Build reliable Zerg opening and macro
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A01, Z15, M01, A02
**Unblocks:** A04
**Touches shared:** src/ai/build-orders.ts, src/systems/AISystem.ts
**Exclusive files:** src/ai/zerg.ts, tests/ai/zerg.test.ts
**Write boundary:** src/ai/zerg.ts, src/ai/build-orders.ts, src/systems/AISystem.ts, tests/ai/zerg.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Give TvZ skirmish a legal and resilient Zerg opponent.

#### Prerequisites
- Functional prerequisite tasks: A01, Z15, M01.
- Hard shared-file serialization predecessors: A02.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ai/zerg.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement larva/inject/drone/gas/supply/tech/expansion/research priorities.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ai/zerg.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add creep, defense, rebasing, economy recovery and legal target observations.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ai/zerg.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Exercise every tech branch and macro ability without resource/job shortcuts.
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
- [ ] Across all launch maps/seeds Zerg avoids permanent larva/supply/tech stalls.
- [ ] Queen inject and defense remain compatible with army control.
- [ ] Every macro capability has legal-command showcase coverage.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:ai -- zerg
- npm run test:soak -- ai-openings
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task A04: Add army intent, tactical ability use, and difficulty
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A02, A03
**Unblocks:** A05
**Touches shared:** src/systems/AISystem.ts
**Exclusive files:** src/ai/ArmyController.ts, src/ai/Tactics.ts, tests/ai/tactics.test.ts
**Write boundary:** src/ai/ArmyController.ts, src/ai/Tactics.ts, src/systems/AISystem.ts, src/constants.ts, tests/ai/tactics.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make fights understandable and challenging without competing AI controllers overwriting orders.

#### Prerequisites
- Functional prerequisite tasks: A02, A03.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/ai/ArmyController.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Assign one squad/intent owner per unit; command priority is retreat/urgent defense, then committed squad action, then optional micro.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/ai/ArmyController.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Implement scouting/attack/defend/regroup/retreat and composition responses through player-known observations.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/ai/ArmyController.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add capability-driven use of every released active spell/form/transport and deterministic showcase tests.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/ai/ArmyController.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use 30/80/180/400 canonical decision actions per minute for Easy/Normal/Hard/Brutal, with fair resources/vision at all levels.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Action budgets count canonical requests; autocast/internal consequences do not consume artificial mouse-action budgets.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] AI cannot issue incompatible move/attack/micro orders from multiple controllers in the same decision.
- [ ] Difficulty changes budgets/decision sophistication rather than free money or omniscience.
- [ ] Normal creates contestable attacks; both factions can retreat/rebuild instead of freezing.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:ai -- tactics
- npm run test:soak -- ai-matchups
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task A05: Certify live AI separately from replay
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** A04, E11
**Unblocks:** Q01
**Touches shared:** none
**Exclusive files:** tools/ai-qualification.ts, tests/ai/qualification.test.ts, reference/ai-coverage.json
**Write boundary:** tools/ai-qualification.ts, tests/ai/qualification.test.ts, reference/ai-coverage.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Prove that the planner keeps playing and using legal mechanics, even when deterministic replay is healthy.

#### Prerequisites
- Functional prerequisite tasks: A04, E11.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: tools/ai-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Run fixed seed/map/difficulty TvZ/ZvT scenarios and scripted pressure/recovery tests.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: tools/ai-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Report command rejection rates, stalled orders/jobs, idle economy, tech reachability, army churn, and outcome hashes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: tools/ai-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require each active ability a legal-use scenario; allow strategic choice to omit situational abilities in a particular match.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: tools/ai-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Persist failure replay/trace and stable seeded results.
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
- [ ] No unexplained indefinite stall, state invariant failure, or repeated impossible action loop.
- [ ] All faction mechanics have AI legal-use coverage.
- [ ] Live planner suite and replay suite are independent required checks.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:ai
- npm run test:soak -- ai-matchups
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task M05: Make outcomes and practice scenarios simulation-owned
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A01, M04, T14, Z15, E10
**Unblocks:** V07, Q01
**Touches shared:** src/scenarios/ScenarioManager.ts, src/rendering/GameOverRenderer.ts
**Exclusive files:** src/simulation/MatchOutcome.ts, tests/integration/outcomes.test.ts
**Write boundary:** src/simulation/MatchOutcome.ts, src/scenarios/ScenarioManager.ts, src/rendering/GameOverRenderer.ts, src/scenarios/scenarios.ts, src/stats/GameStats.ts, tests/integration/outcomes.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make victory/defeat correct for both races and retain useful onboarding/practice content.

#### Prerequisites
- Functional prerequisite tasks: A01, M04, T14, Z15.
- Hard shared-file serialization predecessors: E10.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/simulation/MatchOutcome.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Evaluate elimination from reference countsForElimination fields in simulation, including eligible airborne/unfinished/upgraded structures.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/simulation/MatchOutcome.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Remove 45-second/no-wave gates and asymmetric player-main-base loss logic.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/simulation/MatchOutcome.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Define simultaneous elimination as draw after same-tick damage/death resolution; surrender is explicit.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/simulation/MatchOutcome.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Certify the ten actual existing scenarios; add a short controls/economy tutorial and faction tech sandbox, keep campaign/editor/prototype modes out of public menu.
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
- [ ] Destroyed last eligible structure ends a match at the correct tick; flying/upgrading structures do not cause false defeat.
- [ ] TvZ/ZvT result text/statistics are correct.
- [ ] All exposed scenarios can succeed/fail/retry; death wins precedence over same-tick survival success.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:integration -- outcomes
- npm run test:browser -- scenarios
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V03: Produce Terran unit/form sprites and icons
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V02, T14
**Unblocks:** V04
**Touches shared:** none
**Exclusive files:** assets/manifest-terran.json
**Write boundary:** assets/source/terran/, assets/packs/terran/, assets/manifest-terran.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide complete original Terran visual coverage.

#### Prerequisites
- Functional prerequisite tasks: V02, T14.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: assets/source/terran/ plus the explicitly claimed adapters inside the write boundary.
- Change: Generate/clean infantry families, ground vehicle forms, air unit forms, MULE and temporary summons in that order.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: assets/source/terran/ plus the explicitly claimed adapters inside the write boundary.
- Change: Supply eight directions and applicable idle/move/attack/death/transform/cast visuals plus portrait/command icons.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: assets/source/terran/ plus the explicitly claimed adapters inside the write boundary.
- Change: Review contact sheets, animation clips, scale/pivots/team masks; deterministically pack atlases.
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
- [ ] Every Terran roster/form/summon in the frozen catalog has all required reviewed visuals.
- [ ] No clipping/jitter/baked selection markers, inconsistent light or unreadable minimum-zoom silhouettes.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run assets:validate -- terran
- npm run assets:preview -- terran
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V04: Produce Zerg unit/form sprites and icons
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V03, Z15
**Unblocks:** V05
**Touches shared:** none
**Exclusive files:** assets/manifest-zerg.json
**Write boundary:** assets/source/zerg/, assets/packs/zerg/, assets/manifest-zerg.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide complete original Zerg visual coverage.

#### Prerequisites
- Functional prerequisite tasks: V03, Z15.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: assets/source/zerg/ plus the explicitly claimed adapters inside the write boundary.
- Change: Produce larvae/eggs/cocoons, ground families, air/transport forms, burrow forms and summons.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: assets/source/zerg/ plus the explicitly claimed adapters inside the write boundary.
- Change: Supply directional movement/attack/death and required morph/burrow/cast/landing visuals, portraits/icons.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: assets/source/zerg/ plus the explicitly claimed adapters inside the write boundary.
- Change: Review all forms together and pack reproducible atlases within budget.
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
- [ ] All frozen Zerg entities/forms/summons have reviewed visuals.
- [ ] Locusts/Broodlings/Changelings and underground states remain recognizable.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run assets:validate -- zerg
- npm run assets:preview -- zerg
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V05: Produce structures, addons, resources, and terrain
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V04, M04
**Unblocks:** V07
**Touches shared:** none
**Exclusive files:** assets/manifest-environment.json
**Write boundary:** assets/source/structures/, assets/source/terrain/, assets/packs/environment/, assets/manifest-environment.json, src/rendering/TilemapRenderer.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make the three launch maps and full tech trees visually coherent.

#### Prerequisites
- Functional prerequisite tasks: V04, M04.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: assets/source/structures/ plus the explicitly claimed adapters inside the write boundary.
- Change: Produce construction/complete/damaged/destroyed structures, lifted/addon/uprooted/morph variants.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: assets/source/structures/ plus the explicitly claimed adapters inside the write boundary.
- Change: Produce resources, rocks, ramps, cliffs, creep transitions and biome treatment for Plains/Crossfire/Fortress.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: assets/source/structures/ plus the explicitly claimed adapters inside the write boundary.
- Change: Keep walkability/elevation/buildable boundaries visibly distinct; reduce decoration contrast.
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
- [ ] All placement footprints and form states are readable.
- [ ] Terrain and creep cannot conceal ownership/range/target feedback.
- [ ] Environment atlases pass scale/provenance/size budgets.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run assets:validate -- environment
- npm run test:browser -- maps
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V07: Complete command feedback, spell VFX, and sound
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V05, V06, M05, E10, E01
**Unblocks:** V08
**Touches shared:** src/rendering/WaypointRenderer.ts, src/audio/SoundManager.ts
**Exclusive files:** tests/showcases/feedback.ts, assets/manifest-effects.json
**Write boundary:** src/rendering/SelectionRenderer.ts, src/rendering/WaypointRenderer.ts, src/rendering/ProjectileRenderer.ts, src/rendering/ModeIndicatorRenderer.ts, src/audio/SoundManager.ts, tests/showcases/feedback.ts, assets/source/vfx/, assets/source/audio/, assets/packs/effects/, assets/manifest-effects.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make control response and every combat mechanic legible without visual clutter.

#### Prerequisites
- Functional prerequisite tasks: V05, V06, M05.
- Hard shared-file serialization predecessors: E10, E01.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/rendering/SelectionRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add destination/target/queued-path markers, placement legality, active subgroup rings and command acknowledgment.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/rendering/SelectionRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Produce clear warning/channel/projectile/impact/area/debuff cues for every released ability.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/rendering/SelectionRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use visibility-aware pooled VFX and an original coherent sound set; prioritise event audio and rate-limit chatter.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/rendering/SelectionRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Add separate volume controls, reduced motion/effects and ownership color/shape options.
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
- [ ] Every ability has a readable valid-target/range/cast/effect/result presentation.
- [ ] Hidden enemy spell effects do not leak privileged information.
- [ ] Reduced effects preserves tactical information; audio never drives simulation.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:browser -- feedback
- npm run assets:validate
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Use serial code-feedback, VFX-source/packing, and audio-source/packing slices; integrate manifest changes under claims.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V08: Finish desktop layout, menus, loading, and persistence
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** V07, E11, V06
**Unblocks:** V09, Q02
**Touches shared:** src/main.ts, src/rendering/HudRenderer.ts, src/rendering/InfoPanelRenderer.ts
**Exclusive files:** src/ui/Settings.ts, src/ui/Menu.ts, tests/ui/persistence.test.ts, src/ui/Layout.ts
**Write boundary:** index.html, src/main.ts, src/ui/Settings.ts, src/ui/Menu.ts, src/stats/Achievements.ts, src/scenarios/ScenarioProgress.ts, tests/ui/persistence.test.ts, src/rendering/HudRenderer.ts, src/rendering/InfoPanelRenderer.ts, src/ui/theme.ts, src/ui/Layout.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Provide a complete desktop product flow resilient to failed initialization and storage.

#### Prerequisites
- Functional prerequisite tasks: V07, E11.
- Hard shared-file serialization predecessors: V06.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: index.html plus the explicitly claimed adapters inside the write boundary.
- Change: Build Play/Practice/Settings with race/difficulty/map selection and pinned ruleset display.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: index.html plus the explicitly claimed adapters inside the write boundary.
- Change: Use standard Faster-reference skirmish economy; default Normal difficulty/Plains/fog on/speed1; hide turbo/survival/veterancy variants.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: index.html plus the explicitly claimed adapters inside the write boundary.
- Change: Support 1280x720 minimum, 1366x768/1920x1080/2560x1440, DPR1/2, HUD scale80/100/125/150 and no HUD click-through.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: index.html plus the explicitly claimed adapters inside the write boundary.
- Change: Version settings/progress/replay storage, validate reads/writes and handle quota/corruption without losing gameplay.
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
- [ ] Menu -> loading -> match -> pause -> result -> replay/retry/menu is complete.
- [ ] Failed WebGL/asset/storage/init cases recover to a usable menu.
- [ ] Unsupported small windows show resize guidance instead of overlapping controls.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run test:browser -- product-flow
- npm run test:integration -- persistence
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Split product-flow, layout/scaling, and persistence into serial slices with complete declared boundaries.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task V09: Certify art and gameplay readability
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** V08, T14, Z15
**Unblocks:** Q01
**Touches shared:** none
**Exclusive files:** tools/visual-qualification.ts, tests/showcases/roster.ts, tests/showcases/large-battles.ts, reference/visual-review.json
**Write boundary:** tools/visual-qualification.ts, tests/showcases/roster.ts, tests/showcases/large-battles.ts, reference/visual-review.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Require evidence of a coherent overhaul across the whole roster and three maps.

#### Prerequisites
- Functional prerequisite tasks: V08, T14, Z15.
- Hard shared-file serialization predecessors: none.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: tools/visual-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Capture fixed full-roster/contact-sheet/mixed-army scenes with rings/bars/spells at all quality/zoom/resolution targets.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: tools/visual-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Review silhouette, animation alignment, form distinction, terrain contrast, warnings, UI occlusion and artifact-free visuals.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: tools/visual-qualification.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Require a second visual reviewer; iterate failed assets/scenes and retain comparisons.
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
- [ ] No release placeholder, missing visual form, unreadable active spell, frame clipping, or selection obstruction remains.
- [ ] All manifest entries have reviewed provenance and cover current content hash.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run assets:validate
- npm run test:browser -- visual-qualification
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Q01: Replace cloned-grid A* with bounded reusable navigation
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** A05, M05, V09, E08, E10
**Unblocks:** Q02
**Touches shared:** src/map/Pathfinder.ts, src/systems/MovementSystem.ts
**Exclusive files:** src/map/NavigationScheduler.ts, tools/performance/navigation.ts, tests/map/navigation-budget.test.ts
**Write boundary:** src/map/Pathfinder.ts, src/map/NavigationScheduler.ts, src/systems/MovementSystem.ts, tools/performance/navigation.ts, tests/map/navigation-budget.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: NAV_NODE_EXPANSIONS_PER_TICK=8192; deterministic round-robin slices=256 nodes; expose backlog diagnostics
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Reduce measured navigation cost while preserving control correctness.

#### Prerequisites
- Functional prerequisite tasks: A05, M05, V09.
- Hard shared-file serialization predecessors: E08, E10.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Instrument baseline search count/nodes/allocations and worst command bursts.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Use reusable session-owned search scratch arrays and deterministic incremental node budget rather than cloning the grid per unit.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Cache by navigation revision/start-region/movement class and reuse only verified traversable segments; maintain per-unit legal endpoints.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/map/Pathfinder.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Schedule by command sequence/actor ID, urgent replacements superseding stale work; never use wall-clock deadlines in simulation.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Optimize only after measurements; no leader-path translation through obstacles.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] No full-grid clone on each unit path request.
- [ ] 400-unit move bursts acknowledge within latency gate and navigate legally.
- [ ] Deterministic scheduling produces the same replay hashes across render cadences.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run bench -- navigation
- npm run test:integration -- determinism
- npm run test:soak -- path-stress
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Q02: Enforce rendering, asset, and input performance budgets
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Q01, V02, V08
**Unblocks:** Q03
**Touches shared:** src/rendering/SpriteRenderer.ts, src/rendering/AssetLoader.ts, src/rendering/HudRenderer.ts
**Exclusive files:** tools/performance/browser.ts, tests/performance/budgets.test.ts
**Write boundary:** src/rendering/SpriteRenderer.ts, src/rendering/AssetLoader.ts, src/rendering/HudRenderer.ts, tools/performance/browser.ts, tests/performance/budgets.test.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Meet measured desktop responsiveness and memory/download limits.

#### Prerequisites
- Functional prerequisite tasks: Q01.
- Hard shared-file serialization predecessors: V02, V08.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: src/rendering/SpriteRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Measure reference integrated-GPU desktop/device/browser identity at1920x1080 and full army scenarios.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: src/rendering/SpriteRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Pool/cull/batch sprites and VFX, cap effective DPR at2, and move HUD work to changed-state updates.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: src/rendering/SpriteRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Enforce atlas<=2048 square, texture budgets high192MiB/low96MiB and essential compressed match pack<=32MiB.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: src/rendering/SpriteRenderer.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Keep menu bootstrap<=5MiB and no essential network requests after match start.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Use 400 active combat units plus workers/production; also test worst-case two200-supply Zergling armies and summons.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] P95 measured frame workload<=16.7ms and P99 presented-frame interval<=33.3ms on the documented60Hz reference; use a30-second warmup and180-second window at fixed quality/DPR1.
- [ ] P95simulation<=8ms and P95input-to-visible-feedback<=50ms; no dispatch stall>100ms.
- [ ] Budgets include all loaded UI/terrain/units/effects textures and mipmaps.
- [ ] Normal1x benchmark sustains expected simulated-time pacing with zero dropped-time/catch-up-overflow diagnostics; smoother frames cannot be achieved by slowing simulation.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run bench -- browser
- npm run assets:validate
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Q03: Run cross-browser controls, soak, and fidelity qualification
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** L
**Depends on:** Q02, E11, B05
**Unblocks:** Q04, Q05
**Touches shared:** tools/qualification.ts, reference/release-checklist.json
**Exclusive files:** tests/browser/controls.spec.ts, tests/browser/lifecycle.spec.ts, tests/soak/matches.test.ts
**Write boundary:** tests/browser/controls.spec.ts, tests/browser/lifecycle.spec.ts, tools/qualification.ts, tests/soak/matches.test.ts, reference/release-checklist.json
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 1000 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Produce a reproducible release-candidate evidence bundle.

#### Prerequisites
- Functional prerequisite tasks: Q02, E11.
- Hard shared-file serialization predecessors: B05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: tests/browser/controls.spec.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Required launch automation/native smoke: supported stable Chrome/Edge/Firefox on Windows desktop. Chromium/Firefox automated lanes are required; WebKit automation and native Safari are supplementary unless explicitly added to supported targets.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: tests/browser/controls.spec.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Run TvZ/ZvT x3maps x4difficulties x10seeds headless30-minute soak fixtures; browser20-minute full matches and20restart loops.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: tests/browser/controls.spec.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Run pinned differential mechanics/control tests, content ledger, asset checks and performance fixtures.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: tests/browser/controls.spec.ts plus the explicitly claimed adapters inside the write boundary.
- Change: Save failure replay, trace, screenshots/video, browser/hardware/version metadata and checkpoint hash.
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
- [ ] Zero P0/P1 defects, missing parity item or unexplained invariant/determinism failure.
- [ ] No leaked listeners/tickers, stale references, duplicate refunds, logical dead actors, stuck permanent queue, or unsafe terrain crossing.
- [ ] Unavailable required reference/hardware/Chrome-Edge-Firefox checks are BLOCKED. Supplementary WebKit/Safari results are labeled UNAVAILABLE without blocking the Windows-supported release.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run qualify
- npm run test:reference
- npm run test:soak
- npm run test:browser
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Q04: Add CI and prepare GitHub Pages release artifact
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** M
**Depends on:** Q03, B05
**Unblocks:** Q05
**Touches shared:** package.json
**Exclusive files:** .github/workflows/verify.yml, tools/release/build-manifest.ts
**Write boundary:** .github/workflows/verify.yml, .github/workflows/deploy.yml, package.json, vite.config.ts, README.md, tools/release/build-manifest.ts
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 500 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Make the reviewed candidate reproducibly buildable and deployable at the existing Pages base path.

#### Prerequisites
- Functional prerequisite tasks: Q03.
- Hard shared-file serialization predecessors: B05.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: .github/workflows/verify.yml plus the explicitly claimed adapters inside the write boundary.
- Change: Add pull-request type/unit/integration/content/asset/build/browser checks, nightly soak and separately provisioned reference lane.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: .github/workflows/verify.yml plus the explicitly claimed adapters inside the write boundary.
- Change: Keep /swarm-command/ asset routing and deploy only the exact tested commit/content/asset hashes.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: .github/workflows/verify.yml plus the explicitly claimed adapters inside the write boundary.
- Change: Pin reproducible toolchain/dependencies via lockfile and validated runtime versions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: .github/workflows/verify.yml plus the explicitly claimed adapters inside the write boundary.
- Change: Add accurate controls, screenshots/gameplay clip, ruleset/adaptation notes and issue-report replay instructions.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

#### Edge cases
- Publishing/pushing is a separate action from preparing this local plan/candidate; do not upload automatically.

#### NOT in scope
- Unrelated gameplay additions, multiplayer/mirrors/Protoss/campaign/editor/touch.
- Weakening the frozen ruleset, parent acceptance or certification.
- Unclaimed writes. In-scope newly discovered adapter paths require the documented reviewed boundary amendment before source edits.
- Claiming final roster/presentation parity from foundation scaffolding.

#### Acceptance criteria
- [ ] npm ci + required checks + build reproduce the candidate.
- [ ] Pages subpath loads menus/assets/replay and refresh behavior correctly.
- [ ] Reference lane cannot pass by skipping unavailable pinned-runtime checks.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run verify
- npm run build
- npm run test:browser -- production-subpath
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.

---

### Task Q05: Review release evidence and package handoff
**Parent:** SC-REVIVAL
**Status:** PENDING
**Size:** S
**Depends on:** Q04, B01, B02, Q03
**Unblocks:** none
**Touches shared:** .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/plans/GAPS.md, reference/release-checklist.json
**Exclusive files:** docs/release-notes.md
**Write boundary:** .sdlc/PROGRESS.md, .sdlc/BACKLOG.md, .sdlc/plans/GAPS.md, reference/release-checklist.json, docs/release-notes.md
**Registry allocations:**
  - component bit: none; preserve existing 13 flags
  - enum values: none; content uses B03-frozen namespaced IDs and generated runtime indexes
  - tick slot: none
  - constants: none
  - protocol fields: none
**Port offset:** base; parallel preview requires a registry claim
**Max LOC added:** 200 per implementation slice (generated assets/lockfile separately reviewed)

#### Goal
Deliver a publishable candidate with honest evidence and a durable continuation state.

#### Prerequisites
- Functional prerequisite tasks: Q04.
- Hard shared-file serialization predecessors: B01, B02, Q03.
- Read master, COORDINATION/GAPS, current diff and source evidence before editing.
- An aggregate boundary above eight files requires named serial child slices before code. Each child claims at most eight exact files and retains the parent's gate.
- Required reference evidence cannot be replaced with guesses. Unavailable required evidence is BLOCKED.

#### Changes (in execution order)

**Step 1: Establish the contract**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Independently review mechanics coverage, test quality, visuals, performance and known deviations against the approved scope.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 2: Implement primary behavior**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Fix failed gates through scoped tasks; re-run only affected suites plus required final checks.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 3: Integrate failure handling**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Produce release notes, build/artifact hashes, reproduction exports, rollback instructions and exact deployment command.
- Pattern: Master authority/interface contracts and existing TypeScript/ECS/test patterns; T/Z leaf modules use G08/C07 registration and shared G01-G07 services.
- Why: Advance this task's goal without creating a second gameplay authority.

**Step 4: Close adapter/evidence coverage**
- File: .sdlc/PROGRESS.md plus the explicitly claimed adapters inside the write boundary.
- Change: Leave unresolved external blockers explicitly open; do not label the full-parity release complete if reference certification is blocked.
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
- [ ] Every launch requirement has linked evidence and no unresolved release blocker.
- [ ] Final worktree/provenance and task statuses accurately identify completed versus outstanding work.
- [ ] User can review one concrete release candidate before any public publication.
- [ ] Existing ordinary tests and required type/build gates pass.
- [ ] Meaningful regression evidence demonstrates old failure and repaired behavior where applicable.
- [ ] The known-failure lane gives no certification credit; repaired owner cases become ordinary assertions.
- [ ] Registry allocations and all shared-file claims match COORDINATION.
- [ ] Independent review has no unresolved correctness/requirement gap; all child slices and evidence gates are complete.

#### Test plan
- npm run qualify
- git status --short
- Run narrow tests first and required fast gates afterward. Reference/browser/soak tests are required when declared.
- Persist exact outcomes and relevant replay/trace/visual artifacts.
- Missing required evidence is BLOCKED. Supplementary native/platform evidence is labeled unavailable according to master support policy.

#### Risk notes
- Preserve the shared architecture contracts and attach reproducible evidence.
- Split before exceeding code/file caps; use named capability/mechanical slices from the master. Parent completion requires every slice.
- Update the task log/progress only after verification; no source mutation is authorized merely by writing this plan.
