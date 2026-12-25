# Swarm Command — Plan

> SC2 mechanics practice tool. Browser-based. True unit stats. No install.

## Vision

Practice StarCraft 2 mechanics in your browser. True unit stats, real keybindings, instant load. Complements SC2 — doesn't replace it. Target audience: SC2 players warming up between ladder games.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Rendering | Three.js (WebGL2), code-built models, post-processing |
| Camera | Own 2.5D perspective camera |
| Architecture | Hand-rolled ECS (TypedArray SoA, bitmask queries) |
| Pathfinding | Own A* with string pulling |
| Language | TypeScript (strict) |
| Build | Vite |
| Testing | Vitest |

## v2 Revamp (branch `master-0ubde1`)

- [x] 3D world: terrain with height, water, creep, weather, six map themes, fog of war
- [x] Original animated 3D models for every unit and structure, instanced, with combat effects
- [x] Console in the style of the genre: minimap, wireframes, portrait, 15-slot command card
- [x] Control groups: set, add, steal, double-tap to centre, tabs, subgroups with Tab
- [x] Eight camera saves on F5 to F8 with and without Shift, drawn above the minimap; Space for alerts, Backspace for town halls
- [x] Every spell has a look of its own, drawn from the state of the rules (`render3d/fx/Spells.ts`); contact sheet with `tools/spell-sheet.mjs`
- [x] Seen to connect: miners touch their crystals, the glaive springs from body to body with its damage, injected eggs ripen and burst on the Hatchery, cloaked units are readable glass
- [x] Missiles are drawn from the shots of the rules and land with their damage; hurt Zerg structures bleed; creep seeds, Auto-Turrets and Locust pods are seen on their way
- [x] Big battles stay legible: smoke, flashes and blood share the room of a place (`fx/Crowd.ts`), bile markers lie over units, the dead lose their colour, hits read as well as flights; 60 against 60 with `tools/battle-shot.mjs`
- [x] Model viewer that shows motion: film strips, foot slide, weapon reach, duels with the real rules and effects (`tools/film-strip.mjs`)
- [x] Real collision radii, edge-to-edge range, crowd settling, mutual defence
- [x] Stats, weapons and upgrades match StarCraft II 5.0.17, from Blizzard's patch notes and two stat tables; `tests/data/Sc2Stats.test.ts` pins them. Not confirmed by a source: radius and slow of Fungal Growth, EMP and Interference Matrix numbers
- [x] Every Terran and Zerg upgrade of patch 5.0.17 (40, in `data/upgrades.ts`), with price, time, requirement, effect, damage and armour per level, queueing and locked abilities; `tests/data/Upgrades.test.ts` pins them. Left out, since their abilities are missing: Microbial Shroud, Nanomuscular Swell
- [x] All Zerg ground units burrow; Hellions, Vikings and Thors take StarCraft II's time to change shape
- [ ] Add-ons that can be selected, with a card, research and queue of their own and all of StarCraft II's keys (Concussive Shells G, Smart Servos S, Hyperflight Rotors B, Interference Matrix E are taken by units on the shared card). An attached add-on is no entity yet, only `addonType` of its structure
- [x] Overlords that grow into transports (25/25 each, with a Lair) and carry 8 slots by the same rules as a Medivac; Liberator circles at most 5 tiles away (7 with Advanced Ballistics); Hellbat Mode with an Armory
- [x] Greater Spire: grows from a Spire with a Hive, Brood Lords need it, its own model, and the computer grows one for the Brood Lords in its plans
- [ ] A rolling gait for Banelings with Centrifugal Hooks (`rolls(eid)` in `systems/UnitTraits.ts` tells the renderer)
- [x] Import of StarCraft II hotkey profiles (`.SC2Hotkeys`)
- [x] Watch AI vs AI, with a watchdog for confused units, and `npm run observe` for the same matches without a screen
- [x] Units obey: no lost orders, ways past dug-in tanks that fit the unit's body, and a computer player whose parts no longer give one unit contradicting orders; Medivacs that seek patients and stay with their army; burrowed units block nobody
- [x] Computer player gives the same orders as a person, keeps a proper worker count, and finishes its matches
- [x] One routing function for all units: exact goals, no jams at corners or dug-in tanks, flyers go straight
- [x] Gas: the builder of a Refinery starts collecting, early SCVs wait for it to open
- [x] Computer Zerg holds its own against computer Terran: weighs forces before it fights, retreats, keeps Drones out of danger, scouts with its first Overlord and answers an early rush
- [x] A different enemy build every match, drawn at random: 5 openings and 4 or 5 later armies per race (`data/aiPlans.ts`), or picked by hand on the start screen
- [x] Replays remember map, starting minerals, rules and the picked build
- [x] Computer player as a sparring partner: both races look, weigh and retreat alike; a clear advantage is split over several bases and brought to an end; a full bank becomes bases, production, upgrades and guns; whoever is truly lost says "gg" (`systems/AiConcede.ts`)
- [ ] Computer Terran on machines (mech) no longer collapses, but against Roaches and Hydralisks at Hard it is still the weaker side
- [ ] Wide units find ways that are wide enough for them
- [x] Major audio upgrade
  - [x] Voice lines for every unit of both races: ready, selected, move, attack, ability, under attack, repeated clicks, death. Several of each, original wording and voices, no recordings from StarCraft
  - [x] Announcer for both races: under attack, not enough minerals, gas or supply, research and structure complete
  - [x] Better weapon, impact, ability, structure and interface sounds, placed in the world and mixed so that large fights stay readable
  - [ ] Listen through the voice lines and the mix in a real match
- [ ] Visual upgrade, by `.sdlc/model-wip/BRIEF.md`: movement and attacks that connect first, then detail on the present designs. Zergling, new materials and their tuning at game size are in, the rest waits in `.sdlc/model-wip/` Marauder, Marine, Ghost, Liberator, Thor, Viking, Hydralisk, Ravager, Ultralisk and Broodling: third round done (`.sdlc/PROGRESS.md`).
- [ ] The world the units stand on
  - [x] Rocks and plants of its own for every map theme; creep as living flesh with veins; brighter ember
  - [x] Ground without visible repeats, worn yards and lanes at the bases, cliffs and ramps of each land, minerals and geysers
  - [ ] Traces round structures that are built during the match
- [x] Shift-queued structures show on the ground: green see-through models in a frame, joined in building order; sites may not overlap, and the SCV waits at a site until it can be paid for
- [x] Structures: walk-and-build, Shift-queued jobs, resume with another SCV, add-ons, production queues
- [x] AI on an equal start: real builders, timed expansions, gas, Lair and Hive, tanks and Medivacs
- [x] Build order coach (three openings per race) and macro report at the end of the match
- [x] New start screen with graphics and coach settings
- [ ] Performance pass on real graphics hardware
- [x] Orbital Command: MULE, Scanner Sweep, Extra Supplies
- [x] Bunker: cargo slots, longer reach from inside, Stimpack, salvage
- [x] Abilities with a cooldown (Yamato, Corrosive Bile, KD8 Charge, Fungal Growth, Lock On) have their own clock (`abilityReadyAt`); normal attacks no longer hold them back
- [x] Creep tumors from Queens and from older tumors, burrowed until detected
- [x] Zerg AI injects at every base and spreads creep; Terran AI mans bunkers and uses Orbitals
- [x] Lighter model versions for shadows and lower quality tiers
- [x] Abilities for Raven, Liberator, Widow Mine, Swarm Host, Brood Lord and Lurker, for the player and the AI
- [x] Tech Labs and Reactors are structures of their own from their first second: selection, life, card with research and queue (see "Tech Lab and Reactor as structures of their own")
- [x] The computer hides its units: hurt Roaches dig in to heal, Banshees and Ghosts cloak for a fight; it researches Burrow, Tunneling Claws, both cloaks, Overlord speed, Mag-Field and Hi-Sec when its army has a use for them
- [ ] The computer Zerg has no Overseers with its army, the computer Terran does not use Scanner Sweep: whatever hides away from their bases goes unseen
- [x] Tech Lab research beside unit production, SC2 upgrade times and tech requirements, no Siege Tech research
- [x] AI researches at real buildings and prices, sieges tanks, stims, builds supply ahead, saves for Queens and tech
- [x] Armour tags (Light, Armored, Massive, none), armoured structures, line attacks for Hellion and Lurker
- [x] Medivac heals one patient at a time for energy, with a beam
- [x] Start screen loads in 44 kB; engine and Three.js load behind it
- [x] Planetary Fortress; armed structures take Attack and Stop orders and show their weapon
- [x] Weapon numbers in one place (`systems/weapons.ts`); Thors look for flyers at their full anti-air range
- [x] Workers use the closest town hall, keep their cargo through other orders, and have Return Cargo; a cancelled egg gives its larva back
- [x] The seven open integration rules are tests now
- [x] Grid hotkeys as an alternative to Standard
- [x] Import of StarCraft II hotkey profiles (`.SC2Hotkeys`), on any of its five base layouts; every label follows the layout
- [x] Casts and ability ranges measured from edge to edge, so Queens can inject from any side
- [x] Hotkey drill for control groups and saved views; their use is part of the match report
- [x] Zerg AI economy: Drones ahead of the army, Extractors tied to the Drone count
- [x] Interface overhaul: shared fonts and tokens, size that follows the window, console frame per race, explained tooltips, production slots, idle and army buttons, pause menu, options, map previews, drill grid, new loading and end screens

- [x] Main menu redrawn over a recorded battle
- [x] The mouse stays in the match until the menu opens
- [x] Merge `master-0ubde1` into `master`

## What's Built (Shipped)

### Core Engine
- Fixed timestep game loop (60 UPS, variable render)
- ECS with TypedArrays, bitmask component queries
- A* pathfinding with grid rebuild on map changes
- Fog of war (per-tile visibility)
- Minimap with unit dots and camera rect
- Replay recording/playback
- Touch support (mobile)

### Units (13 types)
- **Terran:** SCV, Marine, Marauder, Siege Tank, Medivac, Ghost, Hellion
- **Zerg:** Drone, Zergling, Baneling, Hydralisk, Roach, Mutalisk, Queen
- All stats match SC2 LotV values (Faster speed)
- Per-unit base armor, multi-shot attacks, abilities

### Buildings & Economy
- Terran: CC, Supply Depot, Barracks, Factory, Starport, Engineering Bay, Bunker
- Zerg: Hatchery, Spawning Pool, Roach Warren, Hydralisk Den, Spire, Evolution Chamber
- Worker gathering (minerals + gas), supply system, tech tree
- Building placement with ghost preview, construction progress
- Upgrades (weapons, armor, vehicle weapons)

### Combat & Abilities
- Target acquisition, attack-move, hold position, patrol
- Stim Pack, Siege Mode, Medivac healing, Ghost cloak/snipe
- Queen inject larva, Baneling explosion (AoE)
- Concussive shells (Marauder slow)
- Control groups (Ctrl+1-9, recall 1-9)

### AI System
- APM-based difficulty (Easy 30, Normal 80, Hard 180, Brutal 400 APM)
- Tactical micro (Hard+): kiting, Baneling targeting, Zergling surround, wounded pullback
- Engagement positioning: concave formation, flanking
- Adaptive strategy: anti-bio, anti-mech, timing attack, economy punish
- Combat awareness (Hard+): splash avoidance, low-HP sniping, threat zone pathing
- Base defense, scouting, wave scaling, harassment

### Maps (6 in the menu)
- Verdant Shelf, Rust Canyon, Shattered Strait, Ember Crossing, Iron Bastion, Frostbite Hollow
- 180° rotational symmetry, naturals and thirds with 8 patches and 2 geysers

### UI
- Practice mode with 10 scenario drills
- Skirmish vs AI with difficulty/map/faction selection
- HUD: resources, supply, build menu, info panel, hotkey overlay
- Game over screen with stats, replay save
- Achievement system

## Roadmap (What's Next)

### High Priority — SC2 Mechanics Parity
- ~~Fix practice scenario black screen~~ — fixed
- ~~Fair-play AI~~ — AI now mines resources, builds buildings, produces units through production queues, respects supply. All tactical/micro AI preserved.
- **Bunker + unit loading** — Terran Bunker building, load/unload Marines (core defensive mechanic)
- **Protoss faction** — shields, pylon power, warp-in, Gateway/Nexus/Pylon, ~10 units (Zealot, Stalker, Sentry, Immortal, Colossus, Phoenix, Void Ray, High Templar, Dark Templar, Observer)

### Medium Priority — SC2 Mechanics Completion
- **MULE / Orbital Command** — CC upgrades to Orbital, call down MULE for accelerated mining
- ~~Addon attach/detach UI~~ — done, see "Tech Lab and Reactor as structures of their own"
- **Queen Creep Tumor** — manual creep spread ability, tumors spread autonomously
- **Multi-SCV speed build** — multiple SCVs repairing a building under construction to speed it up
- **Viper Abduct polish** — pull/teleport animation and targeting
- **Shift-queue abilities** — queue multiple commands with shift

### Medium Priority — Polish
- Sound design (Web Speech API voice lines, positional audio)
- Multiplayer foundation (WebRTC, lockstep)

### Low Priority / Future
- Procedural map generation
- Replay spectator mode
- ELO/MMR system
- Community map sharing

### Completed (This Sprint)
- Terran readability round: Marine crowds, Reaper, wider stances, Raven dish, Medivac sign; dug-in Siege Tank, Ghost Academy, numbered Supply Depots. Open: Tech Lab/Reactor at work, Auto-Turret, Viking, Armory
- Missiles deal damage on arrival, effects readable in big fights, Zerg eggs show what grows, shared way-finding field, Zerg morphs keep selection, selectable Tech Labs and Reactors with their own research
- Damage to a structure under construction stays
- ~~Fix Zerg skirmish faction~~ — activePlayerFaction system
- ~~Terrain visuals upgrade~~ — elevation system, tile transitions, fog vision
- ~~Remaining unit animations~~ — all 24 units have detailed rendering
- ~~SC2 stat accuracy~~ — Siege Tank, Zergling, Corrosive Bile corrected
- ~~Zerg creep requirement~~ — buildings require creep (except Hatchery)
- ~~SCV Repair~~ — right-click damaged building/mech
- ~~Ghost Snipe~~ — 170 damage, 75 energy
- ~~Queen Transfuse~~ — 75 HP heal, 50 energy
- ~~Damage points~~ — an attack hits a moment after it starts (`data/damagePoints.ts`); moving earlier calls it off
- ~~Cast times~~ — abilities prepare, channel, fly and recover as in Blizzard's data (`data/castTimes.ts`, `systems/CastSystem.ts`); one caster per click (`systems/CasterChoice.ts`)
- ~~Area effects~~ — zones, filters, cliffs and friendly fire from Blizzard's data (`data/areas.ts`, `systems/Areas.ts`); open: Lurker spines that travel, knockback of the KD8 Charge
- ~~Target choice~~ — threats, attack priority, scan, leash, call for help and flight from Blizzard's data (`data/targeting.ts`, `systems/Targeting.ts`); open: the random delay of sieging tanks, the target choice of Widow Mines
- ~~Return to post~~ — idle units go back after a chase, spells are answered like shots (`systems/Posts.ts`, `systems/Answer.ts`); melee units find the side of a structure they can reach (`routeBeside`)
- ~~Autocast~~ — Heal, Repair, Lock On, Sentinel Missiles and Unburrow with a switch on the button (`data/autocast.ts`, `systems/Autocast.ts`); Banelings have buttons of their own
- ~~Missiles hit on arrival~~ — shots in flight are state of the simulation (`data/missiles.ts`, `systems/Shots.ts`); open: Lurker spines that travel, drawing from that state
- ~~Lift-off, landing and crawlers that walk~~ — Command Center, Orbital Command, Barracks, Factory and Starport fly and leave their add-on behind; Spine and Spore Crawlers uproot and root again (`systems/MobileStructures.ts`). Open: a Command Center that carries SCVs, building an add-on from the air
- ~~Footprints as in StarCraft II~~ — every structure has Blizzard's size (`data/buildings.ts`, pinned in `tests/data/Sc2Stats.test.ts`); add-ons are solid, geysers 3x3, town halls keep off minerals and gas, a Barracks and two Depots wall the main ramp. Mineral fields are 2x1, six as near to the hall as it may stand and two a tile further back. Nothing of the Terrans goes on creep but gas works and Auto-Turrets; creep that spreads under a structure does it no harm, and Zerg structures whose creep is gone lose 1 HP every 0.33 s. The computer Terran walls its main ramp with its first Barracks and Supply Depots and works them as a gate (`systems/AiWall.ts`); whoever has a way through ground that is built on or a rising Depot is sent around. Open: no wall on Iron Bastion's wide ramp nor at the natural base
- ~~Overkill prevention~~ — pendingDamage tracking in combat
- ~~Supply Depot lowering~~ — L key toggle, updates walkability
- ~~Production UI overhaul~~ — 14-key command card, SC2-style buttons
- ~~Building system alignment~~ — B from workers, SCV orbit, Zerg auto-build
- ~~Fair-play AI~~ — real economy (workers mine, production queues, supply limits), macro management, difficulty scaling via APM + worker caps
- ~~Unit iteration pass~~ — 15 new abilities, 3 defensive buildings, 14 bug fixes, per-unit supply costs, SC2 stat corrections (~70% → ~93% completeness)

## Tech Lab and Reactor as structures of their own
Status: both steps done.

An add-on was a number on its Barracks, Factory or Starport (`addonType`) and only became a structure when that lifted off. In StarCraft II it is one from its first second on: 400 life, armour 1, sight 9, own selection, own card.

The rule now: an add-on is a structure from the moment it is paid for. `addonEid[host]` and `addonHost[addon]` tie the two together, and `ecs/addons.ts` alone ties and unties them. `addonType[host]` (finished) and `addonPending[host]` (going up) stay as short answers to "what does this one have", so whoever only reads them needs no change.

| What it touches | What changes | Step |
|---|---|---|
| Building it | `startAddon` puts up a structure; `BuildSystem` lets it grow without an SCV, hits it takes meanwhile count; nobody can be sent to work on it; Cancel on either of the two gives 75 % back | 1 |
| Death | The add-on dies alone: its host goes on without it. The host dies: a finished add-on stands on, an unfinished one goes too | 1 |
| Lift-off, landing | Untie and tie; the same structure with its damage, its number and its place in control groups | 1 |
| Combat, repair, sight, minimap, creep, armour upgrade | Nothing of their own: they see one more structure | 1 |
| Drawing | The add-on draws itself; its lights follow the host's work and its own research | 1 |
| Sounds and alerts | The structure's own, with the "add-on complete" call | 1 |
| Research | At the lab, in its own slot with its own queue; what it offers goes by its host. A busy lab keeps its host on the ground | 2 |
| Card, console, Tab | The research leaves the host's card for the lab's, with StarCraft II's keys; labs of different hosts are different groups | 2 |
| Computer player | Its add-ons are put up the same way; `runResearch` finds the lab by itself; `freeAddon` and `resumeConstruction` look only at what is theirs | 1, 2 |
| Recordings | They store commands by entity number: an older recording with an add-on runs differently from there on, as with every change of the rules | 1 |

## Architecture

```
src/
├── main.ts              # Start screen, loading, launch
├── Game.ts              # Game class: loop, wiring, camera saves, end of match
├── constants.ts, types.ts
├── ecs/                 # world.ts (hand-rolled ECS), components.ts (SoA TypedArrays), bodies.ts (edge-to-edge distance)
├── data/                # Stats: units, buildings, techTree, bodies (collision radii)
├── simulation/          # Headless fixed-step simulation, command gateway, order queues
├── systems/             # Game rules (movement, combat, economy, construction, creep, AI)
├── input/               # Input events, selection, control groups, command card, camera
├── map/                 # Map layouts, terrain helpers, A* pathfinder (reads the live walkable grid)
├── render3d/
│   ├── Stage.ts         # Three.js renderer, post-processing, quality tiers
│   ├── WorldView.ts     # Everything drawn in the world; WorldCamera.ts is the 2.5D camera
│   ├── EntityRenderer.ts, ModelField.ts, UnitMaterial.ts   # Instanced animated units
│   ├── models/          # Code-built unit, structure and prop models (see models/README.md)
│   ├── kit/             # Geometry, surface and animation helpers for models
│   ├── world/           # Terrain, scenery, weather, fog of war, map themes
│   └── fx/              # Particles, decals, combat effects
├── rendering/           # DOM and canvas HUD: minimap, alerts, camera slots, end screen
├── ui/                  # Console, coach panel, hotkey help, CSS
├── training/            # Build orders and the macro tracker
└── scenarios/, replay/, stats/, audio/
```

## Key Patterns
- **SoA layout**: `posX[eid]`, `posY[eid]` — cache-friendly iteration
- **Fixed timestep**: 60 tick/sec simulation, variable render
- **Sim and view are separate**: the simulation emits events, the 3D view draws them
- **180° rotational symmetry**: All maps mirror about center (64,64)

## Audio
178 effects (`tools/audio/effects.py`, then edited by ear; `tools/audio/masters` holds the originals now), 403 spoken lines for the Terran units, 349 calls for the Zerg units and 50 announcer lines, in `public/audio`. `src/audio/manifest.json` is written by the tools. In the game: `SoundManager` is what the match calls, `WorldEars` watches the world after every step for changes that make a sound, `Speech` decides who may talk, `cues.ts` says which sound belongs to what, `AudioEngine` mixes. Sounds fade and pan with distance from the camera and stay silent in the fog. The under-attack alert now works for Zerg players too.

## Control after the playtest
| Point | Status |
|---|---|
| Armed orders by a left click on the minimap | Done |
| Rally points: plain moves, chains, following a unit, Drones apart | Done |
| Refusals with StarCraft II's words, cooldown and energy on the buttons | Done |
| F2 without Overlords | Done |
| Medivac, Overlord and Bunker: Unload All at a place or on the way, one by one, passenger portraits | Done |
| Card of the focused subgroup only | Done |
| Repair button | Done, with autocast |
| Creep as last seen | Open |
| Cancelled Zerg structure gives the Drone back | Done |
| Neural Parasite hands the unit over | Done |
| Losses, kills and achievements on the end screen | Done |
| Morphs keep selection, groups and followers; cocoons with card, progress and Cancel | Done (open: a morph behind other orders with Shift) |
| Baneling: Explode, Structure Attack on and off | Done |
| Supply for a morph checked per unit | Done |
| An SCV under Neural Parasite builds Terran structures | Open: rare, and building is tied to the player's race in the card, the queues and the hotkeys |
| Orders wait while a unit sieges, digs in, lands or changes its shape; Shift queues these changes too | Done |
| Reapers jump up and down cliffs by themselves | Done |
| Info panel at 1280x720 | Done |
| A right click on an own unit follows it, Medivacs take it in | Done |
| Orders give away no hidden enemies | Done |
| Command Centers carry SCVs; Load Nearby of Medivac and Overlord | Open |
| No hitches: same results for less work, `npm run profile` | Done |
| No hitches: a group shares what its search finds | Done |
| No hitches: spread re-routes, warm-up, computer player | Open |
| Larva eggs selectable and groupable; production overview; rapid fire; unit upgrades in the panel; new command icons | Done |
| Menu: still frame first, clip at quarter speed with a switch | Done |
| Harvester counts over town halls and gas buildings | Done |
| Fidelity audit: controls and macro | Done |
| Fidelity audit: abilities and combat | Done |
| Attackable cocoons | Done |
| Worker stride on mining trips | Done |
