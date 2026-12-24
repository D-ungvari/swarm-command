import { describe, it, expect } from 'vitest';
import { generateMap, getElevation, playerStart } from '../../src/map/MapData';

// const enums are erased at compile time — use raw values
const MAP_COLS = 128;
const MAP_ROWS = 128;
const MapType_Plains = 0;
const TileType_Water = 5;
const TileType_Ramp = 3;

describe('Elevation system — MapData', () => {
  describe('generateMap() elevation array', () => {
    it('returns MapData with elevation of correct length', () => {
      const map = generateMap(MapType_Plains);
      expect(map.elevation).toBeInstanceOf(Uint8Array);
      expect(map.elevation.length).toBe(MAP_COLS * MAP_ROWS);
    });
  });

  describe('Plains map base elevation', () => {
    it('tiles inside a main base area have elevation=1', () => {
      const map = generateMap(MapType_Plains);
      const start = playerStart(map);
      expect(getElevation(map, start.col, start.row)).toBe(1);
      expect(getElevation(map, start.col - 5, start.row - 5)).toBe(1);
    });

    it('walkable ramp tiles have elevation=2', () => {
      const map = generateMap(MapType_Plains);
      let ramps = 0;
      for (let i = 0; i < map.tiles.length; i++) {
        if (map.tiles[i] !== TileType_Ramp) continue;
        ramps++;
        expect(map.elevation[i]).toBe(2);
        expect(map.walkable[i]).toBe(1);
      }
      expect(ramps).toBeGreaterThan(0);
    });

    it('tiles outside all bases have elevation=0', () => {
      const map = generateMap(MapType_Plains);
      // the middle of the map is open low ground
      expect(getElevation(map, 64, 64)).toBe(0);
    });
  });

  describe('getElevation() out-of-bounds', () => {
    it('returns 0 for negative col', () => {
      const map = generateMap(MapType_Plains);
      expect(getElevation(map, -1, 10)).toBe(0);
    });

    it('returns 0 for negative row', () => {
      const map = generateMap(MapType_Plains);
      expect(getElevation(map, 10, -1)).toBe(0);
    });

    it('returns 0 for col >= MAP_COLS', () => {
      const map = generateMap(MapType_Plains);
      expect(getElevation(map, MAP_COLS, 10)).toBe(0);
      expect(getElevation(map, MAP_COLS + 50, 10)).toBe(0);
    });

    it('returns 0 for row >= MAP_ROWS', () => {
      const map = generateMap(MapType_Plains);
      expect(getElevation(map, 10, MAP_ROWS)).toBe(0);
      expect(getElevation(map, 10, MAP_ROWS + 50)).toBe(0);
    });
  });

  describe('Water tiles always have elevation=0', () => {
    it('border water tiles have elevation=0', () => {
      const map = generateMap(MapType_Plains);
      // Border walls are water tiles (row=0, col=0, etc.)
      // Row 0 is all water
      for (let c = 0; c < MAP_COLS; c++) {
        const idx = 0 * MAP_COLS + c;
        if (map.tiles[idx] === TileType_Water) {
          expect(map.elevation[idx]).toBe(0);
        }
      }
      // Col 0 is all water
      for (let r = 0; r < MAP_ROWS; r++) {
        const idx = r * MAP_COLS + 0;
        if (map.tiles[idx] === TileType_Water) {
          expect(map.elevation[idx]).toBe(0);
        }
      }
    });

    it('no water tile anywhere on the map has non-zero elevation', () => {
      const map = generateMap(MapType_Plains);
      for (let i = 0; i < map.tiles.length; i++) {
        if (map.tiles[i] === TileType_Water) {
          expect(map.elevation[i]).toBe(0);
        }
      }
    });
  });
});
