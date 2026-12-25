# Swarm Command

A Terran vs Zerg RTS in the browser, built for practising StarCraft II mechanics: build orders, control groups, camera saves and army control. No install.

**[Play now](https://d-ungvari.github.io/swarm-command/)**

![CI](https://github.com/D-ungvari/swarm-command/actions/workflows/deploy.yml/badge.svg)

![Terran and Zerg armies fighting, rendered in the game](public/menu.webp)

Made for a desktop browser with a mouse and keyboard, and WebGL2.

## Practise

- **Build order coach** with three openings for each race, and a report after the match on macro, control groups and camera use
- **11 drills** for one skill at a time, including control groups and saved views
- **Matches against the AI** at 4 difficulty levels on 6 maps. All levels play by the same rules, with the same income and sight as you
- **Pick what you practise against:** 10 enemy openings and 9 later armies, or a random build every match
- **Watch AI vs AI:** follow two computer players with a free camera, up to 8x speed, with a list of units that seem confused
- **Replays** of your last saved match

## Plays like StarCraft II

- Unit stats, costs, build times, abilities and upgrades follow patch 5.0.17, and tests hold the numbers there
- Control groups on 1 to 0, eight saved views on F5 to F8 and Shift + F5 to F8 (Ctrl saves), Tab subgroups, Shift queues
- Standard or Grid hotkeys, or your own layout: import a `.SC2Hotkeys` file under Options
- The mouse stays inside the match, so the screen edge always scrolls

| Key | |
| --- | --- |
| F10 | Menu: pause, options, leave. Gives the mouse back |
| F11 | List of every hotkey |
| Esc | Cancel an order or close a menu. While the mouse is held, the browser uses it to free the mouse, which opens the menu |

In full screen (under Options), Chrome and Edge give Esc and Ctrl + number to the game.

## Original art and sound

Every unit and structure is modelled and animated in code. Sound effects are synthesised by the scripts in `tools/audio` and then edited by ear; voice lines are spoken by the open-weight [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voices. All designs are original; no Blizzard assets are used.

## Develop

Needs Node 22.

```bash
npm install
npm run dev        # http://localhost:3000
npm test
npm run build      # type check and production build
npm run observe -- 0:21 3:24:zerg --minutes 20 --level 2   # computer against computer, no screen
```

TypeScript (strict), Three.js, Vite and Vitest. A hand-rolled ECS over TypedArrays, with its own A* pathfinder. The simulation runs headless at a fixed 60 ticks per second and emits events; the Three.js view draws them with instanced models. The HUD is plain DOM.

| Folder | |
| --- | --- |
| `src/simulation`, `src/systems` | Game rules, including the computer player |
| `src/data` | Unit, building and upgrade numbers |
| `src/render3d` | Models, animation, terrain and effects |
| `src/input`, `src/ui` | Controls and HUD |
| `tools` | Computer matches, screenshots, the menu clip, audio |

`CLAUDE.md` describes the patterns the code follows. A push to `master` tests, builds and publishes the game to GitHub Pages.

## License

MIT

Fan project, not affiliated with Blizzard Entertainment.
