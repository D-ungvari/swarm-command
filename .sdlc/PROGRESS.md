# Progress

## Current Dev Session — Revival implementation (2026-10-04)

IN PROGRESS — Revival roadmap committed. B01 baseline/provenance, B04 failure fixtures/content ledger, and B05 reproducible verification/browser infrastructure are complete. E01 implementation and all five serial slices are complete, pending the plan's independent-review gate. B02 reference discovery is implemented but BLOCKED because no authorized exact-version client is installed and hotfix identity is not pinned.

Baseline validation on Node v22.20.0 / npm 10.9.3: `npm test` PASS (225 tests); `npm run build` PASS (Vite production bundle; existing large-chunk advisory). Commit `bd04e72` preserves the roadmap, prior unit-commanding fixes, and regression tests. B04 validation: `npm test` PASS (229 tests; 13 pending cases), `npm run build` PASS, known-failure lane PASS (C01/E03 reproduced; zero credit), ledger validator reports 11 tracked requirements and 7 known source gaps; exhaustive inventory waits for B02/B03. B05 validation: full typecheck PASS; `npm test` PASS (229 passed, 13 TODO); build PASS; content and exact-known-failure checks PASS; integration/verify correctly BLOCKED on 13 pending integration cases. Production-subpath Chromium smoke PASS (2 tests); Firefox headless startup timed out and is explicitly BLOCKED. `qualify` reports future reference/browser/AI/soak/map/asset/performance gates BLOCKED until their roadmap dependencies complete. B05 commits: `3f3ab08` (B05a infrastructure), `fa979b4` (B05b type-fixture closure), and `f68d198` (task closeout).

B02 validation: `npm run reference:probe -- --self-test` PASS (protobuf ping decoding, wrong-patch rejection, unpinned/exact hotfix checks); `npm run reference:probe` reports `BLOCKED_NO_INSTALL`. No candidate version is certified. Typecheck, unit tests, and production build pass. The full runtime/data/protocol identity remains external; see log 017.

E01 validation: `npm run typecheck` PASS; `npm test` PASS (236 passed, 13 TODO); `npm run build` PASS; `npm run test:known-failures` PASS with two exact reproductions and zero qualification credit; E01 integration scenarios PASS (8), while the aggregate `npm run test:integration` remains BLOCKED by 13 existing TODO cases. Commits: `0347379` headless facade, `6a414ef` command/selection events, `eb83006` combat/ability events, `b069128` gather/production events, `fa55382` death events. E01 remains PENDING independent review.

Read `.sdlc/plans/swarm-command-revival.md` and the graph before implementation. B02 is BLOCKED on external exact-version reference availability. Next: V00 art direction/proof sheets, which does not depend on B02/B03 or E01 review.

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
