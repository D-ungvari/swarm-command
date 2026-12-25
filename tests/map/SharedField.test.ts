import { beforeEach, describe, expect, it } from 'vitest';
import { findNearestWalkableTile, generateMap, type MapData, SKIRMISH_MAPS } from '../../src/map/MapData';
import { findPath, hasLineOfSight } from '../../src/map/Pathfinder';
import { asGroup, groupPath, isRough, mayGoOn, nextTick } from '../../src/map/SharedField';

type Tile = [number, number];
const length = (from: Tile, path: Tile[]): number => {
  let sum = 0, [col, row] = from;
  for (const [c, r] of path) { sum += Math.hypot(c - col, r - row); [col, row] = [c, r]; }
  return sum;
};
/** Numbers that are the same every time. */
const dice = (seed: number) => (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
const tileOf = (map: MapData, [col, row]: Tile): number => row * map.cols + col;

/** Forty units that stand together, each with its own spot around the goal, as an order gives them. */
function troop(map: MapData, roll: (n: number) => number): { goal: Tile; ways: Array<[Tile, Tile]> } | null {
  const near = (col: number, row: number): Tile => { const tile = findNearestWalkableTile(map, col, row, { col: 64, row: 64 })!; return [tile.col, tile.row]; };
  const [fromCol, fromRow] = [roll(100) + 14, roll(100) + 14];
  const goal = near(roll(100) + 14, roll(100) + 14);
  const units: Tile[] = [];
  for (let i = 0; i < 400 && units.length < 40; i++) {
    const at: Tile = [fromCol + roll(17) - 8, fromRow + roll(17) - 8];
    if (map.walkable[tileOf(map, at)] === 1) units.push(at);
  }
  if (units.length < 8 || map.walkable[tileOf(map, goal)] !== 1) return null;
  const [midCol, midRow] = [0, 1].map((k) => units.reduce((sum, at) => sum + at[k], 0) / units.length);
  return { goal, ways: units.map((from) => {
    const scale = Math.min(1, 4 / Math.max(0.01, Math.hypot(from[0] - midCol, from[1] - midRow)));
    return [from, near(Math.floor(goal[0] + 0.5 + (from[0] - midCol) * scale), Math.floor(goal[1] + 0.5 + (from[1] - midRow) * scale))];
  }) };
}

describe('the way of a group', () => {
  beforeEach(nextTick);

  /** Lengths compared with searches that know nothing of each other. */
  function compare(trips: number, tickPerUnit: boolean): { mean: number; long: number; worst: number; rough: number } {
    let sum = 0, long = 0, worst = 0, rough = 0, count = 0;
    for (const { type } of SKIRMISH_MAPS) {
      const map = generateMap(type);
      const roll = dice(17 + type);
      for (let trip = 0; trip < trips; trip++) {
        const group = troop(map, roll);
        if (!group) continue;
        nextTick();
        asGroup(map, tileOf(map, group.goal), () => {
          for (const [from, to] of group.ways) {
            if (tickPerUnit) nextTick();
            const own = findPath(map, ...from, ...to);
            const path = groupPath(map, ...from, ...to, 0);
            if (!path || own.length === 0) continue;
            let at = from;
            for (const next of path) { expect(hasLineOfSight(...at, ...next, map)).toBe(true); at = next; }
            expect(at).toEqual(own.at(-1));
            const more = length(from, path) - length(from, own);
            sum += more;
            worst = Math.max(worst, more);
            if (more > 1.5) long++;
            if (isRough()) rough++;
            count++;
          }
        });
      }
    }
    return { mean: sum / count, long: long / count, worst, rough: rough / count };
  }

  it('is as short for every unit as a search of its own', () => {
    const { mean, long, worst, rough } = compare(12, true);
    expect(rough).toBe(0);
    expect(mean).toBeLessThan(0.05);
    expect(long).toBeLessThan(0.01);
    expect(worst).toBeLessThan(4);
  });

  it('is no visible detour either for those who set off before they had a search of their own', () => {
    const { mean, long, worst, rough } = compare(12, false);
    expect(rough).toBeGreaterThan(0);
    expect(mean).toBeLessThan(0.1);
    expect(long).toBeLessThan(0.02);
    expect(worst).toBeLessThan(8);
  });

  it('takes those who are shut out as close as they get, and those inside all the way', () => {
    const map = generateMap(SKIRMISH_MAPS[0].type);
    map.walkable.fill(1);
    for (let row = 0; row < map.rows; row++) for (let col = 0; col < map.cols; col++) if (Math.max(Math.abs(col - 60), Math.abs(row - 60)) === 8) map.walkable[tileOf(map, [col, row])] = 0;
    asGroup(map, tileOf(map, [60, 60]), () => {
      for (let i = 0; i < 20; i++) {
        const outside = groupPath(map, 20 + i, 30, 58 + (i % 5), 60, 0)!.at(-1)!;
        expect(Math.hypot(outside[0] - 60, outside[1] - 60)).toBeLessThan(14);
        expect(groupPath(map, 54 + (i % 12), 55, 58 + (i % 5), 60, 0)!.at(-1)).toEqual([58 + (i % 5), 60]);
      }
    });
    // Outside a group there is nothing to share
    expect(groupPath(map, 20, 30, 58, 60, 0)).toBeNull();
  });

  it('sees at the next order what has been built or pulled down in between', () => {
    const map = generateMap(SKIRMISH_MAPS[0].type);
    map.walkable.fill(1);
    const go = (): Tile[] => { let way: Tile[] = []; asGroup(map, tileOf(map, [60, 60]), () => { way = groupPath(map, 20, 60, 60, 60, 0)!; }); return way; };
    expect(go()).toEqual([[60, 60]]);
    for (let row = 50; row < 71; row++) map.walkable[tileOf(map, [40, row])] = 0;
    const around = go();
    expect(length([20, 60], around)).toBeGreaterThan(44);
    for (let row = 50; row < 71; row++) map.walkable[tileOf(map, [40, row])] = 1;
    expect(go()).toEqual([[60, 60]]);
  });

  it('counts its work, not the time: the same units search in the same tick every time', () => {
    const run = (): string => {
      const map = generateMap(SKIRMISH_MAPS[2].type);
      const roll = dice(5);
      nextTick();
      let marks = '';
      for (let i = 0; i < 6; i++) {
        const group = troop(map, roll);
        if (group) asGroup(map, tileOf(map, group.goal), () => { for (const [from, to] of group.ways) { groupPath(map, ...from, ...to, 0); marks += isRough() ? 'r' : mayGoOn() ? 's' : 'l'; } });
      }
      return marks;
    };
    const once = run();
    expect(once).toContain('r');
    expect(run()).toBe(once);
  });
});
