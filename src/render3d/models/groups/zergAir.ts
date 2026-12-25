import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { broodLord } from '../zerg/broodLord';
import { corruptor } from '../zerg/corruptor';
import { mutalisk } from '../zerg/mutalisk';
import { overlord, overlordTransport } from '../zerg/overlord';
import { overseer } from '../zerg/overseer';
import { viper } from '../zerg/viper';

export const ZERG_AIR: Partial<Record<number, ModelFactory>> = {
  [UnitType.Mutalisk]: mutalisk,
  [UnitType.Corruptor]: corruptor,
  [UnitType.Overlord]: overlord,
  [UnitType.OverlordTransport]: overlordTransport,
  [UnitType.Overseer]: overseer,
  [UnitType.Viper]: viper,
  [UnitType.BroodLord]: broodLord,
};
