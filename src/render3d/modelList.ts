import type { ModelFactory } from './kit';
import { PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from './models';

/** Every model once. The page and its workers name a model by its place in this list. */
export const ALL_MODELS: readonly ModelFactory[] = [...new Set(
  [...Object.values(UNIT_MODELS), ...Object.values(STRUCTURE_MODELS), ...Object.values(PROP_MODELS)].filter((factory) => factory !== undefined),
)];
