import type { ModelFactory } from '../../kit';
import * as bastion from '../props/bastion';
import * as canyon from '../props/canyon';
import * as ember from '../props/ember';
import * as frost from '../props/frost';
import { geyser } from '../props/geyser';
import { antenna, crate, gasCanister, pipe } from '../props/machines';
import { mineralChunk, minerals } from '../props/minerals';
import { deadTree } from '../props/plants';
import { rocks } from '../props/rocks';
import * as strait from '../props/strait';
import * as verdant from '../props/verdant';

export const MAP_PROPS: Record<string, ModelFactory> = {
  minerals, mineralChunk, gasCanister,
  geyser, rocks,
  ...verdant, ...canyon, ...strait, ...ember, ...bastion, ...frost,
  deadTree, pipe, antenna, crate,
};
