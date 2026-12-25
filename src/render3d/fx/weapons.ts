import { BuildingType, UnitType } from '../../constants';
import { FASTER } from '../../data/castTimes';
import { CommandType } from '../../input/CommandQueue';
import { Tint } from './HitFlash';

export type Delivery =
  /** A streak that is gone in a moment: rifles, pistols, needles, cannon shells. */
  | 'streak'
  | 'grenade' | 'missile' | 'glob' | 'glaive' | 'laser' | 'flame' | 'spines' | 'brood' | 'barb' | 'lash' | 'melee' | 'burst';

export type Muzzle = 'none' | 'star' | 'cannon' | 'spit' | 'puff';
export type Swing = 'scratch' | 'sweep' | 'weld' | 'peck';

export interface WeaponLook {
  delivery: Delivery;
  /** Light of the shot and of its impact. */
  color: number;
  /** Width of a streak, or size of a missile or glob, in tiles. */
  size: number;
  /** Tiles per second. */
  speed: number;
  /** Visible length of a streak in tiles. */
  length?: number;
  /** Shots per attack and the seconds between them. */
  burst?: number;
  gap?: number;
  /** Seconds a whole volley may take, if more than usual: for weapons whose shots are told apart by the eye. */
  spread?: number;
  /** Which of the model's muzzles fire: first and count. All of them by default. */
  muzzles?: readonly [number, number];
  /** One muzzle after the other from attack to attack. */
  alternate?: boolean;
  /** Openings of a weapon that the model does not list among its muzzles. */
  ports?: ReadonlyArray<{ part: string; at: readonly [number, number, number] }>;
  muzzle: Muzzle;
  /** Size of the muzzle flash. */
  flash: number;
  /** Ejects a case with every attack. */
  cases?: boolean;
  /** Matter instead of light: bone needles. */
  solid?: boolean;
  /** Edge of the light of a streak, where it differs from its core. */
  rim?: number;
  /** Leaves a thread of vapour in the air. */
  vapour?: boolean;
  /** Share of streaks that go wide and kick up dirt. */
  stray?: number;
  /** Size of the explosion where it lands; 0 = only what the target sheds. */
  blast: number;
  /** Tiles around the impact in which others flinch as well. */
  splash?: number;
  /** Weight of one hit, 0..1: how much the target sheds. */
  weight: number;
  tint: Tint;
  /** Height of the flight curve as a share of the distance. */
  arc?: number;
  /** Before it turns to its target it is thrown out of its tube: so far up and to the side, in tiles, and the seconds that takes. */
  path?: { readonly lift: number; readonly aside: number; readonly turns: number };
  /** The rounds of a burst come in pairs, so many seconds apart. */
  pairs?: number;
  /** Extra mark at the impact. */
  mark?: 'ring' | 'acid' | 'plasma' | 'spore' | 'crater';
  swing?: Swing;
}

const RIFLE: WeaponLook = {
  delivery: 'streak', color: 0xffb850, rim: 0xff7a24, size: 0.04, length: 0.7, speed: 31, burst: 3, gap: 0.055, muzzle: 'star', flash: 0.34, cases: true, stray: 0.12, blast: 0, weight: 0.22, tint: Tint.Plain,
};

const UNITS: Partial<Record<number, WeaponLook>> = {
  [UnitType.Marine]: RIFLE,
  [UnitType.Reaper]: { ...RIFLE, color: 0xff7a3a, size: 0.05, length: 0.6, speed: 27, burst: 4, gap: 0.065, spread: 0.2, flash: 0.3, stray: 0.08, weight: 0.24 },
  [UnitType.Marauder]: {
    delivery: 'grenade', color: 0xff9440, size: 0.15, speed: 19, alternate: true, muzzle: 'puff', flash: 0.5, blast: 0.27, weight: 0.55, tint: Tint.Hot, arc: 0.07, mark: 'ring',
  },
  [UnitType.Ghost]: {
    delivery: 'streak', color: 0x8fd6ff, size: 0.055, length: 2.6, speed: 52, muzzle: 'star', flash: 0.32, vapour: true, cases: true, blast: 0, weight: 0.6, tint: Tint.Cold,
  },
  [UnitType.Hellion]: { delivery: 'flame', color: 0xffa030, size: 0.3, speed: 17, muzzle: 'none', flash: 0.4, blast: 0, weight: 0.4, tint: Tint.Hot, splash: 0 },
  [UnitType.WidowMine]: { delivery: 'missile', color: 0xff5a3a, size: 0.2, speed: 14, muzzle: 'puff', flash: 0.8, blast: 1.2, splash: 1.5, weight: 1, tint: Tint.Hot, path: { lift: 1.4, aside: 0, turns: 0.34 } },
  [UnitType.Cyclone]: { delivery: 'missile', color: 0xffb060, size: 0.15, speed: 19, alternate: true, muzzle: 'puff', flash: 0.45, blast: 0.28, weight: 0.45, tint: Tint.Hot, arc: 0.09 },
  [UnitType.SiegeTank]: {
    delivery: 'streak', color: 0xffc26a, size: 0.13, length: 1.1, speed: 36, burst: 2, gap: 0.05, muzzles: [1, 2], muzzle: 'cannon', flash: 0.62, blast: 0.32, weight: 0.6, tint: Tint.Hot,
  },
  [UnitType.Thor]: {
    delivery: 'streak', color: 0xffd078, size: 0.15, length: 1.2, speed: 34, burst: 4, gap: 0.05, pairs: 0.375 / FASTER, muzzles: [0, 4], muzzle: 'cannon', flash: 0.62, cases: true, blast: 0.34, weight: 0.6, tint: Tint.Hot,
  },
  [UnitType.Viking]: { delivery: 'missile', color: 0x9fd0ff, size: 0.15, speed: 20, muzzles: [0, 2], muzzle: 'puff', flash: 0.4, blast: 0.4, weight: 0.6, tint: Tint.Hot, path: { lift: -0.5, aside: 0, turns: 0.18 } },
  [UnitType.Banshee]: { delivery: 'missile', color: 0xff8a3a, size: 0.15, speed: 21, muzzle: 'puff', flash: 0.38, blast: 0.27, weight: 0.45, tint: Tint.Hot, arc: 0.05 },
  [UnitType.Liberator]: { delivery: 'missile', color: 0x70f0d8, size: 0.13, speed: 19, muzzles: [1, 2], muzzle: 'puff', flash: 0.4, blast: 0.5, splash: 1.5, weight: 0.5, tint: Tint.Cold, path: { lift: 0.1, aside: 0.85, turns: 0.27 } },
  [UnitType.Battlecruiser]: { delivery: 'laser', color: 0xff4a30, size: 0.19, speed: 0, muzzles: [0, 6], alternate: true, muzzle: 'cannon', flash: 0.6, blast: 0, weight: 0.45, tint: Tint.Hot },
  [UnitType.Raven]: { delivery: 'missile', color: 0x8fe0ff, size: 0.18, speed: 14, muzzle: 'puff', flash: 0.4, blast: 0.3, weight: 0.4, tint: Tint.Cold, arc: 0.1, mark: 'ring' },
  [UnitType.AutoTurret]: { ...RIFLE, color: 0xffd070, size: 0.075, length: 1.2, burst: 4, gap: 0.045, flash: 0.5, stray: 0.06, weight: 0.32 },
  [UnitType.SCV]: { delivery: 'melee', swing: 'weld', color: 0xffc070, size: 0.3, speed: 0, muzzle: 'none', flash: 0.3, blast: 0, weight: 0.3, tint: Tint.Hot },

  [UnitType.Drone]: { delivery: 'melee', swing: 'peck', color: 0xffd0a0, size: 0.34, speed: 0, muzzle: 'none', flash: 0, blast: 0, weight: 0.28, tint: Tint.Plain },
  [UnitType.Zergling]: { delivery: 'melee', swing: 'scratch', color: 0xffb888, size: 0.42, speed: 0, muzzle: 'none', flash: 0, blast: 0, weight: 0.34, tint: Tint.Plain },
  [UnitType.Broodling]: { delivery: 'melee', swing: 'peck', color: 0xffb080, size: 0.32, speed: 0, muzzle: 'none', flash: 0, blast: 0, weight: 0.24, tint: Tint.Plain },
  [UnitType.Ultralisk]: { delivery: 'melee', swing: 'sweep', color: 0xffe0bc, size: 1.5, speed: 0, muzzle: 'none', flash: 0, blast: 0, splash: 1.5, weight: 0.95, tint: Tint.Plain },
  [UnitType.Baneling]: { delivery: 'burst', color: 0x9dff3a, size: 1, speed: 0, muzzle: 'none', flash: 0, blast: 0, weight: 0, tint: Tint.Acid },
  [UnitType.Roach]: { delivery: 'glob', color: 0x9be82a, size: 0.19, speed: 15, muzzle: 'spit', flash: 0.4, blast: 0, weight: 0.6, tint: Tint.Acid, arc: 0.13, mark: 'acid' },
  [UnitType.Ravager]: { delivery: 'glob', color: 0xff8a2a, size: 0.23, speed: 14, muzzle: 'spit', flash: 0.5, blast: 0.3, weight: 0.65, tint: Tint.Hot, arc: 0.26, mark: 'plasma' },
  [UnitType.Hydralisk]: {
    delivery: 'streak', color: 0xd8ffa0, size: 0.075, length: 0.7, speed: 25, solid: true, muzzle: 'spit', flash: 0.26, blast: 0, weight: 0.45, tint: Tint.Acid,
  },
  [UnitType.Queen]: { delivery: 'streak', color: 0xf0c8e8, size: 0.09, length: 0.7, speed: 24, solid: true, muzzle: 'spit', flash: 0.3, blast: 0, weight: 0.4, tint: Tint.Plain },
  [UnitType.Lurker]: { delivery: 'spines', color: 0xe8d0a0, size: 0.5, speed: 26, muzzle: 'none', flash: 0, blast: 0, weight: 0.8, tint: Tint.Plain },
  [UnitType.Mutalisk]: { delivery: 'glaive', color: 0xb8f04a, size: 0.22, speed: 17, arc: 0.06, muzzle: 'spit', flash: 0.3, blast: 0, weight: 0.45, tint: Tint.Acid },
  [UnitType.Corruptor]: { delivery: 'glob', color: 0xb06cff, size: 0.25, speed: 17, muzzle: 'spit', flash: 0.45, blast: 0, weight: 0.5, tint: Tint.Cold, arc: 0.05, mark: 'spore' },
  [UnitType.BroodLord]: { delivery: 'brood', color: 0xc8583a, size: 0.8, speed: 12, muzzle: 'spit', flash: 0.6, blast: 0, weight: 0.8, tint: Tint.Plain, path: { lift: 0.45, aside: 0.7, turns: 0.37 } },
  [UnitType.Locust]: { delivery: 'glob', color: 0xc8f050, size: 0.1, speed: 17, muzzle: 'spit', flash: 0.24, blast: 0, weight: 0.3, tint: Tint.Acid, arc: 0.05, mark: 'acid' },
};

const STRUCTURES: Partial<Record<number, WeaponLook>> = {
  [BuildingType.MissileTurret]: { delivery: 'missile', color: 0xffb060, size: 0.15, speed: 18, alternate: true, muzzle: 'puff', flash: 0.5, blast: 0.35, weight: 0.5, tint: Tint.Hot, arc: 0.12 },
  [BuildingType.PlanetaryFortress]: {
    delivery: 'streak', color: 0xffb450, size: 0.22, length: 1.3, speed: 30, burst: 2, gap: 0.09, muzzle: 'cannon', flash: 1.15, blast: 0.75, splash: 1.25, weight: 0.9, tint: Tint.Hot, mark: 'crater',
  },
  [BuildingType.SpineCrawler]: { delivery: 'lash', color: 0xffa890, size: 0.17, speed: 0, muzzle: 'none', flash: 0, blast: 0, weight: 0.85, tint: Tint.Plain },
  [BuildingType.SporeCrawler]: { delivery: 'glob', color: 0xc6f060, size: 0.2, speed: 20, muzzle: 'spit', flash: 0.6, blast: 0, weight: 0.6, tint: Tint.Acid, arc: 0.03, mark: 'spore' },
};

const SIEGE_CANNON: WeaponLook = {
  delivery: 'streak', color: 0xffb040, size: 0.24, length: 2.2, speed: 46, muzzles: [0, 1], muzzle: 'cannon', flash: 1.35, blast: 1.05, splash: 1.25, weight: 1, tint: Tint.Hot, mark: 'crater',
};
const DEFENDER_GUN: WeaponLook = {
  delivery: 'streak', color: 0x8fdcff, size: 0.17, length: 3, speed: 48, muzzles: [0, 1], muzzle: 'cannon', flash: 0.95, vapour: true, blast: 0.55, weight: 0.9, tint: Tint.Cold, mark: 'crater',
};
const HELLBAT_FLAME: WeaponLook = { delivery: 'flame', color: 0xff8a20, size: 0.75, speed: 9, muzzle: 'none', flash: 0.5, blast: 0, weight: 0.5, splash: 0.9, tint: Tint.Hot };
const WALKER_GATLING: WeaponLook = { ...RIFLE, color: 0xffd880, size: 0.08, length: 1.3, burst: 4, gap: 0.1, muzzles: [0, 2], flash: 0.6, weight: 0.4, stray: 0.05 };
const THOR_MISSILES: WeaponLook = {
  delivery: 'missile', color: 0xffc070, size: 0.17, speed: 18, muzzle: 'puff', flash: 0.6, blast: 0.4, splash: 0.5, weight: 0.5, tint: Tint.Hot, arc: 0.2,
  ports: [{ part: 'rackL', at: [0.45, 1.48, 0.63] }, { part: 'rackR', at: [-0.45, 1.48, 0.63] }],
};
/** High Impact Payload: the siege guns on its back. */
const THOR_FLAK: WeaponLook = {
  delivery: 'streak', color: 0xffb868, size: 0.19, length: 1.7, speed: 40, burst: 4, gap: 0.06, muzzle: 'cannon', flash: 0.8, blast: 0.42, weight: 0.8, tint: Tint.Hot,
  ports: [{ part: 'tubeL', at: [0.68, 2.5, -0.06] }, { part: 'tubeR', at: [-0.68, 2.5, -0.06] }, { part: 'tubeL', at: [0.39, 2.5, -0.01] }, { part: 'tubeR', at: [-0.39, 2.5, -0.01] }],
};
/** A barb off her crown, wet with acid. */
const QUEEN_BARB: WeaponLook = {
  delivery: 'barb', color: 0xb4e83a, size: 0.22, speed: 27, muzzle: 'spit', flash: 0.5, blast: 0, weight: 0.6, tint: Tint.Acid, mark: 'acid',
};
const DEFAULT: WeaponLook = { ...RIFLE, burst: 1 };

/** The look of a weapon by who carries it, in which shape, and against what. */
export function weaponLook(unitType: number, structureType: number, alternate: boolean, versusAir = false): WeaponLook {
  if (structureType) return STRUCTURES[structureType] ?? DEFAULT;
  if (alternate) {
    if (unitType === UnitType.SiegeTank) return SIEGE_CANNON;
    if (unitType === UnitType.Liberator) return DEFENDER_GUN;
    if (unitType === UnitType.Hellion) return HELLBAT_FLAME;
    if (unitType === UnitType.Viking) return WALKER_GATLING;
  }
  if (versusAir && unitType === UnitType.Thor) return alternate ? THOR_MISSILES : THOR_FLAK;
  if (versusAir && unitType === UnitType.Queen) return QUEEN_BARB;
  return UNITS[unitType] ?? DEFAULT;
}

/** What is seen where a spell leaves its caster, and what its hit does to a body. The things in flight are drawn by Spells.ts. */
export const SPELL_LOOKS: Partial<Record<number, WeaponLook>> = {
  [CommandType.Yamato]: { delivery: 'glob', color: 0xff6a2a, size: 0.75, speed: 0, muzzle: 'cannon', flash: 1.5, blast: 1.7, weight: 1, tint: Tint.Hot, mark: 'crater' },
  [CommandType.Snipe]: { ...UNITS[UnitType.Ghost]!, color: 0x50e0ff, size: 0.09, flash: 0.6, weight: 1 },
  [CommandType.EMP]: { delivery: 'grenade', color: 0x7ab8ff, size: 0.3, speed: 0, muzzle: 'puff', flash: 0.6, blast: 0, weight: 0, tint: Tint.Cold },
  [CommandType.InterferenceMatrix]: { delivery: 'missile', color: 0xffc040, size: 0.2, speed: 0, muzzle: 'puff', flash: 0.4, blast: 0, weight: 0, tint: Tint.Hot },
  [CommandType.AntiArmorMissile]: { delivery: 'missile', color: 0xff6a30, size: 0.22, speed: 0, muzzle: 'puff', flash: 0.8, blast: 0.9, weight: 0.5, tint: Tint.Hot },
  [CommandType.FungalGrowth]: { delivery: 'glob', color: 0xc8c080, size: 0.42, speed: 0, muzzle: 'spit', flash: 0.6, blast: 0, weight: 0, tint: Tint.Acid },
  [CommandType.ParasiticBomb]: { delivery: 'glob', color: 0xe03a9a, size: 0.4, speed: 0, muzzle: 'spit', flash: 0.6, blast: 0.5, weight: 0.4, tint: Tint.Plain },
  [CommandType.CorrosiveBile]: { ...UNITS[UnitType.Ravager]!, size: 0.34, blast: 0.5, weight: 1 },
};

export const isMelee = (look: WeaponLook): boolean => look.delivery === 'melee' || look.delivery === 'burst';
