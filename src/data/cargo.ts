import { BuildingType, UnitType } from '../constants';
import { faster } from './castTimes';

/** CargoSize of UnitData, a Hellion's as a Hellbat. */
export const HELLBAT_SLOTS = 4;
/** Slots a passenger takes up. Anything missing takes one. */
const CARGO_SIZE: Partial<Record<number, number>> = {
  [UnitType.Marauder]: 2, [UnitType.Ghost]: 2, [UnitType.Hellion]: 2, [UnitType.WidowMine]: 2, [UnitType.Cyclone]: 4, [UnitType.SiegeTank]: 4, [UnitType.Thor]: 8,
  [UnitType.Baneling]: 2, [UnitType.Queen]: 2, [UnitType.Roach]: 2, [UnitType.Ravager]: 4, [UnitType.Hydralisk]: 2, [UnitType.Lurker]: 4, [UnitType.Infestor]: 2,
  [UnitType.SwarmHost]: 4, [UnitType.Ultralisk]: 8,
};
/** By type alone; `slotsOf` in `ecs/cargo.ts` knows the shape of a living unit. */
export const typeSlots = (type: number): number => CARGO_SIZE[type] ?? 1;

/** Slots of the units that carry others. */
export const unitCargo = (type: number): number => (type === UnitType.Medivac || type === UnitType.OverlordTransport ? 8 : 0);

/** Slots a structure offers once it is finished. */
export const structureCargo = (type: number): number => (type === BuildingType.Bunker ? BUNKER_SLOTS : 0);

/** Seconds between two passengers getting out: UnloadPeriod of MedivacTransport and OverlordTransport. BunkerTransport has none, so all come out at once. */
export const UNLOAD_PERIOD = faster(1);

export const BUNKER_SLOTS = 4;
export const BUNKER_RANGE_BONUS = 1;         // tiles
export const SALVAGE_TIME = 3.6;             // seconds
export const SALVAGE_REFUND = 0.75;
/** Structures that can be torn down for most of their price: AbilArray SalvageEffect in Blizzard's data. */
export const salvageable = (type: number): boolean => type === BuildingType.Bunker || type === BuildingType.SensorTower;

const BUNKER_TROOPS: ReadonlySet<number> = new Set([UnitType.Marine, UnitType.Marauder, UnitType.Reaper, UnitType.Ghost, UnitType.SCV]);
export const fitsBunker = (type: number): boolean => BUNKER_TROOPS.has(type);
