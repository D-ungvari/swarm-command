import { BUILDING, MOVEMENT, POSITION, bodyRadius, getPathWaypoint, hpCurrent, isAir, movePathIndex, pathLengths, posX, posY, siegeMode, workerState } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { SiegeMode, TILE_SIZE, WorkerState } from '../constants';
import { type MapData, worldToTile } from '../map/MapData';
import { clearWalk, sendTo } from '../map/Routes';

/** Tiles each dug-in tank closes, so that ways lead around it instead of into it. */
interface Ground { byTank: Map<number, number[]>; count: Map<number, number> }
const grounds = new WeakMap<MapData, Ground>();

const dugIn = (world: World, eid: number): boolean =>
  hasComponents(world, eid, POSITION | MOVEMENT) && hpCurrent[eid] > 0 && siegeMode[eid] !== SiegeMode.Mobile;

/** Whether this tile is only closed because a tank stands there. */
export function closedByTank(map: MapData, tile: number): boolean {
  return (grounds.get(map)?.count.get(tile) ?? 0) > 0;
}

/** Close the ground under tanks that dig in, open it when they leave or die, and send whoever was coming that way around. */
export function siegedGroundSystem(world: World, map: MapData): void {
  let ground = grounds.get(map);
  if (!ground) { ground = { byTank: new Map(), count: new Map() }; grounds.set(map, ground); }
  for (const [eid, tiles] of ground.byTank) {
    if (dugIn(world, eid)) continue;
    for (const tile of tiles) {
      const left = ground.count.get(tile)! - 1;
      if (left > 0) { ground.count.set(tile, left); continue; }
      ground.count.delete(tile);
      map.walkable[tile] = 1;
    }
    ground.byTank.delete(eid);
  }
  let closed = false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (siegeMode[eid] === SiegeMode.Mobile || ground.byTank.has(eid) || !dugIn(world, eid)) continue;
    const tiles: number[] = [];
    const at = worldToTile(posX[eid], posY[eid]);
    for (let row = at.row - 1; row <= at.row + 1; row++) {
      for (let col = at.col - 1; col <= at.col + 1; col++) {
        if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) continue;
        const tile = row * map.cols + col;
        const taken = ground.count.get(tile) ?? 0;
        if (map.walkable[tile] !== 1 && taken === 0) continue;
        if (Math.hypot((col + 0.5) * TILE_SIZE - posX[eid], (row + 0.5) * TILE_SIZE - posY[eid]) > bodyRadius[eid]) continue;
        ground.count.set(tile, taken + 1);
        map.walkable[tile] = 0;
        tiles.push(tile);
      }
    }
    ground.byTank.set(eid, tiles);
    closed ||= tiles.length > 0;
  }
  if (closed) sendAround(world, map);
}

function sendAround(world: World, map: MapData): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (movePathIndex[eid] < 0 || isAir[eid] === 1 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, POSITION | MOVEMENT) || hasComponents(world, eid, BUILDING)) continue;
    const errand = workerState[eid] as WorkerState;
    if (errand === WorkerState.MovingToResource || errand === WorkerState.ReturningToBase) continue;
    let x = posX[eid];
    let y = posY[eid];
    for (let i = movePathIndex[eid]; i < pathLengths[eid]; i++) {
      const [nextX, nextY] = getPathWaypoint(eid, i)!;
      if (!clearWalk(map, x, y, nextX, nextY, 2)) {
        const [goalX, goalY] = getPathWaypoint(eid, pathLengths[eid] - 1)!;
        sendTo(eid, goalX, goalY, map);
        break;
      }
      x = nextX;
      y = nextY;
    }
  }
}
