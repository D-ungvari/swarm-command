import { makeup, TILE_SIZE, UnitType } from '../constants';
import { unitRadius } from '../data/bodies';
import { unitCargo } from '../data/cargo';
import { UNIT_DEFS } from '../data/units';
import {
  armorClass, atkCooldown, atkDamage, atkRange, atkSplash, autocastFlip, baseArmor, bodyRadius, bonusDmg, bonusVsTag, canTargetAir, canTargetGround, cargoCapacity, detectionRange,
  energy, hpCurrent, hpMax, isAir, isDetector, moveSpeed, renderHeight, renderTint, renderWidth, supplyCost, traits, unitType,
} from '../ecs/components';
import { upgradeNewUnit } from './UnitTraits';

/** Energy a caster comes with. */
const FIRST_ENERGY: Partial<Record<number, number>> = {
  [UnitType.Ghost]: 50, [UnitType.Banshee]: 50, [UnitType.Raven]: 50, [UnitType.Infestor]: 75, [UnitType.Viper]: 50, [UnitType.Queen]: 25, [UnitType.Medivac]: 50,
};
const DETECTORS: ReadonlySet<number> = new Set([UnitType.Raven, UnitType.Overseer]);

/**
 * Everything a unit has from its type and from the research of its owner, for one that has just appeared or that turns into another. What it has been
 * through stays: its owner, its place, its kills and its orders. It comes with full health.
 */
export function dressUnit(eid: number, type: number, upgrades?: Uint8Array): void {
  const def = UNIT_DEFS[type]!;
  unitType[eid] = def.type;
  hpCurrent[eid] = hpMax[eid] = def.hp;
  energy[eid] = FIRST_ENERGY[type] ?? 0;
  moveSpeed[eid] = def.speed * TILE_SIZE;
  atkDamage[eid] = def.damage;
  atkRange[eid] = def.range * TILE_SIZE;
  atkCooldown[eid] = def.attackCooldown;
  atkSplash[eid] = def.splashRadius;
  bonusDmg[eid] = def.bonusDamage;
  bonusVsTag[eid] = def.bonusVsTag;
  armorClass[eid] = def.armorClass | makeup(type, def.faction);
  baseArmor[eid] = def.baseArmor;
  supplyCost[eid] = def.supply;
  bodyRadius[eid] = unitRadius(type);
  renderWidth[eid] = def.width;
  renderHeight[eid] = def.height;
  renderTint[eid] = def.color;
  isAir[eid] = def.isAir;
  canTargetGround[eid] = def.canTargetGround;
  canTargetAir[eid] = def.canTargetAir;
  cargoCapacity[eid] = unitCargo(type);
  isDetector[eid] = DETECTORS.has(type) ? 1 : 0;
  detectionRange[eid] = DETECTORS.has(type) ? 11 * TILE_SIZE : 0;
  traits[eid] = 0;
  autocastFlip[eid] = 0;
  if (upgrades) upgradeNewUnit(eid, upgrades);
}
