import { ArmorClass, BuildState, BuildingType, Faction, TILE_SIZE, UnitType, UpgradeType } from '../constants';
import { structureCargo } from '../data/cargo';
import { HI_SEC_RANGE, HI_SEC_STRUCTURES, NEOSTEEL, PRE_IGNITER, Trait, TUNNEL_SPEED, UNIT_BOOSTS, type Boost } from '../data/upgrades';
import { UNIT_DEFS } from '../data/units';
import {
  atkCooldown, atkRange, baseArmor, bonusDmg, bonusVsTag, BUILDING, buildingType, buildState, burrowed, cargoCapacity, faction, hellbatMode, hpCurrent, hpMax, mindHome, morphTarget, moveSpeed, traits,
  UNIT_TYPE, unitType,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';

/** Finished upgrades on the units and structures themselves: on those that live when research is done, and on each new one. */

export const hasTrait = (eid: number, trait: Trait): boolean => (traits[eid] & trait) !== 0;
/** Whether a Baneling has Centrifugal Hooks and rolls while it moves. For the renderer. */
export const rolls = (eid: number): boolean => hasTrait(eid, Trait.Rolling);

function boost(eid: number, { hp, armor, speed, speedTo, range, cooldown, trait }: Boost): void {
  if (hp) { hpMax[eid] += hp; hpCurrent[eid] = Math.min(hpCurrent[eid] + hp, hpMax[eid]); }
  if (armor) baseArmor[eid] += armor;
  if (speed) moveSpeed[eid] += speed * TILE_SIZE;
  if (speedTo) moveSpeed[eid] = speedTo * TILE_SIZE;
  if (range) atkRange[eid] += range * TILE_SIZE;
  if (cooldown) atkCooldown[eid] = Math.round(atkCooldown[eid] * cooldown);
  if (trait) traits[eid] |= trait;
}

/** Infernal Pre-Igniter, which depends on the form a Hellion is in. Its bonus counts from the plain one of that form. */
export function igniteHellion(eid: number, researched: boolean): void {
  const hellbat = hellbatMode[eid] === 1;
  bonusVsTag[eid] = ArmorClass.Light;
  bonusDmg[eid] = (hellbat ? 0 : UNIT_DEFS[UnitType.Hellion].bonusDamage) + (researched ? (hellbat ? PRE_IGNITER.hellbat : PRE_IGNITER.hellion) : 0);
}

/** Roaches and Infestors have another speed underground. Without Tunneling Claws a Roach stays where it is. Runs every tick, because a Viper can pull them out as well. */
export function setPace(eid: number): void {
  const type = unitType[eid];
  if ((type !== UnitType.Roach && type !== UnitType.Infestor) || morphTarget[eid] > 0) return;
  const under = burrowed[eid] === 1;
  const glial = hasTrait(eid, Trait.Glial);
  const pace = type === UnitType.Infestor ? (under ? TUNNEL_SPEED.infestor : UNIT_DEFS[type].speed)
    : under ? (hasTrait(eid, Trait.Tunneling) ? TUNNEL_SPEED.roach + (glial ? TUNNEL_SPEED.glial : 0) : 0)
      : UNIT_DEFS[type].speed + (glial ? UNIT_BOOSTS[UpgradeType.GlialReconstitution]![UnitType.Roach]!.speed! : 0);
  moveSpeed[eid] = pace * TILE_SIZE;
}

function upgradeUnit(eid: number, type: UpgradeType): void {
  // A cocoon has nothing of either form; what comes out gets it all
  if (morphTarget[eid] > 0) return;
  const change = UNIT_BOOSTS[type]?.[unitType[eid] as UnitType];
  if (change) boost(eid, change);
  else if (type === UpgradeType.InfernalPreIgniter && unitType[eid] === UnitType.Hellion) igniteHellion(eid, true);
}

/** Range and room of a structure, counted anew from its own values. Call it whenever they have been set again. */
export function upgradeStructure(eid: number, upgrades: Uint8Array | undefined): void {
  if (!upgrades || faction[eid] !== Faction.Terran) return;
  if (upgrades[UpgradeType.HiSecTracking] && HI_SEC_STRUCTURES.has(buildingType[eid]) && atkRange[eid] > 0) atkRange[eid] += HI_SEC_RANGE * TILE_SIZE;
  if (buildingType[eid] === BuildingType.Bunker && buildState[eid] === BuildState.Complete) cargoCapacity[eid] = structureCargo(BuildingType.Bunker) + (upgrades[UpgradeType.BuildingArmor] ? NEOSTEEL.bunkerSlots : 0);
}

/** Everything `owner` has researched, for a unit that has just appeared. */
export function upgradeNewUnit(eid: number, upgrades: Uint8Array): void {
  for (let type = 0; type < UpgradeType.COUNT; type++) if (upgrades[type] > 0) upgradeUnit(eid, type);
}

/** Research is done: everyone it concerns gets it. Weapon and armour levels are read by the combat rules instead. */
export function upgradeEveryone(world: World, owner: number, type: UpgradeType): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    // One under a Neural Parasite gets what its own side has found out, to have it when it comes back
    if ((mindHome[eid] || faction[eid]) !== owner || hpCurrent[eid] <= 0) continue;
    if (!hasComponents(world, eid, BUILDING)) { if (hasComponents(world, eid, UNIT_TYPE)) upgradeUnit(eid, type); continue; }
    if (type === UpgradeType.HiSecTracking && HI_SEC_STRUCTURES.has(buildingType[eid]) && atkRange[eid] > 0) atkRange[eid] += HI_SEC_RANGE * TILE_SIZE;
    if (type === UpgradeType.BuildingArmor && buildingType[eid] === BuildingType.Bunker && cargoCapacity[eid] > 0) cargoCapacity[eid] += NEOSTEEL.bunkerSlots;
  }
}
