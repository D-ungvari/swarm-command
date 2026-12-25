# Swarm Command

A browser RTS for practising StarCraft II mechanics: build orders, control groups, camera saves and army control. No install.

**[Play now](https://d-ungvari.github.io/swarm-command/)**

![CI](https://github.com/D-ungvari/swarm-command/actions/workflows/deploy.yml/badge.svg)

![Terran and Zerg armies fighting, rendered in the game](public/menu.webp)

## Features

- 3D world and animated units, all built in code with original designs
- Matches against an AI that starts even with you, expands and techs up, at 4 difficulty levels on 6 maps
- The enemy plays a different build every match, drawn at random from 10 openings and 9 later armies, or the one you pick to practise against
- Build order coach with three openings for each race, and a report on macro, control groups and camera use after it
- 11 practice drills, one of them for control groups and saved views
- Standard or Grid hotkeys, or your own StarCraft II layout: import a `.SC2Hotkeys` file under Options
- Control groups on 1 to 0, eight saved views on F5 to F8 and Shift + F5 to F8 (Ctrl saves), Tab subgroups, Shift queues (hold Shift to line up structures; each waits as a green outline). F11 lists them all
- Watch AI vs AI: follow a computer match with a free camera, up to 8x speed, and a list of units that seem confused
- Unit stats, costs, build times and abilities follow StarCraft 2 (patch 5.0.17), and a test holds them there

## Architecture

Hand-rolled ECS with TypedArrays and bitmask queries. The simulation runs headless at a fixed 60 ticks per second and emits events; a Three.js view draws them with instanced models. The HUD is plain DOM.

## Run Locally

```bash
npm install
npm run dev      # http://localhost:3000
npm test
npm run build    # production build
```

## Tech

TypeScript (strict) · Three.js · Vite · Vitest · custom ECS · A* pathfinding

## License

MIT

Fan project, not affiliated with Blizzard Entertainment. No Blizzard assets are used.
