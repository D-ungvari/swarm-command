import { TileType } from '../constants';
import type { MapData } from './MapData';

/** The outer wall of a map is no cliff. */
const OUTER_WALL = 3;

/** The face of a cliff between two levels: what a Reaper may jump over. Rocks, water, resources and structures are none. */
export function isCliffFace(map: MapData, col: number, row: number): boolean {
  if (col < OUTER_WALL || row < OUTER_WALL || col >= map.cols - OUTER_WALL || row >= map.rows - OUTER_WALL) return false;
  const tile = row * map.cols + col;
  if (map.tiles[tile] !== TileType.Unbuildable || map.elevation[tile] !== 1) return false;
  for (let r = -map.cols; r <= map.cols; r += map.cols) {
    if (map.elevation[tile + r - 1] === 0 || map.elevation[tile + r] === 0 || map.elevation[tile + r + 1] === 0) return true;
  }
  return false;
}
