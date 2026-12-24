import { BuildingType, UnitType } from '../constants';
import { dropSpareRooms, type Model } from './kit';
import { simplifierReady } from './kit/lod';
import { ALL_MODELS } from './modelList';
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

// ── Building all models ahead ──
let started = 0;
let idle: number | undefined;
let rushing = false;

/** Start the next model: its skeleton here and its shape in a worker, or all of it here if there are no workers. */
function startNext(): boolean {
  if (started >= ALL_MODELS.length) return false;
  if (modelPool.active) modelPool.request(started);
  // Asking for the levels makes them
  else void getModel(ALL_MODELS[started]).lods;
  if (++started === ALL_MODELS.length) dropSpareRooms();
  return true;
}

// Safari has no idle callbacks; a pause between two models does there
const whenIdle = (work: () => void): number => (typeof requestIdleCallback === 'function' ? requestIdleCallback(work) : window.setTimeout(work, 60));
const cancelIdle = (id: number): void => { if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id); else clearTimeout(id); };

/** Build models while the player is in the menu: one at a time, whenever the page has nothing else to do. */
export async function prebuildModels(): Promise<void> {
  if (!modelPool.active) await simplifierReady;
  if (rushing || idle !== undefined) return;
  // The other half of the processor is for the menu
  modelPool.open(0.5);
  const step = (): void => {
    idle = undefined;
    if (!rushing && startNext()) idle = whenIdle(step);
  };
  idle = whenIdle(step);
}

/** Build whatever is still missing before the match, yielding so the loading screen can move. */
export async function preloadModels(progress: (done: number, total: number) => void): Promise<void> {
  rushing = true;
  if (idle !== undefined) cancelIdle(idle);
  idle = undefined;
  if (!modelPool.active) await simplifierReady;
  modelPool.open(1);
  let last = performance.now();
  const report = async (): Promise<void> => {
    progress(started - modelPool.missing, ALL_MODELS.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
    last = performance.now();
  };
  while (startNext()) if (performance.now() - last > 60) await report();
  while (modelPool.missing > 0) {
    if (modelPool.active) await modelPool.next();
    else await modelPool.rescueNext();
    if (performance.now() - last > 60) await report();
  }
  for (const factory of ALL_MODELS) occlusionAtlas.place(getModel(factory));
  progress(1, 1);
}
