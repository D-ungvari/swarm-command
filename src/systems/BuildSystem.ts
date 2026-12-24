import { settleTumor } from './CreepTumorSystem';
import type { BuildingDef } from '../types';
import { structureCargo } from '../data/cargo';
import { type World, hasComponents, entityExists } from '../ecs/world';
import {
  POSITION, BUILDING, WORKER, ATTACK,
  posX, posY, faction,
  buildState, buildProgress, buildTimeTotal,
  buildingType, hpCurrent, hpMax,
  supplyProvided as supplyProvidedArr,
  commandMode, workerState, workerBaseX, workerBaseY,
  movePathIndex, setPath,
  baseArmor, atkDamage, atkRange, atkCooldown, atkLastTime, atkSplash,
  canTargetGround, canTargetAir, targetEntity,
  burrowed, cargoCapacity, isDetector, detectionRange, plannedBuilding, plannedCol, plannedRow,
} from '../ecs/components';
import { BUILDING_DEFS } from '../data/buildings';
import { BuildState, BuildingType, CommandMode, WorkerState, WORKER_MINE_RANGE, Faction, TILE_SIZE, isHatchType } from '../constants';
import type { PlayerResources } from '../types';
import { worldToTile, tileToWorld, findNearestWalkableTile, type MapData } from '../map/MapData';
import { findNearestMineral } from '../ecs/queries';
import { besideStructure, inBuildRange, walkToStructure, startConstruction, type CreateBuilding } from './Construction';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { findPath } from '../map/Pathfinder';
import { cancelWorkerActivity, resolveOrderRelationship, setOrderRelationship } from '../simulation/OrderTransitions';

/** Give a finished structure its weapon and armour. It holds position, so the combat rules never try to walk it anywhere. */
export function armStructure(world: World, eid: number, def: BuildingDef): void {
  if (def.armor !== undefined) baseArmor[eid] = def.armor;
  if (!def.damage) return;
  world.mask[eid] |= ATTACK;
  atkDamage[eid] = def.damage;
  atkRange[eid] = (def.range ?? 0) * TILE_SIZE;
  atkCooldown[eid] = def.attackCooldown ?? 0;
  atkLastTime[eid] = 0;
  atkSplash[eid] = def.splashRadius ?? 0;
  canTargetGround[eid] = def.canTargetGround ?? 0;
  canTargetAir[eid] = def.canTargetAir ?? 0;
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.HoldPosition;
}

/**
 * Handles building construction progress.
 * Runs every tick. Builder SCV must be adjacent for progress to increment.
 */
export function buildSystem(
  world: World,
  dt: number,
  resources: Record<number, PlayerResources>,
  gameTime: number = 0,
  map?: MapData,
  createBuilding?: CreateBuilding,
  events?: SimulationEventSink,
): void {
  const bits = BUILDING | POSITION;
  if (map && createBuilding) placePlannedBuildings(world, resources, map, createBuilding, events);

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (buildState[eid] !== BuildState.UnderConstruction) continue;

    const isZerg = faction[eid] === Faction.Zerg;
    const builder = resolveOrderRelationship(world, 'builder', eid) ?? -1;

    if (!isZerg) {
      // Terran: Check builder exists and is close enough
      if (builder < 1 || !entityExists(world, builder) || !hasComponents(world, builder, WORKER)) {
        setOrderRelationship(world, 'builder', eid, -1);
        continue;
      }

      if (!besideStructure(builder, eid)) {
        // Still on the way, or knocked off course
        if (map && movePathIndex[builder] < 0 && !walkToStructure(builder, eid, map)) {
          setOrderRelationship(world, 'builder', eid, -1);
          commandMode[builder] = CommandMode.Idle;
        }
        continue;
      }

      // Orbit SCV around building during construction
      const angle = (gameTime * 1.0) + eid * 0.5; // slow rotation, unique per building
      const orbitRadius = 40; // px from building center
      posX[builder] = posX[eid] + Math.cos(angle) * orbitRadius;
      posY[builder] = posY[eid] + Math.sin(angle) * orbitRadius;
      movePathIndex[builder] = -1; // Clear any stale path
    }

    // Increment construction progress (Zerg: unconditional, Terran: builder in range)
    const increment = dt / buildTimeTotal[eid];
    buildProgress[eid] = Math.min(1.0, buildProgress[eid] + increment);

    // HP scales with progress
    hpCurrent[eid] = hpMax[eid] * (0.1 + 0.9 * buildProgress[eid]);

    // Check completion
    if (buildProgress[eid] >= 1.0) {
      buildState[eid] = BuildState.Complete;
      hpCurrent[eid] = hpMax[eid];
      buildProgress[eid] = 1.0;

      cargoCapacity[eid] = structureCargo(buildingType[eid]);

      if (buildingType[eid] === BuildingType.CreepTumor) { burrowed[eid] = 1; settleTumor(eid, gameTime); }

      // Grant supply
      const def = BUILDING_DEFS[buildingType[eid]];
      if (def && def.supplyProvided > 0) {
        supplyProvidedArr[eid] = def.supplyProvided;
        const fac = faction[eid];
        if (resources[fac]) {
          resources[fac].supplyProvided += def.supplyProvided;
        }
      }

      if (def) armStructure(world, eid, def);

      // Detector buildings: MissileTurret, SporeCrawler (range 11 tiles)
      const bt = buildingType[eid];
      if (bt === BuildingType.MissileTurret || bt === BuildingType.SporeCrawler) {
        isDetector[eid] = 1;
        detectionRange[eid] = 11 * TILE_SIZE;
      }

      // Release builder SCV (Terran only — Zerg drone was already consumed)
      if (!isZerg && builder > 0 && entityExists(world, builder)) {
        commandMode[builder] = CommandMode.Idle;
        cancelWorkerActivity(world, builder);
        // Move SCV out of the building footprint to nearest walkable tile
        if (map) {
          const bTile = worldToTile(posX[eid], posY[eid]);
          const walkTile = findNearestWalkableTile(map, bTile.col, bTile.row);
          if (walkTile) {
            const wp = tileToWorld(walkTile.col, walkTile.row);
            posX[builder] = wp.x;
            posY[builder] = wp.y;
          }
        }
      }
      setOrderRelationship(world, 'builder', eid, -1);

      // Auto-gather: when a base building completes, assign nearby idle workers to mine
      if (map && (bt === BuildingType.CommandCenter || isHatchType(bt))) {
        const bx = posX[eid];
        const by = posY[eid];
        const baseFac = faction[eid];
        const radiusSq = (15 * TILE_SIZE) * (15 * TILE_SIZE);
        const mineral = findNearestMineral(world, bx, by);
        if (mineral > 0) {
          for (let w = 1; w < world.nextEid; w++) {
            if (!hasComponents(world, w, WORKER | POSITION)) continue;
            if (faction[w] !== baseFac) continue;
            if (hpCurrent[w] <= 0) continue;
            if (workerState[w] !== WorkerState.Idle || commandMode[w] !== CommandMode.Idle) continue;
            const dx = posX[w] - bx;
            const dy = posY[w] - by;
            if (dx * dx + dy * dy > radiusSq) continue;
            setOrderRelationship(world, 'worker', w, mineral);
            workerState[w] = WorkerState.MovingToResource;
            commandMode[w] = CommandMode.Gather;
            workerBaseX[w] = bx;
            workerBaseY[w] = by;
            const resTile = worldToTile(posX[mineral], posY[mineral]);
            const walkTile = findNearestWalkableTile(map, resTile.col, resTile.row);
            if (walkTile) {
              const startTile = worldToTile(posX[w], posY[w]);
              const tilePath = findPath(map, startTile.col, startTile.row, walkTile.col, walkTile.row);
              if (tilePath.length > 0) {
                const wp: Array<[number, number]> = tilePath.map(([c, r]) => {
                  const p = tileToWorld(c, r);
                  return [p.x, p.y] as [number, number];
                });
                setPath(w, wp);
              }
            }
          }
        }
      }
    }
  }
}

/** Workers walking to a building site break ground when they get there. */
function placePlannedBuildings(
  world: World, resources: Record<number, PlayerResources>, map: MapData, createBuilding: CreateBuilding, events?: SimulationEventSink,
): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    const type = plannedBuilding[eid];
    if (type === 0) continue;
    // Any other order takes the worker off the job
    if (hpCurrent[eid] <= 0 || !hasComponents(world, eid, WORKER) || commandMode[eid] !== CommandMode.Build) { plannedBuilding[eid] = 0; continue; }
    const arrived = inBuildRange(eid, type, plannedCol[eid], plannedRow[eid]);
    if (!arrived && movePathIndex[eid] >= 0) continue;
    plannedBuilding[eid] = 0;
    commandMode[eid] = CommandMode.Idle;
    const result = arrived
      ? startConstruction(world, eid, type, plannedCol[eid], plannedRow[eid], map, resources, createBuilding)
      : { status: 'rejected' as const, reason: 'invalid-location' as const };
    if (result.status === 'rejected') events?.emit({ type: 'build-failed', faction: faction[eid], reason: result.reason });
  }
}
