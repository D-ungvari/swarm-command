import { BuildingType, CommandMode, LOCKON_DURATION, LOCKON_RANGE, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { Autocast, autocastsOf, LOCK_ON_SEEK, onAtFirst, REPAIR_SEEK, SURFACING } from '../data/autocast';
import { MAX_BODY_REACH } from '../data/bodies';
import { castTimes, faster } from '../data/castTimes';
import { bodyGap } from '../ecs/bodies';
import { casting, stunned } from '../ecs/casting';
import {
  abilityReadyAt, autocastFlip, bodyRadius, BUILDING, buildingType, burrowed, commandMode, digState, faction, HEALTH, hpCurrent, isAir, loadedInto, lockOnEndTime,
  lockOnTarget, movePathIndex, POSITION, posX, posY, targetEntity, unitType, workerState,
} from '../ecs/components';
import { spatialHash } from '../ecs/SpatialHash';
import { hasComponents, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import type { MapData } from '../map/MapData';
import { giveOrder } from '../simulation/AiOrders';
import { unitOrders } from '../simulation/Orders';
import { setOrderRelationship } from '../simulation/OrderTransitions';
import { sideSees } from './FogSystem';
import { canRepair, repairable } from './QueuedOrders';
import { jammed } from './SpecialistSystem';
import { hidden, threatens } from './Targeting';

/** Whether a unit uses an ability by itself. */
export const autocasts = (eid: number, ability: Autocast): boolean => (autocastsOf(unitType[eid]) & ability) !== 0 && onAtFirst(ability) !== ((autocastFlip[eid] & ability) !== 0);

export function setAutocast(eid: number, ability: number, on: boolean): void {
  if ((autocastsOf(unitType[eid]) & ability) === 0) return;
  if (onAtFirst(ability) !== on) autocastFlip[eid] |= ability; else autocastFlip[eid] &= ~ability;
}

/** IsDefensiveStructure: what a Cyclone locks on to by itself besides units. Any other structure takes an order. */
const ARMED: ReadonlySet<number> = new Set([
  BuildingType.Bunker, BuildingType.MissileTurret, BuildingType.SpineCrawler, BuildingType.SporeCrawler, BuildingType.PlanetaryFortress,
]);

/** Everybody looks around a few times a second, not all in the same step. */
const LOOKS = 8;
let tick = 0;
/** Every match begins the count anew, or its recording would not play the same twice. */
export const restartAutocast = (): void => { tick = 0; };

/** Abilities that nobody has to order. Runs before the abilities themselves; what is a command for a person is one here as well. */
export function autocastSystem(world: World, map: MapData, gameTime: number): void {
  tick++;
  for (let eid = 1 + (tick % LOOKS); eid < world.nextEid; eid += LOOKS) {
    if (autocastsOf(unitType[eid]) === 0 || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || hasComponents(world, eid, BUILDING) || !hasComponents(world, eid, POSITION)) continue;
    if (casting(eid) || stunned(eid, gameTime) || jammed(eid, gameTime)) continue;
    // Whoever is told to go somewhere goes there first
    if (commandMode[eid] === CommandMode.Move) continue;
    if (unitType[eid] === UnitType.Cyclone) { if (autocasts(eid, Autocast.LockOn)) seekLock(world, eid, map, gameTime); }
    else if (canRepair(eid)) { if (autocasts(eid, Autocast.Repair)) seekDamage(world, eid); }
    else if (burrowed[eid] === 1 && digState[eid] === 0 && autocasts(eid, Autocast.Unburrow) && somebodyNear(world, eid, map)) {
      giveOrder(world, { type: CommandType.Burrow, units: [eid], data: 2 });
    }
  }
}

/** A Cyclone takes hold of its target. */
export function lockOn(world: World, eid: number, target: number, gameTime: number): void {
  setOrderRelationship(world, 'lock-on', eid, target);
  lockOnEndTime[eid] = gameTime + LOCKON_DURATION;
  abilityReadyAt[eid] = gameTime + faster(castTimes(CommandType.LockOn).cooldown!);
}

const enemyInSight = (world: World, eid: number, other: number, map: MapData): boolean =>
  faction[other] !== faction[eid] && faction[other] !== 0 && hpCurrent[other] > 0 && loadedInto[other] === 0 && !hidden(other) && hasComponents(world, other, POSITION | HEALTH)
  && sideSees(world, faction[eid], other, map);

const heldAlready = (world: World, target: number, side: number): boolean => {
  for (let eid = 1; eid < world.nextEid; eid++) if (lockOnTarget[eid] === target && faction[eid] === side && unitType[eid] === UnitType.Cyclone && hpCurrent[eid] > 0) return true;
  return false;
};

/** TargetSorts of Lock On: whoever is dangerous to the Cyclone, then flyers; the nearest of those. Nobody that another one holds. */
function seekLock(world: World, eid: number, map: MapData, gameTime: number): void {
  if (lockOnTarget[eid] >= 0 || abilityReadyAt[eid] > gameTime) return;
  // Told to attack somebody it does not pick others
  const only = commandMode[eid] === CommandMode.AttackTarget ? targetEntity[eid] : 0;
  let best = 0;
  let bestCost = Infinity;
  spatialHash.ensureBuilt(world);
  for (const other of spatialHash.queryRadius(posX[eid], posY[eid], LOCK_ON_SEEK * TILE_SIZE + bodyRadius[eid] + MAX_BODY_REACH)) {
    if (only > 0 && other !== only) continue;
    if (hasComponents(world, other, BUILDING) && !ARMED.has(buildingType[other])) continue;
    const gap = bodyGap(eid, other);
    if (gap > LOCK_ON_SEEK * TILE_SIZE) continue;
    const cost = gap + (threatens(other, eid) ? 0 : 2e6) + (isAir[other] === 1 ? 0 : 1e6);
    if (cost >= bestCost || !enemyInSight(world, eid, other, map) || heldAlready(world, other, faction[eid])) continue;
    best = other;
    bestCost = cost;
  }
  if (best === 0) return;
  if (bodyGap(eid, best) <= LOCKON_RANGE * TILE_SIZE) lockOn(world, eid, best, gameTime);
  else if (targetEntity[eid] < 1 && commandMode[eid] !== CommandMode.HoldPosition) targetEntity[eid] = best;
}

/** An SCV that has nothing to do mends whatever is broken nearby. */
function seekDamage(world: World, eid: number): void {
  if (commandMode[eid] !== CommandMode.Idle || workerState[eid] !== WorkerState.Idle || movePathIndex[eid] >= 0 || targetEntity[eid] > 0 || unitOrders(world).active(eid)) return;
  let best = 0;
  let nearest = REPAIR_SEEK * TILE_SIZE;
  for (let other = 1; other < world.nextEid; other++) {
    if (other === eid || faction[other] !== faction[eid] || !repairable(world, other, faction[eid])) continue;
    const gap = bodyGap(eid, other);
    if (gap <= nearest) { nearest = gap; best = other; }
  }
  if (best > 0) giveOrder(world, { type: CommandType.Repair, units: [eid], wx: posX[best], wy: posY[best], targetEid: best });
}

function somebodyNear(world: World, eid: number, map: MapData): boolean {
  const { range, anything } = SURFACING[unitType[eid]]!;
  spatialHash.ensureBuilt(world);
  for (const other of spatialHash.queryRadius(posX[eid], posY[eid], range * TILE_SIZE + bodyRadius[eid] + MAX_BODY_REACH)) {
    if (!anything && (isAir[other] === 1 || hasComponents(world, other, BUILDING))) continue;
    if (bodyGap(eid, other) <= range * TILE_SIZE && enemyInSight(world, eid, other, map)) return true;
  }
  return false;
}
