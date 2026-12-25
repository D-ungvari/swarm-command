import {
  BuildingType, BuildState, CommandMode, EXTRA_SUPPLIES, EXTRA_SUPPLIES_HP, isTownHall, MULE_DROP_TIME, MULE_LIFETIME,
  ORBITAL_ENERGY_MAX, ORBITAL_ENERGY_REGEN, ResourceType, SCAN_DURATION, SCAN_RADIUS, TILE_SIZE, UnitType, WorkerState, type Faction,
} from '../constants';
import {
  BUILDING, buildingType, buildState, commandMode, energy, expiresAt, faction, hpCurrent, hpMax, POSITION, posX, posY, RESOURCE,
  resourceRemaining, resourceType, supplyProvided, unitType, vanished, workerBaseX, workerBaseY, workerState,
} from '../ecs/components';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { findNearestWalkableTile, tileToWorld, worldToTile } from '../map/MapData';
import { setOrderRelationship } from '../simulation/OrderTransitions';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import type { PlayerResources } from '../types';

export interface Scan { readonly x: number; readonly y: number; readonly faction: Faction; readonly start: number; readonly end: number }
interface Drop { readonly x: number; readonly y: number; readonly faction: Faction; readonly lands: number; readonly mineral: EntityRef | null; /** Extra supplies for this depot instead of a MULE. */ readonly supplies?: { depot: EntityRef; res: PlayerResources } }

const scansByWorld = new WeakMap<World, Scan[]>();
const dropsByWorld = new WeakMap<World, Drop[]>();
const NONE: readonly Scan[] = [];

/** Scanner sweeps in progress, for vision, detection and drawing. */
export function activeScans(world: World): readonly Scan[] { return scansByWorld.get(world) ?? NONE; }

export function scannerSweep(world: World, owner: Faction, x: number, y: number, gameTime: number, events?: SimulationEventSink): void {
  const scans = scansByWorld.get(world) ?? [];
  scansByWorld.set(world, scans);
  scans.push({ x, y, faction: owner, start: gameTime, end: gameTime + SCAN_DURATION });
  events?.emit({ type: 'sound', cue: 'scan', x, y });
}

/** Drop a MULE. Given a mineral patch it starts mining as soon as it is out of the pod. */
export function calldownMule(world: World, owner: Faction, x: number, y: number, mineral: number, gameTime: number, events?: SimulationEventSink): void {
  const drops = dropsByWorld.get(world) ?? [];
  dropsByWorld.set(world, drops);
  drops.push({ x, y, faction: owner, lands: gameTime + MULE_DROP_TIME, mineral: mineral > 0 ? entityRef(world, mineral) : null });
  events?.emit({ type: 'drop-pod', x, y, time: gameTime, delay: MULE_DROP_TIME });
}

/** Whether extra supplies are already falling towards a depot. */
const awaited = (world: World, depot: number): boolean => (dropsByWorld.get(world) ?? []).some((drop) => drop.supplies !== undefined && resolveEntityRef(world, drop.supplies.depot) === depot);

/** Extra supplies work once per depot and make it a little sturdier. */
export function canTakeExtraSupplies(world: World, depot: number, owner: Faction): boolean {
  return hasComponents(world, depot, BUILDING) && buildingType[depot] === BuildingType.SupplyDepot && faction[depot] === owner &&
    buildState[depot] === BuildState.Complete && hpCurrent[depot] > 0 && supplyProvided[depot] < 8 + EXTRA_SUPPLIES && !awaited(world, depot);
}

export function callExtraSupplies(world: World, depot: number, res: PlayerResources, gameTime: number, events?: SimulationEventSink): void {
  const ref = entityRef(world, depot);
  if (!ref) return;
  const drops = dropsByWorld.get(world) ?? [];
  dropsByWorld.set(world, drops);
  drops.push({ x: posX[depot], y: posY[depot], faction: faction[depot] as Faction, lands: gameTime + MULE_DROP_TIME, mineral: null, supplies: { depot: ref, res } });
  events?.emit({ type: 'drop-pod', x: posX[depot], y: posY[depot], time: gameTime, delay: MULE_DROP_TIME });
}

function stock(depot: number, res: PlayerResources): void {
  supplyProvided[depot] += EXTRA_SUPPLIES;
  res.supplyProvided += EXTRA_SUPPLIES;
  hpCurrent[depot] += EXTRA_SUPPLIES_HP - hpMax[depot];
  hpMax[depot] = EXTRA_SUPPLIES_HP;
}

/** Mineral patch at the point clicked, or 0. */
export function mineralNear(world: World, x: number, y: number, radius: number): number {
  let best = 0;
  let bestDist = radius * radius;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | RESOURCE) || resourceType[eid] !== ResourceType.Mineral || resourceRemaining[eid] <= 0) continue;
    const dist = (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2;
    if (dist < bestDist) { best = eid; bestDist = dist; }
  }
  return best;
}

export function nearestTownHall(world: World, owner: number, x: number, y: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== owner || !isTownHall(buildingType[eid]) || buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0) continue;
    const dist = (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2;
    if (dist < bestDist) { best = eid; bestDist = dist; }
  }
  return best;
}

/** Orbital energy, landing drop pods, and the end of MULEs and scans. */
export function orbitalSystem(
  world: World, dt: number, gameTime: number, map: MapData,
  spawnUnit: (type: number, faction: number, x: number, y: number) => number,
): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0) continue;
    if (expiresAt[eid] > 0 && gameTime >= expiresAt[eid] && !hasComponents(world, eid, BUILDING)) {
      // MULEs fly home; everything else that was summoned falls apart
      if (unitType[eid] === UnitType.MULE) vanished[eid] = 1;
      hpCurrent[eid] = 0;
    } else if (buildingType[eid] === BuildingType.OrbitalCommand && energy[eid] < ORBITAL_ENERGY_MAX && hasComponents(world, eid, BUILDING)) {
      energy[eid] = Math.min(ORBITAL_ENERGY_MAX, energy[eid] + ORBITAL_ENERGY_REGEN * dt);
    }
  }

  const scans = scansByWorld.get(world);
  if (scans) for (let i = scans.length - 1; i >= 0; i--) if (gameTime >= scans[i].end) scans.splice(i, 1);

  const drops = dropsByWorld.get(world);
  if (!drops) return;
  for (let i = drops.length - 1; i >= 0; i--) {
    const drop = drops[i];
    if (gameTime < drop.lands) continue;
    drops.splice(i, 1);
    if (drop.supplies) {
      const depot = resolveEntityRef(world, drop.supplies.depot) ?? 0;
      if (depot > 0 && canTakeExtraSupplies(world, depot, drop.faction)) stock(depot, drop.supplies.res);
      continue;
    }
    land(world, drop, gameTime, map, spawnUnit);
  }
}

function land(world: World, drop: Drop, gameTime: number, map: MapData, spawnUnit: (type: number, faction: number, x: number, y: number) => number): void {
  const mineral = drop.mineral ? resolveEntityRef(world, drop.mineral) ?? 0 : 0;
  const home = nearestTownHall(world, drop.faction, drop.x, drop.y);
  // Beside the patch, on the side facing home
  let { x, y } = drop;
  if (mineral > 0 && home > 0) {
    const reach = Math.hypot(posX[home] - x, posY[home] - y) || 1;
    x += ((posX[home] - x) / reach) * TILE_SIZE * 1.3;
    y += ((posY[home] - y) / reach) * TILE_SIZE * 1.3;
  }
  const tile = worldToTile(x, y);
  const open = findNearestWalkableTile(map, tile.col, tile.row);
  const at = open ? tileToWorld(open.col, open.row) : { x, y };
  const mule = spawnUnit(UnitType.MULE, drop.faction, at.x, at.y);
  if (mule <= 0) return;
  expiresAt[mule] = gameTime + MULE_LIFETIME;
  if (home > 0) { workerBaseX[mule] = posX[home]; workerBaseY[mule] = posY[home]; }
  if (mineral > 0) {
    setOrderRelationship(world, 'worker', mule, mineral);
    workerState[mule] = WorkerState.MovingToResource;
    commandMode[mule] = CommandMode.Gather;
  }
}

/** Whether a point lies inside one of this side's scans. */
export function scannedBy(world: World, owner: number, x: number, y: number): boolean {
  const reach = (SCAN_RADIUS * TILE_SIZE) ** 2;
  return activeScans(world).some((scan) => scan.faction === owner && (scan.x - x) ** 2 + (scan.y - y) ** 2 <= reach);
}

export function isMule(eid: number): boolean { return unitType[eid] === UnitType.MULE; }
