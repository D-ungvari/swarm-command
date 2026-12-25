import { BuildingType, BuildState, CommandMode, SiegeMode, TILE_SIZE, UnitType } from '../constants';
import { WEAPON_RADII } from '../data/bodies';
import { BUILDING_DEFS } from '../data/buildings';
import { BUNKER_RANGE_BONUS, fitsBunker, unitCargo, salvageable, SALVAGE_REFUND, SALVAGE_TIME, UNLOAD_PERIOD } from '../data/cargo';
import {
  bodyRadius, BUILDING, buildingType, buildState, burrowed, cargoCapacity, cargoCount, commandMode, expiresAt, faction, fungalEnd, hpCurrent, isAir, loadedInto, mindHome, movePathIndex, nextUnloadAt,
  posX, posY, siegeMode, steppingOut, targetEntity, transformUntil, UNIT_TYPE, unitType, vanished, velX, velY,
} from '../ecs/components';
import { slotsOf } from '../ecs/cargo';
import { hasComponents, type World } from '../ecs/world';
import { findNearestWalkableTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import { unitOrders } from '../simulation/Orders';
import type { PlayerResources } from '../types';
import { sendToRally } from './Rally';

export const isBunker = (eid: number): boolean => buildingType[eid] === BuildingType.Bunker;
const carries = (eid: number): boolean => unitCargo(unitType[eid]) > 0 || (isBunker(eid) && buildState[eid] === BuildState.Complete && expiresAt[eid] === 0);

export function canBoard(world: World, transport: number, passenger: number): boolean {
  return carries(transport) && hpCurrent[transport] > 0 && passenger > 0 && hpCurrent[passenger] > 0 && loadedInto[passenger] === 0 && isAir[passenger] === 0 && burrowed[passenger] === 0 && siegeMode[passenger] === SiegeMode.Mobile && fungalEnd[passenger] === 0 && transformUntil[passenger] === 0 &&
    mindHome[passenger] === 0 && mindHome[transport] === 0 && faction[passenger] === faction[transport] && hasComponents(world, passenger, UNIT_TYPE) && !hasComponents(world, passenger, BUILDING) &&
    (!isBunker(transport) || fitsBunker(unitType[passenger])) && cargoCount[transport] + slotsOf(passenger) <= cargoCapacity[transport];
}

export function board(world: World, transport: number, passenger: number): boolean {
  if (!canBoard(world, transport, passenger)) return false;
  cancelWorkerActivity(world, passenger);
  releaseBuilderAssignment(world, passenger);
  cancelChannels(world, passenger);
  unitOrders(world).clear(passenger);
  setOrderRelationship(world, 'cargo', passenger, transport);
  steppingOut[passenger] = 0;
  cargoCount[transport] += slotsOf(passenger);
  movePathIndex[passenger] = -1;
  velX[passenger] = velY[passenger] = 0;
  targetEntity[passenger] = -1;
  // A garrison shoots what it can reach and never chases
  commandMode[passenger] = isBunker(transport) ? CommandMode.HoldPosition : CommandMode.Idle;
  if (isBunker(transport)) { posX[passenger] = posX[transport]; posY[passenger] = posY[transport]; }
  return true;
}

/** Tiles that a flyer may hang away from ground its passengers can stand on. */
const DROP_REACH = 2;

/** Ground beside (x, y) for passengers to step out on, or null. */
export function dropPoint(map: MapData, x: number, y: number, reach = DROP_REACH): { x: number; y: number } | null {
  const tile = worldToTile(x, y);
  const open = findNearestWalkableTile(map, tile.col, tile.row);
  if (!open) return null;
  if (open.col === tile.col && open.row === tile.row) return { x, y };
  const spot = tileToWorld(open.col, open.row);
  return Math.hypot(spot.x - x, spot.y - y) <= reach * TILE_SIZE ? spot : null;
}

/** Whoever is inside, in the order in which they get out. */
export function passengersOf(world: World, transport: number): number[] {
  const inside: number[] = [];
  if (cargoCount[transport] === 0) return inside;
  for (let eid = 1; eid < world.nextEid; eid++) if (loadedInto[eid] === transport && eid !== transport) inside.push(eid);
  return inside;
}

/** One passenger steps out around the edge, `place` by `place` with the front first. False where there is no ground for it. */
function letOut(world: World, transport: number, eid: number, map: MapData, place: number): boolean {
  const bunker = isBunker(transport);
  const angle = place * 2.4;
  const out = bunker ? 2.2 * TILE_SIZE : 10;
  const at = dropPoint(map, posX[transport] + Math.sin(angle) * out, posY[transport] + Math.cos(angle) * out, bunker ? Infinity : DROP_REACH);
  if (!at) return false;
  setOrderRelationship(world, 'cargo', eid, 0);
  steppingOut[eid] = 0;
  cargoCount[transport] = Math.max(0, cargoCount[transport] - slotsOf(eid));
  commandMode[eid] = CommandMode.Idle;
  targetEntity[eid] = -1;
  posX[eid] = at.x;
  posY[eid] = at.y;
  return true;
}

/** Everybody out at once: a Bunker that opens, falls or is torn down. */
export function unloadAll(world: World, transport: number, map: MapData): void {
  passengersOf(world, transport).forEach((eid, place) => letOut(world, transport, eid, map, place));
  cargoCount[transport] = 0;
}

/** Let the next one out if it is time. False when nobody can get out here. */
export function unloadNext(world: World, transport: number, map: MapData, gameTime: number): boolean {
  if (mindHome[transport] !== 0) return false;
  if (gameTime < nextUnloadAt[transport]) return true;
  const eid = passengersOf(world, transport)[0];
  if (eid === undefined || !letOut(world, transport, eid, map, cargoCount[transport])) return false;
  nextUnloadAt[transport] = gameTime + UNLOAD_PERIOD;
  return true;
}

/** Those told to get out do so one after another, wherever their transport is and while it flies on. */
export function unloadSystem(world: World, map: MapData, gameTime: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (steppingOut[eid] === 0) continue;
    const transport = loadedInto[eid];
    if (transport <= 0 || hpCurrent[eid] <= 0) { steppingOut[eid] = 0; continue; }
    if (hpCurrent[transport] <= 0 || mindHome[transport] !== 0 || gameTime < nextUnloadAt[transport]) continue;
    if (!letOut(world, transport, eid, map, cargoCount[transport])) continue;
    if (isBunker(transport)) sendToRally(world, transport, eid, map);
    else nextUnloadAt[transport] = gameTime + UNLOAD_PERIOD;
  }
}

/**
 * What to add to a weapon's range in px because of where it stands. Structures count from their weapon radius and not
 * from the wall; a unit in a bunker counts from there too and gets one tile more.
 */
export function standReach(eid: number): number {
  const structure = buildingType[eid] > 0;
  const radius = structure || loadedInto[eid] > 0 ? WEAPON_RADII[buildingType[structure ? eid : loadedInto[eid]] as BuildingType] : undefined;
  return radius === undefined ? 0 : (radius + (structure ? 0 : BUNKER_RANGE_BONUS)) * TILE_SIZE - bodyRadius[eid];
}

/** Whether a carried unit is out of the fight: everywhere except in a bunker. */
export function stowed(eid: number): boolean { return loadedInto[eid] > 0 && !isBunker(loadedInto[eid]); }

/** Whether it fights out of a Bunker. It answers Attack, Stop and Stimpack, given through the Bunker. */
export const inBunker = (eid: number): boolean => loadedInto[eid] > 0 && isBunker(loadedInto[eid]);

export function salvage(world: World, eid: number, map: MapData, gameTime: number): boolean {
  if (!salvageable(buildingType[eid]) || buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0 || expiresAt[eid] > 0) return false;
  if (isBunker(eid)) unloadAll(world, eid, map);
  expiresAt[eid] = gameTime + SALVAGE_TIME;
  return true;
}

export function salvageSystem(world: World, gameTime: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (expiresAt[eid] === 0 || gameTime < expiresAt[eid] || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || !salvageable(buildingType[eid])) continue;
    const res = resources[faction[eid]];
    const def = BUILDING_DEFS[buildingType[eid]]!;
    if (res) { res.minerals += Math.round(def.costMinerals * SALVAGE_REFUND); res.gas += Math.round(def.costGas * SALVAGE_REFUND); }
    vanished[eid] = 1;
    hpCurrent[eid] = 0;
  }
}
