import { BuildingType, UnitType } from '../constants';

/**
 * StarCraft II's "damage point": how long after the start of an attack its damage falls.
 * From Blizzard's own weapon data (WeaponData.xml of the liberty, swarm, void and balance multiplayer mods, as extracted in
 * github.com/SC2Mapster/SC2GameData). Written here as it stands there, in "normal" seconds; 1.4 of them pass in one "faster" second.
 */
const FASTER = 1.4;
/**
 * Whatever is not listed sets no point of its own in that data and has the usual one: SCV, Drone, Zergling, Roach, Queen, both Siege Tank modes, Cyclone, Hellbat, landed Viking, Banshee,
 * Battlecruiser, Thor against flyers, Liberator against flyers, Broodling, Auto-Turret, Planetary Fortress, Missile Turret, Spore Crawler.
 */
const USUAL = 0.167;

const POINTS: Partial<Record<UnitType, number>> = {
  [UnitType.Marine]: 0.05, [UnitType.Marauder]: 0, [UnitType.Reaper]: 0, [UnitType.Ghost]: 0.083, [UnitType.Hellion]: 0.25, [UnitType.Thor]: 0.831, [UnitType.Viking]: 0.05,
  [UnitType.Baneling]: 0, [UnitType.Hydralisk]: 0.14, [UnitType.Ravager]: 0.2, [UnitType.Lurker]: 0, [UnitType.Ultralisk]: 0.3332, [UnitType.Mutalisk]: 0,
  [UnitType.Corruptor]: 0.0625, [UnitType.BroodLord]: 0, [UnitType.Locust]: 0.2666,
  // Not a weapon but the ability WidowMineAttack, whose PrepTime this is; 5.0.17's patch notes give it as 1.07 seconds
  [UnitType.WidowMine]: 1.5,
};
/** The weapons of the other forms. */
const FORM_POINTS: Partial<Record<UnitType, number>> = { [UnitType.Liberator]: 0.125 };

/** Seconds from the start of an attack until its damage; 0 hits at once. `form`: the unit is sieged, a Hellbat, a landed Viking or a Liberator over its zone. */
export function damagePointOf(unitType: number, structureType: number, form: boolean, versusAir = false): number {
  let point: number | undefined;
  if (structureType > 0) point = structureType === BuildingType.SpineCrawler ? 0.3332 : undefined;
  else if (form) point = FORM_POINTS[unitType as UnitType];
  else if (unitType !== UnitType.Thor || !versusAir) point = POINTS[unitType as UnitType];
  return (point ?? USUAL) / FASTER;
}

/** Tiles a target may step out of reach without escaping a blow that has started ("RangeSlop" in the same data). */
export function reachSlack(unitType: number, structureType: number, form: boolean): number {
  if (structureType === BuildingType.SpineCrawler || structureType === BuildingType.SporeCrawler || structureType === BuildingType.MissileTurret) return 0;
  if (unitType === UnitType.Liberator && form) return 0;
  return unitType === UnitType.Ultralisk ? 1.25 : 1;
}
