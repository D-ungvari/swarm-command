import { ArmorClass, BuildState, CommandMode, Faction, HARVEST_SEARCH, SiegeMode, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { canHit, weaponRange } from './weapons';
import { hidden } from './Targeting';
import { sideSees } from './FogSystem';
import { rooted } from './SpecialistSystem';
import {
  armorClass, BUILDING, buildState, cargoCount, commandMode, faction, hpCurrent, hpMax, isAir, loadedInto, mindHome, morphTarget, movePathIndex, POSITION, posX, posY, resourceRemaining, steppingOut, targetEntity, UNIT_TYPE,
  unitType, velX, velY, WORKER, workerCarrying, workerState,
  siegeMode,
  moveSpeed,
} from '../ecs/components';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { giveOrder } from '../simulation/AiOrders';
import { bodyGap } from '../ecs/bodies';
import { findNearestMineral } from '../ecs/queries';
import { hasComponents, resolveEntityRef, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { sendTo } from '../map/Routes';
import { activateUnitOrder, finishActiveOrder, issueSemanticOrder, unitOrders } from '../simulation/Orders';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, setOrderRelationship } from '../simulation/OrderTransitions';
import { passengersOf, standReach, unloadNext } from './CargoSystem';
import { assignDropOff } from './DropOff';
import { returnCargo } from './GatherSystem';

/** A follower looks this often where its unit has gone. */
const FOLLOW_TICKS = 12;
/** And stops this close to it, edge to edge. Blizzard's own distance is not in the data at hand. */
const FOLLOW_GAP = 0.5 * TILE_SIZE;

let tick = 0;
export function restartQueuedOrders(): void { tick = 0; }

/** Whether an SCV or MULE can mend this: damaged, finished and a machine or structure. Its own Repair wants "Mechanical" and no site under construction. */
export function repairable(world: World, eid: number, side: number): boolean {
  if (eid <= 0 || faction[eid] !== side || side !== Faction.Terran || hpCurrent[eid] <= 0 || hpCurrent[eid] >= hpMax[eid] || loadedInto[eid] > 0) return false;
  if (hasComponents(world, eid, BUILDING)) return buildState[eid] === BuildState.Complete;
  return hasComponents(world, eid, UNIT_TYPE) && (armorClass[eid] & ArmorClass.Mechanical) !== 0;
}
export const canRepair = (eid: number): boolean => unitType[eid] === UnitType.SCV || unitType[eid] === UnitType.MULE;

/** Send loaded workers to the closest town hall; they go back to mining there afterwards. */
export function bringHome(world: World, units: readonly number[], map: MapData): Array<{ eid: number; sent: boolean }> {
  return units.map((eid) => {
    if (!hasComponents(world, eid, WORKER) || workerCarrying[eid] <= 0) return { eid, sent: false };
    cancelWorkerActivity(world, eid);
    releaseBuilderAssignment(world, eid);
    unitOrders(world).clear(eid);
    targetEntity[eid] = -1;
    returnCargo(world, eid, map);
    const sent = workerState[eid] === WorkerState.ReturningToBase;
    commandMode[eid] = sent ? CommandMode.Gather : CommandMode.Idle;
    return { eid, sent };
  });
}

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

/**
 * Unload: one passenger (`data`), or all of them. Without a point, or clicked on the transport itself, they get out where it is and it goes on with what it is doing;
 * at a point it flies there first and stays until it is empty. False if no more orders fit in a queue.
 */
export function unload(world: World, { units, data, wx, wy, targetEid, shiftHeld }: GameCommand, map: MapData): boolean {
  let fits = true;
  for (const eid of units ?? []) {
    if (hpCurrent[eid] <= 0 || cargoCount[eid] === 0 || mindHome[eid] !== 0) continue;
    if (data !== undefined) { if (loadedInto[data] === eid) steppingOut[data] = 1; continue; }
    const itself = targetEid === eid;
    if (wx === undefined || wy === undefined || hasComponents(world, eid, BUILDING) || (itself && !shiftHeld)) {
      for (const passenger of passengersOf(world, eid)) steppingOut[passenger] = 1;
      continue;
    }
    const { accepted, activated } = issueSemanticOrder(world, eid, 'Unload', wx, wy, shiftHeld ?? false, itself ? eid : null);
    fits &&= accepted;
    if (!activated) continue;
    cancelChannels(world, eid);
    activateUnitOrder(world, eid, map);
  }
  return fits;
}

/** Stop also keeps those inside who have not got out yet. */
export function stayInside(world: World, transport: number): void {
  for (const passenger of passengersOf(world, transport)) steppingOut[passenger] = 0;
}

function next(world: World, eid: number, map: MapData, gameTime: number): void {
  velX[eid] = velY[eid] = 0;
  movePathIndex[eid] = -1;
  if (finishActiveOrder(world, eid) && !runQueuedOrder(world, eid, map, gameTime)) activateUnitOrder(world, eid, map);
}

/**
 * See whether an attack on one victim can still be carried out. A dead or unreachable one ends it; one that got out of sight is walked after,
 * to where it was last seen. A structure out of sight is still where it was.
 */
function attackOver(world: World, eid: number, target: number | null, map: MapData, gameTime: number): boolean {
  if (target === null || hpCurrent[target] <= 0 || loadedInto[target] > 0 || !canHit(world, eid, target)) { next(world, eid, map, gameTime); return true; }
  const lost = faction[target] !== faction[eid] && (hidden(target) || (!hasComponents(world, target, BUILDING) && !sideSees(world, faction[eid], target, map)));
  const fixed = siegeMode[eid] === SiegeMode.Sieged || moveSpeed[eid] === 0 || rooted(eid);
  // Whoever cannot walk gives up what it cannot reach
  if (fixed) {
    if (!lost && sideSees(world, faction[eid], target, map) && bodyGap(eid, target) <= weaponRange(eid, isAir[target] === 1) + standReach(eid)) return false;
    next(world, eid, map, gameTime);
    return true;
  }
  if (!lost) return false;
  unitOrders(world).redirect(eid, unitOrders(world).active(eid)!.kind === 'AttackMove' ? 'AttackMove' : 'Move', posX[target], posY[target]);
  targetEntity[eid] = -1;
  activateUnitOrder(world, eid, map);
  return true;
}

/** Walk behind a unit until another order comes, or it is gone. It pays no heed to enemies, like any move. */
function follow(world: World, eid: number, target: number | null, map: MapData, gameTime: number): void {
  if (target === null || hpCurrent[target] <= 0 || loadedInto[target] > 0 || (faction[target] !== faction[eid] && !sideSees(world, faction[eid], target, map))) { next(world, eid, map, gameTime); return; }
  commandMode[eid] = CommandMode.Move;
  targetEntity[eid] = -1;
  if (bodyGap(eid, target) <= FOLLOW_GAP) { movePathIndex[eid] = -1; velX[eid] = velY[eid] = 0; return; }
  if ((tick + eid) % FOLLOW_TICKS === 0) sendTo(eid, posX[target], posY[target], map);
}

/**
 * Take the order of a unit one step further if it is of the kinds that more than a walk belongs to. False for all others, which the movement
 * ends by itself.
 */
export function runQueuedOrder(world: World, eid: number, map: MapData, gameTime: number): boolean {
  const order = unitOrders(world).active(eid);
  if (!order) return false;
  switch (order.kind) {
    case 'AttackTarget':
    case 'AttackMove':
      return order.target !== null && attackOver(world, eid, resolveEntityRef(world, order.target), map, gameTime);
    case 'Follow':
      follow(world, eid, resolveEntityRef(world, order.target), map, gameTime);
      return true;
    case 'Gather': {
      const wanted = resolveEntityRef(world, order.target);
      // Whoever finds the patch gone looks for another nearby
      const target = wanted !== null && resourceRemaining[wanted] > 0 ? wanted : findNearestMineral(world, order.x, order.y, HARVEST_SEARCH);
      if (target > 0) gatherFrom(world, eid, target, map); else next(world, eid, map, gameTime);
      return true;
    }
    case 'Return':
      // With nothing in its arms it goes on to what comes next
      if (!bringHome(world, [eid], map)[0].sent) next(world, eid, map, gameTime);
      return true;
    case 'Repair': {
      if (workerState[eid] === WorkerState.Repairing) return true;
      const target = resolveEntityRef(world, order.target);
      if (target !== null && repairable(world, target, faction[eid])) repairWith(world, eid, target, map); else next(world, eid, map, gameTime);
      return true;
    }
    case 'Unload': {
      if (cargoCount[eid] === 0) { next(world, eid, map, gameTime); return true; }
      // On its way
      if (movePathIndex[eid] >= 0) return true;
      commandMode[eid] = CommandMode.Move;
      if (!unloadNext(world, eid, map, gameTime)) next(world, eid, map, gameTime);
      return true;
    }
    case 'Explode':
      giveOrder(world, { type: CommandType.Explode, units: [eid] });
      return true;
    default: return false;
  }
}

/** Orders that are more than a walk to a place. Runs before the movement. */
export function queuedOrderSystem(world: World, map: MapData, gameTime: number): void {
  tick++;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || (morphTarget[eid] > 0 && isAir[eid] === 0) || !hasComponents(world, eid, POSITION | UNIT_TYPE)) continue;
    runQueuedOrder(world, eid, map, gameTime);
  }
}
