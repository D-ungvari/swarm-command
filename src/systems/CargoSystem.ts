import { BuildingType, BuildState, CommandMode, TILE_SIZE, UnitType } from '../constants';
import { WEAPON_RADII } from '../data/bodies';
import { BUILDING_DEFS } from '../data/buildings';
import { BUNKER_RANGE_BONUS, cargoSize, fitsBunker, unitCargo, SALVAGE_REFUND, SALVAGE_TIME } from '../data/cargo';
import {
  bodyRadius, BUILDING, buildingType, buildState, burrowed, cargoCapacity, cargoCount, commandMode, expiresAt, faction, hpCurrent, isAir, loadedInto, movePathIndex,
  posX, posY, targetEntity, UNIT_TYPE, unitType, vanished, velX, velY,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { findNearestWalkableTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import { unitOrders } from '../simulation/Orders';
import type { PlayerResources } from '../types';

export const isBunker = (eid: number): boolean => buildingType[eid] === BuildingType.Bunker;
const carries = (eid: number): boolean => unitCargo(unitType[eid]) > 0 || (isBunker(eid) && buildState[eid] === BuildState.Complete && expiresAt[eid] === 0);

export function canBoard(world: World, transport: number, passenger: number): boolean {
  return carries(transport) && hpCurrent[transport] > 0 && passenger > 0 && hpCurrent[passenger] > 0 && loadedInto[passenger] === 0 && isAir[passenger] === 0 && burrowed[passenger] === 0 &&
    faction[passenger] === faction[transport] && hasComponents(world, passenger, UNIT_TYPE) && !hasComponents(world, passenger, BUILDING) &&
    (!isBunker(transport) || fitsBunker(unitType[passenger])) && cargoCount[transport] + cargoSize(unitType[passenger]) <= cargoCapacity[transport];
}

export function board(world: World, transport: number, passenger: number): boolean {
  if (!canBoard(world, transport, passenger)) return false;
  cancelWorkerActivity(world, passenger);
  releaseBuilderAssignment(world, passenger);
  cancelChannels(world, passenger);
  unitOrders(world).clear(passenger);
  setOrderRelationship(world, 'cargo', passenger, transport);
  cargoCount[transport] += cargoSize(unitType[passenger]);
  movePathIndex[passenger] = -1;
  velX[passenger] = velY[passenger] = 0;
  targetEntity[passenger] = -1;
  // A garrison shoots what it can reach and never chases
  commandMode[passenger] = isBunker(transport) ? CommandMode.HoldPosition : CommandMode.Idle;
  if (isBunker(transport)) { posX[passenger] = posX[transport]; posY[passenger] = posY[transport]; }
  return true;
}

export function unloadAll(world: World, transport: number, map: MapData): void {
  let slot = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (loadedInto[eid] !== transport) continue;
    setOrderRelationship(world, 'cargo', eid, 0);
    commandMode[eid] = CommandMode.Idle;
    targetEntity[eid] = -1;
    // Step out around the edge, the front first
    const angle = slot++ * 2.4;
    const out = isBunker(transport) ? 2.2 * TILE_SIZE : 10;
    const x = posX[transport] + Math.sin(angle) * out;
    const y = posY[transport] + Math.cos(angle) * out;
    const tile = worldToTile(x, y);
    const open = findNearestWalkableTile(map, tile.col, tile.row);
    const at = open && (open.col !== tile.col || open.row !== tile.row) ? tileToWorld(open.col, open.row) : { x, y };
    posX[eid] = at.x;
    posY[eid] = at.y;
  }
  cargoCount[transport] = 0;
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

export function salvage(world: World, bunker: number, map: MapData, gameTime: number): boolean {
  if (!isBunker(bunker) || buildState[bunker] !== BuildState.Complete || hpCurrent[bunker] <= 0 || expiresAt[bunker] > 0) return false;
  unloadAll(world, bunker, map);
  expiresAt[bunker] = gameTime + SALVAGE_TIME;
  return true;
}

export function salvageSystem(world: World, gameTime: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (expiresAt[eid] === 0 || gameTime < expiresAt[eid] || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || !isBunker(eid)) continue;
    const res = resources[faction[eid]];
    if (res) res.minerals += Math.round(BUILDING_DEFS[BuildingType.Bunker]!.costMinerals * SALVAGE_REFUND);
    vanished[eid] = 1;
    hpCurrent[eid] = 0;
  }
}
