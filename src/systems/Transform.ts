import { ArmorClass, CommandMode, SiegeMode, TILE_SIZE, UnitType, UpgradeType } from '../constants';
import { Trait, TRANSFORM_TIMES } from '../data/upgrades';
import {
  atkCooldown, atkDamage, atkHitCount, atkRange, atkSplash, bonusDmg, bonusVsTag, canTargetAir, canTargetGround, commandMode, faction, hellbatMode, hpCurrent, hpMax, isAir,
  loadedInto, movePathIndex, moveSpeed, renderHeight, renderWidth, siegeMode, targetEntity, thorMode, transformUntil, unitType, velX, velY,
} from '../ecs/components';
import type { World } from '../ecs/world';
import { unitOrders } from '../simulation/Orders';
import type { PlayerResources } from '../types';
import { hasTrait, igniteHellion } from './UnitTraits';

/** Hellions, Vikings and Thors that change their shape. It takes a moment, and less with Smart Servos; they can do nothing else meanwhile. */

export const transforming = (eid: number): boolean => transformUntil[eid] > 0;

/** Whether the unit is in its second form: Hellbat, landed Viking, Explosive Payload, sieged. */
export const inOtherForm = (eid: number): boolean =>
  unitType[eid] === UnitType.Viking ? isAir[eid] === 0 : unitType[eid] === UnitType.Hellion ? hellbatMode[eid] === 1 : unitType[eid] === UnitType.Thor ? thorMode[eid] === 1 : siegeMode[eid] !== SiegeMode.Mobile;

export function beginTransform(world: World, eid: number, gameTime: number): boolean {
  const times = TRANSFORM_TIMES[unitType[eid]];
  if (!times || hpCurrent[eid] <= 0 || transforming(eid) || loadedInto[eid] > 0) return false;
  unitOrders(world).clear(eid);
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.Idle;
  transformUntil[eid] = gameTime + times[hasTrait(eid, Trait.SmartServos) ? 1 : 0];
  return true;
}

export function transformSystem(world: World, gameTime: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (transformUntil[eid] === 0 || gameTime < transformUntil[eid]) continue;
    transformUntil[eid] = 0;
    if (hpCurrent[eid] <= 0) continue;
    if (unitType[eid] === UnitType.Viking) vikingTransform(world, [eid]);
    else if (unitType[eid] === UnitType.Thor) thorMode[eid] = 1 - thorMode[eid];
    else if (unitType[eid] === UnitType.Hellion) {
      hellionTransform(eid);
      igniteHellion(eid, (resources[faction[eid]]?.upgrades[UpgradeType.InfernalPreIgniter] ?? 0) > 0);
    }
  }
}

export function vikingTransform(world: World, units: number[]): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.Viking) continue;
    if (hpCurrent[eid] <= 0) continue;

    if (isAir[eid] === 1) {
      // Fighter (air) → Assault (ground)
      isAir[eid] = 0;
      canTargetGround[eid] = 1;
      canTargetAir[eid] = 0;
      atkRange[eid] = 6 * TILE_SIZE;
      atkDamage[eid] = 12;
      atkHitCount[eid] = 1;
      atkCooldown[eid] = 710;
      bonusDmg[eid] = 8;
      bonusVsTag[eid] = ArmorClass.Mechanical;
    } else {
      // Assault (ground) → Fighter (air)
      isAir[eid] = 1;
      canTargetGround[eid] = 0;
      canTargetAir[eid] = 1;
      atkRange[eid] = 9 * TILE_SIZE;
      atkDamage[eid] = 20;
      atkHitCount[eid] = 2;
      atkCooldown[eid] = 1430;
      bonusDmg[eid] = 8;
      bonusVsTag[eid] = ArmorClass.Armored;
    }
  }
}

/** Toggle Hellion ↔ Hellbat transformation. The bonus against light units comes from `igniteHellion`. */
function hellionTransform(eid: number): void {
  if (hellbatMode[eid] === 0) {
    // Hellion → Hellbat (melee mode)
    hellbatMode[eid] = 1;
    const hpRatio = hpCurrent[eid] / hpMax[eid];
    hpMax[eid] = 135;
    hpCurrent[eid] = Math.min(135, Math.round(hpRatio * 135));
    atkDamage[eid] = 18;
    atkRange[eid] = 2 * TILE_SIZE;
    atkCooldown[eid] = 1430;
    moveSpeed[eid] = 3.15 * TILE_SIZE;
    atkSplash[eid] = 1.0;
    renderWidth[eid] = 20;
    renderHeight[eid] = 16;
  } else {
    // Hellbat → Hellion (ranged mode)
    hellbatMode[eid] = 0;
    const hpRatio = hpCurrent[eid] / hpMax[eid];
    hpMax[eid] = 90;
    hpCurrent[eid] = Math.min(90, Math.round(hpRatio * 90));
    atkDamage[eid] = 8;
    atkRange[eid] = 5 * TILE_SIZE;
    atkCooldown[eid] = 1790;
    moveSpeed[eid] = 5.95 * TILE_SIZE;
    atkSplash[eid] = 0;
    renderWidth[eid] = 16;
    renderHeight[eid] = 12;
  }
}
