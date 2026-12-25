import { BuildingType, UnitType } from '../constants';
import manifest from './manifest.json';
import type { Sprite } from './AudioEngine';

/** Which sound belongs to what. Files and names come from tools/audio. */
export const EFFECTS: Sprite = { file: 'effects.mp3', clips: manifest.effects };

const TAKES = new Map<string, number>();
for (const name of Object.keys(EFFECTS.clips)) {
  const [, base, take] = /^(.*?)(?:\.(\d+))?$/.exec(name)!;
  TAKES.set(base, Math.max(TAKES.get(base) ?? 0, take === undefined ? 0 : Number(take) + 1));
}
export const hasCue = (cue: string): boolean => TAKES.has(cue);
/** How many versions a cue has; 0 for a cue with a single clip. */
export const takesOf = (cue: string): number => TAKES.get(cue) ?? 0;

export interface Shot {
  cue: string;
  gain?: number;
  /** Shortest time between two of these, in seconds. */
  gap?: number;
  /** What it sounds like where it lands. */
  hit?: string;
  /** Tiles per second on the way there. */
  speed?: number;
}

const UNIT_SHOTS: Partial<Record<number, Shot>> = {
  [UnitType.SCV]: { cue: 'torch' },
  [UnitType.Marine]: { cue: 'rifle', gap: 0.045 },
  [UnitType.Marauder]: { cue: 'grenade', hit: 'hit-small', speed: 18 },
  [UnitType.Reaper]: { cue: 'pistols' },
  [UnitType.Ghost]: { cue: 'longrifle', gain: 0.8 },
  [UnitType.Hellion]: { cue: 'flame', gap: 0.09 },
  [UnitType.WidowMine]: { cue: 'missile-heavy', hit: 'hit-big', speed: 14 },
  [UnitType.Cyclone]: { cue: 'autocannon' },
  [UnitType.SiegeTank]: { cue: 'cannon', hit: 'hit-small', speed: 38 },
  [UnitType.Thor]: { cue: 'thorcannon', hit: 'hit-small', speed: 40 },
  [UnitType.Viking]: { cue: 'missiles', hit: 'hit-small', speed: 17 },
  [UnitType.Banshee]: { cue: 'missiles', hit: 'hit-small', speed: 17 },
  [UnitType.Liberator]: { cue: 'missiles', hit: 'hit-small', speed: 18 },
  [UnitType.Battlecruiser]: { cue: 'laser' },
  [UnitType.AutoTurret]: { cue: 'turretgun' },
  [UnitType.Raven]: { cue: 'missile-heavy', hit: 'hit-big', speed: 14 },
  [UnitType.Drone]: { cue: 'claws', gain: 0.8 },
  [UnitType.Zergling]: { cue: 'claws', gap: 0.04 },
  [UnitType.Baneling]: { cue: 'burst' },
  [UnitType.Ultralisk]: { cue: 'scythe' },
  [UnitType.Roach]: { cue: 'acid', hit: 'hit-acid', speed: 15 },
  [UnitType.Ravager]: { cue: 'plasma', hit: 'hit-acid', speed: 15 },
  [UnitType.Hydralisk]: { cue: 'needles', gap: 0.045 },
  [UnitType.Queen]: { cue: 'needles' },
  [UnitType.Lurker]: { cue: 'spines' },
  [UnitType.Mutalisk]: { cue: 'glaive', hit: 'hit-acid', speed: 17 },
  [UnitType.Corruptor]: { cue: 'gland', hit: 'hit-acid', speed: 16 },
  [UnitType.BroodLord]: { cue: 'launch-brood', hit: 'squish-small', speed: 11 },
  [UnitType.Locust]: { cue: 'needles', gain: 0.6 },
  [UnitType.Broodling]: { cue: 'nibble' },
};
const VIKING_GROUND: Shot = { cue: 'autocannon' };
const THOR_AIR: Shot = { cue: 'missile-heavy', hit: 'hit-small', speed: 20 };
const SIEGE_CANNON: Shot = { cue: 'siegecannon', gap: 0.07, hit: 'hit-big', speed: 70 };
const ZONE_GUN: Shot = { cue: 'zoneshot', hit: 'hit-small', speed: 80 };
const HELLBAT: Shot = { cue: 'flame-wide', gap: 0.09 };
const STRUCTURE_SHOTS: Partial<Record<number, Shot>> = {
  [BuildingType.MissileTurret]: { cue: 'missiles', hit: 'hit-small', speed: 18 },
  [BuildingType.PlanetaryFortress]: { cue: 'siegecannon', gain: 0.8, hit: 'hit-big', speed: 45 },
  [BuildingType.SpineCrawler]: { cue: 'tentacle' },
  [BuildingType.SporeCrawler]: { cue: 'acid', hit: 'hit-acid', speed: 18 },
};

/** `form` is the unit's second shape: dug in, walking, Hellbat. */
export function shotFor(unitType: number, structureType: number, form: boolean, versusAir: boolean): Shot {
  if (structureType) return STRUCTURE_SHOTS[structureType] ?? UNIT_SHOTS[UnitType.AutoTurret]!;
  if (unitType === UnitType.SiegeTank && form) return SIEGE_CANNON;
  if (unitType === UnitType.Liberator && form) return ZONE_GUN;
  if (unitType === UnitType.Hellion && form) return HELLBAT;
  if (unitType === UnitType.Viking && form) return VIKING_GROUND;
  if (unitType === UnitType.Thor && versusAir) return THOR_AIR;
  return UNIT_SHOTS[unitType] ?? UNIT_SHOTS[UnitType.Marine]!;
}

const BIG_WRECKS: ReadonlySet<number> = new Set([UnitType.Battlecruiser, UnitType.Thor, UnitType.SiegeTank, UnitType.Medivac, UnitType.Liberator]);
const SOLDIERS: ReadonlySet<number> = new Set([UnitType.Marine, UnitType.Marauder, UnitType.Reaper, UnitType.Ghost]);
const BIG_BEASTS: ReadonlySet<number> = new Set([UnitType.Ultralisk, UnitType.BroodLord, UnitType.Overlord, UnitType.Overseer, UnitType.OverlordTransport, UnitType.SwarmHost]);
const SMALL_BEASTS: ReadonlySet<number> = new Set([UnitType.Zergling, UnitType.Drone, UnitType.Broodling, UnitType.Locust]);

export function deathCue(unitType: number, zerg: boolean): string {
  if (unitType === 0) return zerg ? 'hive-burst' : 'collapse';
  if (unitType === UnitType.Baneling) return 'burst';
  if (zerg) return BIG_BEASTS.has(unitType) ? 'squish-big' : SMALL_BEASTS.has(unitType) ? 'squish-small' : 'squish';
  return SOLDIERS.has(unitType) ? 'squish-small' : BIG_WRECKS.has(unitType) ? 'wreck-big' : 'wreck-small';
}

const TECH: ReadonlySet<number> = new Set([
  BuildingType.EngineeringBay, BuildingType.Armory, BuildingType.GhostAcademy, BuildingType.FusionCore, BuildingType.MissileTurret, BuildingType.SensorTower, BuildingType.OrbitalCommand,
]);
export const structureCue = (type: number, zerg: boolean): string => zerg ? 'select-flesh' : TECH.has(type) ? 'select-tech' : 'select-steel';
