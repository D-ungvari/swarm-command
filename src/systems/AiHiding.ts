import { UnitType, UpgradeType, TILE_SIZE } from '../constants';
import type { PlayerResources } from '../types';
import {
  atkDamage, burrowed, canTargetAir, canTargetGround, cloaked, detectionRange, digState, energy, faction, HEALTH, hpCurrent, hpMax, isAir, isDetector, loadedInto, POSITION, posX, posY,
  transformUntil, unitType,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { sideSees } from './FogSystem';

/** The research without which each of them cannot hide. */
export const HIDES: Partial<Record<number, UpgradeType>> = {
  [UnitType.Roach]: UpgradeType.Burrow, [UnitType.Banshee]: UpgradeType.BansheeCloak, [UnitType.Ghost]: UpgradeType.PersonalCloaking,
};

/** A Roach digs in below this share of its health and comes up again above the other: under the ground it heals 7 a second. */
const HURT = 0.4;
const HEALED = 0.9;
/** Enemies as near as this make it worth hiding; a cloak stays on until they are further away than the second. */
const DANGER = 10;
const CALM = 14;
/** So much energy lasts for a fight; with less it is saved up. */
const CLOAK_FROM = 40;

/** Whether an enemy in sight that could shoot at this unit is so near. */
function threatened(world: World, eid: number, tiles: number): boolean {
  const reach = (tiles * TILE_SIZE) ** 2;
  const canHit = isAir[eid] === 1 ? canTargetAir : canTargetGround;
  for (let other = 1; other < world.nextEid; other++) {
    if (faction[other] === faction[eid] || faction[other] === 0 || hpCurrent[other] <= 0 || atkDamage[other] <= 0 || canHit[other] === 0 || loadedInto[other] > 0) continue;
    if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 <= reach && hasComponents(world, other, POSITION | HEALTH) && sideSees(world, faction[eid], other)) return true;
  }
  return false;
}

/** Whether a detector that we see would find this unit anyway. */
function watched(world: World, eid: number, margin: number): boolean {
  for (let other = 1; other < world.nextEid; other++) {
    if (isDetector[other] !== 1 || faction[other] === faction[eid] || faction[other] === 0 || hpCurrent[other] <= 0) continue;
    if (Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) <= detectionRange[other] + margin * TILE_SIZE && sideSees(world, faction[eid], other)) return true;
  }
  return false;
}

/** Whether the computer wants this Roach, Banshee or Ghost to hide now, to show itself, or neither. It only knows what its side sees. */
export function hidingWish(world: World, eid: number, upgrades: PlayerResources['upgrades'] | undefined): 'hide' | 'show' | null {
  const needs = HIDES[unitType[eid]];
  if (needs === undefined || !upgrades?.[needs] || digState[eid] !== 0 || transformUntil[eid] > 0) return null;
  if (unitType[eid] === UnitType.Roach) {
    const health = hpCurrent[eid] / Math.max(1, hpMax[eid]);
    if (burrowed[eid] === 1) return health >= HEALED || watched(world, eid, 0) ? 'show' : null;
    return health < HURT && threatened(world, eid, DANGER) && !watched(world, eid, 1) ? 'hide' : null;
  }
  if (cloaked[eid] === 1) return threatened(world, eid, CALM) && !watched(world, eid, 0) ? null : 'show';
  return energy[eid] >= CLOAK_FROM && threatened(world, eid, DANGER) && !watched(world, eid, 1) ? 'hide' : null;
}
