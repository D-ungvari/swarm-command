import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, BUILDING,
  posX, posY, faction, hpCurrent,
  bodyRadius, buildingType, isAir, unitType, burrowed, cloaked, loadedInto, morphTarget, revealed, shownByAttack,
} from '../ecs/components';
import { BuildingType, UnitType, MAP_COLS, MAP_ROWS, TILE_SIZE, activePlayerFaction, SCAN_RADIUS } from '../constants';
import { COCOON_SIGHT } from '../data/cocoons';
import { activeScans, scannedBy } from './OrbitalSystem';
import type { MapData } from '../map/MapData';

/** Fog states: 0 = unexplored (black), 1 = explored but not visible (dark), 2 = currently visible */
export const FOG_UNEXPLORED = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

/** Tile-based fog grid (128x128), one byte per tile */
export const fogGrid = new Uint8Array(MAP_COLS * MAP_ROWS);

/** Dirty flag — set to true when fog changes, cleared by renderer after redraw */
export let fogDirty = true;
export function clearFogDirty(): void { fogDirty = false; }

/** Whether fogSystem has run at least once. Before first run, all tiles are treated as visible. */
let fogInitialized = false;

/** Tick counter for throttled updates */
let fogTickCounter = 0;
const FOG_UPDATE_INTERVAL = 10; // update every 10 ticks

/** Counts the resets, for whoever keeps something that goes with the fog. */
export let fogEpoch = 0;

/** Reset fog state between games */
export function resetFogSystem(): void {
  fogEpoch++;
  fogGrid.fill(FOG_UNEXPLORED);
  fogInitialized = false;
  // The first tick already looks around, or the whole map would lie open until then
  fogTickCounter = FOG_UPDATE_INTERVAL - 1;
  fogDirty = true;
}

/** Sight in tiles, as in the SC2 unit data. */
const DEFAULT_SIGHT = 9;
const UNIT_SIGHT: Partial<Record<number, number>> = {
  [UnitType.SCV]: 8, [UnitType.Marauder]: 10, [UnitType.SiegeTank]: 11, [UnitType.Medivac]: 11, [UnitType.Ghost]: 11, [UnitType.Hellion]: 10,
  [UnitType.Viking]: 10, [UnitType.WidowMine]: 7, [UnitType.Cyclone]: 11, [UnitType.Thor]: 11, [UnitType.Battlecruiser]: 12, [UnitType.Banshee]: 10,
  [UnitType.Liberator]: 10, [UnitType.Raven]: 11, [UnitType.Drone]: 8, [UnitType.Zergling]: 8, [UnitType.Baneling]: 8, [UnitType.Mutalisk]: 11,
  [UnitType.Overlord]: 11, [UnitType.Overseer]: 11, [UnitType.OverlordTransport]: 11, [UnitType.Lurker]: 10, [UnitType.Infestor]: 10, [UnitType.Corruptor]: 10, [UnitType.Viper]: 11,
  [UnitType.Locust]: 6, [UnitType.Broodling]: 7, [UnitType.AutoTurret]: 7, [UnitType.BroodLord]: 12, [UnitType.SwarmHost]: 10,
};
const STRUCTURE_SIGHT: Partial<Record<number, number>> = {
  [BuildingType.CommandCenter]: 11, [BuildingType.OrbitalCommand]: 11, [BuildingType.PlanetaryFortress]: 11, [BuildingType.MissileTurret]: 11, [BuildingType.Hatchery]: 10, [BuildingType.Lair]: 11, [BuildingType.Hive]: 12,
  [BuildingType.Bunker]: 10, [BuildingType.SensorTower]: 12, [BuildingType.CreepTumor]: 10, [BuildingType.SpineCrawler]: 11, [BuildingType.SporeCrawler]: 11,
};
/** How far a unit or structure sees, in tiles. */
export function sightOf(structure: boolean, eid: number): number {
  if (!structure && morphTarget[eid] > 0) return COCOON_SIGHT;
  return (structure ? STRUCTURE_SIGHT[buildingType[eid]] : UNIT_SIGHT[unitType[eid]]) ?? DEFAULT_SIGHT;
}

/** Whether a side sees something right now, by the same rules as the fog; for either side, and without a grid. */
export function sideSees(world: World, side: number, eid: number, map?: MapData): boolean {
  if (faction[eid] === side) return true;
  if ((cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] === 0) return false;
  // Whoever has just attacked is in view, wherever it stands
  if (shownByAttack[eid] === 1) return true;
  const col = Math.floor(posX[eid] / TILE_SIZE);
  const row = Math.floor(posY[eid] / TILE_SIZE);
  // The nearest part of it is enough
  const size = bodyRadius[eid] / TILE_SIZE;
  const cols = map?.cols ?? MAP_COLS;
  // A cliff hides what stands on it, not what flies over it
  const raised = map !== undefined && isAir[eid] !== 1 && map.elevation[row * cols + col] === 1;
  for (let eye = 1; eye < world.nextEid; eye++) {
    if (faction[eye] !== side || hpCurrent[eye] <= 0 || loadedInto[eye] === eye || !hasComponents(world, eye, POSITION)) continue;
    const eyeCol = Math.floor(posX[eye] / TILE_SIZE);
    const eyeRow = Math.floor(posY[eye] / TILE_SIZE);
    const distance = Math.hypot(eyeCol - col, eyeRow - row) - size;
    if (distance > sightOf(hasComponents(world, eye, BUILDING), eye)) continue;
    if (raised && distance > 1.5 && isAir[eye] !== 1 && map.elevation[eyeRow * cols + eyeCol] === 0) continue;
    return true;
  }
  if (map?.watchtowerPositions.some((tower) => Math.hypot(col - tower.col, row - tower.row) <= TOWER_SIGHT && towerHolder(world, tower) === side)) return true;
  return scannedBy(world, side, posX[eid], posY[eid]);
}

const TOWER_SIGHT = 12;

/** The side that has a Xel'Naga tower: the only one with somebody on the ground beside it, or 0. */
function towerHolder(world: World, tower: { col: number; row: number }): number {
  const TOWER_CONTROL_RANGE_SQ = 2.25;
  let holder = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION) || hpCurrent[eid] <= 0 || faction[eid] === 0 || isAir[eid] === 1) continue;
    if ((posX[eid] / TILE_SIZE - tower.col) ** 2 + (posY[eid] / TILE_SIZE - tower.row) ** 2 > TOWER_CONTROL_RANGE_SQ) continue;
    if (holder === 0) holder = faction[eid];
    else if (holder !== faction[eid]) return 0;
  }
  return holder;
}

/**
 * Updates the fog-of-war visibility grid from everything the viewer owns.
 * Call once per tick, but internally throttles to every FOG_UPDATE_INTERVAL ticks.
 */
export function fogSystem(world: World, map?: MapData, viewer: number = activePlayerFaction): void {
  fogTickCounter++;
  if (fogTickCounter < FOG_UPDATE_INTERVAL) return;
  fogTickCounter = 0;
  fogInitialized = true;

  let changed = false;

  // Reset all VISIBLE (2) tiles to EXPLORED (1)
  for (let i = 0, len = fogGrid.length; i < len; i++) {
    if (fogGrid[i] === FOG_VISIBLE) {
      fogGrid[i] = FOG_EXPLORED;
      changed = true;
    }
  }

  // For each Terran entity with POSITION, mark tiles within sight range as VISIBLE
  const posBit = POSITION;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, posBit)) continue;
    if (faction[eid] !== viewer) continue;
    if (hpCurrent[eid] <= 0 || loadedInto[eid] === eid) continue; // a ship on a tactical jump sees nothing

    const isBuilding = hasComponents(world, eid, BUILDING);
    const sightRange = sightOf(isBuilding, eid);
    const sightRangeSq = sightRange * sightRange;

    // Convert world pos to tile
    const centerCol = Math.floor(posX[eid] / TILE_SIZE);
    const centerRow = Math.floor(posY[eid] / TILE_SIZE);

    // Mark a square of tiles, filter by circle
    const minCol = Math.max(0, centerCol - Math.ceil(sightRange));
    const maxCol = Math.min(MAP_COLS - 1, centerCol + Math.ceil(sightRange));
    const minRow = Math.max(0, centerRow - Math.ceil(sightRange));
    const maxRow = Math.min(MAP_ROWS - 1, centerRow + Math.ceil(sightRange));

    // Elevation of the unit's tile (0=low, 1=high, 2=ramp)
    const unitElev = map && isAir[eid] !== 1 ? map.elevation[centerRow * MAP_COLS + centerCol] : 1;

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const dc = c - centerCol;
        const dr = r - centerRow;
        const distSq = dc * dc + dr * dr;
        if (distSq <= sightRangeSq) {
          // SC2-style elevation vision: low-ground units can't see high ground beyond adjacent tiles
          if (map && unitElev === 0) {
            const tileElev = map.elevation[r * MAP_COLS + c];
            if (tileElev === 1 && distSq > 2.25) continue; // >1.5 tiles away
          }
          const idx = r * MAP_COLS + c;
          if (fogGrid[idx] !== FOG_VISIBLE) {
            fogGrid[idx] = FOG_VISIBLE;
            changed = true;
          }
        }
      }
    }
  }

  // Whoever has just attacked is in view, and so is what flies over a cliff within sight
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === viewer || faction[eid] === 0 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, POSITION)) continue;
    if (shownByAttack[eid] === 0 && !(isAir[eid] === 1 && map !== undefined && sideSees(world, viewer, eid, map))) continue;
    const idx = Math.floor(posY[eid] / TILE_SIZE) * MAP_COLS + Math.floor(posX[eid] / TILE_SIZE);
    if (fogGrid[idx] === FOG_VISIBLE) continue;
    fogGrid[idx] = FOG_VISIBLE;
    changed = true;
  }

  // Scanner sweeps see over cliffs
  for (const scan of activeScans(world)) {
    if (scan.faction !== viewer) continue;
    const col = Math.floor(scan.x / TILE_SIZE);
    const row = Math.floor(scan.y / TILE_SIZE);
    for (let r = Math.max(0, row - SCAN_RADIUS); r <= Math.min(MAP_ROWS - 1, row + SCAN_RADIUS); r++) {
      for (let c = Math.max(0, col - SCAN_RADIUS); c <= Math.min(MAP_COLS - 1, col + SCAN_RADIUS); c++) {
        const idx = r * MAP_COLS + c;
        if ((c - col) ** 2 + (r - row) ** 2 > SCAN_RADIUS * SCAN_RADIUS || fogGrid[idx] === FOG_VISIBLE) continue;
        fogGrid[idx] = FOG_VISIBLE;
        changed = true;
      }
    }
  }

  // Watchtower vision: grant 12-tile reveal to the faction controlling each tower
  if (map && map.watchtowerPositions) {
    const TOWER_SIGHT_SQ = TOWER_SIGHT * TOWER_SIGHT;

    for (const tower of map.watchtowerPositions) {
      // Only grant fog reveal for the player's faction
      if (towerHolder(world, tower) !== viewer) continue;

      // Reveal tiles in 12-tile radius around tower
      const minCol = Math.max(0, tower.col - TOWER_SIGHT);
      const maxCol = Math.min(MAP_COLS - 1, tower.col + TOWER_SIGHT);
      const minRow = Math.max(0, tower.row - TOWER_SIGHT);
      const maxRow = Math.min(MAP_ROWS - 1, tower.row + TOWER_SIGHT);
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const dc = c - tower.col;
          const dr = r - tower.row;
          if (dc * dc + dr * dr <= TOWER_SIGHT_SQ) {
            const idx = r * MAP_COLS + c;
            if (fogGrid[idx] !== FOG_VISIBLE) {
              fogGrid[idx] = FOG_VISIBLE;
              changed = true;
            }
          }
        }
      }
    }
  }

  if (changed) {
    fogDirty = true;
  }
}

/**
 * Check if a world-space position is currently visible to the Terran player.
 * Returns true if fog hasn't been initialized yet (before first fogSystem call).
 */
export function isTileVisible(worldX: number, worldY: number): boolean {
  if (!fogInitialized) return true;
  const col = Math.floor(worldX / TILE_SIZE);
  const row = Math.floor(worldY / TILE_SIZE);
  if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) return false;
  return fogGrid[row * MAP_COLS + col] === FOG_VISIBLE;
}

/** Whether the player at the screen sees an entity where it stands: no fog over it, and neither cloaked nor dug in without a detector near. */
export function inSight(eid: number, thoughHidden = false): boolean {
  return isTileVisible(posX[eid], posY[eid]) && (thoughHidden || revealed[eid] === 1 || (cloaked[eid] === 0 && burrowed[eid] === 0));
}

/**
 * Whether an order of this side can mean an enemy. A hidden one gives nothing away, so the order counts for the ground, and so it does for a structure the
 * player only remembers. The computer goes by the eyes of its own units.
 */
export function canAimAt(world: World, side: number, eid: number): boolean {
  if (side === activePlayerFaction) return inSight(eid);
  if ((cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] === 0) return false;
  return hasComponents(world, eid, BUILDING) || sideSees(world, side, eid);
}

/**
 * Check if a tile has been explored (visible or previously seen).
 */
export function isTileExplored(worldX: number, worldY: number): boolean {
  const col = Math.floor(worldX / TILE_SIZE);
  const row = Math.floor(worldY / TILE_SIZE);
  if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) return false;
  return fogGrid[row * MAP_COLS + col] >= FOG_EXPLORED;
}
