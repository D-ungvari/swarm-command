import { BuildState, isTownHall, Mobility, TILE_SIZE } from '../constants';
import { BUILDING, buildingType, buildState, faction, hpCurrent, mobility, POSITION, posX, posY, workerBaseX, workerBaseY } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';

const LEDGE = TILE_SIZE;

/** Finished town hall of `owner` closest to a point, or 0. One in the air takes nothing. */
function nearestTownHall(world: World, owner: number, x: number, y: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | BUILDING) || faction[eid] !== owner || !isTownHall(buildingType[eid])) continue;
    if (buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0 || mobility[eid] !== Mobility.Fixed) continue;
    const distance = (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2;
    if (distance < bestDistance) { best = eid; bestDistance = distance; }
  }
  return best;
}

/** Point a worker at the town hall closest to (x, y). False when its owner has none left. */
export function assignDropOff(world: World, worker: number, x = posX[worker], y = posY[worker]): boolean {
  const hall = nearestTownHall(world, faction[worker], x, y);
  if (hall === 0) return false;
  workerBaseX[worker] = posX[hall];
  workerBaseY[worker] = posY[hall];
  return true;
}

/** Whether the town hall this worker is heading for still stands. */
export function dropOffStands(world: World, worker: number): boolean {
  const hall = nearestTownHall(world, faction[worker], workerBaseX[worker], workerBaseY[worker]);
  return hall > 0 && Math.abs(posX[hall] - workerBaseX[worker]) <= LEDGE && Math.abs(posY[hall] - workerBaseY[worker]) <= LEDGE;
}
