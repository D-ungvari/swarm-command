import { expect, it } from 'vitest';
import { generateMap, type MapData, MapType } from '../../src/map/MapData';
import { hasLineOfSight } from '../../src/map/Pathfinder';

/** Every tile a line touches, as the search for ways has always counted them. */
function touches(map: MapData, c0: number, r0: number, c1: number, r1: number): boolean {
  const open = (col: number, row: number): boolean => col >= 0 && row >= 0 && col < map.cols && row < map.rows && map.walkable[row * map.cols + col] === 1;
  const dc = Math.abs(c1 - c0), dr = Math.abs(r1 - r0), sc = c1 > c0 ? 1 : -1, sr = r1 > r0 ? 1 : -1;
  let col = c0, row = r0;
  for (let error = dc - dr; ;) {
    if (!open(col, row)) return false;
    if (col === c1 && row === r1) return true;
    if (error > 0) { col += sc; error -= 2 * dr; } else if (error < 0) { row += sr; error += 2 * dc; } else {
      if (!open(col + sc, row) || !open(col, row + sr)) return false;
      col += sc; row += sr; error += 2 * (dc - dr);
    }
  }
}

it('sees along a line exactly when every tile it touches is open, beyond the edge of the map too', () => {
  const map = generateMap(MapType.RustCanyon);
  let seed = 11;
  const roll = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
  let seen = 0;
  for (let i = 0; i < 20000; i++) {
    const [c0, r0] = [roll(map.cols + 4) - 2, roll(map.rows + 4) - 2];
    const [c1, r1] = i % 2 === 0 ? [roll(map.cols + 4) - 2, roll(map.rows + 4) - 2] : [c0 + roll(21) - 10, r0 + roll(21) - 10];
    const clear = hasLineOfSight(c0, r0, c1, r1, map);
    if (clear !== touches(map, c0, r0, c1, r1)) throw new Error(`${c0},${r0} to ${c1},${r1}: ${clear}`);
    if (clear) seen++;
  }
  expect(seen).toBeGreaterThan(1000);
});
