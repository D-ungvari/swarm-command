import { TILE_SIZE, UnitType } from '../constants';
import { atkDamage, atkHitCount, atkRange, thorMode, unitType } from '../ecs/components';

/** Units with a second weapon for flyers: what one volley does against ground (air = false) or air targets. */

const QUEEN_GROUND_RANGE = 5 * TILE_SIZE;
const THOR_AIR_RANGE = [11 * TILE_SIZE, 10 * TILE_SIZE] as const;

/** Damage of a full volley before bonuses, upgrades and armour. */
export function volleyDamage(eid: number, air: boolean): number {
  switch (unitType[eid]) {
    case UnitType.Queen: return air ? atkDamage[eid] : 8;
    // Javelins at one target, or Explosive Payload with splash
    case UnitType.Thor: return !air ? atkDamage[eid] : thorMode[eid] === 0 ? 24 : 6;
    case UnitType.Battlecruiser: return air ? 5 : atkDamage[eid];
    default: return atkDamage[eid];
  }
}

/** Shots in a volley; armour counts against each one. */
export function volleyShots(eid: number, air: boolean): number {
  switch (unitType[eid]) {
    case UnitType.Queen: return air ? 1 : atkHitCount[eid] || 1;
    case UnitType.Thor: return !air ? 2 : thorMode[eid] === 0 ? atkHitCount[eid] || 1 : 1;
    default: return atkHitCount[eid] || 1;
  }
}

/** Weapon range in pixels. */
export function weaponRange(eid: number, air: boolean): number {
  switch (unitType[eid]) {
    case UnitType.Queen: return air ? atkRange[eid] : Math.min(atkRange[eid], QUEEN_GROUND_RANGE);
    case UnitType.Thor: return air ? THOR_AIR_RANGE[thorMode[eid] === 0 ? 0 : 1] : atkRange[eid];
    default: return atkRange[eid];
  }
}
