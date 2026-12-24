import { BuildingType } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { isAddon } from '../data/mobileStructures';
import { clearBuildingTiles, markBuildingTiles, type MapData } from './MapData';

/** Structures that units walk over: they only keep others from building there. */
const isFlat = (type: number): boolean => type === BuildingType.CreepTumor || isAddon(type);

/** Take the ground under a structure whose middle is on this tile. */
export function occupyGround(map: MapData, type: number, col: number, row: number): void {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  if (!isFlat(type)) { markBuildingTiles(map, col, row, tileWidth, tileHeight); return; }
  map.tumors ??= new Set();
  for (let r = 0; r < tileHeight; r++) for (let c = 0; c < tileWidth; c++) map.tumors.add((row - (tileHeight >> 1) + r) * map.cols + col - (tileWidth >> 1) + c);
}

/** Give the ground under a structure back. */
export function vacateGround(map: MapData, type: number, col: number, row: number): void {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  if (!isFlat(type)) { clearBuildingTiles(map, col, row, tileWidth, tileHeight); return; }
  for (let r = 0; r < tileHeight; r++) for (let c = 0; c < tileWidth; c++) map.tumors?.delete((row - (tileHeight >> 1) + r) * map.cols + col - (tileWidth >> 1) + c);
}
