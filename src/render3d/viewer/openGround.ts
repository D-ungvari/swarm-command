import { getElevation, type MapData } from '../../map/MapData';

/** Open, level ground near the middle of the map. */
export function openGround(map: MapData): { col: number; row: number } {
  const level = (col: number, row: number, reach: number): boolean => {
    const height = getElevation(map, col, row);
    for (let r = row - 5; r <= row + 5; r++) for (let c = col - reach; c <= col + reach; c++) {
      if (r < 0 || c < 0 || r >= map.rows || c >= map.cols || map.walkable[r * map.cols + c] !== 1 || getElevation(map, c, r) !== height) return false;
    }
    return true;
  };
  for (let reach = 10; reach >= 3; reach--) {
    let best: { col: number; row: number } | null = null;
    let nearest = Infinity;
    for (let row = 6; row < map.rows - 6; row++) for (let col = 6; col < map.cols - 6; col++) {
      const away = Math.hypot(col - map.cols / 2, row - map.rows / 2);
      if (away < nearest && level(col, row, reach)) { nearest = away; best = { col, row }; }
    }
    if (best) return best;
  }
  throw new Error('No open ground on this map');
}
