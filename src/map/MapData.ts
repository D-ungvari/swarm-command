import { MAP_COLS, MAP_ROWS, TileType, TILE_SIZE, Faction, BuildingType, BuildState } from '../constants';
import { LAYOUTS, mirrorTile, type TerrainTheme, type TilePos } from './layouts';
import type { World } from '../ecs/world';
import { addEntity } from '../ecs/world';
import {
  addBuildingComponents,
  posX, posY, hpCurrent, hpMax, faction, buildingType, buildState,
  renderWidth, renderHeight, renderTint, selected,
} from '../ecs/components';

// ── Map layout variants (index into LAYOUTS) ──
export const enum MapType {
  VerdantShelf = 0,
  RustCanyon = 1,
  ShatteredStrait = 2,
  EmberCrossing = 3,
  IronBastion = 4,
  FrostbiteHollow = 5,
  /** Flat practice fields used by scenarios; not offered for skirmish. */
  Arena = 6,
  ArenaCanyon = 7,
}

export const SKIRMISH_MAPS: ReadonlyArray<{ type: MapType; name: string }> = [
  { type: MapType.VerdantShelf, name: 'Verdant Shelf' },
  { type: MapType.RustCanyon, name: 'Rust Canyon' },
  { type: MapType.ShatteredStrait, name: 'Shattered Strait' },
  { type: MapType.EmberCrossing, name: 'Ember Crossing' },
  { type: MapType.IronBastion, name: 'Iron Bastion' },
  { type: MapType.FrostbiteHollow, name: 'Frostbite Hollow' },
];

export interface MapData {
  /** Flat tile grid, row-major. tiles[row * MAP_COLS + col] */
  tiles: Uint8Array;
  /** Walkable grid for pathfinding (1 = walkable, 0 = blocked) */
  walkable: Uint8Array;
  /** HP for each destructible rock tile (0 = not a rock tile, > 0 = rock HP) */
  destructibleHP: Uint16Array;
  /** Creep coverage: 1 = tile has creep, 0 = no creep */
  creepMap: Uint8Array;
  /** Elevation per tile: 0 = low ground, 1 = high ground, 2 = ramp (transition) */
  elevation: Uint8Array;
  /** Watchtower center positions (set during map generation) */
  watchtowerPositions: Array<{col: number, row: number}>;
  /** Town hall sites for the top-left player: main, natural, third, ... The other side is mirrored. */
  bases?: TilePos[];
  /** Tiles under creep tumors and add-ons without a building: walkable, but closed to building. */
  tumors?: Set<number>;
  theme?: TerrainTheme;
  cols: number;
  rows: number;
}

const DEFAULT_START: TilePos = { col: 15, row: 15 };
const ROCK_HP = 500;

/** Generate a symmetric 2-player map with the given layout */
export function generateMap(mapType: MapType = MapType.VerdantShelf): MapData {
  const layout = (LAYOUTS[mapType] ?? LAYOUTS[0])();
  const { tiles, elevation } = layout;
  const walkable = new Uint8Array(tiles.length);
  const destructibleHP = new Uint16Array(tiles.length);
  for (let i = 0; i < tiles.length; i++) {
    walkable[i] = tiles[i] === TileType.Ground || tiles[i] === TileType.Ramp ? 1 : 0;
    if (tiles[i] === TileType.Destructible) destructibleHP[i] = ROCK_HP;
  }
  return {
    tiles, walkable, destructibleHP, creepMap: new Uint8Array(tiles.length), elevation,
    watchtowerPositions: layout.watchtowers, bases: layout.bases, theme: layout.theme,
    cols: MAP_COLS, rows: MAP_ROWS,
  };
}

/** Town hall site of the human player (always the top-left side). */
export function playerStart(map: MapData): TilePos {
  return map.bases?.[0] ?? DEFAULT_START;
}

/** Town hall site of the opponent: the player's site rotated through the map centre. */
export function enemyStart(map: MapData): TilePos {
  return mirrorTile(playerStart(map));
}

/** Expansion sites in the order each side takes them. */
export function expansionSites(map: MapData, side: 'player' | 'enemy'): TilePos[] {
  const sites = (map.bases ?? []).slice(1);
  return side === 'player' ? sites : sites.map(mirrorTile);
}

/**
 * Spawn ECS entities for every destructible rock tile in the map.
 * Each rock is a BUILDING entity (BuildingType.Rock) that can be attacked.
 * When HP drops to 0, DeathSystem calls clearBuildingTiles which restores walkability.
 * Called once during Game.init().
 */
export function spawnRockEntities(world: World, map: MapData): void {
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const idx = r * map.cols + c;
      if (map.tiles[idx] !== TileType.Destructible) continue;

      const eid = addEntity(world);
      addBuildingComponents(world, eid);

      const wx = c * TILE_SIZE + TILE_SIZE / 2;
      const wy = r * TILE_SIZE + TILE_SIZE / 2;

      posX[eid] = wx;
      posY[eid] = wy;
      hpCurrent[eid] = ROCK_HP;
      hpMax[eid] = ROCK_HP;
      faction[eid] = Faction.None;
      buildingType[eid] = BuildingType.Rock;
      buildState[eid] = BuildState.Complete;
      renderWidth[eid] = TILE_SIZE - 4;
      renderHeight[eid] = TILE_SIZE - 4;
      renderTint[eid] = 0x666055;
      selected[eid] = 0;
    }
  }
}

/** Convert tile (col, row) to world pixel coordinates (center of tile) */
export function tileToWorld(col: number, row: number): { x: number; y: number } {
  return {
    x: col * TILE_SIZE + TILE_SIZE / 2,
    y: row * TILE_SIZE + TILE_SIZE / 2,
  };
}

/** Convert world pixel coordinates to tile (col, row) */
export function worldToTile(x: number, y: number): { col: number; row: number } {
  return {
    col: Math.floor(x / TILE_SIZE),
    row: Math.floor(y / TILE_SIZE),
  };
}

/** Get tile type at world coordinates */
export function getTileAt(map: MapData, x: number, y: number): TileType {
  const { col, row } = worldToTile(x, y);
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return TileType.Water;
  return map.tiles[row * map.cols + col] as TileType;
}

/** Check if a world position is walkable */
export function isWalkable(map: MapData, x: number, y: number): boolean {
  const { col, row } = worldToTile(x, y);
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return false;
  return map.walkable[row * map.cols + col] === 1;
}

/** Get elevation at tile coordinates (0=low, 1=high, 2=ramp) */
export function getElevation(map: MapData, col: number, row: number): number {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return 0;
  return map.elevation[row * map.cols + col];
}

/** Get elevation at world pixel coordinates */
export function getElevationAtWorld(map: MapData, x: number, y: number): number {
  const { col, row } = worldToTile(x, y);
  return getElevation(map, col, row);
}

/** Get all resource tile positions */
export function getResourceTiles(map: MapData): Array<{ col: number; row: number; type: TileType }> {
  const result: Array<{ col: number; row: number; type: TileType }> = [];
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const t = map.tiles[r * map.cols + c] as TileType;
      if (t === TileType.Minerals || t === TileType.Gas) {
        result.push({ col: c, row: r, type: t });
      }
    }
  }
  return result;
}

/** Find nearest walkable tile to a given (possibly unwalkable) tile */
export function findNearestWalkableTile(map: MapData, col: number, row: number, from?: { col: number; row: number }): { col: number; row: number } | null {
  if (col >= 0 && col < map.cols && row >= 0 && row < map.rows && map.walkable[row * map.cols + col] === 1) {
    return { col, row };
  }
  if (from) return nearSideTile(map, col, row, from);
  // BFS in expanding rings — check orthogonal (closer) before diagonal at each radius
  for (let radius = 1; radius <= 5; radius++) {
    // Orthogonal neighbors first (distance = radius tiles)
    const ortho: [number, number][] = [
      [0, -radius], [0, radius], [-radius, 0], [radius, 0],
    ];
    for (const [dc, dr] of ortho) {
      const r = row + dr;
      const c = col + dc;
      if (c >= 0 && c < map.cols && r >= 0 && r < map.rows && map.walkable[r * map.cols + c] === 1) {
        return { col: c, row: r };
      }
    }
    // Then remaining ring tiles (diagonals and edges)
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        if ((dc === 0 || dr === 0) && (Math.abs(dc) === radius || Math.abs(dr) === radius)) continue; // skip orthogonals already checked
        const r = row + dr;
        const c = col + dc;
        if (c < 0 || c >= map.cols || r < 0 || r >= map.rows) continue;
        if (map.walkable[r * map.cols + c] === 1) return { col: c, row: r };
      }
    }
  }
  return null;
}

/** Open tile closest to the edge of whatever blocks a spot, on the walker's own side. */
function nearSideTile(map: MapData, col: number, row: number, from: { col: number; row: number }): { col: number; row: number } | null {
  let best: { col: number; row: number } | null = null;
  let bestCost = Infinity;
  for (let radius = 1; radius <= 10 && radius <= bestCost + 1; radius++) {
    for (let r = Math.max(0, row - radius); r <= Math.min(map.rows - 1, row + radius); r++) {
      const edge = r === row - radius || r === row + radius;
      for (let c = col - radius; c <= col + radius; c += edge ? 1 : radius * 2) {
        if (c < 0 || c >= map.cols || map.walkable[r * map.cols + c] !== 1) continue;
        // Structures are square, so rings count in steps of the larger axis; then the shorter walk wins
        const cost = radius + Math.hypot(c - from.col, r - from.row) * 1e-3;
        if (cost < bestCost) { bestCost = cost; best = { col: c, row: r }; }
      }
    }
  }
  return best;
}

/** Check if a building footprint contains a gas geyser tile (for Refinery placement) */
export function isGeyserTile(map: MapData, col: number, row: number, tileW: number, tileH: number): boolean {
  const startCol = col - Math.floor(tileW / 2);
  const startRow = row - Math.floor(tileH / 2);
  let hasGas = false;
  for (let r = startRow; r < startRow + tileH; r++) {
    for (let c = startCol; c < startCol + tileW; c++) {
      if (c < 0 || c >= map.cols || r < 0 || r >= map.rows) return false;
      const idx = r * map.cols + c;
      const t = map.tiles[idx] as TileType;
      if (t === TileType.Gas) {
        hasGas = true;
      } else if (t !== TileType.Ground && t !== TileType.Ramp) {
        // Non-gas non-ground tile in footprint — invalid placement
        return false;
      } else if (map.walkable[idx] !== 1) {
        // Non-gas tile blocked by another building — invalid
        return false;
      }
    }
  }
  return hasGas;
}

/**
 * Placement tile for a 2x2 gas building on the geyser nearest to (col, row), or null when none is
 * within `radius` tiles. Aligns the footprint exactly with the geyser.
 */
export function snapToGeyser(
  map: MapData, col: number, row: number, radius: number,
  isTaken: (col: number, row: number) => boolean = () => false,
): TilePos | null {
  const isGas = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < map.cols && r < map.rows &&
    map.tiles[r * map.cols + c] === TileType.Gas;
  let best: TilePos | null = null;
  let bestDist = Infinity;
  for (let r = row - radius; r <= row + radius; r++) {
    for (let c = col - radius; c <= col + radius; c++) {
      if (!isGas(c, r) || !isGas(c - 1, r) || !isGas(c, r - 1) || !isGas(c - 1, r - 1) || isTaken(c, r)) continue;
      const dist = Math.hypot(c - 0.5 - col, r - 0.5 - row);
      if (dist < bestDist) { bestDist = dist; best = { col: c, row: r }; }
    }
  }
  return best;
}

/** True when a mineral or gas tile lies within `radius` tiles of the footprint centre. */
export function isNearResource(map: MapData, col: number, row: number, radius: number): boolean {
  for (let r = Math.max(0, row - radius); r <= Math.min(map.rows - 1, row + radius); r++) {
    for (let c = Math.max(0, col - radius); c <= Math.min(map.cols - 1, col + radius); c++) {
      const tile = map.tiles[r * map.cols + c];
      if (tile === TileType.Minerals || tile === TileType.Gas) return true;
    }
  }
  return false;
}

/** Check if a building footprint can be placed at (col, row) */
export function isBuildable(map: MapData, col: number, row: number, tileW: number, tileH: number): boolean {
  const startCol = col - Math.floor(tileW / 2);
  const startRow = row - Math.floor(tileH / 2);
  for (let r = startRow; r < startRow + tileH; r++) {
    for (let c = startCol; c < startCol + tileW; c++) {
      if (c < 0 || c >= map.cols || r < 0 || r >= map.rows) return false;
      if (map.walkable[r * map.cols + c] !== 1 || map.tumors?.has(r * map.cols + c)) return false;
      if (map.tiles[r * map.cols + c] !== TileType.Ground) return false;
    }
  }
  return true;
}

/** Mark tiles occupied by a building (unwalkable) */
export function markBuildingTiles(map: MapData, col: number, row: number, tileW: number, tileH: number): void {
  const startCol = col - Math.floor(tileW / 2);
  const startRow = row - Math.floor(tileH / 2);
  for (let r = startRow; r < startRow + tileH; r++) {
    for (let c = startCol; c < startCol + tileW; c++) {
      if (c >= 0 && c < map.cols && r >= 0 && r < map.rows) {
        map.walkable[r * map.cols + c] = 0;
      }
    }
  }
  // Invalidate pathfinder cache
  invalidatePathfinderCache();
}

/** Clear tiles occupied by a destroyed building (make walkable again) */
export function clearBuildingTiles(map: MapData, col: number, row: number, tileW: number, tileH: number): void {
  const startCol = col - Math.floor(tileW / 2);
  const startRow = row - Math.floor(tileH / 2);
  for (let r = startRow; r < startRow + tileH; r++) {
    for (let c = startCol; c < startCol + tileW; c++) {
      if (c >= 0 && c < map.cols && r >= 0 && r < map.rows) {
        map.walkable[r * map.cols + c] = 1;
        map.tiles[r * map.cols + c] = TileType.Ground;
      }
    }
  }
  invalidatePathfinderCache();
}

/** Exported callback set by Pathfinder to invalidate its cache */
let invalidatePathfinderCache: () => void = () => {};
export function setPathfinderInvalidator(fn: () => void): void {
  invalidatePathfinderCache = fn;
}
