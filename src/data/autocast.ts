/**
 * Abilities that units use by themselves, from Blizzard's AbilData: AutoCast (there is a switch), AutoCastOn (how it stands at first), AutoCastRange.
 * The structure attack of Banelings is a pair of buttons of its own. Distances in tiles, edge to edge. Pinned in tests/data/Autocast.test.ts.
 */
import { UnitType } from '../constants';

/** Bits of `autocastFlip`; commands and recordings carry them. */
export const enum Autocast { Heal = 1, Repair = 2, LockOn = 4, Unburrow = 8, Sentinel = 16 }

const ON_AT_FIRST = Autocast.Heal | Autocast.LockOn | Autocast.Sentinel;
export const onAtFirst = (ability: Autocast): boolean => (ON_AT_FIRST & ability) !== 0;

// Heal: MEDIVAC_SEEK_RANGE. Sentinel Missiles: their reach
export const REPAIR_SEEK = 7;
/** Half a tile further than it reaches: the Cyclone steps up. */
export const LOCK_ON_SEEK = 7.5;

/** Who comes up by itself, how near an enemy has to be, and whether flyers and structures count. Drones, Lurkers and Swarm Hosts have no such switch. */
export const SURFACING: Partial<Record<number, { readonly range: number; readonly anything: boolean }>> = {
  [UnitType.Baneling]: { range: 1, anything: false },
  [UnitType.Zergling]: { range: 2, anything: false },
  [UnitType.Roach]: { range: 2, anything: false },
  [UnitType.Ravager]: { range: 2, anything: false },
  [UnitType.Ultralisk]: { range: 2, anything: false },
  [UnitType.Hydralisk]: { range: 5, anything: true },
  [UnitType.Queen]: { range: 5, anything: true },
  [UnitType.Infestor]: { range: 5, anything: true },
};

/** All that a kind of unit has a switch for. */
export function autocastsOf(type: number): number {
  switch (type) {
    case UnitType.Medivac: return Autocast.Heal;
    case UnitType.SCV: case UnitType.MULE: return Autocast.Repair;
    case UnitType.Cyclone: return Autocast.LockOn;
    case UnitType.WidowMine: return Autocast.Sentinel;
    default: return SURFACING[type] ? Autocast.Unburrow : 0;
  }
}

/** What a switch command carries in `data`: a single ability and which way. */
export const autocastData = (ability: Autocast, on: boolean): number => ability * 2 + (on ? 1 : 0);
export function readAutocast(data: number): { ability: Autocast; on: boolean } | null {
  const ability = data >> 1;
  return ability >= Autocast.Heal && ability <= Autocast.Sentinel && (ability & (ability - 1)) === 0 ? { ability, on: (data & 1) === 1 } : null;
}
