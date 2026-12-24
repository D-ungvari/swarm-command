import { BuildingType as B, UnitType as U } from '../constants';
import type { ModelFactory } from './kit';
import { PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from './models';
import { MAP_PROPS } from './models/groups/mapProps';

const units = (...types: number[]): Array<ModelFactory | undefined> => types.map((type) => UNIT_MODELS[type]);
const structures = (...types: number[]): Array<ModelFactory | undefined> => types.map((type) => STRUCTURE_MODELS[type]);
const props = (...names: string[]): Array<ModelFactory | undefined> => names.map((name) => PROP_MODELS[name]);
const present = (list: Array<ModelFactory | undefined>): ModelFactory[] => list.filter((factory) => factory !== undefined);

const scenery = present(Object.values(MAP_PROPS));
/** What either side can show within the first minutes. */
const early = present([
  ...structures(B.CommandCenter, B.Hatchery), ...units(U.SCV, U.Drone, U.Overlord), ...props('larva', 'egg', 'buildCocoon', 'rallyFlag', 'creepTendril', 'creepPod'),
  ...structures(B.SupplyDepot, B.Refinery, B.Barracks, B.Extractor, B.SpawningPool), ...units(U.Marine, U.Zergling, U.Queen, U.Reaper),
  ...structures(B.OrbitalCommand, B.Bunker, B.CreepTumor), ...units(U.MULE), ...props('techLab', 'reactor'),
]);
const later = present([
  ...structures(B.Factory, B.EngineeringBay, B.RoachWarren, B.BanelingNest, B.EvolutionChamber, B.SpineCrawler, B.SporeCrawler, B.MissileTurret),
  ...units(U.Marauder, U.Hellion, U.Roach, U.Baneling, U.Ravager), ...props('cocoon', 'airCocoon'),
  ...structures(B.Starport, B.Lair, B.PlanetaryFortress), ...units(U.SiegeTank, U.WidowMine, U.Cyclone, U.Overseer),
]);

/**
 * Every model once, in the order the tech tree brings them: map objects, what a match starts with, then the rest. The page and its
 * workers name a model by its place in this list.
 */
export const ALL_MODELS: readonly ModelFactory[] = [...new Set([
  ...scenery, ...early, ...later, ...present([...Object.values(UNIT_MODELS), ...Object.values(STRUCTURE_MODELS), ...Object.values(PROP_MODELS)]),
])];
export const SCENERY_MODELS = scenery.length;
/** A match may start once these are there. */
export const EARLY_MODELS = scenery.length + early.length;
