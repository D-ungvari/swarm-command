import { afterEach, describe, expect, it } from 'vitest';
import { Faction, MAX_ENTITIES, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { CLIFF_JUMP } from '../../src/data/cliffJump';
import { UNIT_DEFS } from '../../src/data/units';
import { castAbility, hpCurrent, movePathIndex, posX, posY, resetComponents, vanished } from '../../src/ecs/components';
import { jumping } from '../../src/ecs/jumping';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { isCliffFace } from '../../src/map/Cliffs';
import type { TilePos } from '../../src/map/layouts';
import { generateMap, type MapData } from '../../src/map/MapData';
import { findPath } from '../../src/map/Pathfinder';
import { routeTo } from '../../src/map/Routes';
import { DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;
const length = (from: readonly [number, number], way: ReadonlyArray<readonly [number, number]>): number =>
  way.reduce((sum, [x, y], i) => sum + Math.hypot(x - (i ? way[i - 1][0] : from[0]), y - (i ? way[i - 1][1] : from[1])), 0);

/** A place below the cliff of the main with one of the main right above it, far from the ramp. */
function cliffOf(map: MapData): { low: TilePos; face: TilePos; high: TilePos } {
  for (let row = 8; row < 28; row++) {
    for (let col = 30; col < 45; col++) {
      if (!isCliffFace(map, col, row)) continue;
      const clear = [-7, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7].every((step) => map.walkable[row * map.cols + col + step] === 1);
      if (clear && map.elevation[row * map.cols + col - 3] === 1 && map.elevation[row * map.cols + col + 3] === 0) return { high: { col: col - 7, row }, face: { col, row }, low: { col: col + 7, row } };
    }
  }
  throw new Error('No cliff beside this main');
}

describe('Reapers and cliffs', () => {
  let simulation: Simulation | undefined;
  afterEach(() => { simulation?.dispose(); simulation = undefined; });

  function setUp(layout: number): { map: MapData; world: World; spawn: (type: UnitType, where: TilePos, owner?: Faction) => number; tick: (commands?: GameCommand[]) => void } {
    simulation?.dispose();
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    const world = createWorld();
    const map = generateMap(layout);
    const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    const spawner = new Spawner(world, map, resources);
    const spawnUnit = (kind: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(kind, owner, x, y);
    let time = 0;
    return {
      map, world,
      spawn: (type, where, owner = Faction.Terran) => spawnUnit(type, owner, at(where.col), at(where.row)),
      tick: (commands = []) => {
        time += STEP;
        simulation!.step({
          dt: STEP, gameTime: time, commands, viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
          spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: () => 0, clearEntity: (eid) => { vanished[eid] = 1; },
        });
      },
    };
  }
  const tileUnder = (map: MapData, eid: number): number => Math.floor(posY[eid] / TILE_SIZE) * map.cols + Math.floor(posX[eid] / TILE_SIZE);
  const near = (eid: number, spot: TilePos, tiles: number): boolean => Math.hypot(posX[eid] - at(spot.col), posY[eid] - at(spot.row)) <= tiles * TILE_SIZE;

  for (const layout of [0, 1, 4]) {
    for (const type of [CommandType.Move, CommandType.AttackMove, CommandType.Patrol]) {
      it(`go straight up into a main and back down again (map ${layout}, order ${type})`, () => {
        const { map, spawn, tick } = setUp(layout);
        const { low, high } = cliffOf(map);
        const reaper = spawn(UnitType.Reaper, low);
        tick();
        const direct = 14 / UNIT_DEFS[UnitType.Reaper]!.speed;
        for (const goal of [high, low]) {
          tick([{ type, wx: at(goal.col), wy: at(goal.row), units: [reaper] }]);
          let ticks = 1, jumps = 0, before = false;
          // Nothing but a jump takes it over ground where nobody walks
          for (; ticks < 600 && !near(reaper, goal, 0.6); ticks++) {
            tick();
            if (jumping(reaper) && !before) jumps++;
            before = jumping(reaper);
            if (!before) expect(map.walkable[tileUnder(map, reaper)]).toBe(1);
          }
          expect(jumps).toBe(1);
          expect(ticks / 60).toBeLessThan(direct + 0.7);
        }
      });
    }
  }

  it('takes Blizzard\'s times for a jump, up and down, and lands even when told to stop', () => {
    const { map, spawn, tick } = setUp(0);
    const { low, high } = cliffOf(map);
    const reaper = spawn(UnitType.Reaper, low);
    tick();
    for (const goal of [high, low]) {
      tick([{ type: CommandType.Move, wx: at(goal.col), wy: at(goal.row), units: [reaper] }]);
      for (let i = 0; i < 300 && !jumping(reaper); i++) tick();
      expect(jumping(reaper)).toBe(true);
      const startX = posX[reaper];
      let ticks = 1;
      for (; jumping(reaper); ticks++) tick(ticks === 12 ? [{ type: CommandType.Stop, units: [reaper] }] : []);
      const seconds = (ticks - 1) / 60;
      const arc = Math.hypot((posX[reaper] - startX) / TILE_SIZE, 2 * CLIFF_JUMP.clearance + CLIFF_JUMP.level);
      expect(seconds).toBeCloseTo((0.05 + 0.075 + 0.08) / 1.4 + arc / 9.8, 1);
      expect(map.walkable[tileUnder(map, reaper)]).toBe(1);
      expect(map.elevation[tileUnder(map, reaper)]).toBe(goal === high ? 1 : 0);
      const [x, y] = [posX[reaper], posY[reaper]];
      for (let i = 0; i < 60; i++) tick();
      expect([posX[reaper], posY[reaper], movePathIndex[reaper]]).toEqual([x, y, -1]);
    }
  });

  it('leaves the walkers of a mixed group their ramp', () => {
    const { map, spawn, tick, world } = setUp(0);
    const { low, high } = cliffOf(map);
    const reapers = [0, 1, 2].map((i) => spawn(UnitType.Reaper, { col: low.col, row: low.row - 1 + i }));
    const marines = [0, 1, 2].map((i) => spawn(UnitType.Marine, { col: low.col + 1, row: low.row - 1 + i }));
    const all = [...reapers, ...marines];
    tick();
    tick([{ type: CommandType.Move, wx: at(high.col), wy: at(high.row), units: all }]);
    for (let i = 0; i < 60 * 45 && all.some((eid) => unitOrders(world).active(eid)); i++) {
      tick();
      for (const eid of marines) { expect(jumping(eid)).toBe(false); expect(isCliffFace(map, tileUnder(map, eid) % map.cols, Math.floor(tileUnder(map, eid) / map.cols))).toBe(false); }
      if (i === 60 * 5) { for (const eid of reapers) expect(near(eid, high, 3)).toBe(true); for (const eid of marines) expect(near(eid, high, 8)).toBe(false); }
    }
    for (const eid of all) { expect(near(eid, high, 4)).toBe(true); expect(map.elevation[tileUnder(map, eid)]).toBe(1); }
  });

  it('stands beside the cliff when sent onto it', () => {
    const { map, spawn, tick, world } = setUp(0);
    const { low, face, high } = cliffOf(map);
    for (const start of [low, high]) {
      const reaper = spawn(UnitType.Reaper, start);
      tick();
      tick([{ type: CommandType.Move, wx: at(face.col), wy: at(face.row), units: [reaper] }]);
      for (let i = 0; i < 240; i++) tick();
      expect(unitOrders(world).active(reaper)).toBeFalsy();
      expect(near(reaper, face, 2)).toBe(true);
      expect(map.walkable[tileUnder(map, reaper)]).toBe(1);
      hpCurrent[reaper] = 0;
      tick();
    }
  });

  it('goes after an enemy over the edge and holds its fire in the air', () => {
    const { map, spawn, tick } = setUp(0);
    const { low, high } = cliffOf(map);
    const reaper = spawn(UnitType.Reaper, low);
    // Somebody up there sees it
    spawn(UnitType.Medivac, high);
    const prey = spawn(UnitType.Drone, { col: high.col - 4, row: high.row }, Faction.Zerg);
    tick();
    tick([{ type: CommandType.AttackMove, wx: posX[prey], wy: posY[prey], targetEid: prey, units: [reaper] }]);
    const full = hpCurrent[prey];
    let flew = false;
    for (let i = 0; i < 400 && hpCurrent[prey] > 0; i++) {
      const health = hpCurrent[prey];
      const air = jumping(reaper);
      tick();
      if (air && jumping(reaper)) { flew = true; expect(hpCurrent[prey]).toBe(health); expect(castAbility[reaper]).toBe(0); }
    }
    expect(flew).toBe(true);
    // It runs once it is hit, so how long it lives is another matter
    expect(hpCurrent[prey]).toBeLessThan(full);
  });

  it('is never given the way of a walker', () => {
    for (const layout of [0, 1, 2, 3, 4, 5]) {
      const { map, spawn } = setUp(layout);
      const { low, high } = cliffOf(map);
      const reaper = spawn(UnitType.Reaper, low), marine = spawn(UnitType.Marine, low);
      const from = [at(low.col), at(low.row)] as const;
      const way = (eid: number): number => length(from, routeTo(eid, at(high.col), at(high.row), map));
      expect(way(reaper)).toBeLessThan(16 * TILE_SIZE);
      expect(way(marine)).toBeGreaterThan(way(reaper) * 1.5);
    }
  });

  it('crosses neither the wall of the map, water, rocks, minerals nor structures', () => {
    for (const layout of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const map = generateMap(layout);
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (!isCliffFace(map, col, row)) continue;
          expect(Math.min(col, row, map.cols - 1 - col, map.rows - 1 - row)).toBeGreaterThanOrEqual(3);
          expect(map.walkable[row * map.cols + col]).toBe(0);
        }
      }
      // A way never ends on a cliff, and leads over nothing else that is closed
      let seed = 5 + layout;
      const roll = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
      for (let trip = 0; trip < 60; trip++) {
        let col = roll(map.cols), row = roll(map.rows);
        if (map.walkable[row * map.cols + col] !== 1) continue;
        const way = findPath(map, col, row, roll(map.cols), roll(map.rows), true);
        for (const [nextCol, nextRow] of way) {
          const steps = Math.max(Math.abs(nextCol - col), Math.abs(nextRow - row)) * 4;
          for (let i = 0; i <= steps; i++) {
            const c = Math.round(col + (nextCol - col) * i / steps), r = Math.round(row + (nextRow - row) * i / steps);
            expect(map.walkable[r * map.cols + c] === 1 || isCliffFace(map, c, r)).toBe(true);
          }
          col = nextCol;
          row = nextRow;
        }
        if (way.length > 0) expect(map.walkable[row * map.cols + col]).toBe(1);
      }
    }
  });
});
