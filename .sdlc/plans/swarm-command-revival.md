---
kind: plan
scope: Revive Swarm Command into a complete responsive desktop Terran/Zerg RTS with verified ladder mechanics, AI skirmish, and original sprite presentation
created: 2026-10-04
updated: 2026-10-04
status: ACTIVE
execution_status: PLANNED_NOT_IMPLEMENTED
advances:
  - approved-revival-controls: Reliable selection, unit orders, state transitions, and match lifecycle
  - approved-revival-parity: Complete Terran/Zerg SC2 5.0.15 plus hotfix melee mechanics
  - approved-revival-release: Three polished original maps, opposite-race AI, sprite overhaul, and a qualified browser release
supersedes_scope:
  - port-rts-control-refinements.md
  - Swarm Command feature-complete/rts.io-pivot direction in existing BACKLOG and PROGRESS
backlog_items: [SC-REVIVAL]
task_count: 88
task_specs: [swarm-command-revival-foundation.md, swarm-command-revival-content.md, swarm-command-revival-release.md]
---

# Swarm Command revival: autonomous development roadmap

## 1. Approved target and current evidence

Build a browser RTS whose controls and mechanics are useful to StarCraft II players: responsive mouse/keyboard input, a complete Terran or Zerg economy and tech tree, readable battles, and a reliable opposite-race AI. Complete the faction mechanics and visual overhaul before calling the full release publishable. Early milestones are playable internal builds.

### Locked product decisions

| Area | Decision |
|---|---|
| Main mode | Desktop 1v1 skirmish versus AI; practice supports onboarding |
| Matchups | Human Terran vs AI Zerg; human Zerg vs AI Terran |
| Fidelity | Complete standard ladder units, buildings, research, abilities, economy, and control behavior; browser navigation/rendering need not reproduce the original engine internally |
| Reference | SC2 Legacy of the Void 5.0.15 plus the published hotfix; freeze binary/data identity and Faster-time convention |
| Economy | Standard reference economy and tech progression; no forced short-match duration |
| Visuals | Full original stylized sci-fi angled top-down 2D sprite overhaul |
| Maps | Three original 1v1 maps: Plains, Crossfire, Fortress |
| Devices | Mouse/keyboard desktop/laptop browsers; minimum supported gameplay viewport 1280x720 CSS pixels |
| Release defaults | Terran, Normal, Plains, fog enabled, reference Faster pacing at speed multiplier 1 |
| Practice | Certify the ten scenarios present in source; add controls/economy tutorial and faction tech sandbox |
| Hosting | Prepare the existing GitHub Pages deployment at /swarm-command/ |
| Deferred | Multiplayer, mirror matchups, Protoss, campaign, map editor, phone/tablet gameplay, accelerated/turbo/survival/veterancy modes |
| Validation | Automated pinned SC2 reference checks where available; unavailable checks are explicit fidelity blockers |

The scope is complete ladder mechanics for two races, not just the existing named unit list. A definition without its signature behavior, command access, research, and validation is incomplete. Optional future modes remain out of the public release menu.

### Verified planning baseline

- Working directory: C:/Users/Dave/Documents/GitHub/swarm-command.
- Toolchain observed: Node 22.20.0, npm 10.9.3.
- `npm test`: 18 files, 225 tests passed.
- `npm run build`: TypeScript and Vite passed; main output has a large-chunk warning.
- Existing stack: TypeScript strict, PixiJS 8, pixi-viewport, Vite, Vitest, hand-written TypedArray ECS, A* navigation.
- Source contains 16 Terran and 17 Zerg unit definitions, 10 maps and 10 scenarios. README/older plans disagree with current content.
- Existing uncommitted command/movement fixes and six regression tests must be preserved. One of those tests codifies terrain-ignoring direct-line fallback; deliberately replace that expectation in N02.
- No SC2 installation was found in the two usual Program Files locations. Other configured locations are not ruled out.
- This investigation ran existing tests/build and inspected source. It did not reproduce the defects in a browser or run SC2 differential tests.
- No gameplay implementation is included in this planning deliverable.

### Grounded defects and their repair owners

| Problem | Source evidence | Owner |
|---|---|---|
| Same-frame selection then order snapshots previous selection; key/mouse/modifier chronology is lost | InputProcessor.processFrame/enqueueSim; Game.loop applies selection after input processing | C01-C04 |
| Minimap directly writes AttackMove; build/UI callbacks mutate/spend outside simulation queue | Game.moveSelectedUnitsTo, build placement and production button callbacks | C04/G03 |
| Pause accumulates elapsed time; speed changes both tick interval and dt | Game.loop around lines 625-703 | E02 |
| Groups retain reusable raw EIDs; subgroup/building cycling and UI microtask filtering disagree | SelectionSystem and Game control-group callbacks | E03/C02 |
| Shift appends paths from current position, not ordered semantic actions | CommandSystem.issuePathCommand; component path helpers | E05/E06 |
| AttackMove/Patrol resume uses stale local path index; failed ground routes can cross terrain | MovementSystem around 94-137; CommandSystem direct fallback | N02/N03 |
| Builders ignore replacement orders; construction HP overwrites damage | BuildSystem | E06/G05 |
| Failed production can spend resources; UI/key/AI Zerg queues diverge | Game, CommandSystem, AISystem, ProductionSystem | G03/A01/Z01 |
| Worker deposits on path absence, infers cargo type from dead source, leaks mining assignment counts | GatherSystem | G04 |
| Ability cooldowns share weapon timestamps; target legality/fog branches are incomplete | CommandSystem, CombatSystem | G01/G02/G06 |
| Dead structures can produce/research/build during visual death delay | DeathSystem plus economy systems | E03/G03/G05 |
| Replay omits setup metadata, cannot correctly reproduce selection-dependent actions, and uses unseeded gameplay randomness | CommandRecorder, Game playback, combat/unload | E07/E11 |
| Terran AI spawns unfinished structures without builders | AISystem.aiBuildBuilding and Game.spawnBuildingAt | A01/A02 |
| Victory uses asymmetric main-base loss and delay/wave gates in presentation | GameOverRenderer.update | M05 |

### Important content gaps

Terran needs complete Orbital/Planetary/MULE mechanics, physical addons and swapping, lift/land, Bunker, nuclear manufacture/launch, correct Medivac healing, Liberator ground zones, Raven spells, and certification of every current unit/weapon/research. Zerg needs real larva/egg/concurrent production, Greater Spire, Tumors/creep, transport Overlord/Overseer utility, Lurker commands, Locusts, Broodlings, Nydus, complete burrow behavior and research. Patch-sensitive mechanics come from the frozen reference, never from memory.

## 2. Architecture and behavior contracts

### Authority boundaries

```mermaid
flowchart LR
  DOM[Ordered pointer / key / HUD events] --> Controller[Selection + interaction controller]
  Controller --> Gateway[Immutable command gateway]
  AI[AI player view + planner] --> Gateway
  Script[Scenario decision source] --> Gateway
  Gateway --> Inbox[Tick-ordered command inbox]
  Inbox --> Sim[Session-owned simulation]
  Sim --> View[Read-only state + presentation events]
  View --> Render[Pixi sprites / DOM HUD / audio]
  Inbox --> Replay[Versioned replay + outcomes]
  Replay --> Inbox
```

- Controller owns immediate selection, active subgroup, control groups, camera and targeting mode.
- Simulation owns orders, movement, target legality, combat, economy, research, abilities, identity and match outcome.
- Presentation reads state and events. It cannot mutate resources/components, spawn entities or complete an ability.
- AI and scenarios use the gateway. Privileged scripted spawning/grants are allowed only in scenario mode.
- Preserve the ECS/Pixi stack. Extract a headless seam first; migrate storage mechanically after regression coverage; complete session ownership before adding faction mechanics.

### Public/internal interfaces to establish

```ts
type PlayerId = number;
type DefinitionId = string; // frozen namespaced catalog IDs

interface EntityRef {
  id: number;
  generation: number;
}

interface MatchConfig {
  schemaVersion: 2;
  rulesetId: 'sc2-5.0.15-hotfix';
  rulesetHash: string;
  seed: number;
  mapId: 'plains' | 'crossfire' | 'fortress';
  mapVersion: string;
  playerRace: 'terran' | 'zerg';
  opponentRace: 'terran' | 'zerg';
  difficulty: 'easy' | 'normal' | 'hard' | 'brutal';
  mode: 'skirmish' | 'practice';
  scenarioId?: string;
  referenceTimebase: string;
}

interface CommandEnvelope {
  sessionId: string;
  sequence: number;
  executeTick: number;
  issuer: PlayerId;
  source: 'human' | 'ai' | 'scenario';
  actors: readonly EntityRef[];
  action: SimulationAction; // discriminated payload; no screen coords/current selection
}

interface MatchSession {
  enqueue(command: CommandEnvelope): CommandAdmission;
  step(): TickResult; // exactly 1/60 simulated second
  readState(): ReadonlyMatchState; // read-only view; do not clone all state every frame
  snapshot(): DiagnosticSnapshot; // explicit diagnostics/replay operation
  hash(): string;
  dispose(): void;
}
```

Actions include Move, AttackMove, AttackTarget, Stop, Hold, Patrol, Gather, ReturnCargo, Repair, Build, Rally, Produce, Research, Cancel, Transform/Morph, Transport and catalog-defined Ability. Costs, refunds, prerequisites, target filters, casting allocation and form behavior are catalog data. Stable job/order tokens identify cancellations; array indices do not.

Every raw input captures original chronology, source, timestamp, physical key/pointer identity, repeat, event-time modifiers, and coordinates. Resolve one event at a time. Apply local selection before resolving later commands. Capture refs/world coordinates then validate mutable ownership/liveness/capability/affordability at execution.

Army orders apply independently to eligible actors. One production/research request creates one job using a deterministic eligible producer from the captured subgroup. Abilities follow their verified allocation policy. UI and keyboard never maintain independent legality tables.

### Selection and control contract

- Standard verified SC2 profile is default; Grid and Custom are supported.
- Click/Shift/Ctrl/box/portrait and control-group combinations use pinned behavioral fixtures, including enemy/neutral inspection and mixed selections.
- Ctrl-click/double-click type selection must use the correct screen/type policy, event timing and target matching.
- Tab/Shift-Tab changes active subgroup without reducing selection or panning. Common army orders use all eligible selected units; abilities/production use active subgroup and their catalog rules.
- Enemy/neutral selection is inspection only and cannot join owned command recipients.
- One mode union owns normal play, command targeting, build menu/placement and modal states. An event is consumed once.
- Input priority: focused modal/text/settings UI; active targeting/build mode; active command card; global controls.
- Stop/Hold/queue/cancel semantics come from the command catalog. World and minimap share identical behavior; hidden targets cannot change contextual command resolution.
- Capture pointer release/cancel outside canvas and clear held inputs on blur. Discrete commands do not repeat unintentionally.
- Physical-code bindings have primary/secondary chords and context-aware collision validation. Invalid import preserves current profile.
- Grid uses QWERT / ASDFG / ZXCVB over a 5x3 command card. Browser-reserved shortcuts get explicit remapping support.
- Camera motion is time-based. Edge scroll requires gameplay hover/focus. Arrow keys pan only. Picking uses canvas bounds plus event-time camera transform.
- A development trace links input sequence -> selection version -> captured actors -> execute tick -> outcomes.

### Entity, order and economy invariants

- Entity identity is ID plus generation. Death invalidates logical participation immediately; visual death animation is a separate event/render object.
- In-place transformations/one-to-one morphs retain identity. Pair/summon production uses the reference-defined selection/group inheritance; this is frozen in B03, not left to allocator accident.
- Persistent actor, target, builder, cargo, resource, repair and effect references validate generation and ownership.
- One active semantic order per unit, plus the reference-defined maximum queued orders. Overflow reports failure. Paths are execution details with a separate capacity. Prototype fixtures may use64; release capacity must be frozen from B03 evidence, with no silent default.
- Replace/Stop/death/load/ownership changes invoke one cleanup authority. It releases mining/builder/cast/navigation commitments once.
- Combat may temporarily interrupt compatible AttackMove/Patrol intent and must resume it. It cannot overwrite queued player intent.
- Validation precedes payment. A rejected production/build/spell request does not mutate money, energy, larvae, supply or jobs.
- Production/research/morph queues use separate typed jobs. Supply uses integer half-supply units and explicit committed/reserved bookkeeping.
- Refunds and interruptions follow the particular reference mechanic. Canceling an already resolved token cannot refund again.
- Worker cargo stores resource type and amount. Deposit requires an eligible live reachable base and actual arrival.
- Construction preserves received damage. A killed unfinished structure cannot regain HP on the following tick.
- Original terrain/elevation and dynamic occupancy are separate. Building removal/landing/depletion cannot erase the terrain.
- Multiple attributes and weapon profiles replace the single Light/Armored classification; per-hit armor, bonuses, layers, upgrades and spell effects are explicit.

### Tick, pause and deterministic replay contract

The authoritative phase order is:

1. Admit/execute commands and order transitions.
2. Economy, construction, production and research.
3. Navigation activation and movement.
4. Refresh spatial data.
5. Vision/detection.
6. Combat, casts, delayed effects and morph consequences; logically invalidate lethal actors immediately.
7. Structural/lifecycle cleanup.
8. Objective/victory evaluation, statistics and event publication.
9. AI/scenario decision sources enqueue next-tick commands in live play.

Systems requiring pre-movement spatial queries use an explicitly refreshed phase view. Queries must never accidentally reuse an index built before movement/spawns. Within phases, use deterministic actor/target tie-breaks and stable iteration.

Each step advances 1/60 simulated second. Speed affects wall-time scheduling only. At most six ticks run per rendered frame; excess time is dropped with a diagnostic. Pausing/hidden tabs accumulates no elapsed debt. Hidden-tab pause requires explicit resume. Camera/inspection remains usable while paused, new simulation commands are disabled, already-admitted commands wait for resume, and active authoritative orders remain intact.

RNG streams are independent for map generation, simulation, AI planning and cosmetics. Only simulation RNG belongs in authoritative hashes. Hash canonical live state, order/jobs/effects, resources/upgrades, map occupancy/revisions, tick and simulation RNG; include navigation request queues, active search/frontier state, scheduler cursor and pending path-result delivery because they affect future motion; exclude leftover capacity bytes, view state and planner-only data.

Replay v2 records complete setup/content identities, all admitted human/AI/scenario commands, execution outcomes, periodic hashes, terminal result and final tick. Commands later rejected at execution remain recorded. Malformed/duplicate admission failures stay in diagnostics. Playback disables decision generators and submits recorded intents through ordinary validation; expected outcomes are assertions, never forced state writes. Do not record internal damage/production/order advancement a second time. Scenario objectives still evaluate normally.

Old/incompatible replays receive a clear unsupported-version message and remain preserved. Replay parsing is bounded and validated; a corrupt replay cannot blank the menu. Live AI tests remain distinct from replay determinism tests.

## 3. Dependency-aware delivery stages

The complete runnable task specifications are in the three companion documents. The machine-readable graph includes both prerequisite and shared-file serialization edges. All 88 packages are pending; no gameplay package is marked shipped by creating this plan.

| Stage | Packages | Required result |
|---|---|---|
| 0: Truth and tooling | B01-B05 | Preserved baseline, authoritative reference/evidence ledger, executable verification harness |
| 1: Controls and lifetime | E01-E04, C01-C06 | Ordered input, captured actors, coherent selection/groups, reliable pause and unified entrypoints |
| 2: Shared mechanics | E05-E06, N01-N03, G01-G07 | Semantic queues, legal navigation, transactions, worker/build/cast/effect lifecycles |
| 3: Session isolation | E07-E10 | Deterministic phases and fully session-owned simulation; in-app retry |
| 4: Complete content | G08, C07, T01-T14, Z01-Z15 | Entire pinned Terran/Zerg melee inventory certified |
| 5: Opponent/maps/replay | A01-A05, E11, M01-M05 | Legal live AI, three maps, correct outcomes and reproducible matches |
| 6: Presentation | V00-V09 | Full sprite overhaul, coherent HUD/control card, complete feedback/product flow |
| 7: Qualification | Q01-Q05 | Performance, soak, differential/browser checks, CI and publishable candidate |

### Milestone gates

**Control revival gate:** all reported P0 selection/order/pause/identity cases have failing-before/passing-after integration evidence. Twenty minutes of rapid group selection, army movement, macro commands and minimap orders cause no recipient mistakes or unwanted world writes. A playable build is available even before full parity.

**Shared engine gate:** no UI/AI alternative economy implementation; navigation cannot cross blockers; death cannot continue gameplay; worker/order/job invariants hold; headless and visible runs agree.

**Parity gate:** every frozen reference item has an implementation, command/card/hotkey access, positive/negative/lifecycle tests, AI legal-use fixture and required presentation. Certification cannot omit entries absent from old enums.

**Product gate:** all menus/loading/settings/practice/skirmish/result/replay/retry flows recover from errors; both races play full economy-to-late-game matches on three maps.

**Publishable gate:** all criteria in section 5 pass, reference evidence is available, unresolved release blockers are zero, and one exact tested candidate is ready for review.

### Execution and parallel ownership

Run the lowest-rank ready task from the graph. Check *all* dependencies, including serialization edges; source-file claims use the registry. Prefer a single engine implementer through E10. Parallel tasks are allowed only when their declared read/write boundaries do not overlap. Reference-independent art proof V00 can progress after B05. Final asset-source production is gated by V01's inventory and capacity proof. Integration into shared indexes/manifests is serialized.

A shared-file predecessor is a hard dependency, even when gameplay prerequisites would allow parallel work. No agent can casually edit Game, components, CommandSystem, MovementSystem, shared data schemas, indexes or ledger aggregation from a feature task. Request a scoped integration task when an interface change is necessary.

Default preview port is 3000. Isolated parallel preview workers reserve 3001-3003 in the registry. Start previews without auto-opening a visible external window. Test runners own their ports and shutdown.

Existing control-refinement plans are input evidence, not executable competing backlogs. Stances, extra global shortcuts and lead-path reuse are not blindly ported from rts.io. Every accepted mechanic follows the pinned reference; navigation optimization must retain legal endpoints.

### Artifact and task contract

At the start of execution, use the existing .sdlc conventions plus this planning index. The proposed vision document records the already approved decisions; no existing user-owned VISION.md is overwritten. Each task log contains baseline commit/worktree summary, exact files, source evidence, dependency checks, failing reproduction, implementation summary, commands/results, review findings, and current blockers.

Each task in companion files uses the /dev Phase 2 format: goal, prerequisites, ordered changes, edge cases, scope boundary, testable acceptance, test commands, risk notes, shared/exclusive paths, registry allocations, port offset and added-LOC limit. S/M/L limits are 200/500/1000 added code lines. Typical changes fit eight files. Generated assets and lockfiles are accounted separately and cannot hide manual source scope.

Several engine/visual packages declare aggregate boundaries larger than eight files. Their ordered integration slices are mandatory, not permission to edit dozens of files in one session. E01 slices are tick/callback facade -> command/selection/audio -> combat/ability effects -> economy/death effects; E09 is economy storage -> combat storage -> ability storage; E10 is storage/fixtures -> input/selection -> navigation/spatial -> economy systems -> combat/effects -> visibility/creep -> AI/scenarios -> render consumers -> test callers. Each child claims at most eight exact files before implementation.

For a newly discovered required adapter outside the aggregate boundary, the implementer may amend only that in-scope integration boundary: record the evidence/path/change, add its shared ownership and serialization edges, obtain independent review, then update task/graph/COORDINATION before source edits. This routine amendment needs no new product decision and cannot lower a gate or expand scope.

If a family exceeds that bound, split **before** implementing into numbered serial slices: verified data; each named mechanic in its stated order; command/UI/AI adapter closure; tests/showcase certification. Preserve all family acceptance criteria on the parent. Asset packages expand by frozen definition/form ID in catalog order, one source sheet/metadata/packed entry/review per slice. No slice can invent a new product decision or lower a gate.

Suggested continuation entrypoint: read this master, COORDINATION, GAPS, graph and the first ready task; execute that task with regression-first verification. Never launch an unconditional backlog loop that trusts old status labels or commits after failing tests.

### Reference acquisition and unresolved external dependency

Blizzard's client API supports automated data/observation/action probes, but the published protocol documentation alone does not certify complete stats, hotkeys or subtle behavior. Patch notes are incomplete deltas. B02/B03 must verify exact build and data identity, export static data, and measure behavior in reference fixtures. Modern reference availability is not inferred from old downloadable Linux packages.

If no matching runtime/data exists, continue ready control/navigation tasks and V00 art proof that do not require those facts. Later reference-dependent engine/content/asset certification stays blocked. Record affected checks as BLOCKED and keep the full-parity publication gate closed. Do not substitute a different patch, invent values, or silently accept license/account actions. Reference fixtures normalize time using the observed pinned game-speed conversion. Timing tolerance is at most one reference loop plus one browser simulation tick; numeric costs/stats/target rules are exact. Browser navigation adaptations are separately documented and tested for legality/responsiveness.

### Risk register

| Risk | Mitigation |
|---|---|
| Old tests encode old bugs | Characterization and reference expectations are distinct; deliberately replace disproven expectations with evidence |
| Broad simultaneous refactor recreates state confusion | Headless seam, regression tests, behavioral repairs, mechanical store migration, then content completion |
| Full parity quietly shrinks to current roster | Reference-first inventory and machine-enforced per-item coverage |
| Reference binary/data unavailable | Explicit external blocker; independent work continues, certification does not pass |
| Content agents add special-case mutations | Generic gateway/transactions/orders/effects and registered leaf content adapters |
| New art hides control/readability failures | Prototype proof scenes first; full-roster and mixed-army visual qualification |
| Full armies exceed assumptions | Test unit counts, fractional supply, workers, larvae, Locusts/Broodlings and VFX separately |
| Parallel work races shared files | Explicit serialization graph, file claims and one integration owner |
| Replay passes while AI stops playing | Independent seeded live-planner qualification |
| Static browser build loads incorrectly under Pages | Real production-subpath fixture and asset/reload checks |

## 4. Presentation and full-content certification

G08 bootstraps the content factory/root/race registries, legal-action adapters and family test/showcase discovery. C07 establishes generic action/card/hotkey integration before T/Z leaf modules. V06 polishes that existing model rather than introducing it late.

### Content ledger

Every item uses these status columns: reference identity/evidence; definition; runtime behavior; public action access; Standard/Grid/Custom bindings; AI legal-use fixture; tests; art/audio requirement; verified/partial/missing/blocked. A tested spawn/attack does not certify a spellcaster, morph, transport, summon or production structure.

Terran families are SCV; CC/Orbital/Planetary/MULE; structures/Bunker/lift-land; physical addons; infantry/Reaper; Ghost/nuclear; Hellion/Hellbat/Tank; Mine/Cyclone; Thor/Viking; Medivac; Banshee/Liberator; Raven; Battlecruiser; complete research.

Zerg families are larvae/eggs; Drone/structure upgrades; creep/Tumors; Overlord/Overseer/transport/Changeling; Queen; Ling/Baneling; Roach/Ravager; Hydra/Lurker; Infestor/Viper; Mutalisk/Corruptor/Brood Lord/Broodlings; Swarm Host/Locusts; Ultralisk/full burrow roster; crawler modes; Nydus; complete research.

The frozen catalog controls current ability membership. Do not invent a standalone nuclear silo, retain obsolete SiegeTech, use Spire for Brood Lord when Greater Spire is required, or certify a nominal Swarm Host without Locusts.

### Art and UI contracts

- Original stylized sci-fi 2D sprites with eight facings for mobile units, coherent lighting/scale/pivots, and faction silhouettes.
- Idle/move/attack/death plus required transform/burrow/morph/cast/landing states. Construction/complete/damaged/destroyed building states and eligible flight/addon/uprooted variants.
- Animation communicates simulation events; animation never determines damage, cooldown, or job completion.
- Production atlas resolution/frame contract: high-quality mobile frames64px standard/128px large; building frames128px standard/256px large; idle1, move4, attack3, death4 frames with8 facings where applicable. Required transitions get4 frames initially. Low quality uses half-resolution atlases. V01 validates the complete catalog projection, frame alignment and readability before mass production; refinements must stay within budgets and pass review.
- Atlas manifest contains asset/ruleset versions, hashes, dimensions/bytes, form IDs, pivots/ground anchors, ownership masks, frame/direction mappings, portraits/icons and reviewed provenance.
- Match-required assets load before play with progress/retry. Missing release visuals are an error, not a silent procedural placeholder.
- HUD: top economy/time; bottom-left minimap; middle selection/jobs; bottom-right 5x3 action card; group strip above panels. Compact layout preserves targets >=32 CSS pixels.
- Tooltip/status comes from the shared action model: binding, cost, prerequisites, cooldown, range and disabled reason.
- Team identity uses shape/outline as well as color. Tactical spell area/detection/channel information survives reduced effects.
- Headless/render-enabled state hashes stay identical. Visual RNG never consumes gameplay randomness.
- Keep source sheets and provenance versioned; packing is reproducible. Proof scenes are reviewed before mass asset production.

## 5. Verification, release evidence and defaults

### Required test matrix

| Area | Cases |
|---|---|
| Input ordering | Select->order, recall->order, click->Stop/cast, modifiers released before frame, rapid mixed events, repeat, text focus |
| Selection/groups | Shift/Ctrl/type/portrait/box, stable subgroup membership, dead/reused refs, morph inheritance, enemy inspection, double-tap center |
| Pointer/camera | Release outside canvas, drag into HUD, blur with Shift held, resize during drag, event-time pan/zoom, DPR1/2 and 30/60/144Hz |
| Orders | Replace/append/Stop/Hold, queued move/attack/gather/build/cast/transport, overflow, target death/ownership/visibility changes |
| Navigation | Walls/corners, unreachable endpoints, narrow ramps, exact overlap, large footprints, mixed air/ground, cliff/burrow, dynamic buildings |
| Economy | UI/key/AI equivalence, zero larva, missing tech/addon, full queues, supply reservations, parallel jobs, dead producer, cancel once |
| Workers/buildings | Cargo type, source depletion, unreachable/destroyed drop-off, Stop/death/load mining cleanup, builder replace/resume/assist, received damage |
| Combat/effects | All weapons/layers/attributes, per-hit armor/upgrades, spell costs/cooldowns/channel interruption, fog/detection, transport/summons |
| Match lifecycle | Initialization failure, pause/background/speed/countdown, correct elimination/draw/surrender, retries and disposal |
| Replay | Non-default setup, human+AI+scenario intents, execution rejection, quiet end segment, incompatible/corrupt input, hash checkpoints |
| AI | Legal openings/tech branches, economy recovery, one army intent owner, no omniscience/free costs, independent live-plan tests |
| Content/art | Complete frozen inventory/forms/actions/research, command access, sprites/animations/portraits/icons, readability scenes |
| Maps/scenarios | Three original maps, spawn symmetry, all worker/tech paths, ten scenarios/tutorial/sandbox pass/fail/retry |
| Storage | Missing/corrupt/old settings/progress, quota failure, unsupported replay versions preserve menu |

### Measured release budgets

These are target budgets, not claims about the current game:

- Reference device: record an available desktop integrated-GPU machine and browser/GPU/driver/OS identity in B05; standard quality at 1920x1080, effective DPR <=2.
- On a documented60Hz reference with a30-second warmup and180-second capture at standard quality/DPR1: P95 measured frame work <=16.7ms and P99 presented-frame interval <=33.3ms. Report rAF intervals separately; scheduling noise is not the same metric as CPU/GPU work.
- Normal1x qualification sustains expected simulated-time pacing with zero dropped-time/catch-up-overflow diagnostics; frame targets cannot be met by slowing the game.
- P95 simulation step <=8ms; P95 input-to-visible acknowledgment <=50ms; no command-dispatch stall >100ms.
- Test 400 active combat units plus economy/production; separately test two 200-supply Zergling-heavy armies and worst-case temporary summons. Supply is not entity count.
- Atlas dimension <=2048x2048; decoded textures <=192MiB high /96MiB low, including mipmaps and all loaded terrain/UI/VFX.
- Compressed essential match pack <=32MiB; menu bootstrap <=5MiB. No essential network fetch during play.
- Navigation uses deterministic incremental budget: 8192 node expansions/tick, round-robin slices of 256; latency/backlog is measured and exposed. Changes to budget require evidence and registry update, not wall-clock nondeterministic scheduling.
- Headless soak: TvZ/ZvT x three maps x four difficulties x ten fixed seeds, 30 simulated minutes each.
- Browser soak: representative 20-minute matches, large battles and 20 restart loops.
- Required launch targets: stable Chrome, Edge and Firefox on Windows desktop; Chromium/Firefox automated lanes and native smoke for those supported targets are required. WebKit automation and native Safari/macOS evidence are supplementary. Unavailable supplementary platforms do not block this supported release and are never labeled passed.
- Release qualification has zero P0/P1, unimplemented reference item, unexplained invariant failure, or unverified required fidelity check.

### Commands and evidence artifacts

B05 establishes these commands before later tasks consume them:

`npm run test:known-failures`, `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run test:reference`, `npm run test:browser`, `npm run test:ai`, `npm run test:soak`, `npm run content:check`, `npm run maps:validate`, `npm run assets:validate`, `npm run assets:preview`, `npm run bench`, `npm run reference:probe`, `npm run reference:validate`, `npm run verify`, `npm run qualify`, `npm run build`.

B04/B05 define a strict expected-failure lane: an audited reproduction must fail for its named reason and owning pending task. It receives no certification credit. Unexpected pass, unrelated error, or an expected failure owned by a completed task fails verification; the fixing task converts it to an ordinary assertion. Normal unit/fast gates remain green during the staged revival.

Fast gates run on each task/PR. Soak/reference/performance qualification runs at relevant milestones and before release. A suite must exit nonzero for required blocked evidence; skipped tests never count toward certification. Avoid rerunning all expensive tests when only a small artifact changes.

A task report attaches commands/results and failing-before/passing-after evidence. A release report includes exact commit, ruleset/map/asset hashes, complete ledger, native/browser identities, frame/input measurements, screenshots/video, soak results, failure reproducers, known adaptations and rollback/deploy instructions.

Prepare the publishable build locally and the exact existing Pages workflow. Public push/deployment is a separate explicitly authorized action after the candidate is reviewable.

### Authoritative reference links

- Pinned balance release: https://news.blizzard.com/en-us/article/24225313/starcraft-ii-5-0-15-patch-notes
- Pinned hotfix: https://news.blizzard.com/en-us/article/24240447/starcraft-ii-5-0-15-hotfix-patch-notes
- SC2 client protocol and availability: https://github.com/Blizzard/s2client-proto
- SC2 protocol version/data selection: https://github.com/Blizzard/s2client-proto/blob/master/docs/protocol.md
- Unit data API: https://blizzard.github.io/s2client-api/structsc2_1_1_unit_type_data.html
- Basic controls: https://news.blizzard.com/en-us/article/6640645/game-guide-simplified-controls
- Special controls: https://news.blizzard.com/en-us/article/4552955/game-guide-special-control
- Browser test configuration: https://playwright.dev/docs/test-configuration
- Browser support/installation: https://playwright.dev/docs/browsers
- Vitest DOM environments: https://vitest.dev/guide/environment.html

Planning metadata and interface-boundary artifacts are saved now; all gameplay implementation tasks remain pending. No SC2 reference or browser certification has been claimed.

Sources define verification inputs. They do not establish that this prototype already satisfies any release claim.
