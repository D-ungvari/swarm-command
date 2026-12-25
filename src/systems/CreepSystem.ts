import { TILE_SIZE } from '../constants';
import { type World, hasComponents } from '../ecs/world';
import { POSITION, BUILDING, posX, posY, faction, buildingType, buildState, hpCurrent, mobility, creepGen, movePathIndex, morphTarget, unitType } from '../ecs/components';
import { BuildingType, Faction, BuildState, MAX_ENTITIES, Mobility, UnitType, isHatchType } from '../constants';
import { worldToTile, type MapData } from '../map/MapData';

/** How far a hatchery carries creep, in tiles. */
const HATCHERY_RADIUS = 12;
const TUMOR_RADIUS = 10;
/** The patch under an Overlord that generates creep, and the steps before its first tiles (`Delay` 2 of makeCreep2x2Overlord). */
const OVERLORD_RADIUS = 5;
const OVERLORD_DELAY = 2;
/** Seconds for creep to advance or recede by one tile. */
const CREEP_STEP = 0.8;

/**
 * Structures that feed on creep lose this many hit points a second without it: 1 every 0.3332 s of StarCraft II's own time (`ZergBuildingNotOnCreep`).
 * Hatcheries, Creep Tumors, Nydus Worms and Extractors do without.
 */
const STARVING = 4.2;
const FEEDS_ON_CREEP: ReadonlySet<number> = new Set([
  BuildingType.SpawningPool, BuildingType.EvolutionChamber, BuildingType.RoachWarren, BuildingType.BanelingNest, BuildingType.HydraliskDen, BuildingType.LurkerDen,
  BuildingType.InfestationPit, BuildingType.UltraliskCavern, BuildingType.Spire, BuildingType.GreaterSpire, BuildingType.SpineCrawler, BuildingType.SporeCrawler,
]);

const reach = new Float32Array(MAX_ENTITIES);
/** Tile an Overlord stands and spreads on, plus one; 0 while it does not. */
const patch = new Int32Array(MAX_ENTITIES);
let covered = new Uint8Array(0);
const fading: number[] = [];
let timer = 0;
let lastMap: MapData | null = null;

/** Hatcheries and tumors push creep outwards tile by tile. Creep nothing feeds any more dies back from its edge. */
export function creepSystem(world: World, map: MapData, dt: number): void {
  // Hatcheries standing when the match begins already sit on their full creep
  const opening = map !== lastMap;
  if (opening) {
    lastMap = map;
    reach.fill(0);
    patch.fill(0);
    covered = new Uint8Array(map.cols * map.rows);
    timer = 0;
  } else {
    timer += dt;
    if (timer < CREEP_STEP) return;
    timer -= CREEP_STEP;
  }

  const { cols } = map;
  if (!opening) starve(world, map);
  covered.fill(0);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (spreading(world, map, eid)) {
      const at = worldToTile(posX[eid], posY[eid]);
      const tile = at.row * cols + at.col + 1;
      // Anywhere new it starts over
      if (patch[eid] !== tile) { patch[eid] = tile; reach[eid] = -OVERLORD_DELAY; }
      reach[eid] = Math.min(OVERLORD_RADIUS, reach[eid] + 1);
      spread(map, at.col, at.row, OVERLORD_RADIUS, reach[eid]);
      continue;
    }
    patch[eid] = 0;
    if (!hasComponents(world, eid, POSITION | BUILDING) || faction[eid] !== Faction.Zerg || hpCurrent[eid] <= 0
      || !(isHatchType(buildingType[eid]) || buildingType[eid] === BuildingType.CreepTumor) || buildState[eid] !== BuildState.Complete) { reach[eid] = 0; continue; }
    const radius = buildingType[eid] === BuildingType.CreepTumor ? TUMOR_RADIUS : HATCHERY_RADIUS;
    reach[eid] = opening ? radius : Math.min(radius, Math.max(2, reach[eid]) + 1);
    const origin = worldToTile(posX[eid], posY[eid]);
    spread(map, origin.col, origin.row, radius, reach[eid]);
  }
  recede(map);
}

/** An Overlord told to generate creep, standing still over ground it can lie on. */
function spreading(world: World, map: MapData, eid: number): boolean {
  if (creepGen[eid] !== 1 || hpCurrent[eid] <= 0 || faction[eid] !== Faction.Zerg || !hasComponents(world, eid, POSITION)) return false;
  if ((unitType[eid] !== UnitType.Overlord && unitType[eid] !== UnitType.OverlordTransport) || movePathIndex[eid] >= 0 || morphTarget[eid] > 0) return false;
  const { col, row } = worldToTile(posX[eid], posY[eid]);
  return map.walkable[row * map.cols + col] === 1;
}

/** Creep from one source: what lies within its full radius stays fed, and it has grown as far as `grown`. */
function spread(map: MapData, col: number, row: number, radius: number, grown: number): void {
  for (let r = Math.max(0, row - radius); r <= Math.min(map.rows - 1, row + radius); r++) {
    for (let c = Math.max(0, col - radius); c <= Math.min(map.cols - 1, col + radius); c++) {
      const distSq = (c - col) ** 2 + (r - row) ** 2;
      if (distSq > radius * radius) continue;
      const i = r * map.cols + c;
      covered[i] = 1;
      if (grown > 0 && distSq <= grown * grown) map.creepMap[i] = 1;
    }
  }
}

function starve(world: World, map: MapData): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!FEEDS_ON_CREEP.has(buildingType[eid]) || hpCurrent[eid] <= 0 || mobility[eid] !== Mobility.Fixed || !hasComponents(world, eid, POSITION | BUILDING)) continue;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    if (map.creepMap[row * map.cols + col] !== 1) hpCurrent[eid] -= STARVING * CREEP_STEP;
  }
}

function recede(map: MapData): void {
  const { creepMap, cols, rows } = map;
  fading.length = 0;
  for (let i = 0; i < creepMap.length; i++) {
    if (creepMap[i] === 0 || covered[i] === 1) continue;
    const col = i % cols;
    const edge = col === 0 || col === cols - 1 || i < cols || i >= cols * (rows - 1)
      || creepMap[i - 1] === 0 || creepMap[i + 1] === 0 || creepMap[i - cols] === 0 || creepMap[i + cols] === 0;
    if (edge) fading.push(i);
  }
  for (const i of fading) creepMap[i] = 0;
}

/** Whether a unit stands on creep, as a Queen must to Transfuse. */
export const onCreep = (map: MapData, eid: number): boolean => map.creepMap[Math.floor(posY[eid] / TILE_SIZE) * map.cols + Math.floor(posX[eid] / TILE_SIZE)] === 1;
