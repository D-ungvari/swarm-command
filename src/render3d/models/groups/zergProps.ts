import type { ModelFactory } from '../../kit';
import { glaive } from '../props/glaive';
import { broodling, locust } from '../zerg/broods';
import { thrownBrood } from '../zerg/broodYoung';
import { buildCocoon, creepPod, creepTendril } from '../zerg/creepProps';
import { airCocoon, cocoon, egg, larva } from '../zerg/hatchlings';

export const ZERG_PROPS: Record<string, ModelFactory> = {
  larva,
  egg,
  cocoon,
  airCocoon,
  broodling,
  glaive,
  locust,
  buildCocoon,
  creepPod,
  creepTendril,
  thrownBrood,
};
