import {
  ANTI_ARMOR, AUTO_TURRET, BLINDING_CLOUD_RANGE, CAUSTIC_SPRAY_RANGE, DEFENDER_ZONE, EMP_RANGE, INTERFERENCE, KD8_RANGE, LOCKON_RANGE, MEDIVAC_SEEK_RANGE, MINE_RANGE, NEURAL_PARASITE_RANGE, PARASITIC_BOMB_RANGE,
  SNIPE_RANGE, TRANSFUSE_RANGE, VIPER_CONSUME_RANGE,
} from '../constants';
import { BALLISTICS_RANGE, Trait } from '../data/upgrades';
import { CommandType } from '../input/CommandQueue';
import { hasTrait } from './UnitTraits';

/** Reach of the abilities that are aimed at something, in tiles. */
export const CAST_RANGE: Partial<Record<CommandType, number>> = {
  [CommandType.Yamato]: 10,
  [CommandType.CorrosiveBile]: 9,
  [CommandType.KD8Charge]: KD8_RANGE,
  [CommandType.FungalGrowth]: 10,
  [CommandType.Abduct]: 9,
  [CommandType.EMP]: EMP_RANGE,
  [CommandType.BlindingCloud]: BLINDING_CLOUD_RANGE,
  [CommandType.ParasiticBomb]: PARASITIC_BOMB_RANGE,
  [CommandType.ViperConsume]: VIPER_CONSUME_RANGE,
  [CommandType.Snipe]: SNIPE_RANGE,
  [CommandType.Transfuse]: TRANSFUSE_RANGE,
  [CommandType.LockOn]: LOCKON_RANGE,
  [CommandType.CausticSpray]: CAUSTIC_SPRAY_RANGE,
  [CommandType.NeuralParasite]: NEURAL_PARASITE_RANGE,
  [CommandType.InjectLarva]: 1,
  [CommandType.PlantTumor]: 1,
  [CommandType.DefenderZone]: DEFENDER_ZONE.range,
  [CommandType.AutoTurret]: AUTO_TURRET.range,
  [CommandType.InterferenceMatrix]: INTERFERENCE.range,
  [CommandType.AntiArmorMissile]: ANTI_ARMOR.range,
  [CommandType.LoadTransport]: 1.2,
  // It flies the rest of the way as it does to any patient
  [CommandType.Heal]: MEDIVAC_SEEK_RANGE,
  [CommandType.MineAttack]: MINE_RANGE,
};
/** With a caster, its upgrades count: Advanced Ballistics sets the circle of Defender Mode further away. */
export const castRange = (ability: number, caster = 0): number =>
  (CAST_RANGE[ability as CommandType] ?? Infinity) + (ability === CommandType.DefenderZone && caster > 0 && hasTrait(caster, Trait.Ballistics) ? BALLISTICS_RANGE : 0);
