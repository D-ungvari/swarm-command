import { BuildingType, TILE_SIZE } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { clearBuildingTiles, markBuildingTiles, tileToWorld, worldToTile, type MapData } from './MapData';

/*
 * A structure stands on whole tiles. Its site is named by one tile: the middle one, or for even sizes the one below and
 * to the right of the middle. Its position is the true middle, which for even sizes is the corner between four tiles;
 * `worldToTile` of that position gives the site tile again.
 */

/** Middle of a footprint in world pixels. */
export function siteCentre(type: number, col: number, row: number): { x: number; y: number } {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  const at = tileToWorld(col, row);
  return { x: at.x - (tileWidth % 2 === 0 ? TILE_SIZE / 2 : 0), y: at.y - (tileHeight % 2 === 0 ? TILE_SIZE / 2 : 0) };
}

/** Site tile that puts the middle of the structure closest to a point. */
export function siteAt(type: number, x: number, y: number): { col: number; row: number } {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  return worldToTile(x + (tileWidth % 2 === 0 ? TILE_SIZE / 2 : 0), y + (tileHeight % 2 === 0 ? TILE_SIZE / 2 : 0));
}

const isGas = (type: number): boolean => type === BuildingType.Refinery || type === BuildingType.Extractor;

/** Keep others from building on these tiles, or allow it again. Says nothing about walking. */
function setTaken(map: MapData, type: number, col: number, row: number, taken: boolean): void {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  const closed = map.taken ??= new Set();
  for (let r = 0; r < tileHeight; r++) {
    for (let c = 0; c < tileWidth; c++) {
      const tile = (row - (tileHeight >> 1) + r) * map.cols + col - (tileWidth >> 1) + c;
      if (taken) closed.add(tile); else closed.delete(tile);
    }
  }
}

/** Take the ground under a structure whose site is this tile. Units walk over Creep Tumors, and a geyser is closed anyway. */
export function occupyGround(map: MapData, type: number, col: number, row: number): void {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  if (type === BuildingType.CreepTumor || isGas(type)) setTaken(map, type, col, row, true);
  else markBuildingTiles(map, col, row, tileWidth, tileHeight);
}

/** Give the ground under a structure back. The geyser under gas works stays. */
export function vacateGround(map: MapData, type: number, col: number, row: number): void {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  setTaken(map, type, col, row, false);
  if (type !== BuildingType.CreepTumor && !isGas(type)) clearBuildingTiles(map, col, row, tileWidth, tileHeight);
}

/** A Supply Depot goes into the ground: units walk over it, but nothing can be built there. */
export function sinkInto(map: MapData, type: number, col: number, row: number): void {
  vacateGround(map, type, col, row);
  setTaken(map, type, col, row, true);
}

/** And comes up again. */
export function riseFrom(map: MapData, type: number, col: number, row: number): void {
  setTaken(map, type, col, row, false);
  occupyGround(map, type, col, row);
}
