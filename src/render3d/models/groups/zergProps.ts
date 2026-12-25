import type { ModelFactory } from '../../kit';
import { gash } from '../props/gash';
import { glaive } from '../props/glaive';
import { creepSeed, locustPod } from '../props/seeds';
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
  gash,
  glaive,
  locust,
  buildCocoon,
  creepPod,
  creepTendril,
  creepSeed,
  locustPod,
  thrownBrood,
};
