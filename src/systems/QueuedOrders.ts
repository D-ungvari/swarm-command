import { ArmorClass, BuildState, CommandMode, Faction, TILE_SIZE, UnitType, WorkerState } from '../constants';
import {
  armorClass, BUILDING, buildState, commandMode, faction, hpCurrent, hpMax, isAir, loadedInto, movePathIndex, POSITION, posX, posY, resourceRemaining, targetEntity, UNIT_TYPE,
  unitType, velX, velY, workerState,
} from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { findNearestMineral } from '../ecs/queries';
import { hasComponents, resolveEntityRef, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { sendTo } from '../map/Routes';
import { activateUnitOrder, finishActiveOrder, unitOrders } from '../simulation/Orders';
import { cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import { assignDropOff } from './DropOff';

/** A follower looks this often where its unit has gone. */
const FOLLOW_TICKS = 12;
/** And stops this close to it, edge to edge. Blizzard's own distance is not in the data at hand. */
const FOLLOW_GAP = 0.5 * TILE_SIZE;

let tick = 0;

/** Whether an SCV or MULE can mend this: damaged, finished and a machine or structure. Its own Repair wants "Mechanical" and no site under construction. */
export function repairable(world: World, eid: number, side: number): boolean {
  if (eid <= 0 || faction[eid] !== side || side !== Faction.Terran || hpCurrent[eid] <= 0 || hpCurrent[eid] >= hpMax[eid] || loadedInto[eid] > 0) return false;
  if (hasComponents(world, eid, BUILDING)) return buildState[eid] === BuildState.Complete;
  return hasComponents(world, eid, UNIT_TYPE) && (armorClass[eid] & ArmorClass.Mechanical) !== 0;
}
export const canRepair = (eid: number): boolean => unitType[eid] === UnitType.SCV || unitType[eid] === UnitType.MULE;

/** Send a worker to mine a patch or a gas building. */
export function gatherFrom(world: World, worker: number, target: number, map: MapData): void {
  cancelWorkerActivity(world, worker);
  releaseBuilderAssignment(world, worker);
  unitOrders(world).clear(worker);
  setOrderRelationship(world, 'worker', worker, target);
  assignDropOff(world, worker, posX[target], posY[target]);
  workerState[worker] = WorkerState.MovingToResource;
  commandMode[worker] = CommandMode.Gather;
  targetEntity[worker] = -1;
  sendTo(worker, posX[target], posY[target], map);
}

/** Set an SCV to work on something damaged. What is queued behind it stays. */
export function repairWith(world: World, worker: number, target: number, map: MapData): void {
  cancelWorkerActivity(world, worker);
  releaseBuilderAssignment(world, worker);
  setOrderRelationship(world, 'worker', worker, target);
  workerState[worker] = WorkerState.Repairing;
  commandMode[worker] = CommandMode.Gather;
  targetEntity[worker] = -1;
  sendTo(worker, posX[target], posY[target], map);
}

function next(world: World, eid: number, map: MapData): void {
  velX[eid] = velY[eid] = 0;
  movePathIndex[eid] = -1;
  if (finishActiveOrder(world, eid) && !runQueuedOrder(world, eid, map)) activateUnitOrder(world, eid, map);
}

/** Walk behind a unit until another order comes, or it is gone. It pays no heed to enemies, like any move. */
function follow(world: World, eid: number, target: number | null, map: MapData): void {
  if (target === null || hpCurrent[target] <= 0 || loadedInto[target] > 0) { next(world, eid, map); return; }
  commandMode[eid] = CommandMode.Move;
  targetEntity[eid] = -1;
  if (bodyGap(eid, target) <= FOLLOW_GAP) { movePathIndex[eid] = -1; velX[eid] = velY[eid] = 0; return; }
  if ((tick + eid) % FOLLOW_TICKS === 0) sendTo(eid, posX[target], posY[target], map);
}

/**
 * Take the order of a unit one step further if it is of the kinds that more than a walk belongs to. False for all others, which the movement
 * ends by itself.
 */
export function runQueuedOrder(world: World, eid: number, map: MapData): boolean {
  const order = unitOrders(world).active(eid);
  if (!order) return false;
  switch (order.kind) {
    case 'Follow':
      follow(world, eid, resolveEntityRef(world, order.target), map);
      return true;
    case 'Gather': {
      const wanted = resolveEntityRef(world, order.target);
      // Whoever finds the patch gone looks for another nearby
      const target = wanted !== null && resourceRemaining[wanted] > 0 ? wanted : findNearestMineral(world, order.x, order.y);
      if (target > 0) gatherFrom(world, eid, target, map); else next(world, eid, map);
      return true;
    }
    case 'Repair': {
      if (workerState[eid] === WorkerState.Repairing) return true;
      const target = resolveEntityRef(world, order.target);
      if (target !== null && repairable(world, target, faction[eid])) repairWith(world, eid, target, map); else next(world, eid, map);
      return true;
    }
    default: return false;
  }
}

/** Orders that are more than a walk to a place. Runs before the movement. */
export function queuedOrderSystem(world: World, map: MapData): void {
  tick++;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || !hasComponents(world, eid, POSITION | UNIT_TYPE)) continue;
    runQueuedOrder(world, eid, map);
  }
}
