import { AddonType, BuildingType, CommandMode, Faction, Mobility, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { ADDON_DEFS } from '../data/techTree';
import {
  addonPending, addonProgress, addonTimeTotal, BUILDING, buildingType, commandMode, faction, hpCurrent, isAir, mobility, MOVEMENT, movePathIndex, plannedBuilding, plannedCol, plannedRow, posX, posY, setPath, targetEntity, unitType, UNIT_TYPE, vanished, velX, velY, workerState,
} from '../ecs/components';
import { hasCompletedBuilding } from '../ecs/queries';
import { hasComponents, type EntityRef, type World } from '../ecs/world';
import { findNearestWalkableTile, isBuildable, isGeyserTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import type { CommandEffectResult } from '../simulation/Commands';
import { unitOrders } from '../simulation/Orders';
import { sendTo } from '../map/Routes';
import { cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import type { PlayerResources } from '../types';

/** Grown out of another structure, never placed. */
const UPGRADE_ONLY: ReadonlySet<number> = new Set([BuildingType.Lair, BuildingType.Hive, BuildingType.OrbitalCommand, BuildingType.PlanetaryFortress, BuildingType.CreepTumor, BuildingType.TechLab, BuildingType.Reactor]);

export type CreateBuilding = (type: BuildingType, owner: Faction, col: number, row: number) => number;

const REACH_TILES = 1.6;

export const isGasBuilding = (type: number): boolean => type === BuildingType.Refinery || type === BuildingType.Extractor;

/** Close enough to the footprint to start building. */
export function inBuildRange(worker: number, type: number, col: number, row: number): boolean {
  const def = BUILDING_DEFS[type]!;
  const at = tileToWorld(col, row);
  const reach = REACH_TILES * TILE_SIZE;
  return Math.abs(posX[worker] - at.x) <= (def.tileWidth * TILE_SIZE) / 2 + reach && Math.abs(posY[worker] - at.y) <= (def.tileHeight * TILE_SIZE) / 2 + reach;
}

/** Terrain, geyser and creep rules for a footprint. */
export function canPlace(map: MapData, owner: Faction, type: number, col: number, row: number): boolean {
  const def = BUILDING_DEFS[type]!;
  if (isGasBuilding(type)) return isGeyserTile(map, col, row, def.tileWidth, def.tileHeight);
  if (!isBuildable(map, col, row, def.tileWidth, def.tileHeight)) return false;
  return owner !== Faction.Zerg || type === BuildingType.Hatchery || map.creepMap[row * map.cols + col] === 1;
}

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
  if (!canPlace(map, owner, type, col, row)) return { status: 'rejected', reason: 'invalid-location' };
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
    // The Drone becomes the structure
    vanished[worker] = 1;
    hpCurrent[worker] = 0;
    return { status: 'applied' };
  }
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

/** Pay for an add-on and start its timer. Returns false when the player cannot afford it. */
export function startAddon(eid: number, addon: AddonType.TechLab | AddonType.Reactor, res: PlayerResources): boolean {
  const def = ADDON_DEFS[addon];
  if (mobility[eid] !== Mobility.Fixed || res.minerals < def.minerals || res.gas < def.gas) return false;
  res.minerals -= def.minerals;
  res.gas -= def.gas;
  addonPending[eid] = addon;
  addonProgress[eid] = addonTimeTotal[eid] = def.time;
  return true;
}

/** Work a player lined up with Shift for one worker: more structures, or mining afterwards. */
export type WorkerTask =
  | { kind: 'build'; type: BuildingType; col: number; row: number }
  | { kind: 'gather'; target: EntityRef };

const tasksByWorld = new WeakMap<World, Map<number, WorkerTask[]>>();

export function workerTasks(world: World): Map<number, WorkerTask[]> {
  let tasks = tasksByWorld.get(world);
  if (!tasks) tasksByWorld.set(world, tasks = new Map());
  return tasks;
}

/** Add to the end of a worker's list. Only a worker that is already building can queue. */
export function queueWorkerTask(world: World, worker: number, task: WorkerTask): boolean {
  if (commandMode[worker] !== CommandMode.Build) return false;
  const tasks = workerTasks(world);
  const list = tasks.get(worker);
  if (list) list.push(task); else tasks.set(worker, [task]);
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
    if (faction[eid] !== owner || commandMode[eid] !== CommandMode.Build || hpCurrent[eid] <= 0) continue;
    if (plannedBuilding[eid] > 0) visit(eid, plannedBuilding[eid], plannedCol[eid], plannedRow[eid]);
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

/** Middle of a footprint in world pixels; even-sized ones are centred on a tile corner. */
export function siteCentre(type: number, col: number, row: number): { x: number; y: number } {
  const def = BUILDING_DEFS[type]!;
  const at = tileToWorld(col, row);
  return { x: at.x - (def.tileWidth % 2 === 0 ? TILE_SIZE / 2 : 0), y: at.y - (def.tileHeight % 2 === 0 ? TILE_SIZE / 2 : 0) };
}

/** Walk ground units off a site where a structure has just gone up, come down or taken root. */
export function clearFootprint(world: World, worker: number, type: number, col: number, row: number, map: MapData): void {
  const def = BUILDING_DEFS[type]!;
  const at = tileToWorld(col, row);
  const halfWidth = (def.tileWidth * TILE_SIZE) / 2;
  const halfHeight = (def.tileHeight * TILE_SIZE) / 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === worker || isAir[eid] === 1 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, MOVEMENT)) continue;
    if (Math.abs(posX[eid] - at.x) > halfWidth || Math.abs(posY[eid] - at.y) > halfHeight) continue;
    const tile = worldToTile(posX[eid], posY[eid]);
    const exit = findNearestWalkableTile(map, tile.col, tile.row);
    if (!exit) continue;
    const out = tileToWorld(exit.col, exit.row);
    setPath(eid, [[out.x, out.y]]);
    if (commandMode[eid] === CommandMode.Idle) commandMode[eid] = CommandMode.Move;
  }
}
