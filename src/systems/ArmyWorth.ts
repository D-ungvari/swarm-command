import { hasComponents, type World } from '../ecs/world';
import {
  BUILDING, POSITION, UNIT_TYPE,
  buildState, buildingType, cargoCount, faction, hpCurrent, hpMax, loadedInto, mobility, posX, posY, siegeMode, unitType,
} from '../ecs/components';
import { BuildingType, BuildState, Mobility, MORPH_DEFS, SiegeMode, TILE_SIZE, UnitType } from '../constants';
import { UNIT_DEFS } from '../data/units';

/** What a unit has cost in minerals and gas altogether, with everything it was morphed from. */
export function fullPrice(type: number): number {
  const def = UNIT_DEFS[type];
  const morph = MORPH_DEFS.find((step) => step.to === type);
  if (morph) return fullPrice(morph.from) + morph.minerals + morph.gas;
  return def ? def.costMinerals + def.costGas : 0;
}

/** Units that do not count as an army, whatever they cost. */
const CIVILIANS: ReadonlySet<number> = new Set([
  UnitType.SCV, UnitType.Drone, UnitType.Overlord, UnitType.Overseer, UnitType.OverlordTransport, UnitType.Locust, UnitType.Broodling, UnitType.AutoTurret,
]);
const PRICES = new Float32Array(256);
for (const type of Object.keys(UNIT_DEFS).map(Number)) PRICES[type] = CIVILIANS.has(type) ? 0 : fullPrice(type);

/** A dug-in tank fights well above its price. */
const SIEGED = 1.5;
/** Every soldier in a bunker is worth this much, bunker included. */
const BUNKER_SEAT = 90;
const GUNS: Partial<Record<number, number>> = {
  [BuildingType.PlanetaryFortress]: 550, [BuildingType.SpineCrawler]: 175,
};

/** How much a unit or armed structure adds to a fight, as money; hurt ones count for less. */
export function fightingWorth(world: World, eid: number): number {
  if (hpCurrent[eid] <= 0) return 0;
  const health = 0.4 + 0.6 * (hpCurrent[eid] / Math.max(1, hpMax[eid]));
  if (hasComponents(world, eid, BUILDING)) {
    if (buildState[eid] !== BuildState.Complete) return 0;
    if (buildingType[eid] === BuildingType.Bunker) return cargoCount[eid] * BUNKER_SEAT * health;
    return mobility[eid] === Mobility.Fixed ? (GUNS[buildingType[eid]] ?? 0) * health : 0;
  }
  if (!hasComponents(world, eid, UNIT_TYPE | POSITION) || loadedInto[eid] > 0) return 0;
  return PRICES[unitType[eid]] * health * (siegeMode[eid] === SiegeMode.Sieged ? SIEGED : 1);
}

/** Everything one side can bring to a fight within `tiles` of a point. */
export function forceNear(world: World, side: number, x: number, y: number, tiles: number): number {
  const reach = (tiles * TILE_SIZE) ** 2;
  let force = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== side || hpCurrent[eid] <= 0 || (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2 > reach) continue;
    force += fightingWorth(world, eid);
  }
  return force;
}
