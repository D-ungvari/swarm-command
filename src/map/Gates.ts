import { BuildingType, BuildState, MAX_ENTITIES, MAX_LIVE_ENTITIES, TILE_SIZE } from '../constants';
import { buildingType, buildState, depotLowered, faction, hpCurrent, isAir, posX, posY } from '../ecs/components';
import { type MapData, worldToTile } from './MapData';
import { pathGridRevision } from './Pathfinder';
import { walkTo } from './Routes';

/*
 * A raised Supply Depot is a shut gate to its own side, not a wall: whoever is sent through one goes round if there is another way, and
 * otherwise up to it, and waits there with its order until the ground changes.
 */

/** The state of the walkable grid, plus one, in which a unit was sent to wait at a gate; 0 while it is not. */
const waitsSince = new Int32Array(MAX_ENTITIES);

export const waitsAtGate = (eid: number): boolean => waitsSince[eid] > 0;
/** Whether nothing has changed since then, so that looking for a way again would be in vain. */
export const gateStillShut = (eid: number): boolean => waitsSince[eid] === pathGridRevision() + 1;
export function leaveGate(eid: number): void { waitsSince[eid] = 0; }

/** How far before the gate they wait. */
const BEFORE = 0.8 * TILE_SIZE;
const opened: number[] = [];

function openOwnGates(owner: number, map: MapData): void {
  for (let eid = 1; eid < MAX_LIVE_ENTITIES; eid++) {
    if (buildingType[eid] !== BuildingType.SupplyDepot || depotLowered[eid] === 1 || faction[eid] !== owner || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete) continue;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    for (const tile of [row * map.cols + col, row * map.cols + col - 1, (row - 1) * map.cols + col, (row - 1) * map.cols + col - 1]) {
      if (map.walkable[tile] === 1) continue;
      map.walkable[tile] = 1;
      opened.push(tile);
    }
  }
}

/**
 * The way to the shut gate that keeps a unit from its goal, or null if none of its own side's does. `path` is the way it can go now;
 * only a gate that leads closer than that counts.
 */
export function wayToGate(eid: number, x: number, y: number, map: MapData, path: ReadonlyArray<readonly [number, number]>): Array<[number, number]> | null {
  const [endX, endY] = path.length > 0 ? path[path.length - 1] : [posX[eid], posY[eid]];
  const short = Math.hypot(x - endX, y - endY);
  if (isAir[eid] === 1 || short < 1.5 * TILE_SIZE) return null;
  openOwnGates(faction[eid], map);
  if (opened.length === 0) return null;
  // Nobody else sees the grid with the gates open, so no way of a group is of use here
  const through = walkTo(eid, x, y, map, -1);
  const gates = new Set(opened);
  while (opened.length > 0) map.walkable[opened.pop()!] = 0;
  const end = through.at(-1);
  if (!end || Math.hypot(x - end[0], y - end[1]) > short - TILE_SIZE) return null;

  const way: Array<[number, number]> = [];
  let fromX = posX[eid];
  let fromY = posY[eid];
  for (const [toX, toY] of through) {
    const length = Math.hypot(toX - fromX, toY - fromY);
    for (let along = 0; along <= length; along += TILE_SIZE / 8) {
      const share = length > 0 ? along / length : 0;
      const tile = Math.floor((fromY + (toY - fromY) * share) / TILE_SIZE) * map.cols + Math.floor((fromX + (toX - fromX) * share) / TILE_SIZE);
      if (!gates.has(tile)) continue;
      const stop = length > 0 ? Math.max(0, along - BEFORE) / length : 0;
      way.push([fromX + (toX - fromX) * stop, fromY + (toY - fromY) * stop]);
      waitsSince[eid] = pathGridRevision() + 1;
      return way;
    }
    way.push([toX, toY]);
    fromX = toX;
    fromY = toY;
  }
  return null;
}
