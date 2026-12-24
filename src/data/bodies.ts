import { TILE_SIZE, UnitType } from '../constants';

/** Collision radii in tiles, matching SC2's unit footprints. */
const RADII: Partial<Record<UnitType, number>> = {
  [UnitType.SCV]: 0.375, [UnitType.MULE]: 0.5, [UnitType.Marine]: 0.375, [UnitType.Marauder]: 0.5625, [UnitType.Reaper]: 0.375, [UnitType.Ghost]: 0.375,
  [UnitType.Hellion]: 0.625, [UnitType.WidowMine]: 0.5, [UnitType.Cyclone]: 0.75, [UnitType.SiegeTank]: 0.875, [UnitType.Thor]: 1,
  [UnitType.Viking]: 0.75, [UnitType.Medivac]: 0.75, [UnitType.Liberator]: 0.75, [UnitType.Banshee]: 0.75, [UnitType.Raven]: 0.625, [UnitType.Battlecruiser]: 1.25,
  [UnitType.Drone]: 0.375, [UnitType.Zergling]: 0.375, [UnitType.Baneling]: 0.375, [UnitType.Queen]: 0.875, [UnitType.Roach]: 0.625, [UnitType.Ravager]: 0.75,
  [UnitType.Hydralisk]: 0.625, [UnitType.Lurker]: 0.75, [UnitType.Infestor]: 0.625, [UnitType.SwarmHost]: 0.8125, [UnitType.Ultralisk]: 1,
  [UnitType.Locust]: 0.375, [UnitType.Broodling]: 0.3125, [UnitType.AutoTurret]: 0.9,
  [UnitType.Overlord]: 1, [UnitType.Overseer]: 1, [UnitType.Mutalisk]: 0.5, [UnitType.Corruptor]: 0.625, [UnitType.Viper]: 0.75, [UnitType.BroodLord]: 1,
};
export const MAX_UNIT_RADIUS = 1.25 * TILE_SIZE;
/** Half of the widest structure, for area queries that must not miss one. */
export const MAX_BODY_REACH = 3 * TILE_SIZE;

/** Collision radius in pixels. */
export const unitRadius = (type: number): number => (RADII[type as UnitType] ?? 0.375) * TILE_SIZE;
