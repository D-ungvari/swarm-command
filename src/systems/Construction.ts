import { type AddonType, BuildingType, CommandMode, Faction, isTownHall, Mobility, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { ADDON_BUILDING, ADDON_OFFSET } from '../data/mobileStructures';
import { ADDON_DEFS } from '../data/techTree';
import { tieAddon } from '../ecs/addons';
import {
  BUILDING, buildingType, commandMode, droneInside, faction, hpCurrent, isAir, mobility, MOVEMENT, getPathWaypoint, movePathIndex, pathLengths, plannedBuilding, plannedCol, plannedRow, posX, posY, setPath, burrowed, loadedInto, targetEntity, unitType, UNIT_TYPE, vanished, velX, velY, workerCarrying, workerState,
} from '../ecs/components';
import { hasCompletedBuilding } from '../ecs/queries';
import { hasComponents, type EntityRef, type World } from '../ecs/world';
import { occupyGround, siteCentre, vacateGround } from '../map/Footprint';
import { findNearestWalkableTile, isBuildable, isKeptForMining, isOpenGeyser, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { canAimAt } from './FogSystem';
import type { GameCommand } from '../input/CommandQueue';
import type { CommandEffectResult } from '../simulation/Commands';
import { unitOrders } from '../simulation/Orders';
import { sendTo } from '../map/Routes';
import { cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import type { PlayerResources } from '../types';

/** Grown out of another structure, never placed. */
const UPGRADE_ONLY: ReadonlySet<number> = new Set([BuildingType.Lair, BuildingType.Hive, BuildingType.GreaterSpire, BuildingType.OrbitalCommand, BuildingType.PlanetaryFortress, BuildingType.CreepTumor, BuildingType.TechLab, BuildingType.Reactor]);

export type CreateBuilding = (type: BuildingType, owner: Faction, col: number, row: number) => number;

const REACH_TILES = 1.6;

export const isGasBuilding = (type: number): boolean => type === BuildingType.Refinery || type === BuildingType.Extractor;

/** Close enough to the footprint to start building. */
export function inBuildRange(worker: number, type: number, col: number, row: number): boolean {
  const def = BUILDING_DEFS[type]!;
  const at = siteCentre(type, col, row);
  const reach = REACH_TILES * TILE_SIZE;
  return Math.abs(posX[worker] - at.x) <= (def.tileWidth * TILE_SIZE) / 2 + reach && Math.abs(posY[worker] - at.y) <= (def.tileHeight * TILE_SIZE) / 2 + reach;
}

/** Why a structure cannot stand somewhere. */
export type SiteProblem = 'invalid-location' | 'on-creep' | 'needs-creep' | 'near-resources';

/**
 * What is wrong with one tile under a structure. By StarCraft II's masks (FootprintData.xml) creep keeps every footprint out except those that
 * need it, which is all of the Zerg's but the Hatchery, and gas works, which may stand anywhere; town halls stay away from minerals and gas.
 */
export function tileProblem(map: MapData, owner: Faction, type: number, col: number, row: number): SiteProblem | null {
  if (!isBuildable(map, col, row, 1, 1)) return 'invalid-location';
  const hall = isTownHall(type);
  if (hall && isKeptForMining(map, col, row)) return 'near-resources';
  const creep = map.creepMap[row * map.cols + col] === 1;
  if (owner === Faction.Zerg) return hall || creep ? null : 'needs-creep';
  return creep ? 'on-creep' : null;
}

/** Terrain, geyser and creep rules for a footprint, and the room town halls leave around minerals and gas. Null where it fits. */
export function siteProblem(map: MapData, owner: Faction, type: number, col: number, row: number): SiteProblem | null {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  if (isGasBuilding(type)) return isOpenGeyser(map, col, row) ? null : 'invalid-location';
  if (!isBuildable(map, col, row, tileWidth, tileHeight)) return 'invalid-location';
  for (let r = row - (tileHeight >> 1); r < row - (tileHeight >> 1) + tileHeight; r++) {
    for (let c = col - (tileWidth >> 1); c < col - (tileWidth >> 1) + tileWidth; c++) {
      const problem = tileProblem(map, owner, type, c, r);
      if (problem) return problem;
    }
  }
  return null;
}

export const canPlace = (map: MapData, owner: Faction, type: number, col: number, row: number): boolean => siteProblem(map, owner, type, col, row) === null;

/** Pay for a structure and break ground. The worker must be on site. */
export function startConstruction(
  world: World, worker: number, type: BuildingType, col: number, row: number, map: MapData,
  resources: Record<number, PlayerResources> | undefined, createBuilding: CreateBuilding,
): CommandEffectResult {
  const owner = faction[worker] as Faction;
  const def = BUILDING_DEFS[type];
  const res = resources?.[owner];
  if (!def || !res || unitType[worker] !== (owner === Faction.Zerg ? UnitType.Drone : UnitType.SCV)) return { status: 'rejected', reason: 'unavailable' };
  if (UPGRADE_ONLY.has(def.type)) return { status: 'rejected', reason: 'unavailable' };
  if (def.requires !== null && !hasCompletedBuilding(world, owner, def.requires)) return { status: 'rejected', reason: 'missing-prerequisite' };
  const problem = siteProblem(map, owner, type, col, row);
  if (problem) return { status: 'rejected', reason: problem };
  if (siteOccupant(world, worker, owner, type, col, row) > 0) return { status: 'rejected', reason: 'invalid-location' };
  if (res.minerals < def.costMinerals) return { status: 'rejected', reason: 'insufficient-minerals' };
  if (res.gas < def.costGas) return { status: 'rejected', reason: 'insufficient-gas' };
  const building = createBuilding(type, owner, col, row);
  if (!Number.isInteger(building) || building <= 0 || !hasComponents(world, building, BUILDING)) return { status: 'rejected', reason: 'unavailable' };
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  clearFootprint(world, worker, type, col, row, map);
  // The walk that brought the worker here is over
  unitOrders(world).clear(worker);
  plannedBuilding[worker] = 0;
  movePathIndex[worker] = -1;
  velX[worker] = velY[worker] = 0;
  if (owner === Faction.Zerg) {
    // The Drone goes into the structure and is used up when that is finished
    droneInside[building] = hpCurrent[worker];
    vanished[worker] = 1;
    hpCurrent[worker] = 0;
    return { status: 'applied' };
  }
  releaseBuilderAssignment(world, worker);
  setOrderRelationship(world, 'builder', building, worker);
  setOrderRelationship(world, 'worker', worker, building);
  workerState[worker] = WorkerState.Idle;
  targetEntity[worker] = -1;
  commandMode[worker] = CommandMode.Build;
  return { status: 'applied' };
}

/** Send an SCV to work on an unfinished structure. Returns false when it cannot get there. */
export function assignBuilder(world: World, worker: number, building: number, map: MapData): boolean {
  releaseBuilderAssignment(world, worker);
  cancelWorkerActivity(world, worker);
  unitOrders(world).clear(worker);
  plannedBuilding[worker] = 0;
  targetEntity[worker] = -1;
  setOrderRelationship(world, 'builder', building, worker);
  setOrderRelationship(world, 'worker', worker, building);
  commandMode[worker] = CommandMode.Build;
  return walkToStructure(worker, building, map);
}

/** Path to the edge of a structure. True when the worker is there already or on its way. */
export function walkToStructure(worker: number, building: number, map: MapData): boolean {
  movePathIndex[worker] = -1;
  if (besideStructure(worker, building)) return true;
  return sendTo(worker, posX[building], posY[building], map);
}

export function besideStructure(worker: number, building: number): boolean {
  const at = worldToTile(posX[building], posY[building]);
  return inBuildRange(worker, buildingType[building], at.col, at.row);
}

/** Site of the add-on beside a structure. */
export function addonSite(eid: number): { col: number; row: number } {
  const { col, row } = worldToTile(posX[eid], posY[eid]);
  return { col: col + ADDON_OFFSET.col, row: row + ADDON_OFFSET.row };
}

/** What keeps an add-on from going up beside a structure on this site. Creep that has crept under the structure itself does too (`Footprint3x3AddOn2x2`). */
export function addonProblem(map: MapData, col: number, row: number): SiteProblem | null {
  const problem = siteProblem(map, Faction.Terran, BuildingType.TechLab, col + ADDON_OFFSET.col, row + ADDON_OFFSET.row);
  if (problem) return problem;
  for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) if (map.creepMap[r * map.cols + c] === 1) return 'on-creep';
  return null;
}

/** Pay for an add-on, take the ground beside the structure and start it. It needs no SCV. */
export function startAddon(
  world: World, eid: number, addon: AddonType.TechLab | AddonType.Reactor, res: PlayerResources, map: MapData, createBuilding: CreateBuilding,
): CommandEffectResult {
  const def = ADDON_DEFS[addon];
  const { col, row } = worldToTile(posX[eid], posY[eid]);
  if (mobility[eid] !== Mobility.Fixed) return { status: 'rejected', reason: 'invalid-state' };
  const problem = addonProblem(map, col, row);
  if (problem) return { status: 'rejected', reason: problem };
  const beside = addonSite(eid);
  if (siteOccupant(world, eid, faction[eid] as Faction, ADDON_BUILDING[addon], beside.col, beside.row) > 0) return { status: 'rejected', reason: 'invalid-location' };
  if (res.minerals < def.minerals) return { status: 'rejected', reason: 'insufficient-minerals' };
  if (res.gas < def.gas) return { status: 'rejected', reason: 'insufficient-gas' };
  res.minerals -= def.minerals;
  res.gas -= def.gas;
  const site = addonSite(eid);
  const type = ADDON_BUILDING[addon];
  tieAddon(eid, createBuilding(type, faction[eid] as Faction, site.col, site.row));
  clearFootprint(world, eid, type, site.col, site.row, map);
  return { status: 'applied' };
}

/** Work a player lined up with Shift for one worker: more structures, orders, or first of all the load in its arms. */
export type WorkerTask =
  | { kind: 'build'; type: BuildingType; col: number; row: number }
  /** An order for this worker alone, given as if new once it is free. `target` says whether what was clicked is still the same. */
  | { kind: 'order'; command: GameCommand; target: EntityRef | null }
  /** Take home what it carries, then go on with the next. */
  | { kind: 'return' };

const tasksByWorld = new WeakMap<World, Map<number, WorkerTask[]>>();

export function workerTasks(world: World): Map<number, WorkerTask[]> {
  let tasks = tasksByWorld.get(world);
  if (!tasks) tasksByWorld.set(world, tasks = new Map());
  return tasks;
}

export const carryingHome = (worker: number): boolean => workerState[worker] === WorkerState.ReturningToBase && workerCarrying[worker] > 0;

/** Whether an order given with Shift has to go on the list: the worker is building, has a list already or is taking a load home. */
export const mustWait = (world: World, worker: number): boolean =>
  commandMode[worker] === CommandMode.Build || carryingHome(worker) || workerTasks(world).has(worker);

/** Add to the end of a worker's list. */
export function addWorkerTask(world: World, worker: number, task: WorkerTask): void {
  const tasks = workerTasks(world);
  let list = tasks.get(worker);
  if (!list) tasks.set(worker, list = carryingHome(worker) ? [{ kind: 'return' }] : []);
  list.push(task);
}

/** Line a structure up behind what the worker is doing. False where there is nothing to wait for, mining included. */
export function queueWorkerTask(world: World, worker: number, task: WorkerTask): boolean {
  if (!mustWait(world, worker) && unitOrders(world).count(worker) === 0) return false;
  addWorkerTask(world, worker, task);
  return true;
}

/** Structures a worker still has to put up, the one it is walking to included. */
export function waitingBuilds(world: World, worker: number): number {
  let count = plannedBuilding[worker] > 0 ? 1 : 0;
  for (const task of workerTasks(world).get(worker) ?? []) if (task.kind === 'build') count++;
  return count;
}

/** Visit every site one side's workers are on their way to or have lined up, worker by worker in building order. */
export function forEachPlannedSite(world: World, owner: number, visit: (worker: number, type: number, col: number, row: number) => void): void {
  const tasks = workerTasks(world);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== owner || (commandMode[eid] !== CommandMode.Build && !tasks.has(eid)) || hpCurrent[eid] <= 0) continue;
    if (commandMode[eid] === CommandMode.Build && plannedBuilding[eid] > 0) visit(eid, plannedBuilding[eid], plannedCol[eid], plannedRow[eid]);
    const list = tasks.get(eid);
    if (list) for (const task of list) if (task.kind === 'build') visit(eid, task.type, task.col, task.row);
  }
}

/** Whether a footprint would lie on a site that is already spoken for. */
export function overlapsPlannedSite(world: World, owner: number, type: number, col: number, row: number): boolean {
  const def = BUILDING_DEFS[type]!;
  const left = col - Math.floor(def.tileWidth / 2);
  const top = row - Math.floor(def.tileHeight / 2);
  let overlaps = false;
  forEachPlannedSite(world, owner, (_worker, otherType, otherCol, otherRow) => {
    const other = BUILDING_DEFS[otherType]!;
    const otherLeft = otherCol - Math.floor(other.tileWidth / 2);
    const otherTop = otherRow - Math.floor(other.tileHeight / 2);
    if (left < otherLeft + other.tileWidth && otherLeft < left + def.tileWidth && top < otherTop + other.tileHeight && otherTop < top + def.tileHeight) overlaps = true;
  });
  return overlaps;
}

/** Whether the way a unit still has to go leads through a box around a point. */
export function leadsThrough(eid: number, x: number, y: number, halfWidth: number, halfHeight: number): boolean {
  let fromX = posX[eid];
  let fromY = posY[eid];
  for (let i = movePathIndex[eid]; i < pathLengths[eid]; i++) {
    const [toX, toY] = getPathWaypoint(eid, i)!;
    // The part of this leg that is inside the box, between 0 and 1 of its length
    let enter = 0;
    let leave = 1;
    const clip = (from: number, way: number, low: number, high: number): void => {
      if (way === 0) { if (from <= low || from >= high) leave = -1; return; }
      const a = (low - from) / way;
      const b = (high - from) / way;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    };
    clip(fromX, toX - fromX, x - halfWidth, x + halfWidth);
    clip(fromY, toY - fromY, y - halfHeight, y + halfHeight);
    if (enter < leave) return true;
    fromX = toX;
    fromY = toY;
  }
  return false;
}

/** Walk ground units off a site where a structure has just gone up, come down or taken root, and send those around it whose way led through. */
/**
 * A unit that keeps a structure off this site, or 0: an enemy standing on it, or one dug in there, which cannot make way.
 * With `known` only those that the owner can see count, so that an order tells nothing about what is hidden.
 */
export function siteOccupant(world: World, worker: number, owner: Faction, type: number, col: number, row: number, known = false): number {
  const def = BUILDING_DEFS[type]!;
  const at = siteCentre(type, col, row);
  const halfWidth = (def.tileWidth * TILE_SIZE) / 2;
  const halfHeight = (def.tileHeight * TILE_SIZE) / 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === worker || isAir[eid] === 1 || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || !hasComponents(world, eid, MOVEMENT) || hasComponents(world, eid, BUILDING)) continue;
    if (faction[eid] === Faction.None || (faction[eid] === owner && burrowed[eid] === 0)) continue;
    if (Math.abs(posX[eid] - at.x) > halfWidth || Math.abs(posY[eid] - at.y) > halfHeight) continue;
    if (!known || faction[eid] === owner || canAimAt(world, owner, eid)) return eid;
  }
  return 0;
}

export function clearFootprint(world: World, worker: number, type: number, col: number, row: number, map: MapData): void {
  const def = BUILDING_DEFS[type]!;
  const at = siteCentre(type, col, row);
  const halfWidth = (def.tileWidth * TILE_SIZE) / 2;
  const halfHeight = (def.tileHeight * TILE_SIZE) / 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === worker || isAir[eid] === 1 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, MOVEMENT)) continue;
    if (Math.abs(posX[eid] - at.x) > halfWidth || Math.abs(posY[eid] - at.y) > halfHeight) {
      if (movePathIndex[eid] < 0 || !leadsThrough(eid, at.x, at.y, halfWidth - 1, halfHeight - 1)) continue;
      const [x, y] = getPathWaypoint(eid, pathLengths[eid] - 1)!;
      if (!sendTo(eid, x, y, map)) movePathIndex[eid] = -1;
      continue;
    }
    // The enemy is not shoved aside
    if (faction[eid] !== faction[worker] && faction[eid] !== Faction.None) continue;
    const tile = worldToTile(posX[eid], posY[eid]);
    const exit = findNearestWalkableTile(map, tile.col, tile.row);
    if (!exit) continue;
    const out = tileToWorld(exit.col, exit.row);
    setPath(eid, [[out.x, out.y]]);
    if (commandMode[eid] === CommandMode.Idle) commandMode[eid] = CommandMode.Move;
  }
}
