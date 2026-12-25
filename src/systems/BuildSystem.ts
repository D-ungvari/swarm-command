import { TUMOR_FLIGHT_GROWTH } from '../data/castTimes';
import { inTransit } from '../ecs/casting';
import { loadedInto, tumorReadyAt } from '../ecs/components';
import { settleTumor } from './CreepTumorSystem';
import { isAddon } from '../data/mobileStructures';
import { tieAddon } from '../ecs/addons';
import { takeOverAddon } from './MobileStructures';
import type { BuildingDef } from '../types';
import { structureCargo } from '../data/cargo';
import { upgradeStructure } from './UnitTraits';
import { type World, hasComponents, entityExists } from '../ecs/world';
import {
  POSITION, BUILDING, WORKER, ATTACK,
  posX, posY, faction,
  buildState, buildProgress, buildTimeTotal,
  buildingType, hpCurrent, hpMax,
  supplyProvided as supplyProvidedArr,
  commandMode, workerState, workerBaseX, workerBaseY,
  movePathIndex,
  bonusDmg, bonusVsTag, baseArmor, atkDamage, atkRange, atkCooldown, atkLastTime, atkSplash,
  canTargetGround, canTargetAir, targetEntity,
  addonHost, burrowed, cargoCapacity, isDetector, detectionRange, plannedBuilding, plannedCol, plannedPatience, plannedRow,
} from '../ecs/components';
import { BUILDING_DEFS } from '../data/buildings';
import { BuildState, BuildingType, CommandMode, WorkerState, Faction, TILE_SIZE, isHatchType } from '../constants';
import type { PlayerResources } from '../types';
import { worldToTile, tileToWorld, findNearestWalkableTile, type MapData } from '../map/MapData';
import { findNearestMineral } from '../ecs/queries';
import { besideStructure, inBuildRange, isGasBuilding, walkToStructure, startConstruction, workerTasks, type CreateBuilding } from './Construction';
import { assignDropOff } from './DropOff';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { sendTo } from '../map/Routes';
import { unitOrders } from '../simulation/Orders';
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
  bonusDmg[eid] = def.bonusDamage ?? 0;
  bonusVsTag[eid] = def.bonusVsTag ?? -1;
  atkSplash[eid] = def.splashRadius ?? 0;
  canTargetGround[eid] = def.canTargetGround ?? 0;
  canTargetAir[eid] = def.canTargetAir ?? 0;
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.HoldPosition;
}

/** Missile Turrets and Spore Crawlers see what is hidden, 11 tiles around. */
export function startDetecting(eid: number): void {
  if (buildingType[eid] !== BuildingType.MissileTurret && buildingType[eid] !== BuildingType.SporeCrawler) return;
  isDetector[eid] = 1;
  detectionRange[eid] = 11 * TILE_SIZE;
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
    const addon = isAddon(buildingType[eid]);
    const builder = resolveOrderRelationship(world, 'builder', eid) ?? -1;

    if (!isZerg && !addon) {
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
      const orbitRadius = (BUILDING_DEFS[buildingType[eid]]!.tileWidth * TILE_SIZE) / 2 + 8; // px from the centre: right at the wall
      posX[builder] = posX[eid] + Math.cos(angle) * orbitRadius;
      posY[builder] = posY[eid] + Math.sin(angle) * orbitRadius;
      movePathIndex[builder] = -1; // Clear any stale path
    }

    // Increment construction progress (Zerg: unconditional, Terran: builder in range)
    let increment = dt / buildTimeTotal[eid];
    // A tumor thrown by another has to land first
    if (buildingType[eid] === BuildingType.CreepTumor && inTransit(eid)) {
      if (gameTime >= tumorReadyAt[eid]) loadedInto[eid] = 0; else increment *= TUMOR_FLIGHT_GROWTH;
    }
    increment = Math.min(increment, 1 - buildProgress[eid]);
    buildProgress[eid] += increment;

    // HP scales with progress; an add-on keeps the hits it has taken
    if (addon) hpCurrent[eid] = Math.min(hpMax[eid], hpCurrent[eid] + hpMax[eid] * 0.9 * increment);
    else hpCurrent[eid] = hpMax[eid] * (0.1 + 0.9 * buildProgress[eid]);

    // Check completion
    if (buildProgress[eid] >= 1.0) {
      buildState[eid] = BuildState.Complete;
      if (!addon || hpMax[eid] - hpCurrent[eid] < 0.5) hpCurrent[eid] = hpMax[eid];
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
      upgradeStructure(eid, resources[faction[eid]]?.upgrades);

      const bt = buildingType[eid];
      startDetecting(eid);
      takeOverAddon(world, eid);
      if (addonHost[eid] > 0) tieAddon(addonHost[eid], eid);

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

      // Whoever built a Refinery starts collecting from it, unless there is more to build
      if (!isZerg && builder > 0 && hpCurrent[builder] > 0 && isGasBuilding(bt) && !workerTasks(world).get(builder)?.length && assignDropOff(world, builder)) {
        setOrderRelationship(world, 'worker', builder, eid);
        workerState[builder] = WorkerState.MovingToResource;
        commandMode[builder] = CommandMode.Gather;
      }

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
            sendTo(w, posX[mineral], posY[mineral], map);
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
    const patience = plannedPatience[eid];
    plannedBuilding[eid] = 0;
    commandMode[eid] = CommandMode.Idle;
    const result = arrived
      ? startConstruction(world, eid, type, plannedCol[eid], plannedRow[eid], map, resources, createBuilding)
      : { status: 'rejected' as const, reason: 'invalid-location' as const };
    if (result.status === 'rejected' && arrived && patience > 0 && (result.reason === 'insufficient-minerals' || result.reason === 'insufficient-gas')) {
      plannedBuilding[eid] = type;
      commandMode[eid] = CommandMode.Build;
      movePathIndex[eid] = -1;
      unitOrders(world).clear(eid); // the walk is over; an order left open would send it idle
      plannedPatience[eid] = 2;
      if (patience === 2) continue;
    }
    if (result.status === 'rejected') events?.emit({ type: 'build-failed', faction: faction[eid], reason: result.reason });
  }
}
