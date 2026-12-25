import { CommandMode, isOverlord, type Faction } from '../constants';
import {
  blowTarget, BUILDING, castTarget, commandMode, faction, hpCurrent, lockOnTarget, mindHome, movePathIndex, moveTargetX, moveTargetY, neuralTarget, plannedBuilding, steppingOut, supplyCost, targetEntity, unitType, velX, velY,
} from '../ecs/components';
import { announceNewOwner } from '../ecs/EntityLifecycle';
import { entityIsAlive, hasComponents, type World } from '../ecs/world';
import { unitOrders } from '../simulation/Orders';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, releaseLockOn, resolveOrderRelationship, setOrderRelationship } from '../simulation/OrderTransitions';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import type { PlayerResources } from '../types';
import { passengersOf } from './CargoSystem';
import { forgetCasts } from './CastOrders';
import { breakOff } from './CastSystem';
import { workerTasks } from './Construction';
import { leavePost } from './Posts';
import { callOff } from './weapons';

/*
 * Neural Parasite hands a unit over: Blizzard's behaviour sets its player to that of the caster (`Player Value="Caster"`), so it counts, fights, is seen and
 * takes orders as one of theirs. Who holds whom is read from the Infestors' channels each step; however a channel ends, the unit goes home in the same step.
 */

/** The side a unit came from, whoever commands it now. */
export const homeOf = (eid: number): Faction => (mindHome[eid] || faction[eid]) as Faction;
/** Whether somebody else commands it for a while. Such a unit neither takes in nor lets out passengers (the behaviour turns CAbilTransport off). */
export const mindTaken = (eid: number): boolean => mindHome[eid] !== 0;

const holders = new Int16Array(mindHome.length);

export function mindControlSystem(world: World, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  holders.fill(0, 0, world.nextEid);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (neuralTarget[eid] > 0 && hpCurrent[eid] > 0 && entityIsAlive(world, eid)) holders[resolveOrderRelationship(world, 'neural', eid) ?? 0] = eid;
  }
  for (let eid = 1; eid < world.nextEid; eid++) {
    const holder = holders[eid];
    // The dead keep the side they died on: their supply is given back there
    if ((holder === 0) === (mindHome[eid] === 0) || hpCurrent[eid] <= 0 || !entityIsAlive(world, eid)) continue;
    const home = homeOf(eid);
    changeHands(world, eid, holder > 0 ? faction[holder] : home, gameTime, resources);
    mindHome[eid] = holder > 0 ? home : 0;
    events?.emit({ type: 'new-owner', eid, faction: faction[eid], caster: holder });
  }
}

function changeHands(world: World, eid: number, side: number, gameTime: number, resources: Record<number, PlayerResources>): void {
  drop(world, eid, gameTime);
  const from = resources[faction[eid]];
  const to = resources[side];
  if (from) from.supplyUsed -= supplyCost[eid];
  if (to) to.supplyUsed += supplyCost[eid];
  if (isOverlord(unitType[eid])) {
    if (from) from.supplyProvided -= 8;
    if (to) to.supplyProvided += 8;
  }
  faction[eid] = side;
  // Selections, control groups and the computer's lists of its own and of enemy units
  announceNewOwner(world, eid);
  for (let other = 1; other < world.nextEid; other++) {
    if (other === eid || faction[other] !== side) continue;
    // Its new friends stop shooting at it, and call off what they were about to do to it
    if (blowTarget[other] === eid) callOff(other);
    if (castTarget[other] === eid && neuralTarget[other] !== eid) breakOff(world, other, gameTime);
    if (targetEntity[other] === eid) {
      callOff(other);
      setOrderRelationship(world, 'target', other, -1);
      if (commandMode[other] === CommandMode.AttackTarget) commandMode[other] = CommandMode.Idle;
    }
    if (lockOnTarget[other] === eid) releaseLockOn(world, other);
  }
}

/** Everything the unit was doing for its old side. */
function drop(world: World, eid: number, gameTime: number): void {
  breakOff(world, eid, gameTime);
  forgetCasts(world, eid);
  for (const passenger of passengersOf(world, eid)) steppingOut[passenger] = 0;
  unitOrders(world).clear(eid);
  workerTasks(world).delete(eid);
  plannedBuilding[eid] = 0;
  cancelWorkerActivity(world, eid);
  if (!hasComponents(world, eid, BUILDING)) releaseBuilderAssignment(world, eid);
  cancelChannels(world, eid);
  releaseLockOn(world, eid);
  callOff(eid);
  leavePost(eid);
  setOrderRelationship(world, 'target', eid, -1);
  commandMode[eid] = CommandMode.Idle;
  moveTargetX[eid] = moveTargetY[eid] = -1;
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
}
