import { BuildingType, UnitType } from '../constants';
import { dropSpareRooms, type Model } from './kit';
import { simplifierReady } from './kit/lod';
import { ALL_MODELS, EARLY_MODELS, SCENERY_MODELS } from './modelList';
import { modelPool } from './modelPool';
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
  return factory ? whole(getModel(factory)) : null;
}

export function structureModel(type: number): Model | null {
  const prop = type === BuildingType.Rock ? 'rocks' : type === BuildingType.TechLab ? 'techLab' : type === BuildingType.Reactor ? 'reactor' : null;
  const factory = prop ? PROP_MODELS[prop] : STRUCTURE_MODELS[type];
  return factory ? lit(whole(getModel(factory)), STRUCTURE_RIM) : null;
}

export function propModel(name: string): Model | null {
  const factory = PROP_MODELS[name];
  return factory ? lit(whole(getModel(factory)), PROP_RIM) : null;
}

/** Its shape may still be on the way. Then it is built at once: nothing may appear late. */
function whole(model: Model): Model {
  if (modelPool.missing > 0 && modelPool.isHollow(model)) modelPool.finish(model);
  return model;
}

// ── Building all models ahead ──
/** Milliseconds a model may hold up the menu. */
const MENU_SLICE = 8;
const begun = new Set<number>();
let rushing = false;

/** Start a model: its skeleton here and its shape in a worker, or all of it here if there are no workers. */
function begin(id: number): void {
  if (begun.has(id)) return;
  begun.add(id);
  if (modelPool.active) modelPool.request(id);
  // Asking for the levels makes them
  else void getModel(ALL_MODELS[id]).lods;
}

// Safari has no idle callbacks; a pause between two models does there
const idle = (): Promise<unknown> => new Promise((resolve) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(resolve); else setTimeout(resolve, 60); });

/**
 * Build models while the player is in the menu. Workers do the shapes; of the skeletons, which only the page can run, just the quick
 * ones are done here, one whenever the page has nothing else to do. The others wait for the loading screen.
 */
export async function prebuildModels(): Promise<void> {
  if (rushing || !modelPool.active) return;
  // The rest of the processor is for the menu
  modelPool.open(0.5);
  while (!rushing && modelPool.active && begun.size < ALL_MODELS.length) {
    const id = modelPool.quickest(MENU_SLICE);
    if (id < 0) await modelPool.next();
    else { await idle(); if (!rushing) begin(id); }
  }
}

/** Wait for the models up to number `count`, yielding so the loading screen can move. */
async function complete(count: number, progress: () => void): Promise<void> {
  if (!modelPool.active) await simplifierReady;
  let last = performance.now();
  const report = async (): Promise<void> => {
    if (performance.now() - last < 60) return;
    progress();
    await new Promise((resolve) => setTimeout(resolve, 0));
    last = performance.now();
  };
  for (let id = 0; id < count; id++) { begin(id); await report(); }
  while (modelPool.lacks(count)) {
    if (modelPool.active) await modelPool.next();
    else await modelPool.rescueNext();
    await report();
  }
}

/** The map objects, which the world is laid out with. */
export async function preloadScenery(): Promise<void> {
  rushing = true;
  modelPool.onShape = (model) => { occlusionAtlas.store(model); };
  modelPool.open(1);
  await complete(SCENERY_MODELS, () => undefined);
}

/**
 * Everything a match can show in its first minutes, and the skeletons of all others: those would hold up the match later. The
 * other shapes arrive from the workers while the match runs.
 */
export async function preloadModels(progress: (done: number, total: number) => void): Promise<void> {
  const total = ALL_MODELS.length + EARLY_MODELS;
  const report = (): void => { progress(begun.size + EARLY_MODELS - Math.min(EARLY_MODELS, modelPool.missing), total); };
  const early = complete(EARLY_MODELS, report);
  await early;
  for (let id = EARLY_MODELS, last = performance.now(); id < ALL_MODELS.length; id++) {
    begin(id);
    if (performance.now() - last > 60) { report(); await new Promise((resolve) => setTimeout(resolve, 0)); last = performance.now(); }
  }
  dropSpareRooms();
  progress(1, 1);
  void finishLater();
}

/** If the workers fail during the match, the page builds the rest in quiet moments. */
async function finishLater(): Promise<void> {
  while (modelPool.missing > 0) {
    if (modelPool.active) await modelPool.next();
    else { await idle(); await modelPool.rescueNext(); }
  }
}
