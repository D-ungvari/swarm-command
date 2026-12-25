import { BuildingType, UnitType } from '../../constants';
import { isZergStructure } from '../entityModels';

/** What a body is made of, which decides what a hit knocks out of it. */
export const enum Matter { Infantry, Steel, Masonry, Flesh, Growth, Rock }

export interface Substance {
  matter: Matter;
  /** Liquid that sprays: blood, ichor. */
  wet: number;
  /** The same, as the mist that hangs over the wound for a moment: darker. */
  mist: number;
  /** Solid bits: shell, paint, concrete. */
  chips: number;
}

const INFANTRY: Substance = { matter: Matter.Infantry, wet: 0x4a0a08, mist: 0x2c0605, chips: 0x5a6a86 };
const STEEL: Substance = { matter: Matter.Steel, wet: 0x2a2018, mist: 0x15100c, chips: 0x59626c };
const MASONRY: Substance = { matter: Matter.Masonry, wet: 0x3a342c, mist: 0x1d1a16, chips: 0x757a80 };
const ROCK: Substance = { matter: Matter.Rock, wet: 0x6a6258, mist: 0x35312c, chips: 0x6e675c };
const GROWTH: Substance = { matter: Matter.Growth, wet: 0x701a2e, mist: 0x450f1c, chips: 0x4a2430 };
/** Half as bright, channel by channel. */
const dim = (color: number): number => (color >> 1) & 0x7f7f7f;
const flesh = (wet: number, chips: number): Substance => ({ matter: Matter.Flesh, wet, mist: dim(wet), chips });

const UNITS: Partial<Record<number, Substance>> = {
  [UnitType.SCV]: STEEL, [UnitType.MULE]: STEEL, [UnitType.AutoTurret]: STEEL, [UnitType.SiegeTank]: STEEL, [UnitType.Hellion]: STEEL, [UnitType.WidowMine]: STEEL,
  [UnitType.Cyclone]: STEEL, [UnitType.Thor]: STEEL, [UnitType.Medivac]: STEEL, [UnitType.Viking]: STEEL, [UnitType.Banshee]: STEEL, [UnitType.Liberator]: STEEL,
  [UnitType.Raven]: STEEL, [UnitType.Battlecruiser]: STEEL,
  [UnitType.Zergling]: flesh(0x7a1016, 0x6e3224),
  [UnitType.Baneling]: flesh(0x9be030, 0x5a6a24),
  [UnitType.Drone]: flesh(0x84202c, 0x7a4a38),
  [UnitType.Broodling]: flesh(0x8a2616, 0x5c2c20),
  [UnitType.Locust]: flesh(0x9aa82a, 0x5a4a24),
  [UnitType.Roach]: flesh(0x7a9a1a, 0x5a2e24),
  [UnitType.Ravager]: flesh(0xc85a14, 0x5a2620),
  [UnitType.Hydralisk]: flesh(0x74102e, 0x6c4a30),
  [UnitType.Lurker]: flesh(0x8a1030, 0x4c3428),
  [UnitType.Queen]: flesh(0x9a2470, 0x5e3040),
  [UnitType.Ultralisk]: flesh(0x740e16, 0x7c6248),
  [UnitType.Infestor]: flesh(0x9a7a20, 0x6a4a30),
  [UnitType.SwarmHost]: flesh(0x8c4a1a, 0x503022),
  [UnitType.Mutalisk]: flesh(0x7c1a26, 0x6a3a2c),
  [UnitType.Corruptor]: flesh(0x5a2a9a, 0x43304a),
  [UnitType.BroodLord]: flesh(0x9a2a4a, 0x503038),
  [UnitType.Viper]: flesh(0x7a8a20, 0x4a3a30),
  [UnitType.Overlord]: flesh(0xa04a4a, 0x7a5040),
  [UnitType.Overseer]: flesh(0xa04a4a, 0x7a5040),
  [UnitType.OverlordTransport]: flesh(0xa04a4a, 0x7a5040),
};

export function substanceOf(unitType: number, structureType: number): Substance {
  if (structureType === BuildingType.Rock) return ROCK;
  if (structureType > 0) return isZergStructure(structureType) ? GROWTH : MASONRY;
  return UNITS[unitType] ?? INFANTRY;
}
