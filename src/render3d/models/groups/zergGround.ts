import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { zergling } from '../zerg/zergling';

export const ZERG_GROUND: Partial<Record<number, ModelFactory>> = {
  [UnitType.Zergling]: zergling,
};
