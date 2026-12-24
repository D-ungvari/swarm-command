import { type World, hasComponents } from '../ecs/world';
import { armStructure } from './BuildSystem';
import {
  BUILDING, POSITION,
  buildState, buildingType,
  prodUnitType, prodProgress, prodTimeTotal,
  prodSlot2UnitType, prodSlot2Progress, prodSlot2TimeTotal,
  prodQueue, prodQueueLen, prodQueueProgress, PROD_QUEUE_MAX,
  posX, posY, faction, rallyX, rallyY, rallyTargetEid, hpCurrent, hpMax,
  commandMode, setPath,
  workerState, workerTargetEid, workerBaseX, workerBaseY,
  WORKER,
  larvaCount, larvaRegenTimer, injectQueue, injectTimer,
  addonPending, addonProgress, addonType,
  upgradingTo, upgradeProgress, upgradeTimeTotal, energy,
} from '../ecs/components';
import { BuildState, BuildingType, CommandMode, UnitType, WorkerState, LARVA_MAX, LARVA_INJECT_MAX, LARVA_REGEN_TIME, INJECT_LARVA_BONUS, INJECT_LARVA_TIME, AddonType, isHatchType, ORBITAL_ENERGY_START } from '../constants';
import type { PlayerResources } from '../types';
import type { MapData } from '../map/MapData';
import { findNearestWalkableTile, worldToTile, tileToWorld } from '../map/MapData';
import { findPath } from '../map/Pathfinder';
import { BUILDING_DEFS } from '../data/buildings';
import { productionOrder } from '../data/techTree';
import { findNearestMineral } from '../ecs/queries';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { hasSupplyFor, removeQueued } from './ProductionQueue';
import { UPGRADE_RESEARCH_OFFSET } from './UpgradeSystem';

type SpawnFn = (type: number, fac: number, x: number, y: number) => number;

/**
 * Handles unit production from completed buildings, with a queue of up to 5.
 * Runs every tick.
 */
export function productionSystem(
  world: World,
  dt: number,
  resources: Record<number, PlayerResources>,
  map: MapData,
  spawnFn: SpawnFn,
  gameTime: number,
  events?: SimulationEventSink,
): void {
  const bits = BUILDING | POSITION;

  // ── Larva regeneration (Zerg Hatchery/Lair/Hive) ──
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING)) continue;
    if (!isHatchType(buildingType[eid])) continue;
    if (buildState[eid] !== BuildState.Complete) continue;

    // Inject larva completion
    if (injectTimer[eid] > 0 && gameTime >= injectTimer[eid]) {
      larvaCount[eid] = Math.min(larvaCount[eid] + INJECT_LARVA_BONUS, LARVA_INJECT_MAX);
      injectTimer[eid] = 0;
      if (injectQueue[eid] > 0) {
        injectQueue[eid]--;
        injectTimer[eid] = gameTime + INJECT_LARVA_TIME;
      }
    }

    // Regular larva regeneration
    if (larvaCount[eid] < LARVA_MAX) {
      larvaRegenTimer[eid] -= dt;
      if (larvaRegenTimer[eid] <= 0) {
        larvaCount[eid]++;
        larvaRegenTimer[eid] = larvaCount[eid] < LARVA_MAX ? LARVA_REGEN_TIME : 0;
      }
    }
  }

  // ── Building upgrade tick (Hatchery→Lair→Hive) ──
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING)) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (upgradingTo[eid] === 0) continue;

    upgradeProgress[eid] -= dt;
    if (upgradeProgress[eid] <= 0) {
      // Upgrade complete: transform building
      const targetType = upgradingTo[eid] as BuildingType;
      const targetDef = BUILDING_DEFS[targetType];
      buildingType[eid] = targetType;
      if (targetDef) {
        hpCurrent[eid] += targetDef.hp - hpMax[eid];
        hpMax[eid] = targetDef.hp;
        armStructure(world, eid, targetDef);
      }
      if (targetType === BuildingType.OrbitalCommand) energy[eid] = ORBITAL_ENERGY_START;
      upgradingTo[eid] = 0;
      upgradeProgress[eid] = 0;
      upgradeTimeTotal[eid] = 0;
    }
  }

  // Helper: spawn a completed unit, rally, and auto-gather
  function spawnCompleted(eid: number, uType: number): void {
    const fac = faction[eid];
    const bDef = BUILDING_DEFS[buildingType[eid]];
    const bTile = worldToTile(posX[eid], posY[eid]);
    const spawnTileRow = bTile.row + (bDef ? Math.ceil(bDef.tileHeight / 2) + 1 : 2);
    const walkable = findNearestWalkableTile(map, bTile.col, spawnTileRow);

    let sx: number, sy: number;
    if (walkable) {
      const wp = tileToWorld(walkable.col, walkable.row);
      sx = wp.x;
      sy = wp.y;
    } else {
      sx = posX[eid];
      sy = posY[eid] + 64;
    }

    const newEid = spawnFn(uType, fac, sx, sy);
    events?.emit({ type: 'sound', cue: 'production-complete' });

    if (rallyX[eid] >= 0 && newEid > 0) {
      const isWorker = hasComponents(world, newEid, WORKER);
      const rallyRes = rallyTargetEid[eid];

      // Smart rally: worker rallied to resource → auto-gather
      if (isWorker && rallyRes > 0) {
        workerTargetEid[newEid] = rallyRes;
        workerState[newEid] = WorkerState.MovingToResource;
        commandMode[newEid] = CommandMode.Gather;
        workerBaseX[newEid] = posX[eid];
        workerBaseY[newEid] = posY[eid];
        const resTile = worldToTile(posX[rallyRes], posY[rallyRes]);
        const walkTile = findNearestWalkableTile(map, resTile.col, resTile.row);
        if (walkTile) {
          const startTile = worldToTile(sx, sy);
          const tilePath = findPath(map, startTile.col, startTile.row, walkTile.col, walkTile.row);
          if (tilePath.length > 0) {
            const worldPath: Array<[number, number]> = tilePath.map(([c, r]) => {
              const wp2 = tileToWorld(c, r);
              return [wp2.x, wp2.y] as [number, number];
            });
            setPath(newEid, worldPath);
          }
        }
      } else {
        // Combat units: attack-move to rally. Workers without resource target: move.
        commandMode[newEid] = isWorker ? CommandMode.Move : CommandMode.AttackMove;
        const startTile = worldToTile(sx, sy);
        const endTile = worldToTile(rallyX[eid], rallyY[eid]);
        const tilePath = findPath(map, startTile.col, startTile.row, endTile.col, endTile.row);
        if (tilePath.length > 0) {
          const worldPath: Array<[number, number]> = tilePath.map(([c, r]) => {
            const wp2 = tileToWorld(c, r);
            return [wp2.x, wp2.y] as [number, number];
          });
          setPath(newEid, worldPath);
        }
      }
    }

    if (newEid > 0 && hasComponents(world, newEid, WORKER) && rallyX[eid] < 0) {
      const mineral = findNearestMineral(world, sx, sy);
      if (mineral > 0) {
        workerTargetEid[newEid] = mineral;
        workerState[newEid] = WorkerState.MovingToResource;
        commandMode[newEid] = CommandMode.Gather;
        workerBaseX[newEid] = posX[eid];
        workerBaseY[newEid] = posY[eid];
        const resTile = worldToTile(posX[mineral], posY[mineral]);
        const walkTile = findNearestWalkableTile(map, resTile.col, resTile.row);
        if (walkTile) {
          const startTile = worldToTile(sx, sy);
          const tilePath = findPath(map, startTile.col, startTile.row, walkTile.col, walkTile.row);
          if (tilePath.length > 0) {
            const worldPath: Array<[number, number]> = tilePath.map(([c, r]) => {
              const wp2 = tileToWorld(c, r);
              return [wp2.x, wp2.y] as [number, number];
            });
            setPath(newEid, worldPath);
          }
        }
      }
    }
  }

  /** Next trainee, or null while the queue is empty or the player is supply blocked. */
  function dequeueNext(eid: number): { type: number; buildTime: number } | null {
    if (prodQueueLen[eid] === 0) return null;
    const type = prodQueue[eid * PROD_QUEUE_MAX];
    const res = resources[faction[eid]];
    if (res && !hasSupplyFor(world, faction[eid], res, type)) return null;
    removeQueued(eid, 0);
    return { type, buildTime: productionOrder(type).time };
  }

  function finish(eid: number, type: number): void {
    for (let i = 0; i < productionOrder(type).units; i++) spawnCompleted(eid, type);
  }

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    const bt = buildingType[eid] as BuildingType;
    if (bt === BuildingType.EngineeringBay || bt === BuildingType.EvolutionChamber || bt === BuildingType.Armory) continue;

    const hasReactor = addonType[eid] === AddonType.Reactor;
    const isZergBase = isHatchType(bt);

    if (addonPending[eid] > 0) {
      addonProgress[eid] -= dt;
      if (addonProgress[eid] > 0) continue;
      addonType[eid] = addonPending[eid];
      addonPending[eid] = 0;
    }

    if (isZergBase) { hatch(eid); continue; }

    // ── Slot 1 ── (a research marker is handled by the upgrade system)
    if (prodUnitType[eid] !== 0 && prodUnitType[eid] < UPGRADE_RESEARCH_OFFSET) {
      prodProgress[eid] -= dt;
      if (prodProgress[eid] <= 0) {
        const done = prodUnitType[eid];
        prodUnitType[eid] = 0;
        prodProgress[eid] = prodTimeTotal[eid] = 0;
        finish(eid, done);
      }
    }
    if (prodUnitType[eid] === 0) {
      const next = dequeueNext(eid);
      if (next) {
        prodUnitType[eid] = next.type;
        prodProgress[eid] = prodTimeTotal[eid] = next.buildTime;
      }
    }

    // ── Slot 2 (Reactor only) ──
    if (!hasReactor) continue;
    if (prodSlot2UnitType[eid] !== 0) {
      prodSlot2Progress[eid] -= dt;
      if (prodSlot2Progress[eid] <= 0) {
        const done = prodSlot2UnitType[eid];
        prodSlot2UnitType[eid] = 0;
        prodSlot2Progress[eid] = prodSlot2TimeTotal[eid] = 0;
        finish(eid, done);
      }
    }
    if (prodSlot2UnitType[eid] === 0) {
      const next = dequeueNext(eid);
      if (next) {
        prodSlot2UnitType[eid] = next.type;
        prodSlot2Progress[eid] = prodSlot2TimeTotal[eid] = next.buildTime;
      }
    }
  }

  /** Eggs all grow at once; Queens grow one after another. */
  function hatch(eid: number): void {
    const base = eid * PROD_QUEUE_MAX;
    let queenGrowing = false;
    if (prodUnitType[eid] !== 0 && prodUnitType[eid] < UPGRADE_RESEARCH_OFFSET) {
      queenGrowing = prodUnitType[eid] === UnitType.Queen;
      prodProgress[eid] -= dt;
      if (prodProgress[eid] <= 0) {
        const done = prodUnitType[eid];
        prodUnitType[eid] = 0;
        prodProgress[eid] = prodTimeTotal[eid] = 0;
        finish(eid, done);
      }
    }
    for (let i = 0; i < prodQueueLen[eid]; i++) {
      const type = prodQueue[base + i];
      if (type === UnitType.Queen) {
        if (queenGrowing) continue;
        queenGrowing = true;
      }
      prodQueueProgress[base + i] -= dt;
      if (prodQueueProgress[base + i] > 0) continue;
      removeQueued(eid, i);
      i--;
      finish(eid, type);
    }
  }
}
