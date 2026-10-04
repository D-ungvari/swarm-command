# 026 — C04 command gateway boundary amendment

**Date:** 2026-10-04
**Task:** C04
**Status:** APPROVED; C04a IN PROGRESS

## Finding

The original six-file C04 scope could not satisfy the task's simulation-authority and feedback requirements. `BuildPlace` was accepted as a known command type but excluded from executable simulation commands and had no `CommandSystem` handler. Research, addons, and building upgrades lacked action IDs/handlers. Game UI callbacks directly spent resources and changed components; minimap commands directly wrote paths/command modes. Gateway dispatch results did not include final effect outcomes.

## Reviewed amendment

Independent review rejected the original scope and approved a 12-path aggregate as three serial slices, each within the eight-path cap:

- **C04a — command contract/admission (4):** `src/input/CommandQueue.ts`, `src/simulation/Commands.ts`, `src/simulation/CommandGateway.ts`, `tests/integration/commands.test.ts`. Append-only Research=47, Addon=48, BuildingUpgrade=49; preserve command values 0–46; define effect-result API.
- **C04b — authoritative execution (3):** `src/systems/CommandSystem.ts`, `src/simulation/Simulation.ts`, `src/Game.ts`. Execute relevant economy/construction actions transactionally and return final per-command outcomes. Keep the building factory callback optional on `SimulationStep`; reject BuildPlace if unavailable to avoid expanding into `tests/integration/simulation.test.ts`.
- **C04c — entrypoints/feedback (6):** `src/Game.ts`, `src/input/InputProcessor.ts`, `src/rendering/MinimapRenderer.ts`, `src/rendering/InfoPanelRenderer.ts`, `src/rendering/BuildMenuRenderer.ts`, `tests/integration/economy-entrypoints.test.ts`. Queue player actions and surface provisional/final feedback.

Review confirmed IDs 47–49 are append-only after current 0–46 with no count/range assumptions. `Game.ts` ownership order is C03 -> C04a -> C04b -> C04c -> C06. Command test ownership is E04a -> E04b -> C04a. All other file chains are updated in COORDINATION and the graph. No code files have been edited for C04 yet.
