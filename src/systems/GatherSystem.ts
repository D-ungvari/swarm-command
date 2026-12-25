import { assignDropOff, dropOffStands } from './DropOff';
import { type World, hasComponents, entityExists } from '../ecs/world';
import {
  POSITION, MOVEMENT, RESOURCE, WORKER, BUILDING,
  posX, posY, faction,
  workerState, workerCarrying, workerTargetEid, workerMineTimer,
  workerBaseX, workerBaseY, workerSpotX, workerSpotY,
  movePathIndex, setPath,
  resourceRemaining, resourceType, hpCurrent, hpMax,
  buildingType, buildState,
  workerCountOnResource, gatherLegSpeed, gatherLeft, moveSpeed, unitType,
} from '../ecs/components';
import { balanceMineralTarget, findNearestMineral, findLeastSaturatedMineral } from '../ecs/queries';
import {
  WorkerState, BuildState, TILE_SIZE,
  WORKER_CARRY_MINERALS, WORKER_CARRY_GAS, MINE_DURATION, GAS_MINE_DURATION, MINERAL_RETURN_DELAY, WORKER_ACCELERATION, GATHER_REACH, ARRIVAL_THRESHOLD, WORKER_MINE_RANGE,
  REPAIR_RATE, REPAIR_COST_RATIO, HARVEST_SEARCH, ResourceType, MULE_CARRY, MULE_MINE_MULT, UnitType,
} from '../constants';
import { bodyGap } from '../ecs/bodies';
import { isGasBuilding } from './Construction';
import { findPath } from '../map/Pathfinder';
import { sendTo } from '../map/Routes';
import { worldToTile, tileToWorld, findNearestWalkableTile, type MapData } from '../map/MapData';
import type { PlayerResources } from '../types';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import {
  beginMiningReservation, recordWorkerCargoKind, releaseMiningReservation,
  resolveOrderRelationship, setOrderRelationship, takeWorkerCargoKind,
} from '../simulation/OrderTransitions';

const MINERAL_LINE_RADIUS = 12 * TILE_SIZE;

/** Another field for a worker whose own is gone: one close by, or close to where that was. 0 where it is all mined out. */
function mineralAround(world: World, eid: number): number {
  return findNearestMineral(world, posX[eid], posY[eid], HARVEST_SEARCH)
    || (workerSpotX[eid] > 0 ? findNearestMineral(world, workerSpotX[eid], workerSpotY[eid], HARVEST_SEARCH) : 0);
}

/** If a worker is standing on an unwalkable tile, snap to the nearest walkable one. */
function ensureWalkable(eid: number, map: MapData): void {
  const tile = worldToTile(posX[eid], posY[eid]);
  if (tile.col < 0 || tile.col >= map.cols || tile.row < 0 || tile.row >= map.rows) return;
  if (map.walkable[tile.row * map.cols + tile.col] === 1) return;
  const walkable = findNearestWalkableTile(map, tile.col, tile.row);
  if (walkable) {
    const wp = tileToWorld(walkable.col, walkable.row);
    posX[eid] = wp.x;
    posY[eid] = wp.y;
  }
}

/**
 * Worker AI state machine: gather resources and deposit at base.
 * Runs every tick after AbilitySystem.
 */
export function gatherSystem(
  world: World,
  dt: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
  events?: SimulationEventSink,
): void {
  const bits = WORKER | POSITION | MOVEMENT;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;

    const state = workerState[eid] as WorkerState;
    if (state === WorkerState.Idle) continue;

    // Safety: if worker ended up on an unwalkable tile (building placed on them, etc.), push out
    // Mid-path a worker may clip the corner of a patch; snapping then could drop it behind the line.
    if (movePathIndex[eid] < 0) ensureWalkable(eid, map);

    switch (state) {
      case WorkerState.MovingToResource:
        tickMovingToResource(world, eid, map, events);
        break;
      case WorkerState.Mining:
        tickMining(world, eid, dt, map);
        break;
      case WorkerState.ReturningToBase:
        tickReturningToBase(world, eid, dt, map, resources);
        break;
      case WorkerState.Repairing:
        tickRepairing(world, eid, dt, map, resources);
        break;
    }
  }
}

/** Determine if a target entity is a gas source (Refinery/Extractor building that is complete with gas remaining) */
function isGasTarget(world: World, target: number): boolean {
  if (hasComponents(world, target, BUILDING)) {
    return isGasBuilding(buildingType[target]) &&
           buildState[target] === BuildState.Complete &&
           resourceRemaining[target] > 0;
  }
  return false;
}

/** The geyser that gas works at this place stand on, or 0. It keeps what is left in it when they fall. */
export function geyserUnder(world: World, x: number, y: number): number {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (resourceType[eid] === ResourceType.Gas && posX[eid] === x && posY[eid] === y && hasComponents(world, eid, RESOURCE) && !hasComponents(world, eid, BUILDING)) return eid;
  }
  return 0;
}

/** Get the carry amount for a given target */
function getCarryAmount(world: World, target: number): number {
  if (isGasTarget(world, target)) {
    return WORKER_CARRY_GAS;
  }
  return WORKER_CARRY_MINERALS;
}

function tickMovingToResource(world: World, eid: number, map: MapData, events?: SimulationEventSink): void {
  const target = resolveOrderRelationship(world, 'worker', eid) ?? workerTargetEid[eid];

  // Validate target still exists and has resources
  if (target < 1 || !entityExists(world, target)) {
    // Try to find a new mineral patch nearby
    const alt = mineralAround(world, eid);
    if (alt > 0) {
      setOrderRelationship(world, 'worker', eid, alt);
      pathToResource(eid, alt, map);
    } else {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
    }
    return;
  }

  // For Refinery buildings, check build state and resource remaining
  if (hasComponents(world, target, BUILDING)) {
    // Sent there early: wait beside it until it opens
    if (isGasBuilding(buildingType[target]) && buildState[target] === BuildState.UnderConstruction) {
      if (movePathIndex[eid] < 0 && !isAtResourceTile(eid, target, map)) pathToResource(eid, target, map);
      return;
    }
    if (!isGasTarget(world, target)) {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
      return;
    }
  } else if (resourceRemaining[target] <= 0) {
    // Mineral patch depleted
    const alt = mineralAround(world, eid);
    if (alt > 0) {
      setOrderRelationship(world, 'worker', eid, alt);
      pathToResource(eid, alt, map);
    } else {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
    }
    return;
  }

  // Check if within mining range
  // Buildings are multi-tile but posX/Y is the top-left tile center, so use a larger range
  const isBuilding = hasComponents(world, target, BUILDING);
  const mineRange = isBuilding ? WORKER_MINE_RANGE * 1.5 : WORKER_MINE_RANGE;
  const dx = posX[target] - posX[eid];
  const dy = posY[target] - posY[eid];
  const distSq = dx * dx + dy * dy;

  if (movePathIndex[eid] >= 0) return; // finish the approach so trip pacing holds

  if (distSq <= mineRange * mineRange) {
    tryStartMining(world, eid, target, map, events);
  } else {
    if (isAtResourceTile(eid, target, map)) {
      tryStartMining(world, eid, target, map, events);
      return;
    }
    // Not moving and not in range — try to path to resource
    const pathed = pathToResource(eid, target, map);
    if (!pathed) {
      if (isBuilding) {
        return; // Gas workers: don't fall back to minerals — retry next tick
      } else {
        // Can't reach this patch (blocked by other workers/terrain) — try a different one
        const alt = findLeastSaturatedMineral(world, posX[eid], posY[eid], 12 * TILE_SIZE);
        if (alt > 0 && alt !== target) {
          setOrderRelationship(world, 'worker', eid, alt);
          pathToResource(eid, alt, map);
        }
      }
    }
  }
}

/** One worker harvests a resource at a time: wait for it, or move to a less crowded patch. */
function tryStartMining(world: World, eid: number, target: number, map: MapData, events?: SimulationEventSink): void {
  // Hands already full: bring that load home first
  if (workerCarrying[eid] > 0) { returnCargo(world, eid, map); return; }
  if (unitType[eid] === UnitType.MULE) {
    // Shares the patch with an SCV, but not with another MULE
    if (!muleMining(world, target)) startMining(world, eid, target, events);
    return;
  }
  if (workerCountOnResource[target] > 0) {
    if (!isGasTarget(world, target)) {
      const better = balanceMineralTarget(world, target, posX[eid], posY[eid], MINERAL_LINE_RADIUS);
      if (better !== target) {
        setOrderRelationship(world, 'worker', eid, better);
        pathToResource(eid, better, map);
        return;
      }
    }
    movePathIndex[eid] = -1; // wait beside the occupied resource
    return;
  }
  startMining(world, eid, target, events);
}

function muleMining(world: World, target: number): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] === UnitType.MULE && workerState[eid] === WorkerState.Mining && workerTargetEid[eid] === target && hpCurrent[eid] > 0 && hasComponents(world, eid, WORKER)) return true;
  }
  return false;
}

/** Carry the load to the closest town hall. Without one the worker stops and keeps it. */
export function returnCargo(world: World, eid: number, map: MapData): void {
  if (!assignDropOff(world, eid)) {
    workerState[eid] = WorkerState.Idle;
    setOrderRelationship(world, 'worker', eid, -1);
    return;
  }
  workerState[eid] = WorkerState.ReturningToBase;
  workerMineTimer[eid] = 0;
  pathToBase(eid, map);
}

/** Enter Mining state for a worker at a resource target. */
function startMining(world: World, eid: number, target: number, events?: SimulationEventSink): void {
  beginMiningReservation(world, eid, target);
  workerMineTimer[eid] = isGasTarget(world, target) ? GAS_MINE_DURATION : MINE_DURATION * (unitType[eid] === UnitType.MULE ? MULE_MINE_MULT : 1);
  movePathIndex[eid] = -1;
  events?.emit({ type: 'sound', cue: 'gather' });
}

const APPROACH_SEARCH_RINGS = 3;

/** Tiles from the middle of a town hall to its wall. */
const HALL_REACH = 2;

/**
 * Walkable tile beside a resource where the way to the worker's town hall is shortest, and of several the one straight in front of the resource, so
 * that the workers of two neighbouring fields do not share a place.
 */
function resourceApproachTile(eid: number, target: number, map: MapData): { col: number; row: number } | null {
  const hall = worldToTile(workerBaseX[eid], workerBaseY[eid]);
  // A mineral field is two tiles wide, with its middle on the edge between them
  const left = Math.ceil(posX[target] / TILE_SIZE - 1);
  const right = Math.floor(posX[target] / TILE_SIZE);
  const row = Math.floor(posY[target] / TILE_SIZE);
  return approachTile(map, left, right, row, (c, r) => {
    const dc = Math.abs(c - hall.col);
    const dr = Math.abs(r - hall.row);
    const aside = c < left || c > right ? r !== row : false;
    return Math.hypot(Math.max(0, dc - HALL_REACH), Math.max(0, dr - HALL_REACH)) + (aside ? 0.1 : 0) + Math.hypot(dc, dr) * 0.01;
  });
}

/** Nearest ring of walkable tiles around an obstacle (tiles `left` to `right` of a row), picking the one of least cost. */
function approachTile(
  map: MapData, left: number, right: number, middleRow: number, cost: (col: number, row: number) => number,
): { col: number; row: number } | null {
  for (let ring = 1; ring <= APPROACH_SEARCH_RINGS; ring++) {
    let bestCol = -1;
    let bestRow = -1;
    let bestDist = Infinity;
    for (let row = middleRow - ring; row <= middleRow + ring; row++) {
      const edge = Math.abs(row - middleRow) === ring;
      for (let col = left - ring; col <= right + ring; col += edge ? 1 : right - left + ring * 2) {
        if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) continue;
        if (map.walkable[row * map.cols + col] !== 1) continue;
        const dist = cost(col, row);
        if (dist < bestDist) {
          bestDist = dist;
          bestCol = col;
          bestRow = row;
        }
      }
    }
    if (bestCol >= 0) return { col: bestCol, row: bestRow };
  }
  return findNearestWalkableTile(map, right, middleRow);
}

/** Workers jostle each other, so standing next to the approach tile counts as having arrived. */
function isAtResourceTile(eid: number, target: number, map: MapData): boolean {
  const approach = resourceApproachTile(eid, target, map);
  if (!approach) return false;
  const tile = worldToTile(posX[eid], posY[eid]);
  return Math.abs(tile.col - approach.col) <= 1 && Math.abs(tile.row - approach.row) <= 1;
}

function tickMining(world: World, eid: number, dt: number, map: MapData): void {
  workerMineTimer[eid] -= dt;
  if (workerMineTimer[eid] > 0) return;

  const target = resolveOrderRelationship(world, 'worker', eid) ?? workerTargetEid[eid];

  // Validate target
  if (target < 1 || !entityExists(world, target) || resourceRemaining[target] <= 0) {
    releaseMiningReservation(world, eid);
    const other = mineralAround(world, eid);
    if (other > 0) {
      setOrderRelationship(world, 'worker', eid, other);
      workerState[eid] = WorkerState.MovingToResource;
      pathToResource(eid, other, map);
    } else {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
    }
    return;
  }

  // Decrement saturation — worker is leaving to return to base
  releaseMiningReservation(world, eid);

  const carryAmount = unitType[eid] === UnitType.MULE ? MULE_CARRY : getCarryAmount(world, target);
  const isGasCargo = isGasTarget(world, target);

  // Pick up resources (capped at remaining)
  const amount = Math.min(carryAmount, resourceRemaining[target]);
  workerCarrying[eid] = amount;
  recordWorkerCargoKind(world, eid, isGasCargo);
  resourceRemaining[target] -= amount;

  // For non-Refinery resource entities, also reduce HP for depletion visual
  if (!hasComponents(world, target, BUILDING)) {
    hpCurrent[target] -= amount; // DeathSystem will remove when <= 0
  }

  returnCargo(world, eid, map);
  if (!isGasCargo && movePathIndex[eid] >= 0) {
    // A moment to pick up the load; the field is free for the next worker meanwhile
    movePathIndex[eid] = -1;
    workerMineTimer[eid] = MINERAL_RETURN_DELAY;
  }
}

function tickReturningToBase(
  world: World,
  eid: number,
  dt: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  if (workerMineTimer[eid] > 0) {
    workerMineTimer[eid] -= dt;
    if (workerMineTimer[eid] <= 0) returnCargo(world, eid, map);
    return;
  }
  const dx = workerBaseX[eid] - posX[eid];
  const dy = workerBaseY[eid] - posY[eid];
  // Deposit once the trip ends, i.e. at the town hall wall or as close as this worker can get
  if (movePathIndex[eid] >= 0 && dx * dx + dy * dy > TILE_SIZE * TILE_SIZE) return;

  if (!dropOffStands(world, eid)) { returnCargo(world, eid, map); return; }

  // Determine what we're carrying based on target
  const target = resolveOrderRelationship(world, 'worker', eid) ?? workerTargetEid[eid];
  const recordedKind = takeWorkerCargoKind(world, eid);
  const isGas = recordedKind ?? (target >= 1 && entityExists(world, target) && isGasTarget(world, target));

  // Deposit
  const fac = faction[eid];
  if (resources[fac]) {
    if (isGas) {
      resources[fac].gas += workerCarrying[eid];
    } else {
      resources[fac].minerals += workerCarrying[eid];
    }
  }
  workerCarrying[eid] = 0;

  // Go back for more — pick the least-saturated nearby mineral patch
  if (target >= 1 && entityExists(world, target) && resourceRemaining[target] > 0) {
    // For Refinery (gas), stick with the same one
    const gasWorks = hasComponents(world, target, BUILDING) && isGasBuilding(buildingType[target]);
    if (hasComponents(world, target, BUILDING) && !gasWorks) {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
      return;
    }
    if (gasWorks) {
      // Gas: always return to same refinery, whatever the last load was
      workerState[eid] = WorkerState.MovingToResource;
      pathToResource(eid, target, map);
    } else {
      // Mineral: stay on the same patch unless that leaves the line uneven
      workerState[eid] = WorkerState.MovingToResource;
      const nextTarget = unitType[eid] === UnitType.MULE ? target : balanceMineralTarget(world, target, posX[eid], posY[eid], MINERAL_LINE_RADIUS);
      setOrderRelationship(world, 'worker', eid, nextTarget);
      pathToResource(eid, nextTarget, map);
    }
  } else {
    // Original target gone — find any nearby mineral
    const alt = findLeastSaturatedMineral(world, posX[eid], posY[eid], 12 * TILE_SIZE)
      || mineralAround(world, eid);
    if (alt > 0) {
      setOrderRelationship(world, 'worker', eid, alt);
      workerState[eid] = WorkerState.MovingToResource;
      pathToResource(eid, alt, map);
    } else {
      workerState[eid] = WorkerState.Idle;
      setOrderRelationship(world, 'worker', eid, -1);
    }
  }
}

const REPAIR_RANGE = WORKER_MINE_RANGE * 2; // px from the middle of a unit
/** And from the wall of a structure, so that a town hall can be repaired from every side. */
const REPAIR_GAP = TILE_SIZE;

function tickRepairing(
  world: World,
  eid: number,
  dt: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  const target = resolveOrderRelationship(world, 'worker', eid) ?? workerTargetEid[eid];

  // Validate target still exists and is alive
  if (target < 1 || !entityExists(world, target) || hpCurrent[target] <= 0) {
    workerState[eid] = WorkerState.Idle;
    setOrderRelationship(world, 'worker', eid, -1);
    return;
  }

  // Check if target is still damaged
  if (hpCurrent[target] >= hpMax[target]) {
    workerState[eid] = WorkerState.Idle;
    setOrderRelationship(world, 'worker', eid, -1);
    return;
  }

  // Check if player has minerals
  const fac = faction[eid];
  const res = resources[fac];
  if (!res || res.minerals <= 0) {
    workerState[eid] = WorkerState.Idle;
    setOrderRelationship(world, 'worker', eid, -1);
    return;
  }

  // Check range
  const away = buildingType[target] > 0 ? bodyGap(eid, target) - REPAIR_GAP : Math.hypot(posX[target] - posX[eid], posY[target] - posY[eid]) - REPAIR_RANGE;
  if (away > 0) {
    // Out of range — path toward target
    if (movePathIndex[eid] < 0) {
      pathToEntity(eid, target, map);
    }
    return;
  }

  // In range — stop movement and repair
  movePathIndex[eid] = -1;

  const hpToRestore = Math.min(
    REPAIR_RATE * dt,
    hpMax[target] - hpCurrent[target],
  );

  // Cap by available minerals
  const affordable = Math.min(hpToRestore, res.minerals / REPAIR_COST_RATIO);
  if (affordable <= 0) {
    workerState[eid] = WorkerState.Idle;
    setOrderRelationship(world, 'worker', eid, -1);
    return;
  }

  const actualRestore = Math.min(affordable, hpMax[target] - hpCurrent[target]);
  hpCurrent[target] += actualRestore;
  res.minerals -= actualRestore * REPAIR_COST_RATIO;
}

/**
 * A mining leg as a worker walks it in StarCraft II: it gathers way, holds its speed and brakes again. A trip lasts what
 * it lasts there, so the speed it holds is the one that fills that time over the way it has from tile to tile.
 */
function setGatherPath(eid: number, tilePath: Array<[number, number]>): void {
  let length = 0;
  let x = posX[eid];
  let y = posY[eid];
  const worldPath = tilePath.map(([c, r]): [number, number] => {
    const wp = tileToWorld(c, r);
    length += Math.hypot(wp.x - x, wp.y - y);
    x = wp.x;
    y = wp.y;
    return [wp.x, wp.y];
  });
  setPath(eid, worldPath);
  const way = Math.max(0, length - ARRIVAL_THRESHOLD);
  const gain = WORKER_ACCELERATION * TILE_SIZE;
  const seconds = legSeconds(Math.max(length, wayToHall(eid)), moveSpeed[eid]);
  // way = speed * seconds - speed² / gain
  gatherLegSpeed[eid] = Math.max(TILE_SIZE / 4, (gain * seconds - Math.sqrt(Math.max(0, (gain * seconds) ** 2 - 4 * gain * way))) / 2);
  gatherLeft[eid] = way;
}

/** Pixels a worker walks in StarCraft II between the wall of what it mines and its town hall, which is round to it: from tile to tile it would be less. */
function wayToHall(eid: number): number {
  const target = workerTargetEid[eid];
  if (target < 1 || resourceType[target] === 0) return 0;
  const gas = resourceType[target] === ResourceType.Gas;
  const dx = Math.abs(posX[target] - workerBaseX[eid]) - (gas ? 1.5 : 1) * TILE_SIZE;
  const dy = Math.abs(posY[target] - workerBaseY[eid]) - (gas ? 1.5 : 0.5) * TILE_SIZE;
  return Math.hypot(Math.max(0, dx), Math.max(0, dy)) - GATHER_REACH * TILE_SIZE;
}

/** Seconds for a way of so many pixels from standing to standing, with a top speed in pixels per second. */
function legSeconds(way: number, topSpeed: number): number {
  const gain = WORKER_ACCELERATION * TILE_SIZE;
  return way * gain < topSpeed * topSpeed ? 2 * Math.sqrt(way / gain) : way / topSpeed + topSpeed / gain;
}

function pathToEntity(eid: number, target: number, map: MapData): void {
  sendTo(eid, posX[target], posY[target], map);
}

function pathToResource(eid: number, target: number, map: MapData): boolean {
  workerSpotX[eid] = posX[target];
  workerSpotY[eid] = posY[target];
  // Resource tiles are unwalkable — walk to the side facing the town hall
  const walkable = resourceApproachTile(eid, target, map);
  if (!walkable) return false;

  const startTile = worldToTile(posX[eid], posY[eid]);

  // Already at the destination tile — no path needed
  if (startTile.col === walkable.col && startTile.row === walkable.row) return true;

  const tilePath = findPath(map, startTile.col, startTile.row, walkable.col, walkable.row);

  if (tilePath.length > 0) {
    setGatherPath(eid, tilePath);
    return true;
  }
  return false;
}

function pathToBase(eid: number, map: MapData): void {
  const baseTile = worldToTile(workerBaseX[eid], workerBaseY[eid]);
  const startTile = worldToTile(posX[eid], posY[eid]);
  // The town hall occupies its own tiles — walk to the edge nearest the worker
  const walkable = approachTile(map, baseTile.col, baseTile.col, baseTile.row, (col, row) => (col - startTile.col) ** 2 + (row - startTile.row) ** 2);
  if (!walkable) return;

  // Already at the base tile — no path needed, deposit will happen immediately
  if (startTile.col === walkable.col && startTile.row === walkable.row) {
    movePathIndex[eid] = -1;
    return;
  }

  const tilePath = findPath(map, startTile.col, startTile.row, walkable.col, walkable.row);

  if (tilePath.length > 0) {
    setGatherPath(eid, tilePath);
  } else {
    // Fallback: no path found, deposit will trigger via movePathIndex < 0
    movePathIndex[eid] = -1;
  }
}
