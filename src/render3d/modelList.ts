import { BuildingType as B, UnitType as U } from '../constants';
import type { TerrainTheme } from '../map/layouts';
import type { ModelFactory } from './kit';
import { PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from './models';
import { MAP_PROPS } from './models/groups/mapProps';
import { THEMES } from './world/themes';

const units = (...types: number[]): Array<ModelFactory | undefined> => types.map((type) => UNIT_MODELS[type]);
const structures = (...types: number[]): Array<ModelFactory | undefined> => types.map((type) => STRUCTURE_MODELS[type]);
const props = (...names: string[]): Array<ModelFactory | undefined> => names.map((name) => PROP_MODELS[name]);
const present = (list: Array<ModelFactory | undefined>): ModelFactory[] => list.filter((factory) => factory !== undefined);

const plantedOn = (theme: TerrainTheme): string[] => [...new Set(THEMES[theme].doodads.map(({ model }) => model))];
/** Scenery that only some maps have. */
const planted = new Set((Object.keys(THEMES) as TerrainTheme[]).flatMap(plantedOn));
/** Map objects that every map has: minerals, geysers, rocks. */
const common = present(Object.keys(MAP_PROPS).filter((name) => !planted.has(name)).map((name) => MAP_PROPS[name]));
/** What either side can show within the first minutes. */
const early = present([
  ...structures(B.CommandCenter, B.Hatchery), ...units(U.SCV, U.Drone, U.Overlord), ...props('larva', 'egg', 'buildCocoon', 'rallyFlag', 'creepTendril', 'creepPod'),
  ...structures(B.SupplyDepot, B.Refinery, B.Barracks, B.Extractor, B.SpawningPool), ...units(U.Marine, U.Zergling, U.Queen, U.Reaper),
  ...structures(B.OrbitalCommand, B.Bunker, B.CreepTumor), ...units(U.MULE), ...props('techLab', 'reactor'),
]);
const later = present([
  // Shown on the command card from the start
  ...structures(B.PlanetaryFortress),
  ...structures(B.Factory, B.EngineeringBay, B.RoachWarren, B.BanelingNest, B.EvolutionChamber, B.SpineCrawler, B.SporeCrawler, B.MissileTurret, B.SensorTower),
  ...units(U.Marauder, U.Hellion, U.Roach, U.Baneling, U.Ravager), ...props('cocoon', 'airCocoon'),
  ...structures(B.Starport, B.Lair), ...units(U.SiegeTank, U.WidowMine, U.Cyclone, U.Overseer),
]);

/**
 * Every model once, in the order the tech tree brings them: common map objects, what a match starts with, the rest, and last the
 * scenery that only some maps have. The page and its workers name a model by its place in this list.
 */
export const ALL_MODELS: readonly ModelFactory[] = (() => {
  const scattered = props(...planted);
  const always = [...common, ...early, ...later, ...present([...Object.values(UNIT_MODELS), ...Object.values(STRUCTURE_MODELS), ...Object.values(PROP_MODELS)])];
  return [...new Set([...always.filter((factory) => !scattered.includes(factory)), ...present(scattered)])];
})();

/** Places in `ALL_MODELS` of what a match on one map needs, in the order in which it needs it. */
export interface ModelPlan {
  /** The world is laid out with these. */
  scenery: readonly number[];
  /** A match may start once these are there; begins with the scenery. */
  early: readonly number[];
  /** All of them; the scenery of other maps is not among them. */
  all: readonly number[];
}

export function modelPlan(theme: TerrainTheme): ModelPlan {
  const places = (factories: readonly ModelFactory[]): number[] => [...new Set(factories)].map((factory) => ALL_MODELS.indexOf(factory));
  const scenery = [...common, ...present(props(...plantedOn(theme)))];
  const elsewhere = new Set(present(props(...planted)).filter((factory) => !scenery.includes(factory)));
  return {
    scenery: places(scenery), early: places([...scenery, ...early]),
    all: places([...scenery, ...early, ...ALL_MODELS.filter((factory) => !elsewhere.has(factory))]),
  };
}
