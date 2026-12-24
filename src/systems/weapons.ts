import { ArmorClass, TILE_SIZE, UnitType } from '../constants';
import { atkCooldown, atkDamage, atkHitCount, atkRange, bonusDmg, bonusVsTag, hellbatMode, thorMode, unitType } from '../ecs/components';

/** Units with a second weapon for flyers: what one volley does against ground (air = false) or air targets. */

const QUEEN_GROUND_RANGE = 5 * TILE_SIZE;

interface Weapon { damage: number; shots: number; bonus: number; versus: number; cooldown: number; range: number }
/** Thors carry two sets of anti-air weapons: Explosive Payload (thorMode 1, with splash) and High Impact Payload (thorMode 0). */
const THOR_AIR: readonly [Weapon, Weapon] = [
  { damage: 25, shots: 1, bonus: 10, versus: ArmorClass.Massive, cooldown: 910, range: 11 * TILE_SIZE },
  { damage: 24, shots: 4, bonus: 24, versus: ArmorClass.Light, cooldown: 2140, range: 10 * TILE_SIZE },
];
const thorAir = (eid: number, air: boolean): Weapon | null => (air && unitType[eid] === UnitType.Thor ? THOR_AIR[thorMode[eid] === 0 ? 0 : 1] : null);

/** Damage of a full volley before bonuses, upgrades and armour. */
export function volleyDamage(eid: number, air: boolean): number {
  switch (unitType[eid]) {
    case UnitType.Queen: return air ? atkDamage[eid] : 8;
    case UnitType.Thor: return thorAir(eid, air)?.damage ?? atkDamage[eid];
    case UnitType.Battlecruiser: return air ? 5 : atkDamage[eid];
    default: return atkDamage[eid];
  }
}

/** Shots in a volley; armour counts against each one. */
export function volleyShots(eid: number, air: boolean): number {
  switch (unitType[eid]) {
    case UnitType.Queen: return air ? 1 : atkHitCount[eid] || 1;
    case UnitType.Thor: return thorAir(eid, air)?.shots ?? 2;
    default: return atkHitCount[eid] || 1;
  }
}

/** Extra damage of a full volley against the tags in `volleyBonusTags`. */
export function volleyBonus(eid: number, air: boolean): number {
  return thorAir(eid, air)?.bonus ?? bonusDmg[eid];
}

export function volleyBonusTags(eid: number, air: boolean): number {
  return thorAir(eid, air)?.versus ?? bonusVsTag[eid];
}

/** Milliseconds between volleys. */
export function weaponCooldown(eid: number, air: boolean): number {
  return thorAir(eid, air)?.cooldown ?? atkCooldown[eid];
}

/** Weapon range in pixels. */
export function weaponRange(eid: number, air: boolean): number {
  if (unitType[eid] === UnitType.Queen) return air ? atkRange[eid] : Math.min(atkRange[eid], QUEEN_GROUND_RANGE);
  return thorAir(eid, air)?.range ?? atkRange[eid];
}

/** Weapon levels add to the bonus as well for these. Vikings, Hellbats and Banelings gain nothing extra. */
const BONUS_GROWS: ReadonlySet<number> = new Set([UnitType.Marauder, UnitType.Ghost, UnitType.Hellion, UnitType.SiegeTank, UnitType.Lurker, UnitType.Corruptor, UnitType.Thor]);

/** What each weapon level adds to one shot's bonus. */
export function bonusStep(eid: number): number {
  return BONUS_GROWS.has(unitType[eid]) && hellbatMode[eid] === 0 ? 1 : 0;
}
