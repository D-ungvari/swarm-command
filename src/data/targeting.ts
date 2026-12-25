/**
 * Whom a unit picks by itself, from Blizzard's data (core, liberty, swarm, void and their multiplayer mods, as extracted in
 * github.com/SC2Mapster/SC2GameData): UnitData (AttackTargetPriority, AlwaysThreatens, DefaultAcquireLevel, Response),
 * WeaponData (MinScanRange, AcquirePrioritization, AcquireFilters), GameData (CallForHelp) and AbilData (FleeRange).
 * Distances in tiles, times in game seconds. Pinned in tests/data/Targeting.test.ts.
 */
import { BuildingType, UnitType } from '../constants';

/** AttackTargetPriority of every unit but those below. */
export const UNIT_PRIORITY = 20;
/** A Widow Mine above the ground and a Roach below it. */
export const LESSER_PRIORITY = 19;
/** Whatever is still in its cocoon. */
export const COCOON_PRIORITY = 10;
/** AttackTargetPriority of every structure but those below. */
export const STRUCTURE_PRIORITY = 11;

const STRUCTURES: Partial<Record<BuildingType, number>> = {
  [BuildingType.PlanetaryFortress]: 20,
  [BuildingType.SpineCrawler]: 20,
  [BuildingType.Bunker]: 19,
  [BuildingType.MissileTurret]: 19,
  [BuildingType.SporeCrawler]: 19,
  [BuildingType.CreepTumor]: 19,
};
/** A Creep Tumor counts for more once it has dug in, a Spine Crawler for less while it walks. */
export function structurePriority(type: BuildingType, finished: boolean, walking: boolean): number {
  if (type === BuildingType.CreepTumor && !finished) return STRUCTURE_PRIORITY;
  if (type === BuildingType.SpineCrawler && walking) return LESSER_PRIORITY;
  return STRUCTURES[type] ?? STRUCTURE_PRIORITY;
}

/** AlwaysThreatens: dangerous to everybody, weapon or not. The Medivac's flag is switched off for multiplayer. */
export const ALWAYS_THREATENS: ReadonlySet<UnitType> = new Set([
  UnitType.WidowMine, UnitType.Raven, UnitType.Lurker, UnitType.Infestor, UnitType.Viper, UnitType.SwarmHost,
]);
/** DefaultAcquireLevel Defensive: they start no fight, and are no threat until they do. */
export const DEFENSIVE: ReadonlySet<UnitType> = new Set([UnitType.SCV, UnitType.MULE, UnitType.Drone]);
/** Response Flee: they run when hit instead of turning on the attacker. */
export const FLEES: ReadonlySet<UnitType> = new Set([UnitType.SCV, UnitType.MULE, UnitType.Drone, UnitType.Overlord, UnitType.OverlordTransport, UnitType.Overseer, UnitType.Viper]);
export const FLEE_RANGE = 5;

export const CALL_FOR_HELP_RADIUS = 4;
export const CALL_FOR_HELP_PERIOD = 2 / 1.4;

/** AcquireLeashRadius: nobody goes after an enemy further than this unless ordered to. */
export const LEASH = 21;
/** AcquireLeashResetRadius: this near its post a unit that went too far minds enemies again (our reading, the data does not say). */
export const LEASH_RESET = 5;

/** AcquirePrioritization ByAngle: the target that takes the least turning, not the nearest. */
export const BY_ANGLE: ReadonlySet<UnitType> = new Set([UnitType.Thor, UnitType.Battlecruiser, UnitType.Ultralisk]);

/** MinScanRange: how far a unit looks for enemies when its weapon does not reach further anyway. */
export const DEFAULT_SCAN = 5;
const SCAN: Partial<Record<UnitType, number>> = {
  [UnitType.Marine]: 5.5,
  [UnitType.Marauder]: 6.5,
  [UnitType.Reaper]: 5.5,
  [UnitType.Ghost]: 6.5,
  [UnitType.Hellion]: 5.5,
  [UnitType.SiegeTank]: 7.5,
  [UnitType.Cyclone]: 5.5,
  [UnitType.Thor]: 7.5,
  [UnitType.Banshee]: 6,
  [UnitType.Hydralisk]: 5.5,
  [UnitType.Ravager]: 6.5,
  [UnitType.Queen]: 5.5,
  [UnitType.BroodLord]: 10.5,
  [UnitType.Locust]: 6,
  [UnitType.Broodling]: 15,
};
const SCAN_AIR: Partial<Record<UnitType, number>> = { [UnitType.Thor]: 10.5, [UnitType.Queen]: 8.5 };

/** `alternate`: the other shape of a unit (Hellbat, landed Viking). */
export function minScan(type: UnitType, air: boolean, alternate = false): number {
  if (alternate && type === UnitType.Hellion) return DEFAULT_SCAN;
  if (alternate && type === UnitType.Viking) return 6.5;
  return (air ? SCAN_AIR[type] : undefined) ?? SCAN[type] ?? DEFAULT_SCAN;
}
