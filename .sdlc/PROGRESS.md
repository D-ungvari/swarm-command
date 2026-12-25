# Progress

## v2 Revamp (2026-12-24, branch `master-0ubde1`)

Implemented: 3D renderer and models, new console, control groups and camera saves, unit bodies, SC2 stat pass, AI economy rework, build order coach, start screen. See the checklist in `PLAN.md`.

- Evidence: typecheck PASS (source and tests); `vitest` 529 passed, no TODO; `test:integration` 87 passed; `npm run build` PASS; Chromium production smoke 3 of 3. Headless matches of 9 to 10 minutes for both AI races. Simulation cost: 0.8 ms per tick with 216 units fighting.
- Not verified: frame rate on a real GPU (only software rendering was available), Firefox.
- The aggregate `test:integration` lane has no TODO cases left. The B02 and E06 notes below are unchanged.
- Added since: Orbital Command and MULE, Bunker, creep tumors, model LODs, abilities of the Widow Mine, Lurker, Swarm Host, Brood Lord, Liberator and Raven, Tech Lab research beside production, SC2 armour tags, Medivac energy, an AI that researches and techs at real cost, menu loads without the engine, Planetary Fortress, Grid hotkeys, hotkey drill, control report, worker transfers between bases, a new interface (race-themed console, tooltips that explain, idle buttons, pause menu, options, map previews, new end screens).
- Test and improve loop: hotkey import, Queen inject reach, "Watch AI vs AI", computer player on real orders, one routing function, a right-click on a Refinery that reaches the Refinery and not the geyser under it. Reports of confused units in six 12-minute matches fell from about 110 to under 10; twelve full matches at levels 2 and 3 all ended with a winner after 11 to 20 minutes.
- Evidence for that: typecheck PASS; `vitest` 568 passed; `test:integration` 97 passed; build PASS; Chromium production smoke 3 of 3.
- Known: Terran won all twelve of those matches. Siege Tanks still get stuck now and then in gaps between structures, since paths ignore how wide a unit is.
- Next: strength of the computer Zerg, performance on real hardware, playtest AI difficulty.

- Audio upgrade: effects, unit voices and announcers are in the game, with volume groups and subtitles. Evidence: typecheck PASS; `vitest` 641 passed; a 14-minute computer match asked for no sound that doesn't exist; Chromium played the greeting, selection and order lines for both races. Not verified by ear in a match.
- Lift-off, landing, add-ons that stay behind and change hands, crawlers that uproot and root; the computer Terran saves falling and mined-out buildings. Evidence: typecheck PASS; `vitest` 785 passed; four 12-minute computer matches show the same kinds of confusion as before, and in 19-minute ones buildings lift off and land again. Not done: a Command Center that carries SCVs, an add-on ordered from the air, computer Zerg that moves its crawlers.
- Structure footprints as in StarCraft II, with solid add-ons, 3x3 geysers, room round minerals and gas, lanes in the computer's bases and models that fill their ground. Evidence: typecheck PASS; `vitest` 880 passed; `test:integration` 97 passed; 12 computer matches of 12 minutes before and after, both with the movement fixes: supply at 5:00 Terran 51.2 and 50.7, Zerg 56.9 and 57.9; at 10:00 Terran 97.2 and 106.3, Zerg 117.9 and 115.7; 20 and 14 confused units, none stuck. Open: see the plan.
- Model rework paused; see `.sdlc/model-wip/README.md`.

## Every upgrade of Terran and Zerg
All 40 upgrades of StarCraft II stand in `data/upgrades.ts` with Blizzard's prices, times, requirements and effects (UpgradeData, AbilData and RequirementData of patch 5.0.16, with the changes of 5.0.17 from its notes; pinned in `tests/data/Upgrades.test.ts`). New are 26: Ship Weapons, Hi-Sec Auto Tracking, Neosteel Armor, the research of Factory, Starport, Ghost Academy and Fusion Core, Flyer Attacks and Carapace, Burrow, Pneumatized Carapace, and those of Baneling Nest, Roach Warren, Lurker Den, Infestation Pit and Ultralisk Cavern.
- Corrected: Vehicle Weapons no longer help ships, nor Ground Carapace flyers and structures, nor Infantry Armor structures. Each weapon gains per level what the data says, and workers, Widow Mines and Auto-Turrets gain nothing.
- Locked until researched: cloaking of Ghosts and Banshees, Yamato Cannon, Interference Matrix, Neural Parasite, and Burrow for all Zerg ground units but Lurkers. Drills start with the research their tips call for, Stimpack included.
- Research can wait in a queue of five, paid in advance and refunded when cancelled. Hatcheries research beside their larvae, but not beside a Queen.
- Hellions, Vikings and Thors take a moment to change shape, less with Smart Servos. A Widow Mine lies open while it reloads until Drilling Claws are done.
- Not done: Overlords that carry units, Microbial Shroud and Nanomuscular Swell (their abilities are missing), Hellbats only with an Armory, and Ultralisks with Anabolic Synthesis are still faster on creep than off it, which StarCraft II evens out.

## Current Phase
BLOCKED — E06 parent awaits exact B02/B03 reference evidence for morph inheritance.

## Current Work Item
E06 — Centralize order cancellation and reference cleanup.

## Context for Next Session
- E06a and E06b are implemented, validated, and independently reviewed PASS. The parent remains BLOCKED because ledger-driven morph inheritance requires the exact reference evidence that B02 has not acquired; do not infer it.
- E06 added a per-world relationship authority, generation-checked worker/builder/cargo/channel links, exact-once mining reservation release, builder interruption cleanup, final-load deposit preservation, and lifecycle regressions.
- Evidence: `npm test` PASS (339 passed, 7 TODO); typecheck PASS; build PASS; registered integration executes 85 passing cases and remains BLOCKED by 7 unrelated TODOs; known-failure lane reports no active exact reproductions and zero certification credit; independent review PASS. 2026-10-05 `reference:probe` reconfirmed `BLOCKED_NO_INSTALL`; probe self-test PASS.
- Preserve existing local user changes in `src/systems/CombatSystem.ts`, `tests/integration/input-ordering.test.ts`, `artifacts/`, and `debug.log`.
- No other task is ready while B02 and E06 remain blocked. Resume when exact authorized 5.0.15 hotfix build/data identity is available, complete B02/B03 evidence, then revisit E06.

## Completed
- E06a cancellation/reference adapters and E06b lifecycle regressions — current checkpoint.
- E06 boundary amendment and independent review — `74732eb`.
- E05 semantic order queues and integration regressions — `65429cb`, `46397b2`.
## Current Dev Session — Revival implementation (2026-10-04)

IN PROGRESS — Revival roadmap committed. B01 baseline/provenance, B04 failure fixtures/content ledger, B05 reproducible verification/browser infrastructure, and E01 headless simulation seam are complete. B02 reference discovery is implemented but BLOCKED because no authorized exact-version client is installed and hotfix identity is not pinned.

Baseline validation on Node v22.20.0 / npm 10.9.3: `npm test` PASS (225 tests); `npm run build` PASS (Vite production bundle; existing large-chunk advisory). Commit `bd04e72` preserves the roadmap, prior unit-commanding fixes, and regression tests. B04 validation: `npm test` PASS (229 tests; 13 pending cases), `npm run build` PASS, known-failure lane PASS (C01/E03 reproduced; zero credit), ledger validator reports 11 tracked requirements and 7 known source gaps; exhaustive inventory waits for B02/B03. B05 validation: full typecheck PASS; `npm test` PASS (229 passed, 13 TODO); build PASS; content and exact-known-failure checks PASS; integration/verify correctly BLOCKED on 13 pending integration cases. Production-subpath Chromium smoke PASS (2 tests); Firefox headless startup timed out and is explicitly BLOCKED. `qualify` reports future reference/browser/AI/soak/map/asset/performance gates BLOCKED until their roadmap dependencies complete. B05 commits: `3f3ab08` (B05a infrastructure), `fa979b4` (B05b type-fixture closure), and `f68d198` (task closeout).

B02 validation: `npm run reference:probe -- --self-test` PASS (protobuf ping decoding, wrong-patch rejection, unpinned/exact hotfix checks); `npm run reference:probe` reports `BLOCKED_NO_INSTALL`. No candidate version is certified. Typecheck, unit tests, and production build pass. The full runtime/data/protocol identity remains external; see log 017.

E01 validation: `npm run typecheck` PASS; `npm test` PASS (240 passed, 13 TODO); `npm run build` PASS; `npm run test:known-failures` PASS with two exact reproductions and zero qualification credit; E01 integration scenarios PASS (9), while aggregate `npm run test:integration` remains BLOCKED by 13 existing TODO cases. Independent review found and drove a fix for damage stats being derived from lossy cosmetic event retention. Simulation now accumulates tick damage before queue retention; a 600-attacker regression passes. Review PASS. Commits: `0347379` facade, `6a414ef` command/selection effects, `eb83006` combat/ability effects, `b069128` economy effects, `fa55382` death effects, `b516b9e` checkpoint, `db44a82` non-lossy damage stats.

E02 fixed-clock and pause lifecycle are complete. The clock advances at 1/60 second with bounded catch-up and speed scaling; pause/background transitions discard elapsed wall time and incomplete gestures, gate newly issued world commands (including touch/countdown paths), and require explicit resume after a hidden tab. Already-admitted orders remain queued. Review PASS after countdown admission remediation. `npm test`: 255 passed, 11 TODO, 1 skipped; typecheck/build PASS; known-failure lane PASS with two exact reproductions and zero qualification credit; Chromium and Firefox browser tests PASS (6/6 each). Aggregate integration/`npm run verify` remains BLOCKED by 11 unrelated TODO cases. Commit `52fff01` contains E02a; the E02 closeout commit records remaining coverage and roadmap status. See log 020.

E03 entity identity and logical death are complete. Generation-stamped EntityRefs prevent stale EID aliasing; logical death excludes gameplay and clears targeting, worker, cargo, AI, and control-group caches while preserving death presentation until disposal. Simulation closes logical deaths after command/combat/ability phases, including canceled construction before build progress. Review PASS. `npm test`: 266 passed, 9 TODO, 1 skipped; E03 lifecycle/simulation 21/21; typecheck/build PASS; browser PASS, Chromium and Firefox 6/6 each; known-failure lane PASS with one exact C01 reproduction and zero credit. Integration remains BLOCKED by 9 existing TODOs (37 executable cases pass). E03 ledger parity remains PARTIAL pending exact reference/public-action evidence. See log 021.

E04 canonical command envelopes and gateway are complete. Independent implementation and boundary reviews PASS. E04a production implementation (`e4064b4`), E04b command regressions (`8b22f49`), and E04c legacy-fixture correction are committed. The production queue freezes actor/target identity and intent at issue time, and the authoritative Simulation validates session, issuer, monotonic sequence, next tick, actor ownership/capability, and supported command routing before dispatch. Direct-target abilities and LoadTransport preserve generation-stamped targets; LoadTransport legacy EID data is normalized into the envelope. Producer eligibility and cancellation tokens are explicit.

E04 validation on the final tree: `npm test` PASS (285 passed, 9 TODO, 1 skipped); E04 command+simulation tests PASS (32); typecheck/build PASS; known-failure lane PASS with one exact C01 reproduction and zero credit; browser PASS (6/6 Chromium/Firefox); integration has 37 executable passes and remains BLOCKED by 9 existing TODOs. The independently reviewed boundary is split serially as E04a (7 production paths), E04b (one command-test path), and E04c (one fixture path), each under the 8-path and 1,000-line slice limits. See log 022 for the parent closeout.

Read `.sdlc/plans/swarm-command-revival.md` and the graph before implementation. B02 is BLOCKED on external exact-version reference availability. E01, E02, E03, E04, V00, C01, C02, and C03 are complete; C04 is next.

C01 is COMPLETE. InputManager buffers immutable sequence-stamped keyboard/pointer events; InputProcessor resolves them in order against current selection, modifiers, pointer identity and UI ownership. Game routes minimap and build-placement gestures through the same chronology, including pre-dispatch ownership for building hotkeys. The same-frame selection/order reproduction is an ordinary passing regression, and the ledger row is verified. Independent review PASS. `npm test`: 295 passed, 8 TODO, 1 skipped; focused input suite: 15 passed, 4 TODO; typecheck/build PASS; browser PASS (6/6 Chromium/Firefox); known-failure lane PASS with no active exact reproductions and zero certification credit. Aggregate integration has 47 executable passes and remains BLOCKED by eight pending cases. See log 023. C02 is now unblocked.

C02 is COMPLETE. Selection, group membership, subgroup focus, and camera-center requests now live in a per-world `SelectionController` using generation-stamped entity references; ECS selection flags remain a rendering projection. InputProcessor and Game command adapters snapshot only living, selectable, player-owned actors. Visible enemy and neutral actors remain inspectable without entering command snapshots or mutating building state through InfoPanel callbacks. Tab cycles subgroup focus without changing membership or moving the camera, and stale entity reuse cannot repopulate old groups. Independent implementation review PASS, including follow-up review of production/research/addon/upgrade ownership guards. `npm test`: 300 passed, 8 TODO, 1 skipped; focused selection/lifecycle/input suite: 42 passed, 4 TODO; typecheck/build PASS; browser PASS (6/6 Chromium/Firefox); known-failure lane reports no active exact reproductions and zero certification credit. Aggregate integration has 49 executable passes and remains BLOCKED by eight pending cases. See log 024. C03 is unblocked.

V00 art-direction proof: independent built-in image generation produced a development-only 4x2 contact sheet (1,774x887; 2,025,470 bytes) and a responsive scale-review page. The manifest and validator keep it explicitly non-certifying; the illustrative full-art stress case reports 6,144 frames, 512/128 MiB decoded high/low, and 144 MiB match download against 192/96/32 MiB budgets. Proof validation and preview commands pass; hostile markup, traversal paths, and invalid capacity regressions pass. Independent review PASS. `npm test`: 249 passed, 13 TODO; typecheck/build PASS; known-failure lane PASS with zero certification credit; aggregate integration BLOCKED by 13 existing TODOs. V00 is COMPLETE; B02 remains externally blocked. See log 019.

Approved direction: desktop AI skirmish; complete Terran/Zerg SC2 5.0.15 plus hotfix mechanics; TvZ/ZvT; standard economy; three original maps; full stylized sci-fi sprite overhaul. Existing uncommitted gameplay fixes remain preserved. Baseline: 225 tests and production build passed during planning. Browser/reference/performance qualification has not run.

## Prior Dev Session (preserved)
IDLE - unit-commanding-sophistication.md auto dev verification complete. `npm test` -> 225 passing.

## Historical Product Vision (superseded by revival direction)
**Two parallel products:**
1. **Swarm Command** (this repo) — SC2 Mechanics Practice Tool, feature-complete, portfolio piece
2. **rts.io** (D-ungvari/rts.io) — Multiplayer .io battle arena, original IP, 4+ factions, the active development target

## Historical Phase
PIVOT — Swarm Command is feature-complete. Active development moves to rts.io.

## What was completed (Swarm Command)
All 8 ultraplans shipped:
- **SC2 Skirmish Audit** (16 tasks): stat fixes, Extractor, tech gates, Lair/Hive, tech buildings, research, detection, elevation, morphs, Medivac, unit abilities, Vehicle Armor, missing units, polish
- **Gameplay Loop Improvements** (11 tasks): macro hotkeys, last-alert camera, multi-building select, supply block, shift-queue, worker saturation, rally points, auto-gather, watchtower, idle production, attack indicators
- **Enemy AI Overhaul** (7 tasks): build order engine, production/economy fix, composition targeting, attack intelligence, queen inject, building schedule, difficulty scaling
- **AI Resilience & Cohesion** (3 tasks): defensive structures, building rebuild, expansion defense
- **Unit Commanding Sophistication**: individual pathfinding, auto-attack, idle reset
- **Unit Visual Overhaul** (8 tasks): Carbot palette alignment across all units/buildings
- **Map Visual Overhaul** (10 tasks): procedural terrain textures, elevation, water, creep, decorations
- **UI Look and Feel** (6 tasks): design token system, panel frames, button factories, faction theming

219 tests passing. All type checks clean.

## rts.io fork status
Engine forked to D-ungvari/rts.io. Foundation complete:
- Phase 0: Headless Simulation extracted ✅
- Phase 1: WebSocket server skeleton ✅
- Phase 1.5: 4 original factions data defined ✅
- Phase 2 (partial): NodeEconomy, MatchManager, ArenaMap, HexGrid ✅
- SC2 content stripped from all systems ✅
- Systems in stripped-but-not-rebuilt state — needs full rebuild for new factions

## Historical Next Steps
Execute full-backlog-expansion.md ultraplan in the rts.io repo (17 tasks).
Start with Phase A: rebuild core systems (T1-T7) to make the game playable locally with new factions.

C03 is COMPLETE. Interaction state is represented by one per-game mode union covering normal, command targeting, build menu/placement, and modal UI. Ordered routing prevents claimed UI events and active modes from leaking into global controls or world commands; Escape/right-click cancellation and the 300 ms / 6 CSS-pixel same-source/same-target double-click contract are covered by regressions. Any event-driven mode transition clears in-flight InputProcessor gestures, and Game rejects build releases whose down edge began in another mode. Independent review PASS, including the held-pointer transition fix. `npm test`: 307 passed, 8 TODO, 1 skipped; focused targeting/input-ordering/clock: 33 passed, 4 TODO; typecheck/build PASS; browser PASS (6/6 Chromium/Firefox); known-failure lane reports no active exact reproductions and zero qualification credit. Aggregate integration has 56 executable passes and remains BLOCKED by eight declared TODO cases. See log 025. C04a is next under the reviewed 3-slice amendment in log 026.

C04a command contract/admission is COMPLETE. Appended action IDs `Research=47`, `Addon=48`, and `BuildingUpgrade=49` without changing IDs 0–46; gateway admission now captures BuildPlace and these economy actions, validates typed payloads, and revalidates actor capability at execution. Effect-level outcomes are defined for C04b. Independent review PASS. `npm test`: 309 passed, 8 TODO, 1 skipped; command-gateway suite 21/21; typecheck/build PASS. See log 027. C04b is COMPLETE. Independent review PASS after adding a busy-builder guard and same-tick duplicate-placement regression. `npm test`: 310 passed, 8 TODO, 1 skipped; focused command suite 22/22; typecheck/build PASS; known-failure lane has zero active exact reproductions and zero qualification credit. See log 029. C04c and parent C04 are COMPLETE. Player economy actions, build placement, minimap orders and abilities now enter through the command gateway; simulation outcomes produce provisional/final user feedback. Same-frame producer contention is covered by a two-click/near-full queue fallback regression. Independent review PASS. `npm test`: 314 passed, 7 TODO; focused integration: 60 passed, 7 TODO (aggregate correctly BLOCKED by those pending cases); typecheck/build PASS; browser PASS (6/6 Chromium/Firefox); known-failure lane PASS with no active exact reproductions and zero certification credit. See log 030.

C06 is COMPLETE. Added a camera adapter that converts client CSS pixels using current canvas bounds into logical viewport coordinates for selection, commands, build placement, ability previews, and minimap interaction. Edge and keyboard pan use elapsed seconds and zoom/CSS-bound compensation; edge pan requires actual canvas hover and document focus, excludes HUD/minimap points, and has no synthetic startup pointer. Wheel zoom and HUD scale are exposed through deterministic defaults and Game settings; camera listeners dispose with Game. Independent review PASS. C06 harness-boundary amendment PASS adds camera integration to the registered gate with C03 serialization. `npm test`: 323 passed, 7 TODO; focused `npm run test:integration -- camera`: 69 passed, 7 TODO (integration gate correctly BLOCKED by pending unrelated cases); typecheck/build PASS; browser PASS (6/6 Chromium/Firefox); known-failure lane has no active exact reproductions and zero certification credit. See logs 031–032. E05 is the next dependency-ready task; B02 remains externally BLOCKED, which blocks B03/C05 and later reference-dependent work.

E05 is COMPLETE. Semantic intent queues now hold stable bounded orders separately from navigation waypoints; commands replace or append intents, queued routes calculate from the then-current unit position, and attack-move/patrol intent resumes after combat. Stop clears the queue and temporary target; overflow is an explicit atomic rejection. The active session receives an explicit queue limit; development uses 64, while production fails closed until B03 supplies the certified value. E05a/E05b independent review PASS. `npm test`: 332 passed, 7 TODO; typecheck/build PASS; integration executed 78 cases successfully and is correctly BLOCKED by 7 unrelated TODOs; known-failure lane reports no active exact reproductions and zero certification credit. See logs 033-034. B02 remains externally BLOCKED, which blocks B03/C05 and later reference-dependent work.

## Stat audit against patch 5.0.17
Corrected: Thor anti-air weapons (25 +10 vs Massive every 0.91 s; 6x4 +6 vs Light every 2.14 s), Cyclone (no bonus damage), Missile Turret (12 twice), Spine Crawler (25 +5 every 1.32 s), Spore Crawler (20 +10 every 0.61 s), Planetary Fortress armour 2, Ghost is Light, Widow Mine splash 40, Steady Targeting (aimed, 130 +40, 50 energy, biological only), Fungal Growth (25 over 3 s), Caustic Spray, Afterburners, Reaper healing, larva 10.7 s, infantry and carapace upgrade costs, Hydralisk research. Weapon levels raise bonus damage where SC2 does. New Biological, Mechanical and Psionic tags.

## Computer builds and a stronger Zerg
Openings and styles moved to `data/aiPlans.ts`: Terran Reaper Expand, Three Barracks, Hellion Expand, One-Base Banshee and CC First into bio with tanks, bio with mines, mech or air; Zerg 12 Pool, Baneling Bust, Ravager Timing, Two-Base Roach and Three Hatcheries into Roach/Hydralisk, Roach/Ravager, Zergling/Baneling/Mutalisk, Hydralisk/Lurker or Ultralisks. Drawn at random every match, or picked on the match page. The end report names the enemy's build. Seeding now mixes the match number: neighbouring numbers used to draw nearly the same plan.
Zerg: army valued by price (`ArmyWorth.ts`), marches together, turns back when outnumbered, Roach-heavy army, hatch-first openings on time, Overlord scout that spots many Barracks or a missing second base and starts the army early. Mean supply share over 12 matches per level from minute 6 (0 is even, 1 all Zerg): +0.07 at Normal, +0.18 at Hard, +0.12 at Brutal; it was clearly behind before.

## Model viewer: motion and fights
`tools/film-strip.mjs` shows one cycle of a pose with the unit's own speed and attack timing, marks the contact frame, and prints foot slide and weapon reach (`src/render3d/viewer/measure.ts`, tested). With `attacker,target` it fights a real duel on a real map with the game's renderer. `tools/model-shot.mjs lineup:unit:2,unit:11` compares sizes. Also fixed: white glowing dots on units, from multisampling outside thin triangles.

## Materials, third pass
Shells shine along their edges instead of across the dome; paint is broken by worn borders, differing panels, dust and dirt, with less bleaching for warm team colours; fine grain fades with distance; a rim light parts units from dark ground (`Model.rim`: units 1, structures 0.6, props 0.4). Same number of texture reads as before. `world-preview.html?units=2,3,11,14` shows a line of units on open ground and on creep, near and at the normal camera; `swap=1` swaps the team colours, `bench=9` times frames.

## Damage points
An attack now hits a moment after it starts, with Blizzard's own delays (`data/damagePoints.ts`, from the game's WeaponData.xml). Moving, stopping, a stun, or a target that dies or gets more than a tile out of reach calls the blow off and leaves the weapon ready; attack-moving again does not. Widow Mines lock on for 1.07 s before they fire. Time between attacks is unchanged.
(Doubtful: checkouts shared one observe bundle until 41a5e70, so old and new may have run the same code; ten later matches with separate bundles showed no clear lean.) Computer against computer, 32 matches of 16 minutes at Normal and Hard, before and after: mean supply Terran 70 to 75, Zerg 78 to 70; wins Terran 7 to 8, Zerg 8 to 7; confusion reports 702 to 666. Zerg supply share fell by 0.09 (standard error 0.04, 0 is even). Likely reason, not tested: Marines and Marauders hit almost at once, Zerglings, Roaches and Ultralisks do not.

## Detail levels of machines
`kit/lod.ts` reduced hard-surface models far too little: the simplifier holds every corner with more than two vertices in its place, and bevelled corners have three. It now works piece by piece on a vertex list of its own, bounded by the thickness of each piece, leaves out the smallest pieces and gives flat faces new vertices where the bevel is gone. Siege Tank 16,274 / 7,690 / 4,791 triangles (was 10,844 and 7,587), Marine 14,000 / 6,793 / 4,347 (was 6,965 and 7,366).

## Zerg defence against early pushes
The computer Zerg counts Queens for at most half of the army it owes, does not start a Lair under attack, calls Drones to arms when a push outweighs the guard (not on Easy), and keeps its scout longer and looks as far as each unit really sees. In match 0:21 the main now survives both early tank pushes (49 instead of 23 Drones at 7:00). Ten matches of 14 minutes with separate bundles: no lean either way in wins or late supply; about five fewer Drones at 5:00.

## Overlords at their posts
The computer Zerg no longer piles its Overlords over the Hatchery: each has a post, first a look-out over every next base on the enemy's side, then rings round the bases (not on Easy). Ten matches of 14 minutes: mean Zerg share of supply after 5:00 0.53 before and 0.58 after, which is within the noise; wins 0:1 before, 1:0 after.

## The world: rocks, plants and creep
Every map theme has its own rocks and plants in `models/props/<theme>.ts`, built from `stone.ts` (planar rock with chipped, worn edges and painted moss, dust or snow) and `foliage.ts`. Low plants grow in drifts and at the foot of cliffs, not on ramps or in bases, and die under creep and buildings; scenery gets no contour light. Creep is new: folds of several sizes, veins from every hatchery and tumor (`world/CreepVeins.ts`, one texture drawn only when a source comes or goes), a thick rim with feelers, slime and a slow beat. Its colour is a dark slate violet divided by the colour of the map's light, so that it never turns into the red of the Zerg. Ember has a brighter, cooler light and paler ground. `tools/world-tour.mjs` photographs a map at match start and prints its costs. Still weak: repeating ground, no worn paths or traces round structures, crack pattern on cliffs, ramps, minerals and geysers.

## Loading time
Workers (`render3d/modelPool.ts`, `modelWorker.ts`) build the models, first every full shape in the order of the tech tree (`modelList.ts`), then the lighter levels. The page runs only the skeleton of each factory (`kit/skeleton.ts`): 0.8 s of processor time for all 102, down from 4.7 s before shape helpers got their early return. A match starts once map objects and early models are there; a model needed sooner than its shape arrives is built on the spot. Without workers the page builds everything itself. Vertices take 40 bytes (was 48, and 56 where Float16Array is missing) and the index 2 bytes per corner below 65,536 vertices: 106 MB in Node, down from 160 MB.

## Infantry, third round
The Marauder is a new shape: no stacks, launchers as its longest lines, a lit visor between two shoulder slabs, a pale back with a painted chevron, and a stride of its own (1.6 cycles a second against 2.4 of the Marine). `models/terran/footwork.ts` places boots exactly on the ground under any pelvis, on foot and while turning; the Marauder and the Marine use it. Foot slide: Marine 9 % before, 1 % after; Marauder 4 % before, 2 % after. Both have three stances by seed, and the knees give way within 100 ms of death (`tests/render3d/Infantry.test.ts`). Evidence: typecheck PASS; `vitest run tests/render3d` 90 passed.

## Units that obey
Faults in the rules: a unit that found its spot taken by friends could lose its next order, wherever that led (this hit human players too); wide units were sent through gaps between dug-in tanks; a spot under a dug-in tank was never reached; units pushed back behind a corner leaned on the wall; idle friends with their back to a wall did not give way; a rounding error put units into walls. Faults of the computer player: it defended for ever against mines it cannot see (and Queens swung between those and their Hatchery), called troops back to flyers they cannot hit, stopped and sent waiting troops again and again, pulled the same wounded unit out every other second, and sent Drones to the gas of a base it was evacuating.
The Watchdog now hears every order instead of looking twice a second, reports units that are sent back and forth (`torn`), and does not call a worker idle that hides from soldiers. Tests: `ArmyOrders`, `SiegedGround`, `Watchdog`; each new one fails on the old code.
Six matches of 14 minutes with the same new Watchdog, before and after: 213 reports to 21 (torn 172 to 6, stuck 17 to 0, jitter 12 to 3, gave-up 8 to 1, slow-worker 1 to 6). Evidence: typecheck PASS; `vitest` 809 passed.
Known: Drones called to arms are called and stood down in turn (`callToArms`, match 3:44 upper left at 10:49).

## Zerg models, round three
The Zergling carries four light red bands over a dark body, holds its pale sickles out beside the head and runs with planted feet (slide 3 % on average, 8 % before); the Overlord is 15 % smaller; the Overseer has a narrow hull and a crown of eyes on stalks; the Lurker carries dark chevrons on red plates and a fan of pale horns.

## Queen and Viper, round three
The Queen reads as one line from a broad crown to her eggs, and her healing starts at the pouch under her jaw; the Viper has a trunk, a hooked beak under a hood with sulphur glands, and two broad wings.

## Casts that take time
Abilities take the time they take in StarCraft II: `data/castTimes.ts` holds Blizzard's preparation, channel, recovery, flight and cooldown for each, `systems/CastSystem.ts` runs them, and what flies is a projectile that outlives its caster (`systems/Projectiles.ts`). A Yamato Cannon now charges for 2.14 s and can be prevented; Abduct pulls its prey in over 0.71 s; a Battlecruiser on a tactical jump is out of reach for 3.86 s; Consume drains over 14.3 s; a Blinding Cloud hangs in its place for 5.36 s. The caster stands meanwhile; orders wait where Blizzard does not let them interrupt, and with Shift. A Widow Mine that burrows beside ground units that see it raises an attack alert (patch 5.0.13). `castAbility`, `castStage`, `castStart` and `castLength` are there for models and effects (`AnimState.cast`).

## Spells that can be read
`render3d/fx/Spells.ts` draws every spell from the state of the rules in every frame: the caster getting ready (Yamato charge with a line to its target, a jump that bends space for a second, two aiming lines that close for a snipe), what `inFlight(world)` holds, its landing in the very frame of the effect, clouds and webs on the ground, and what clings to the victims. A cast that is broken off fizzles. Ropes, cages and swarms use one-frame sprites (`Particles.still` and `link`, 1024 reserved places, no objects). The Queen throws a barb at flyers instead of a laser line, and flyers lean by weight when they turn, start and brake (`SWAY` in `EntityRenderer.ts`). `tools/spell-sheet.mjs` makes a contact sheet at the size of the game. Evidence: `tests/render3d/Spells.test.ts`; frame cost on the processor with 100 against 100 fighting units (no spells) unchanged within the noise of a busy machine. Not verified: real graphics card, many spells at once. Computer players cast only bile, transfusion and larva, so the other spells were seen in staged scenes only.

## Tech Lab, Widow Mine and MULE, round three
The Tech Lab is a low hall under one long green glass tank with a scanner arch, and no longer looks like a gun; the Widow Mine is a round dome painted like a target with a red light in the middle, burrowed too, and takes 3.2 steps a second instead of 6. The MULE is a low yellow mining machine on tracks with a drill, a claw and a hopper that shows its load.

## Mutalisk, Infestor and Locust, round three
The Mutalisk is one broad sail in the owner's colour, darker and thinner toward the body, with a spine of pale bone and olive that shows lime venom between its plates; each beats its wings at a rate of its own, the tail has whipped forward by the moment the glaive leaves it, and a dying one drops from the first moment. The Infestor carries one great wine-dark sac lit from inside in a few pockets, behind a red shield, and takes 2.9 steps a second instead of 5.1, with the belly waves of a slug; burrowed, nothing of it stands outside the mound. The Locust is a deep pink cell of the Swarm Host on legs behind a round shield. Tests: `tests/render3d/ZergBroods.test.ts`.

## Hydralisk, Ravager, Ultralisk and Broodling, round three
The Hydralisk's crest is shorter, so its long S-shaped tail shows from above; it slides along one line on the ground, throws its whole upper body forward as the spines leave, and the skin of the tail no longer opens at a joint. The Ravager walks in a ripple of six planted legs (2.6 steps a second instead of 3.4), presses itself down before a shot and is thrown back by it; the crater never grows. The Ultralisk is drawn at 0.85 of its old size (3.3 tiles wide, the Thor 2.9) with a broad band in the owner's colour; it leans into the blow and its scythes cross the edge of the target on the frame of the damage. The size lives in `SIZE` in `ultralisk.ts`, `sized` and `atSize` in `ultraliskParts.ts`. The Broodling is a crescent with horns that sweep back, bounds 4 times a second instead of 6.6, and costs 6,188 triangles instead of 7,196. All four are warm red now instead of plum.

## Drone, Baneling and Roach, round three
The Drone's wings carry the owner's colour over a dark body, its amber hooks close in front; it skips 3.6 times a second instead of 6.5, rears up and chops both hooks forward when it mines, and carries a larger crystal or gas sac between open hooks. The Baneling is red and olive, takes 3.7 steps a second instead of 5.8, and swells with hot boils when an enemy is in reach or it is hurt; its burst is unchanged. The Roach's round thorns are now long spines swept back over dull-edged plates, with horn-coloured scythes. Each stands a little differently by its seed; Drone and Roach give way within 0.1 s of death.

## Zerg structures, round three
The Lair carries a large red bud behind its crown, out of which the spine of the Hive grows; the Lurker Den has a red hood of dark chevrons under a fan of pale horns; the Spore Crawler is a trumpet on four broad flippers; the Roach Warren glows amber, so green means Spawning Pool or Baneling Nest. The growth from one age to the next is drawn from `s.alt` and stays unseen until `EntityRenderer` sets it for hatcheries that upgrade.

## Hellbat, Armory and Factory, round three
The afterburners of the Hellion swing over its shoulders and become the two copper flame cannons of the Hellbat, a squat walker with the rear wheels lying flat as its shoulders; the Armory is a trip hammer that beats a glowing armour plate, one blow every 2.1 s while an upgrade runs; the Factory has a round blast furnace between its towers, shuttered at rest, open and tapped while it produces, and no chimneys. The light of the Barracks is pale, so fire in a roof means Factory. The viewer has a pose `altdeath`.

## Ghost and Liberator, round three
The Ghost is a hooded sniper in cloth of the owner's colour, with a short mantle, a notched cape and a pale rifle with a line of light as its longest line, cloaked or not; it stands in three ways, none with the muzzle towards the camera, and walks on `footwork.ts` (foot slide 1 %, 2.4 cycles a second). The Liberator flies as an arrowhead with two broad blades in the owner's colour and red-tipped missiles beside the nose; over a zone the blades swing out, the prow splits, a long gun slides out and cooling fins and intake rings light up. Triangles: Ghost 11,608 to 11,096, Liberator 21,144 to 11,436. The Ghost joins `tests/render3d/Infantry.test.ts`; the world preview takes `cloak=1` and `form=1|2`, the duel viewer `form=1` for a Liberator.

## Thor and Viking, round three
The Thor is a walking fortress: a lit bridge as its head, twin cannons as its longest lines, three broad slabs in the owner's colour, no stacks. Its flak guns lie flat until something flies, and Explosive Payload slides the shoulder lids back over six red missiles each. It walks on `footwork.ts` (foot slide 3 % before, 0 % after; 1.1 cycles a second). The Viking flies on wings that reach forward with an open two-missile launcher on each; the outer missile leaves with the shot and the next one moves up. On the ground the wings fold in and two long gatlings lead (the walk is the old one, foot slide 2 % as before). Triangles: Thor 25,558 to 19,780, Viking 21,386 to 19,486. Dead walkers lie flat within half a second. The duel viewer takes `form=1` for a Thor, the world preview `form=1|2` for Vikings.

## Loading, second round
The first frame was slow because drivers compile a program when something is drawn with it. `Stage.warmUp` therefore draws one tiny picture with every program while the workers build models (`render3d/warmUp.ts`), and the match starts when a fence says it is done. The console's portrait and icons no longer have a WebGL context of their own: `PortraitStudio` draws with the renderer of the match, and `render3d/Snapshots.ts` hands the pictures to the page without waiting. Models a match does not start with wait until it runs and are then built by one worker. Of the scenery only the props of the chosen map are built (`modelPlan` in `modelList.ts`, read from the `doodads` of `world/themes.ts`).

## The world, second half: ground, cliffs, ramps, minerals
The black pits were cliff faces turned away from the sun: `control.a` darkened both the colour and the sky light. It now counts once, and walls get light from the ground in front of them (`uBounce`).
Each theme has a `rockStyle` (granite, sandstone, basalt, lava, station hull, slate), painted for the side view only, and a `brink` colour for the edge above a drop. Ramps have treads along lines of equal height. The control map holds cover, ramp or worn ground (above or below a half), upper edges and occlusion.
Ground layers are cut into pieces from different places of the texture; the two layers never have a seam at the same spot. Creep is decided first, from its height only, and then either creep or ground is read: at most 14 texture reads where both show, 9 on open ground, 4 more on cliffs. The lava lake uses the cover layer (cracked crust), not the rock layer.
`minerals` is one model; `seed` moves, leans and stretches its crystals so that every patch differs, `alt` is a patch of 1800, `health` breaks them off one by one. The rules have no gold minerals, so there is no gold patch.
Tumors that stand close together hang on one trunk each, which makes a tree (`CreepVeins.join`).

## One caster per click
A group that is told to use an ability sends one unit, the nearest that has the energy and is not already casting or on its way to a cast; the next click takes the next one, also when several arrive in one step, and with Shift the casts go to different units first (`systems/CasterChoice.ts`). Blizzard's flag BestUnit decides which abilities do this: all that are aimed, except Tactical Jump, Spawn Locusts and Consume, which the whole group does. Orbital calls spend from the fullest. A second transfusion in the queue waits for the short cooldown.

## The last times and sizes of abilities
From Blizzard's data, pinned in `tests/data/CastTimes.test.ts`: Corrosive Bile hits half a tile around its spot, counted to the edge of a body (was 1.5 to the middle); a scan lasts 8.77 s; a Siege Tank digs in for 2.89 s and gets up in 2.53 s; a Widow Mine burrows in 2.23 s and comes up in 0.8 s, a Lurker in 1.79 s and 0.45 s; Locusts land after 0.36 s, unfold for 1.43 s out of reach, and live 17.86 s from then; a Queen needs 1.43 s to plant a Creep Tumor, and one thrown by an older tumor flies at 5.6 tiles a second, out of reach and hardly growing; an Auto-Turret flies at 16.8 tiles a second.

## Brood Lord, Corruptor, Spine Crawler and Creep Tumor, round three
Each wing of the Brood Lord has a nest with a rolled-up broodling: the left one leaves at the shot, the right one 0.1 s later, then the hollow glows, a skin swells and tears, and the next one wakes. The prop `thrownBrood` is the same young on its own (`alt` 0 rolled up, 1 spread to land) for the renderer to use in flight; `drawThrown` still draws the walking Broodling.
The Corruptor's shot rises from the brain through the neck into open jaws before it leaves; `cast` gives Caustic Spray a pose of its own. The Spine Crawler's bone spear stands through the crown of its cocoon from the first tenth of construction on, which tells it from the Spore Crawler. The Creep Tumor is a red five-armed star; its mouth opens on a pale seed when it can spread (`busy`). Extractor and Hydralisk Den carry the owner's scarlet on their largest upper faces.

## The dead
Every unit gives way within a tenth of a second and lies flat and dark after about half a second. Machines come apart: the Siege Tank and the Cyclone lose turret or launcher over the side and their tracks and wheels fall outward, the Hellion lands on its roof, the MULE too, SCV and Auto-Turret fall over, the Thor goes down on its face. The Roach dies on its back, the Ultralisk, the Infestor and the Swarm Host on their side, the Ravager collapses, and all glow goes out. Flyers strike the ground at 0.72 of `death`, in time with the crash in the effects, and break there: the Battlecruiser in two halves, Banshee, Medivac and Viking lose a rotor, an engine or a wing, the Brood Lord lies belly up, Overlord, Overseer and Corruptor go slack.
