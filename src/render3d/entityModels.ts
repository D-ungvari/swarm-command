import { BuildingType, UnitType } from '../constants';
import type { TerrainTheme } from '../map/layouts';
import { dropSpareRooms, type Model } from './kit';
import { simplifierReady } from './kit/lod';
import { ALL_MODELS, modelPlan, type ModelPlan } from './modelList';
import { modelPool } from './modelPool';
import { occlusionAtlas } from './OcclusionAtlas';
import { getModel, PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from './models';

/** Units whose weapon turns independently of the hull. */
export const TURRETED = new Set<number>([UnitType.SiegeTank, UnitType.Hellion, UnitType.Cyclone, UnitType.AutoTurret]);
/** Hull turn rate in radians per second; the rest snap round almost at once. */
export const SLOW_TURN: Partial<Record<number, number>> = {
  [UnitType.SiegeTank]: 5, [UnitType.Thor]: 5, [UnitType.Battlecruiser]: 2.2, [UnitType.Ultralisk]: 6, [UnitType.BroodLord]: 2.5,
  [UnitType.Overlord]: 2, [UnitType.OverlordTransport]: 2.4, [UnitType.Overseer]: 3, [UnitType.Hellion]: 11, [UnitType.Cyclone]: 9, [UnitType.Medivac]: 5, [UnitType.Liberator]: 5,
};
/** Flyers that land in their second form. */
export const LANDS_WHEN_ALTERNATE = new Set<number>([UnitType.Viking]);

const ZERG_STRUCTURES = new Set<number>([
  BuildingType.CreepTumor,
  BuildingType.Hatchery, BuildingType.Lair, BuildingType.Hive, BuildingType.SpawningPool, BuildingType.EvolutionChamber, BuildingType.Extractor,
  BuildingType.RoachWarren, BuildingType.HydraliskDen, BuildingType.Spire, BuildingType.GreaterSpire, BuildingType.InfestationPit, BuildingType.SpineCrawler,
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

/** False while the shape is still on its way; asking for the model would then build it at once. */
export function modelArrived(kind: 'unit' | 'building' | 'prop', type: number | string): boolean {
  if (modelPool.missing === 0) return true;
  const factory = kind === 'unit' ? UNIT_MODELS[type as number] : kind === 'prop' ? PROP_MODELS[type] : STRUCTURE_MODELS[type as number];
  return !factory || !modelPool.isHollow(getModel(factory));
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
let ahead = false;
let plan: ModelPlan = modelPlan('verdant');

/** The props of other maps are left out. */
function planModels(theme: TerrainTheme): void {
  plan = modelPlan(theme);
  modelPool.plan(plan);
}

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
 * ones are done here, one whenever the page has nothing else to do. The others wait for the loading screen. Call it again when
 * another map is chosen.
 */
export async function prebuildModels(theme: TerrainTheme): Promise<void> {
  if (rushing || !modelPool.active) return;
  planModels(theme);
  // The rest of the processor is for the menu
  modelPool.open(0.5);
  if (ahead) return;
  ahead = true;
  while (!rushing && modelPool.active) {
    const id = modelPool.quickest(MENU_SLICE);
    if (id < 0) await modelPool.next();
    else { await idle(); if (!rushing) begin(id); }
  }
}

/** Wait for these models, yielding so the loading screen can move. */
async function complete(ids: readonly number[], progress: () => void): Promise<void> {
  if (!modelPool.active) await simplifierReady;
  let last = performance.now();
  const report = async (): Promise<void> => {
    if (performance.now() - last < 60) return;
    progress();
    await new Promise((resolve) => setTimeout(resolve, 0));
    last = performance.now();
  };
  for (const id of ids) { begin(id); await report(); }
  while (modelPool.lacks(ids)) {
    if (modelPool.active) await modelPool.next();
    else await modelPool.rescueNext();
    await report();
  }
}

/** The map objects, which the world is laid out with. */
export async function preloadScenery(theme: TerrainTheme): Promise<void> {
  rushing = true;
  planModels(theme);
  modelPool.onShape = (model) => { occlusionAtlas.store(model); };
  // What a match does not start with has time, and the graphics need the processor now
  modelPool.limit(0);
  modelPool.open(1);
  await complete(plan.scenery, () => undefined);
}

/**
 * Everything a match can show in its first minutes, and the skeletons of all others: those would hold up the match later. The
 * other shapes arrive from the workers while the match runs.
 */
export async function preloadModels(progress: (done: number, total: number) => void): Promise<void> {
  const { early, all } = plan;
  const total = all.length + early.length;
  const report = (): void => { progress(Math.min(all.length, begun.size) + early.length - Math.min(early.length, modelPool.missing), total); };
  await complete(early, report);
  let last = performance.now();
  for (const id of all) {
    begin(id);
    if (performance.now() - last > 60) { report(); await new Promise((resolve) => setTimeout(resolve, 0)); last = performance.now(); }
  }
  dropSpareRooms();
  progress(1, 1);
}

/** Build the rest beside the running match, with one worker. If that fails, the page does it in quiet moments. */
export async function buildLaterModels(): Promise<void> {
  modelPool.limit(1);
  while (modelPool.missing > 0) {
    if (modelPool.active) await modelPool.next();
    else { await idle(); await modelPool.rescueNext(); }
  }
}
