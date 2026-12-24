import type { ModelFactory } from '../../kit';
import { antenna, crate, gasCanister, pipe } from '../props/machines';
import { mineralA, mineralB, mineralC, mineralChunk } from '../props/minerals';
import { deadTree, fern, grassTuft, shrub, treeA, treeB } from '../props/plants';
import { boulderA, boulderB, crystalSpire, geyser, iceShard, lavaRock, rocks, ruinPillar } from '../props/rocks';

export const MAP_PROPS: Record<string, ModelFactory> = {
  mineralA, mineralB, mineralC, mineralChunk, gasCanister,
  geyser, rocks,
  boulderA, boulderB, lavaRock, crystalSpire, iceShard, ruinPillar,
  treeA, treeB, fern, shrub, deadTree, grassTuft,
  pipe, antenna, crate,
};
