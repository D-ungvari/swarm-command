import { BuildingType, UnitType } from '../constants';
import type { Model } from './kit';
import { simplifierReady } from './kit/lod';
import { occlusionAtlas } from './OcclusionAtlas';
import { getModel, PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from './models';

/** Units whose weapon turns independently of the hull. */
export const TURRETED = new Set<number>([UnitType.SiegeTank, UnitType.Hellion, UnitType.Cyclone, UnitType.AutoTurret]);
/** Hull turn rate in radians per second; the rest snap round almost at once. */
export const SLOW_TURN: Partial<Record<number, number>> = {
  [UnitType.SiegeTank]: 5, [UnitType.Thor]: 5, [UnitType.Battlecruiser]: 2.2, [UnitType.Ultralisk]: 6, [UnitType.BroodLord]: 2.5,
  [UnitType.Overlord]: 2, [UnitType.Overseer]: 3, [UnitType.Hellion]: 11, [UnitType.Cyclone]: 9, [UnitType.Medivac]: 5, [UnitType.Liberator]: 5,
};
/** Flyers that land in their second form. */
export const LANDS_WHEN_ALTERNATE = new Set<number>([UnitType.Viking]);

const ZERG_STRUCTURES = new Set<number>([
  BuildingType.CreepTumor,
  BuildingType.Hatchery, BuildingType.Lair, BuildingType.Hive, BuildingType.SpawningPool, BuildingType.EvolutionChamber, BuildingType.Extractor,
  BuildingType.RoachWarren, BuildingType.HydraliskDen, BuildingType.Spire, BuildingType.InfestationPit, BuildingType.SpineCrawler,
  BuildingType.SporeCrawler, BuildingType.BanelingNest, BuildingType.UltraliskCavern, BuildingType.LurkerDen,
]);

/** Structures are large enough to be seen; their contour is lit less than that of units. */
export const STRUCTURE_RIM = 0.6;
const PROP_RIM = 0.4;

function lit(model: Model, rim: number): Model {
  model.rim = rim;
  return model;
}

export function isZergStructure(type: number): boolean { return ZERG_STRUCTURES.has(type); }

export function unitModel(type: number): Model | null {
  const factory = UNIT_MODELS[type];
  return factory ? getModel(factory) : null;
}

export function structureModel(type: number): Model | null {
  const prop = type === BuildingType.Rock ? 'rocks' : type === BuildingType.TechLab ? 'techLab' : type === BuildingType.Reactor ? 'reactor' : null;
  const factory = prop ? PROP_MODELS[prop] : STRUCTURE_MODELS[type];
  return factory ? lit(getModel(factory), STRUCTURE_RIM) : null;
}

export function propModel(name: string): Model | null {
  const factory = PROP_MODELS[name];
  return factory ? lit(getModel(factory), PROP_RIM) : null;
}

/** Build every model ahead of the match, yielding so the loading screen can move. */
export async function preloadModels(progress: (done: number, total: number) => void): Promise<void> {
  await simplifierReady;
  const factories = [...Object.values(UNIT_MODELS), ...Object.values(STRUCTURE_MODELS), ...Object.values(PROP_MODELS)];
  let last = performance.now();
  for (let i = 0; i < factories.length; i++) {
    const factory = factories[i];
    if (factory) occlusionAtlas.place(getModel(factory));
    if (performance.now() - last > 60) {
      progress(i + 1, factories.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      last = performance.now();
    }
  }
  progress(factories.length, factories.length);
}
