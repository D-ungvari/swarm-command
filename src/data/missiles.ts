import { BuildingType, TILE_SIZE, UnitType } from '../constants';
import { FASTER } from './castTimes';

/**
 * How the shots of StarCraft II's weapons reach their target, from Blizzard's WeaponData.xml, EffectData.xml and MoverData.xml (core, liberty, swarm, void
 * and their multiplayer mods, as extracted in github.com/SC2Mapster/SC2GameData). Written as it stands there, in tiles and "normal" seconds.
 */
export interface Missile {
  /** At the start; it stays that way without an acceleration. */
  readonly speed: number;
  readonly acceleration?: number;
  readonly top?: number;
  /** Before it turns to its target: how long it drops, climbs or is thrown, and how far that brings it (mean of the data's band). */
  readonly lead?: { readonly time: number; readonly gain: number };
  /** The last stretch before the target has values of its own (a negative Outro of the phase before). */
  readonly tail?: { readonly within: number; readonly acceleration: number; readonly top: number };
}

/** A volley: when its shots leave, after the damage point, and what they are. */
export interface Volley {
  readonly shots: readonly number[];
  /** What flies; without it the damage falls as soon as a shot leaves. */
  readonly missile?: Missile;
  /** Another way for targets as near as this. */
  readonly near?: { readonly within: number; readonly missile: Missile };
  /** Shots that have not left yet are lost with the attacker (Channeled); otherwise they go on without it. */
  readonly channelled?: boolean;
  /** How far away the target of a later shot may be when it leaves (RangeCheckLE15, ReaperAttackDamageMaxRange), and that it must be on the ground. */
  readonly within?: number;
  readonly groundOnly?: boolean;
}

const plain = (speed: number): Missile => ({ speed });
/** MissileDefault, with the acceleration of 3200 that reaches it at once. */
const USUAL = plain(18.75);
const ONCE = [0] as const;
const one = (missile: Missile): Volley => ({ shots: ONCE, missile });

/** NeedleSpinesWeapon, AcidSpinesWeapon, TalonsMissileWeapon */
const SPINE = plain(40);
/** BroodLordWeaponRight and Left: thrown forward and aside at 5 to 8 for 1.5 to 4.5, then at its prey */
const BROOD: Missile = { lead: { time: 0.52, gain: 2 }, speed: 6.56, acceleration: 20, top: 40 };
/** VikingFighterMissile: drops out of its tube at 2 */
const TORPEDO: Missile = { lead: { time: 0.25, gain: 0.5 }, speed: 2, acceleration: 56, top: 28 };
/** LiberatorMissile: at 8 to any side for 2.5 to 3.5, then at 16 */
const LIBERATOR: Missile = { lead: { time: 0.375, gain: 2 }, speed: 16 };
/** WidowMineWeapon: 1.4 straight up at 3 */
const SENTINEL: Missile = { lead: { time: 0.475, gain: 0 }, speed: 3, acceleration: 56, top: 28 };

const UNITS: Partial<Record<number, Volley>> = {
  [UnitType.Marauder]: one(plain(20)),
  [UnitType.Cyclone]: one({ speed: 20, acceleration: 5, top: 35 }),
  [UnitType.Battlecruiser]: one({ speed: 0, acceleration: 150, top: 18.75 }),
  [UnitType.Hydralisk]: one(SPINE),
  [UnitType.Roach]: one(USUAL),
  [UnitType.Ravager]: one(USUAL),
  [UnitType.Locust]: one(USUAL),
  [UnitType.Mutalisk]: one(USUAL),
  [UnitType.Corruptor]: one(USUAL),
  [UnitType.WidowMine]: one(SENTINEL),
  [UnitType.BroodLord]: { shots: [0, 0], missile: BROOD },
  [UnitType.Banshee]: { shots: [0, 0.15], missile: { speed: 10, acceleration: 20, top: 50 }, within: 15 },
  // P38ScytheGuassPistolBurst hits at once, twice
  [UnitType.Reaper]: { shots: [0, 0.122], channelled: true, within: 7, groundOnly: true },
};
const VIKING_AIR: Volley = { shots: [0, 0.21], missile: TORPEDO, within: 15 };
/** TalonsBurst */
const QUEEN_GROUND: Volley = { shots: [0, 0.3], missile: SPINE, channelled: true };
/** ThorsHammer */
const THOR_GROUND: Volley = { shots: [0, 0.375], channelled: true, groundOnly: true };
/** JavelinMissileLaunchersPersistent, the Explosive Payload; the High Impact Payload hits at once */
const THOR_SPLASH: Volley = { shots: [0, 0.125, 0.375, 0.5], missile: plain(20), channelled: true, within: 15 };
/** LiberatorMissileBurstPersistent */
const LIBERATOR_AIR: Volley = { shots: [0.05, 0.1], missile: LIBERATOR, channelled: true };
/** LiberatorAGMissile */
const DEFENDER_GUN = one(plain(40));
const QUEEN_AIR = one(SPINE);

const STRUCTURES: Partial<Record<number, Volley>> = {
  // LongboltMissileWeapon with its "accelerating kill phase"
  [BuildingType.MissileTurret]: { shots: [0, 0.1], missile: { speed: 10, tail: { within: 4, acceleration: 200, top: 20 } }, channelled: true, within: 15 },
  [BuildingType.SporeCrawler]: one(USUAL),
  // SpineCrawlerTentacleExtendLong and Short
  [BuildingType.SpineCrawler]: {
    shots: ONCE, missile: { speed: 12, acceleration: 140, top: 200 },
    near: { within: 3, missile: { lead: { time: 0.164, gain: 0.3 }, speed: 2.64, acceleration: 140, top: 200 } },
  },
};

/** Marines, Ghosts, tanks, claws and flames: one hit at the damage point. */
const AT_ONCE: Volley = { shots: ONCE };

/** `form`: Liberator over its zone, landed Viking and so on; `burst`: a Thor with its Explosive Payload. */
export function volleyOf(unitType: number, structureType: number, form: boolean, versusAir: boolean, burst: boolean): Volley {
  if (structureType > 0) return STRUCTURES[structureType] ?? AT_ONCE;
  switch (unitType) {
    case UnitType.Viking: return form ? AT_ONCE : VIKING_AIR;
    case UnitType.Queen: return versusAir ? QUEEN_AIR : QUEEN_GROUND;
    case UnitType.Thor: return !versusAir ? THOR_GROUND : burst ? THOR_SPLASH : AT_ONCE;
    case UnitType.Liberator: return form ? DEFENDER_GUN : LIBERATOR_AIR;
    default: return UNITS[unitType] ?? AT_ONCE;
  }
}

/** Normal tiles per normal second in pixels per second of a match, and the same for accelerations. */
export const PACE = FASTER * TILE_SIZE;
export const THRUST = FASTER * PACE;

/** Seconds of a match until a missile that is at `speed` px/s and has `lead` seconds of its first phase left has covered `way` px more. */
export function timeToGo(missile: Missile, way: number, speed: number, lead: number): number {
  let time = 0;
  if (lead > 0 && missile.lead) {
    const gained = (lead / (missile.lead.time / FASTER)) * missile.lead.gain * TILE_SIZE;
    // So near that it is there before it has turned
    if (gained >= way && gained > 0) return (lead * way) / gained;
    time = lead;
    way -= gained;
  }
  const { tail } = missile;
  const last = tail ? Math.min(way, tail.within * TILE_SIZE) : 0;
  let now = speed;
  if (way > last) {
    const first = cover(way - last, now, (missile.acceleration ?? 0) * THRUST, (missile.top ?? missile.speed) * PACE);
    time += first;
    now = Math.min(Math.max(now, (missile.top ?? missile.speed) * PACE), now + (missile.acceleration ?? 0) * THRUST * first);
  }
  return tail && last > 0 ? time + cover(last, now, tail.acceleration * THRUST, tail.top * PACE) : time;
}

/** Time over a distance from this speed on, speeding up to a top speed. */
function cover(way: number, speed: number, acceleration: number, top: number): number {
  if (acceleration <= 0 || speed >= top) return way / speed;
  const run = (top * top - speed * speed) / (2 * acceleration);
  if (way <= run) return (Math.sqrt(speed * speed + 2 * acceleration * way) - speed) / acceleration;
  return (top - speed) / acceleration + (way - run) / top;
}

/** Seconds of a match from the muzzle to a target so many tiles away, edge to edge. */
export const flightOver = (missile: Missile, tiles: number): number => timeToGo(missile, tiles * TILE_SIZE, missile.speed * PACE, (missile.lead?.time ?? 0) / FASTER);
