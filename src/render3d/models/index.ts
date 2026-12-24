import type { Model, ModelFactory } from '../kit';
import { MAP_PROPS } from './groups/mapProps';
import { TERRAN_AIR } from './groups/terranAir';
import { TERRAN_GROUND } from './groups/terranGround';
import { TERRAN_PROPS } from './groups/terranProps';
import { TERRAN_STRUCTURES } from './groups/terranStructures';
import { ZERG_AIR } from './groups/zergAir';
import { ZERG_GROUND } from './groups/zergGround';
import { ZERG_PROPS } from './groups/zergProps';
import { ZERG_STRUCTURES } from './groups/zergStructures';

export type { ModelFactory } from '../kit';

/** Unit models by UnitType. */
export const UNIT_MODELS: Partial<Record<number, ModelFactory>> = { ...TERRAN_GROUND, ...TERRAN_AIR, ...ZERG_GROUND, ...ZERG_AIR };

/** Structure models by BuildingType. */
export const STRUCTURE_MODELS: Partial<Record<number, ModelFactory>> = { ...TERRAN_STRUCTURES, ...ZERG_STRUCTURES };

/** Map objects, add-ons, eggs, cargo and scenery, by name. */
export const PROP_MODELS: Record<string, ModelFactory> = { ...MAP_PROPS, ...TERRAN_PROPS, ...ZERG_PROPS };

const cache = new Map<ModelFactory, Model>();

/** Build on first use; later calls return the same model. */
export function getModel(factory: ModelFactory): Model {
  let model = cache.get(factory);
  if (!model) {
    model = factory();
    cache.set(factory, model);
  }
  return model;
}
