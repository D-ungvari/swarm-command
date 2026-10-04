---
kind: coordination
created: 2026-10-04
updated: 2026-10-04
scope: Swarm Command revival
status: PLANNING_REGISTRY
---

# Revival coordination registry

## 1. Authority and claims

The revival master and graph are authoritative. B01, B04, B05, E01-E05, and V00 are COMPLETE; B02 is externally blocked and 79 packages remain pending. This registry is available before B05 or reference-dependent work starts. B01 reconciled it with execution claims; B03 populates actual reference allocations. Prior rts.io/stance/lead-path plans do not allocate new behavior in this repository.

One agent owns engine integration through E10. Shared paths serialize according to graph edges. Claims must identify exact child files for aggregate packages; maximum8 files and200/500/1000 added code lines per S/M/L implementation slice. Generated raster outputs and lockfiles are separately counted/reviewed. A parent cannot complete while any child is pending.

A discovered in-scope adapter outside the recorded aggregate boundary may be added after evidence/path/change is written, shared ownership/dependencies are updated, and an independent reviewer approves the boundary amendment. This is an implementation allocation, not authority to change product scope or fidelity.

## 2. Component capacity

Keep the13 existing component bits: POSITION, VELOCITY, HEALTH, ATTACK, MOVEMENT, SELECTABLE, RENDERABLE, UNIT_TYPE, ABILITY, RESOURCE, WORKER, BUILDING, SUPPLY. No revival package allocates new component bits. Existing32-bit mask limit remains. New state lives in explicit session-owned arrays/records under current masks.

Current MAX_ENTITIES=4096 remains until measured qualification demonstrates a reason to change it. Logical death is immediate; death visuals are separate. Allocation exhaustion must reject/defer safely without charging an impossible job or corrupting the allocator. EntityRef generation invalidates stale identity on disposal/reuse.

## 3. Definition/action identity

Existing enum numbers remain valid during compatibility migration. New full-content identity uses B03-frozen namespaced string IDs plus a deterministic versioned runtime-index mapping. Do not allocate ad hoc enum values, collide research with unit IDs, or derive release coverage from the current enum. B03 records complete forms/summons/actions/upgrades and evidence. No frozen numerical balance value is invented by this registry.

C04a appends command-envelope action IDs `Research=47`, `Addon=48`, and `BuildingUpgrade=49`; existing command values 0–46 are frozen and unchanged. These are simulation command IDs, not content-definition IDs.

PlayerId is separate from race even though release allows cross-race matches only. One-to-one forms retain EntityRef. Reference-defined pair/summon inheritance is explicit.

## 4. Tick slots

1 commands/order transitions ->2 economy/build/production/research ->3 navigation/movement ->4 spatial refresh ->5 vision/detection ->6 combat/casts/effects/morph ->7 lifecycle cleanup ->8 outcomes/stats/events ->9 live AI/scenario next-tick decisions.

Logical lethal invalidation happens immediately in phase6. Pre-movement spatial consumers use an explicit refreshed phase view. E07 applies this schedule to production code and tests.

## 5. Engineering constants and ruleset values

| Name | Allocation | Owner |
|---|---|---|
| SIM_DT |1/60 simulated second | E02 |
| MAX_CATCHUP_TICKS |6; overflow diagnostic/drop, zero drops in standard qualification | E02 |
| Order queue capacity | Reference-derived B03 value; prototype fixtures64 only, no certified release fallback | B03/E05 |
| DOUBLE_CLICK_MS |300 as browser interaction threshold | C03 |
| DOUBLE_CLICK_DISTANCE_CSS_PX |6 as browser interaction threshold | C03 |
| EDGE_SCROLL_ZONE |20CSS px; preserve current setting | C06 |
| Camera default speed |720CSS px/s at zoom1, replacing12px/frame at60Hz | C06 |
| NAV_NODE_EXPANSIONS_PER_TICK |8192 deterministic expansions | Q01 |
| NAV_SEARCH_SLICE |256 nodes; deterministic round robin | Q01 |
| Supported minimum viewport |1280x720CSS px | V08 |
| Atlas dimension |2048x2048max | V01/Q02 |
| Decoded texture budget |192MiBhigh/96MiBlow incl mipmaps | V01/Q02 |
| Essential compressed match/menu |32MiBmatch/5MiBmenu | V01/Q02 |
| Standard art frames | mobile64px, large128px; building128/large256; low half resolution | V00/V01 |
| Standard animation frames | idle1/move4/attack3/death4,8facings where applicable; transition4initially | V00/V01 |
| AI action budgets |30/80/180/400 canonical decisions/minute | A04 |

Stats/costs/times/research/refunds/weapon attributes/queue semantics/SC2 hotkeys are reference data, not engineering guesses. Measured adaptations are recorded separately and cannot hide omitted ladder mechanics.

## 6. Serial migration slices

- E01: E01a tick/callback facade; E01b command/selection/audio event bridge; E01c combat/ability events; E01d economy/death events. Exact per-slice paths and order are in the graph; each child is at most six files.
- E09: economy/job/cargo storage; combat/target storage; ability/effect storage.
- E10: core store/session/fixtures; input/selection/controller; navigation/spatial; economy systems; combat/ability/effects; fog/creep/detection; AI/scenarios; renderer/view consumers; test callers. Remove temporary singleton binding only after all consumers and hash equivalence checks pass.
- C04: C04a command contract/admission; C04b authoritative simulation effects/results; C04c player entrypoints/feedback. Exact paths and serial edges are in the graph; C04b's building factory is optional and BuildPlace rejects when it is unavailable.
- V07: command-feedback code; spellVFX sources/packing; sound sources/packing.
- V08: product flows; HUD layout/scaling; storage/persistence.
- T/Z: verified data, each named mechanic in order, generic adapter integration, reference/showcase certification. Each child inherits the complete family's gate.
- V03/V04/V05: deterministic definition/form order; one source sheet/metadata/atlas entry/review per bounded asset slice.

## 7. Interface versions

CommandEnvelope contains sessionId, issuer, source, sequence, executeTick, EntityRef actor snapshots and a typed action. Admission and execution outcomes are distinct. Cancel identifies a stable order/job token.

Replayv2 pins complete config/ruleset/map/asset/content identities, all admitted external commands including later execution rejections, expected per-actor outcomes, checkpoints, end tick and result. Expected outcomes are assertions. Playback disables decision generation; it never replays internal consequences twice.

Hashes include authoritative simulation and incremental navigation scheduler/search progress. AI planner-only state, camera, selection, cosmetics and timing are excluded. Map/simulation/planner/cosmetic RNG are independent.

Asset manifest schema1 pins reviewed form/animation/direction/frame/pivot/mask/portrait/icon entries and atlas hashes/bytes. C07 supplies shared action model; G08 supplies content and legal-action registration before faction leaf tasks.

## 8. Preview ports

Base3000; claimed parallel previews3001-3003. Use loopback and avoid visible auto-open windows. Independent worker previews require isolated processes and teardown; never share mutable simulation state.

## 9. Measurement and release

Use a documented60Hz integrated-GPU reference,30s warmup/180s capture, standard quality/DPR1. P95frame work<=16.7ms, P99presented interval<=33.3ms, P95simulation<=8ms, P95input feedback<=50ms and no dispatch stall>100ms. Standard1x pacing has zero discarded elapsed-time diagnostics. Test400combat units plus economy and separate Zergling/summon worst cases.

Required launch browsers: native stableChrome/Edge/Firefox on Windows, with required Chromium/Firefox automation. WebKit/nativeSafari evidence is supplementary. Required missing evidence is BLOCKED; supplementary missing evidence is UNAVAILABLE.

## 10. Aggregate file ownership

Exact shared-path ordering is recorded in the graph. This table lists aggregate packages; implementation child claims must narrow it before edits.

| Path | Packages in serialized order |
|---|---|
| .sdlc/PROGRESS.md | B01 -> B05 -> B02 -> Q05 |
| .sdlc/BACKLOG.md | B01 -> B05 -> B02 -> Q05 |
| .sdlc/plans/COORDINATION.md | B01 -> B03 |
| .sdlc/plans/GAPS.md | B01 -> B02 -> Q05 |
| tests/integration/input-ordering.test.ts | B04 -> E02b -> C01 |
| tests/integration/lifecycle.test.ts | B04 -> E03a -> C02 |
| tests/integration/simulation.test.ts | E01 -> E03b -> E04a -> E04b -> E04c |
| tests/integration/commands.test.ts | E04a -> E04b -> C04a -> C04b -> E05b |
| tests/integration/economy-entrypoints.test.ts | B04 -> C04c |
| tests/integration/harness.ts | B05 -> E01a -> E02b -> C03 -> C06 -> E05b -> E06b |
| tests/integration/order-lifecycle.test.ts | E06b |
| tests/browser/harness.ts | B05 -> E02c |
| tests/fixtures/revival.ts | B04 -> B05 -> E01 |
| reference/implementation-ledger.json | B04 -> E03a -> C01 |
| tools/validate-content.ts | B04 -> C01 |
| package.json | B05 -> Q04 |
| tools/verify.ts | B05 -> B02 -> V00 (B02 ownership is already committed; V00 adds a proof-only route without depending on B02's blocked reference acquisition) |
| tests/helpers.ts | B05b -> E05a -> E10 |
| tests/systems/AISystem.test.ts | B05b -> E10 |
| tests/systems/DeathSystem.test.ts | B05b -> E10 |
| tests/systems/FogElevation.test.ts | B05b -> E10 |
| tests/systems/ProductionSystem.test.ts | B05b -> E10 |
| tests/systems/UpgradeSystem.test.ts | B05b -> E10 |
| src/Game.ts | E01 -> E02 -> E04a -> C01 -> C02 -> C03 -> C04a -> C04b -> C04c -> C06 -> E05a -> E10 |
| src/simulation/Simulation.ts | E01 -> E03b -> E04a -> C04b -> E05a -> E07 -> E08 -> E09 -> E10 |
| src/audio/SoundManager.ts | E01 -> V07 |
| src/systems/GatherSystem.ts | E01 -> E06a -> G04 -> E09 -> E10 |
| src/input/CommandQueue.ts | E04a -> C04a |
| src/systems/CommandSystem.ts | E01 -> E04a -> C04b -> E05a -> E06a -> N02 -> G03 -> G06 -> E07 -> E10 |
| src/systems/SelectionSystem.ts | E01 -> E03a -> C01 -> C02 -> E10 |
| src/systems/CombatSystem.ts | E01 -> N02 -> G01 -> G02 -> E07 -> E09 -> E10 |
| src/systems/AbilitySystem.ts | E01 -> E06a -> G06 -> G07 -> E09 -> E10 |
| src/systems/ProductionSystem.ts | E01 -> G03 -> E09 -> E10 |
| src/systems/DeathSystem.ts | E01 -> E03a -> N01 -> E10 |
| src/input/InputManager.ts | E02 -> C01 -> C03 |
| src/ecs/world.ts | E03a -> E08 |
| src/ecs/components.ts | E03b -> G02 -> G04 -> G06 -> E08 -> E09 -> E10 |
| src/ecs/EntityLifecycle.ts | E03a -> E06a -> G07 |
| src/simulation/Commands.ts | E04a -> C04a -> A01 |
| src/simulation/CommandGateway.ts | E04a -> C04a |
| src/input/InputProcessor.ts | E02 -> E04a -> C01 -> C02 -> C03 -> C04c -> C05 -> E10 -> C07 |
| src/rendering/TouchCommandBar.ts | E02a -> C01 |
| src/rendering/ModeIndicatorRenderer.ts | E02d -> V07 |
| src/input/SelectionController.ts | C02 -> E10 |
| src/rendering/ControlGroupRenderer.ts | C02 -> V06 |
| tests/systems/SelectionSystem.test.ts | C02 -> E10 |
| src/rendering/MinimapRenderer.ts | C04c -> E10 |
| src/rendering/InfoPanelRenderer.ts | C02 -> C04c -> E10 -> C07 -> V06 -> V08 |
| src/rendering/BuildMenuRenderer.ts | C04c -> C07 -> V06 |
| src/input/CameraController.ts | C06 -> E10 |
| src/simulation/Orders.ts | E05a -> N03 -> G04 -> E10 |
| src/systems/MovementSystem.ts | E05a -> N03 -> G07 -> E08 -> E10 -> Q01 |
| tests/systems/UnitCommanding.test.ts | N02 -> E10 |
| src/simulation/OrderTransitions.ts | E06a -> G05 -> E10 |
| src/systems/BuildSystem.ts | E06a -> N01 -> G05 -> E09 -> E10 |
| src/map/MapData.ts | N01 -> E10 -> M01 |
| src/map/NavigationGrid.ts | N01 -> N03 |
| src/map/Pathfinder.ts | N01 -> N02 -> E08 -> Q01 |
| src/map/NavigationRequests.ts | N02 -> E08 |
| assets/source/style-guide.md | V00 -> V01 |
| assets/proof/ | V00 -> V01 |
| src/types.ts | G01 -> G03 -> E09 |
| tests/systems/CombatSystem.damage-types.test.ts | G01 -> E10 |
| src/systems/FogSystem.ts | G02 -> E10 |
| src/systems/DetectionSystem.ts | G02 -> E10 |
| src/simulation/EconomyTransactions.ts | G03 -> G05 -> E10 |
| src/systems/UpgradeSystem.ts | G03 -> E09 -> E10 |
| src/ecs/queries.ts | G04 -> E10 |
| src/systems/MorphSystem.ts | E06a -> G05 -> E09 -> E10 |
| src/simulation/Abilities.ts | G06 -> E10 |
| src/simulation/StateHash.ts | E07 -> E11 |
| src/ecs/SpatialHash.ts | E07 -> E10 |
| src/ecs/ComponentStore.ts | E08 -> E09 -> E10 |
| tests/integration/session-storage.test.ts | E08 -> E09 |
| src/simulation/MatchSession.ts | E10 -> G08 |
| src/main.ts | E10 -> E11 -> V08 |
| src/systems/AISystem.ts | E03a -> E10 -> A01 -> A02 -> A03 -> A04 |
| src/rendering/GameOverRenderer.ts | E10 -> M05 |
| src/rendering/UnitRenderer.ts | E03a -> E10 -> V02 |
| src/rendering/WaypointRenderer.ts | E10 -> V07 |
| src/content/terran/index.ts | G08 -> T01 -> T02 -> T03 -> T04 -> T05 -> T06 -> T07 -> T08 -> T09 -> T10 -> T11 -> T12 -> T13 -> T14 |
| src/content/zerg/index.ts | G08 -> Z01 -> Z02 -> Z03 -> Z04 -> Z05 -> Z06 -> Z07 -> Z08 -> Z09 -> Z10 -> Z11 -> Z12 -> Z13 -> Z14 -> Z15 |
| src/ai/LegalActions.ts | G08 -> C07 |
| src/ui/ActionCatalog.ts | C07 -> V06 |
| src/scenarios/ScenarioManager.ts | A01 -> M05 |
| src/rendering/SpriteRenderer.ts | V02 -> Q02 |
| src/rendering/AssetLoader.ts | V02 -> Q02 |
| src/rendering/HudRenderer.ts | V06 -> V08 -> Q02 |
| src/ai/build-orders.ts | A02 -> A03 |
| reference/release-checklist.json | Q03 -> Q05 |

## 11. Change log

- 2026-10-04: Initial reviewed revival planning registry; no gameplay implementation or reference certification.
