import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { banshee } from '../terran/banshee';
import { battlecruiser } from '../terran/battlecruiser';
import { liberator } from '../terran/liberator';
import { medivac } from '../terran/medivac';
import { raven } from '../terran/raven';
import { viking } from '../terran/viking';

export const TERRAN_AIR: Partial<Record<number, ModelFactory>> = {
  [UnitType.Medivac]: medivac,
  [UnitType.Viking]: viking,
  [UnitType.Battlecruiser]: battlecruiser,
  [UnitType.Banshee]: banshee,
  [UnitType.Liberator]: liberator,
  [UnitType.Raven]: raven,
};
