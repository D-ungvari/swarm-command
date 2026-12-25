import { ArmorClass, Faction, SiegeMode, TILE_SIZE, UnitType, UpgradeType } from '../constants';
import { damagePointOf, reachSlack } from '../data/damagePoints';
import { volleyOf, type Volley } from '../data/missiles';
import { armorUpgrade, NEOSTEEL, WEAPON_STEPS, type Step } from '../data/upgrades';
import {
  aim, atkCooldown, atkDamage, atkLastTime, atkRange, blowBefore, blowStart, blowTarget, bonusDmg, bonusVsTag, buildingType, faction, hellbatMode, isAir, mindHome, posX, posY,
  shownUntil, siegeMode, thorMode, unitType, zoneState,
  canTargetAir,
  canTargetGround,
} from '../ecs/components';
import { ATTACK } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { PlayerResources } from '../types';

/** Units with a second weapon for flyers: what one volley does against ground (air = false) or air targets. */

const QUEEN_GROUND_RANGE = 5 * TILE_SIZE;

interface Weapon { damage: number; bonus: number; versus: number; cooldown: number; range: number }
/** Thors carry two sets of anti-air weapons: Explosive Payload (thorMode 1, with splash) and High Impact Payload (thorMode 0). */
const THOR_AIR: readonly [Weapon, Weapon] = [
  { damage: 25, bonus: 10, versus: ArmorClass.Massive, cooldown: 910, range: 11 * TILE_SIZE },
  { damage: 24, bonus: 24, versus: ArmorClass.Light, cooldown: 2140, range: 10 * TILE_SIZE },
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
export const volleyShots = (eid: number, air: boolean): number => volleyInUse(eid, air).shots.length;
/** The weapon in use, and how its shots leave. */
export const volleyInUse = (eid: number, air: boolean): Volley => volleyOf(unitType[eid], buildingType[eid], altForm(eid), air, thorMode[eid] !== 0);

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

const NO_STEP: Step = [0, 0];
/** What each weapon level adds to one shot of the weapon in use: to its damage, and to its bonus. */
export function weaponStep(eid: number, air: boolean): Step {
  const weapon = WEAPON_STEPS[unitType[eid]];
  if (!weapon) return NO_STEP;
  if (air && weapon.burst && thorMode[eid] !== 0) return weapon.burst;
  return (air ? weapon.air : undefined) ?? (altForm(eid) ? weapon.alt : undefined) ?? weapon.ground;
}

/** Finished levels of the upgrade that this unit's weapon follows. */
export const weaponLevel = (eid: number, resources: Record<number, PlayerResources>): number => levelOf(unitType[eid], faction[eid], resources);
export function levelOf(type: number, owner: number, resources: Record<number, PlayerResources>): number {
  const weapon = WEAPON_STEPS[type];
  return weapon ? resources[owner]?.upgrades[weapon.by] ?? 0 : 0;
}

/** Armour from upgrades. */
export function armorBonus(eid: number, resources: Record<number, PlayerResources>): number {
  const upgrades = resources[faction[eid]]?.upgrades;
  if (!upgrades) return 0;
  if (buildingType[eid] > 0 || unitType[eid] === UnitType.AutoTurret) return faction[eid] === Faction.Terran && upgrades[UpgradeType.BuildingArmor] > 0 ? NEOSTEEL.armor : 0;
  const type = armorUpgrade(unitType[eid], (mindHome[eid] || faction[eid]) === Faction.Zerg);
  return type === null ? 0 : upgrades[type] ?? 0;
}

/** Sieged, Hellbat, landed Viking or a Liberator over its zone. */
export function altForm(eid: number): boolean {
  return siegeMode[eid] === SiegeMode.Sieged || hellbatMode[eid] === 1 || (unitType[eid] === UnitType.Viking && isAir[eid] === 0) || zoneState[eid] !== 0;
}

/** Seconds from the start of an attack until its damage. */
export const damagePoint = (eid: number, air: boolean): number => damagePointOf(unitType[eid], buildingType[eid], altForm(eid), air);

/** How far past the weapon's range, in pixels, a blow that has started still lands. */
export const blowSlack = (eid: number): number => reachSlack(unitType[eid], buildingType[eid], altForm(eid)) * TILE_SIZE;

/** An attack has started and its damage is still to come. Any order but an attack-move calls it off. */
export const windingUp = (eid: number): boolean => blowTarget[eid] > 0;

/** How long an attack shows the attacker to the other side (AttackRevealTime, 3 normal seconds). */
const ATTACK_REVEAL_TIME = 3 / 1.4;

/** Start an attack on `victim`. The time between attacks counts from here. */
export function windUp(eid: number, victim: number, gameTime: number): void {
  blowBefore[eid] = atkLastTime[eid];
  atkLastTime[eid] = blowStart[eid] = gameTime;
  blowTarget[eid] = victim;
  shownUntil[eid] = gameTime + ATTACK_REVEAL_TIME;
  aim[eid] = Math.atan2(posY[victim] - posY[eid], posX[victim] - posX[eid]);
}

/** Give up a blow that has not landed. The weapon is ready again at once. */
export function callOff(eid: number): void {
  if (blowTarget[eid] === 0) return;
  atkLastTime[eid] = blowBefore[eid];
  blowTarget[eid] = 0;
}

/** Whether the damage point of the blow under way has come, to the nearest tick. */
export const due = (eid: number, versusAir: boolean, gameTime: number, dt: number): boolean => gameTime - blowStart[eid] >= damagePoint(eid, versusAir) - dt / 2;

/** Whether a unit has a weapon that reaches this kind of target, on the ground or in the air. */
export const canHit = (world: World, eid: number, target: number): boolean =>
  hasComponents(world, eid, ATTACK) && atkDamage[eid] > 0 && (isAir[target] === 1 ? canTargetAir[eid] : canTargetGround[eid]) === 1;
