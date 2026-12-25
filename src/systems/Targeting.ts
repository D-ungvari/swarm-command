import { BuildState, BuildingType, MAX_ENTITIES, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { MAX_BODY_REACH } from '../data/bodies';
import {
  ALWAYS_THREATENS, BY_ANGLE, COCOON_PRIORITY, DEFENSIVE, LESSER_PRIORITY, minScan, structurePriority, UNIT_PRIORITY,
} from '../data/targeting';
import { bodyGap } from '../ecs/bodies';
import {
  aim, atkDamage, atkMinRange, bitesStructures, bodyRadius, BUILDING, buildingType, buildState, burrowed, canTargetAir, canTargetGround, cargoCount, cloaked, faction, HEALTH, hellbatMode,
  hpCurrent, isAir, loadedInto, morphTarget, movePathIndex, pendingDamage, POSITION, posX, posY, revealed, targetEntity, unitType, velX, velY, workerState,
  workerTargetEid, zoneState,
} from '../ecs/components';
import { spatialHash } from '../ecs/SpatialHash';
import { hasComponents, type World } from '../ecs/world';
import { adrift } from './MobileStructures';
import { altForm, weaponRange } from './weapons';

/** Banelings go for a structure by themselves only once they are told to (weapon VolatileBurst against VolatileBurstBuilding). An order to attack one they always follow. */
export const leavesAlone = (eid: number, other: number): boolean => unitType[eid] === UnitType.Baneling && buildingType[other] > 0 && bitesStructures[eid] === 0;

/** Nobody on the other side sees it, so nobody can pick it. */
export const hidden = (eid: number): boolean => (cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] === 0;

/** A threat, by whatever number, comes before anything that is none. */
const THREAT = 100;
/** Nothing ranks higher, so there is no reason to look for something better. */
export const TOP_RANK = THREAT + UNIT_PRIORITY;

function priority(other: number): number {
  if (buildingType[other] > 0) return structurePriority(buildingType[other] as BuildingType, buildState[other] === BuildState.Complete, adrift(other));
  if (morphTarget[other] > 0) return COCOON_PRIORITY;
  if (unitType[other] === UnitType.WidowMine ? burrowed[other] === 0 : unitType[other] === UnitType.Roach && burrowed[other] === 1) return LESSER_PRIORITY;
  return UNIT_PRIORITY;
}

/** Whether `other` can hurt `me`, always threatens, or is at it already. */
export function threatens(other: number, me: number): boolean {
  if (targetEntity[other] === me && atkDamage[other] > 0) return true;
  if (buildingType[other] > 0) {
    if (buildState[other] !== BuildState.Complete || adrift(other)) return false;
    // The garrison shoots from inside
    if (buildingType[other] === BuildingType.Bunker) return cargoCount[other] > 0;
  } else {
    if (morphTarget[other] > 0) return false;
    if (ALWAYS_THREATENS.has(unitType[other])) return true;
    if (DEFENSIVE.has(unitType[other]) && targetEntity[other] < 1) return false;
    if (burrowed[other] === 1) return false;
  }
  if (atkDamage[other] <= 0) return false;
  if (zoneState[other] > 0) return isAir[me] === 0;
  return isAir[me] === 1 ? canTargetAir[other] === 1 : canTargetGround[other] === 1;
}

/**
 * How much `me` wants to shoot at `other`; more is better. Threats first, then Blizzard's priority. Workers that only work come
 * after the other units, and one that repairs counts as much as what it repairs (patch 1.2).
 */
export function rankOf(me: number, other: number): number {
  const mending = workerState[other] === WorkerState.Repairing && movePathIndex[other] < 0 && workerTargetEid[other] > 0 && targetEntity[other] < 1;
  return rankAlone(me, mending ? workerTargetEid[other] : other);
}
function rankAlone(me: number, other: number): number {
  if (threatens(other, me)) return THREAT + priority(other);
  return DEFENSIVE.has(unitType[other]) && buildingType[other] === 0 ? UNIT_PRIORITY - 0.5 : priority(other);
}

const near = new Int32Array(MAX_ENTITIES);

/** Structures and everything below them, that is, nothing a unit would leave another target for. */
const CROWDED = LESSER_PRIORITY + 0.25;

/** How far it looks for enemies, in px: at least as far as it can shoot, and as its weapon's MinScanRange says. */
export function scanReach(eid: number, air: boolean, range: number): number {
  // Grooved Spines move the scan along with the range
  const longer = unitType[eid] === UnitType.Hydralisk ? 0.5 * TILE_SIZE : 0;
  return Math.max(range + longer, minScan(unitType[eid], air, altForm(eid)) * TILE_SIZE);
}

/**
 * The enemy to attack within `range` px (`airRange` for flyers): the highest rank, and of those the nearest, or for units that
 * pick by angle the one that takes the least turning. 0 when there is none.
 */
export function findBestTarget(world: World, eid: number, range: number, airRange = range, sees: (other: number) => boolean = () => true): number {
  const mine = faction[eid];
  // There is no room for all at the same victim: teeth and claws go on to the next once enough are at it
  const bites = weaponRange(eid, false) <= TILE_SIZE;
  const turns = BY_ANGLE.has(unitType[eid]) || (unitType[eid] === UnitType.Hellion && hellbatMode[eid] === 1);
  const heading = velX[eid] !== 0 || velY[eid] !== 0 ? Math.atan2(velY[eid], velX[eid]) : aim[eid];
  let best = 0;
  let bestRank = -1;
  let bestCost = Infinity;

  spatialHash.ensureBuilt(world);
  const count = spatialHash.queryInto(near, posX[eid], posY[eid], Math.max(range, airRange) + bodyRadius[eid] + MAX_BODY_REACH);
  for (let i = 0; i < count; i++) {
    const other = near[i];
    if (faction[other] === mine || faction[other] === 0 || hpCurrent[other] <= 0 || loadedInto[other] > 0 || hidden(other) || leavesAlone(eid, other)) continue;
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    const flying = isAir[other] === 1;
    if ((flying ? canTargetAir[eid] : canTargetGround[eid]) !== 1) continue;
    const gap = bodyGap(eid, other);
    if (gap > (flying ? airRange : range) || (atkMinRange[eid] > 0 && gap < atkMinRange[eid])) continue;
    // Before the choosing, or an enemy out of sight would keep the unit from one in sight
    if (!sees(other)) continue;

    let rank = rankOf(eid, other);
    if (bites && rank > CROWDED && !hasComponents(world, other, BUILDING) && pendingDamage[other] >= hpCurrent[other] * 1.5) rank = CROWDED;
    if (rank < bestRank) continue;
    let cost = gap;
    if (turns) {
      // Within reach only the angle counts; whoever is further away is further down the list
      const off = Math.abs(Math.atan2(posY[other] - posY[eid], posX[other] - posX[eid]) - heading) % (2 * Math.PI);
      cost = gap <= weaponRange(eid, flying) ? Math.min(off, 2 * Math.PI - off) - 10 : gap;
    }
    if (rank > bestRank || cost < bestCost) { best = other; bestRank = rank; bestCost = cost; }
  }
  return best;
}
