import type { ModelFactory } from '../../kit';
import { broodling, locust } from '../zerg/broods';
import { buildCocoon, creepPod, creepTendril, creepTumor } from '../zerg/creepProps';
import { airCocoon, cocoon, egg, larva } from '../zerg/hatchlings';

export const ZERG_PROPS: Record<string, ModelFactory> = {
  larva,
  egg,
  cocoon,
  airCocoon,
  broodling,
  locust,
  buildCocoon,
  creepTumor,
  creepPod,
  creepTendril,
};
