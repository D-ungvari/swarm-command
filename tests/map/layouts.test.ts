import { describe, expect, it } from 'vitest';
import { BuildingType, Faction, TileType } from '../../src/constants';
import { enemyStart, generateMap, getResourceTiles, isGeyserMiddle, isOpenGeyser, markBuildingTiles, playerStart, SKIRMISH_MAPS, type MapData, type MapType } from '../../src/map/MapData';
import { mirrorTile } from '../../src/map/layouts';
import { canPlace } from '../../src/systems/Construction';

const GROUND = 0;
const MINERALS = 1;
const GAS = 2;

function reachable(map: MapData, from: { col: number; row: number }): Uint8Array {
  const seen = new Uint8Array(map.tiles.length);
  const stack = [from.row * map.cols + from.col];
  seen[stack[0]] = 1;
  while (stack.length > 0) {
    const i = stack.pop()!;
    for (const n of [i - 1, i + 1, i - map.cols, i + map.cols]) {
      if (n < 0 || n >= seen.length || seen[n] || map.walkable[n] !== 1) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return seen;
}

describe.each(SKIRMISH_MAPS.map((entry) => [entry.name, entry.type] as const))('%s', (_name, type) => {
  const map = generateMap(type as MapType);
  const sites = [...map.bases!, ...map.bases!.map(mirrorTile)];

  it('is identical for both sides', () => {
    for (let i = 0; i < map.tiles.length; i++) {
      expect(map.tiles[i]).toBe(map.tiles[map.tiles.length - 1 - i]);
      expect(map.elevation[i]).toBe(map.elevation[map.tiles.length - 1 - i]);
    }
  });

  it('connects both starts and every expansion by ground', () => {
    const seen = reachable(map, playerStart(map));
    for (const site of [enemyStart(map), ...sites]) expect(seen[site.row * map.cols + site.col], JSON.stringify(site)).toBe(1);
  });

  it('gives every base 8 mineral fields of two tiles, 2 geysers and room for a town hall', () => {
    const fields = getResourceTiles(map).filter((tile) => tile.type === TileType.Minerals);
    for (const { col, row } of sites) {
      let minerals = 0;
      let gas = 0;
      const geysers: string[] = [];
      for (let r = row - 9; r <= row + 9; r++) {
        for (let c = col - 9; c <= col + 9; c++) {
          const tile = map.tiles[r * map.cols + c];
          if (tile === MINERALS) minerals++;
          if (tile === GAS) gas++;
          if (isGeyserMiddle(map, c, r)) {
            geysers.push(`${c},${r}`);
            expect(isOpenGeyser(map, c, r)).toBe(true);
            // The nearest a hall may stand to a geyser in StarCraft II, and every base uses it
            expect(Math.max(Math.abs(c - col), Math.abs(r - row))).toBe(7);
          }
          if (Math.abs(c - col) <= 3 && Math.abs(r - row) <= 3) expect(tile, `${col},${row} blocked at ${c},${r}`).toBe(GROUND);
        }
      }
      expect(minerals, `${col},${row}`).toBe(16);
      // Free tiles between the hall and each field: three, the nearest a hall may stand, and four at the two that stand back
      const free = fields.map((field) => ({ dc: Math.min(Math.abs(field.col - col), Math.abs(field.col - 1 - col)), dr: Math.abs(field.row - row) }))
        .filter(({ dc, dr }) => dc < 10 && dr < 10).map(({ dc, dr }) => Math.max(dc, dr) - 3).sort();
      expect(free, `${col},${row}`).toEqual([3, 3, 3, 3, 3, 3, 4, 4]);
      expect(gas, `${col},${row}`).toBe(18);
      expect(geysers, `${col},${row}`).toHaveLength(2);
      expect(canPlace(map, Faction.Terran, BuildingType.CommandCenter, col, row), `hall at ${col},${row}`).toBe(true);
    }
  });

  it('keeps the main on high ground, reachable only over ramps', () => {
    const start = playerStart(map);
    expect(map.elevation[start.row * map.cols + start.col]).toBe(1);
    for (let i = map.cols; i < map.tiles.length - map.cols; i++) {
      if (map.elevation[i] !== 1 || map.walkable[i] !== 1) continue;
      for (const n of [i - 1, i + 1, i - map.cols, i + map.cols]) {
        expect(map.elevation[n] === 0 && map.walkable[n] === 1).toBe(false);
      }
    }
  });
});
