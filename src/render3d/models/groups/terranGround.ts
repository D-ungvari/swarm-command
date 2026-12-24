import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { marine } from '../terran/marine';

export const TERRAN_GROUND: Partial<Record<number, ModelFactory>> = {
  [UnitType.Marine]: marine,
};
