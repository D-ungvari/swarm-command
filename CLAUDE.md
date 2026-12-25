# Swarm Command — Development Guide

Simplified StarCraft 2-inspired RTS — Terran vs Zerg, web-based, portfolio piece.

## Quick Start
```bash
npm install
npm run dev      # → http://localhost:3000
```

## Tech Stack
- TypeScript (strict)
- Three.js (WebGL2 rendering, code-built models, post-processing)
- Own A* pathfinder in `map/Pathfinder.ts`
- Vite (build + dev server)
- Vitest (testing)

## Project Structure
```
src/
├── main.ts              # Start screen, loading, launch
├── Game.ts              # Game class: loop, wiring, camera saves, end of match
├── constants.ts, types.ts
├── ecs/                 # world.ts (hand-rolled ECS), components.ts (SoA TypedArrays), bodies.ts (edge-to-edge distance)
├── data/                # Stats: units, buildings, techTree, bodies (collision radii)
├── simulation/          # Headless fixed-step simulation, command gateway, order queues
├── systems/             # Game rules (movement, combat, economy, construction, creep, AI)
├── observer/            # Computer against computer: AiMatch (no screen) and Watchdog (finds confused units)
├── input/               # Input events, selection, control groups, command card, camera
├── map/                 # Map layouts, terrain helpers, A* pathfinder (reads the live walkable grid), Routes.ts (sends a unit somewhere)
├── render3d/
│   ├── Stage.ts         # Three.js renderer, post-processing, quality tiers
│   ├── WorldView.ts     # Everything drawn in the world; WorldCamera.ts is the 2.5D camera
│   ├── EntityRenderer.ts, ModelField.ts, UnitMaterial.ts   # Instanced animated units
│   ├── models/          # Code-built unit, structure and prop models (see models/README.md)
│   ├── kit/             # Geometry, surface and animation helpers for models
│   ├── world/           # Terrain, scenery, weather, fog of war, map themes
│   └── fx/              # Particles, decals, combat effects
├── rendering/           # DOM and canvas HUD: minimap, alerts, camera slots, end screen
├── ui/                  # Console, pause menu, options, coach panel, hotkey help; ui.css holds the shared tokens
├── training/            # Build orders and the macro tracker
└── scenarios/, replay/, stats/, audio/
```

## Key Patterns
- **Hand-rolled ECS**: Entities are integer IDs, components are parallel TypedArrays, queries use bitmasks. See `ecs/world.ts`.
- **Fixed timestep**: Game logic runs at 60 ticks/sec, rendering runs every frame. See `Game.ts:loop()`.
- **SoA layout**: Component data in struct-of-arrays (`posX[eid]`, `posY[eid]`) for cache-friendly iteration.
- **Models are code**: units and structures are built from `render3d/kit` helpers and drawn as instanced batches. All designs are original; do not copy Blizzard assets.
- **Sim and view are separate**: `simulation/` never touches the renderer; it emits events that `Game.ts` turns into effects.
- **Unit bodies**: ranges and melee reach are edge to edge (`bodyGap`), using the radii in `data/bodies.ts`.
- **Damage points**: an attack starts at `atkLastTime` and hits `damagePointOf` seconds later (`data/damagePoints.ts`, Blizzard's own values). Until then `windingUp(eid)` is true, the unit stands still, and any order but an attack-move calls the blow off and frees the weapon; computer micro must wait for it.
- **Cast times**: `data/castTimes.ts` holds Blizzard's preparation, channel, recovery and flight of each ability; `systems/CastSystem.ts` runs them and `ecs/casting.ts` says who is casting. What flies is in `inFlight(world)` (`systems/Projectiles.ts`), and `render3d/fx/Spells.ts` draws all of it from that state. A new ability needs its times there, never a timer of its own.
- **Hotkeys go through `input/Keymap.ts`**: global commands and card buttons go by StarCraft II's own ids (`input/sc2Ids.ts`), so an imported `.SC2Hotkeys` profile can move them. A new button needs an id there, and a label must come from the keymap, never a written-out key.
- **HUD is DOM**: panels sit over the canvas. `.console-left` lets the pointer through so the minimap gets its clicks. Colours, fonts and sizes come from the tokens in `ui/ui.css`; panels are scaled by `--ui` (`ui/scale.ts`), so hit tests on them need `uiScale()`.
- **Send units with `sendTo` / `routeTo`** (`map/Routes.ts`), not with `findPath` directly: flyers go straight, walkers end on the exact point, and dug-in tanks are walked around (`systems/SiegedGround.ts`).
- **Structures can move**: `mobility[eid]` says whether a structure stands (`Fixed`), and `systems/MobileStructures.ts` lifts it off, uproots it and sets it down. Anything that a structure does in its place must check `adrift(eid)`; orders for units go to structures where `takesMoves(eid)`. Values are in `data/mobileStructures.ts`.
- **Footprints are StarCraft II's** (`map/Footprint.ts`, sizes pinned with the unit stats): a site is named by one tile (`siteAt`, for even sizes the one below and to the right of the middle), `posX`/`posY` are the true middle (`siteCentre`), and ground is only taken and given back there. `map.taken` closes tiles for building that can still be walked over (Creep Tumors, lowered Supply Depots) and tapped geysers. An add-on has ground of its own (`addonSite`). `isKeptForMining` keeps town halls off minerals and gas.
- **Computer levels live in `data/aiLevels.ts`**: one table for how often it thinks and commands, how big it grows, when it attacks and what it answers. All levels have the same rules, income and sight.
- **Computer builds live in `data/aiPlans.ts`**: an opening, then a style (schedule, army shares, patience, raiders, research). `addAI` draws one from the match's random numbers; `observe` takes `--terran-build opening/style --zerg-build ...`. Try a new plan against several others before keeping it.
- **The computer player plays by the rules**: it gives the same commands as a person through `simulation/AiOrders.ts` and never sets paths or modes itself.
- **The computer knows only what it has seen**: `lookAround` in `AISystem.ts` fills `sightings`, `knownStructures` and where each enemy was last seen (`seenAt`, `seenX`, `seenY`) for both races; new decisions read those (`known`, `enemyForce`, `enemyGuess`, `placesLeft`), never the enemy's positions directly. When it gives up is decided in `systems/AiConcede.ts`, and `hasConceded(owner)` ends the match.
- **The computer's wall** is in `systems/AiWall.ts`: sites by map, when the gate shuts, and the SCV sent ahead. A new or moved ramp needs its parts there; `tests/systems/AiWall.test.ts` checks that they shut and open it.
- **Sound**: the simulation only emits events; `audio/WorldEars.ts` hears state changes by itself, so most new abilities need one line there and none in the rules. Clips and `manifest.json` are made by `tools/audio` (`pack.py` for effects, `voices.py`, `creatures.py`); never edit them by hand.
- **Upgrades live in `data/upgrades.ts`**: price, place, requirement and what each does. `systems/UpgradeSystem.ts` pays and waits, `systems/UnitTraits.ts` puts them on living and new units, `weapons.ts` reads weapon and armour levels. An ability that needs research is locked in one place, `abilityUpgrade`. Append new types, recordings store the numbers.
- **What the player knows**: enemy structures out of sight are drawn, listed and selected from `systems/Memory.ts` (`memories`: ids past `MAX_LIVE_ENTITIES` with the values of the moment they were last seen), creep from `creepSeen`. Systems stop at `world.nextEid` and never meet them. A view that shows enemies must go by `inSight` and `memories`, an order by `canAimAt`.
- **Quality tiers**: `?quality=low|medium|high|ultra` or the start screen; automatic mode steps down on slow machines.

## Test Command
```bash
npm test
```

## Computer Matches
```bash
npm run observe -- 0:21 3:24:zerg --minutes 20 --level 2   # map:number[:side upper left]
```
Prints supply, build orders, the winner and every confused unit; `--plan` draws both mains at the end. Run it after touching movement, combat, economy or the AI. "Watch AI vs AI" in the menu replays the same match from the same numbers.

## Build Command
```bash
npm run build
```

## Rules
- Commit and push directly to `master`: it deploys to GitHub Pages, where changes are play-tested. Run type check, tests and build first
- All new code must be TypeScript (strict)
- Never use `git add -A` — stage specific files
- Always update PLAN.md status after implementing features
- Always update .sdlc/PROGRESS.md after completing any phase
- Pathfinding grid must be rebuilt when map changes
- Component data lives in TypedArrays — no object allocation in hot paths
- Unit stats are StarCraft II's own and pinned by `tests/data/Sc2Stats.test.ts`: never change them for balance, change the AI instead
- Range/speed values in data files use tile units; convert to px in Game.spawnUnit
