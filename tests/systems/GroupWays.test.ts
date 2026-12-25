import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Faction, MAX_ENTITIES, SiegeMode, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { getPathWaypoint, hpCurrent, movePathIndex, pathLengths, posX, posY, resetComponents, siegeMode, vanished, velX, velY } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { CommandType } from '../../src/input/CommandQueue';
import { findNearestWalkableTile, generateMap, type MapData, MapType, tileToWorld } from '../../src/map/MapData';
import { routeTo } from '../../src/map/Routes';
import { giveOrder } from '../../src/simulation/AiOrders';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;
vi.setConfig({ testTimeout: 120_000 });

describe('an order to 200 units at once', () => {
  let world: World;
  let map: MapData;
  let simulation: Simulation;
  let spawner: Spawner;
  let time: number;

  function setUp(): void {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    world = createWorld();
    map = generateMap(MapType.RustCanyon);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    spawner = new Spawner(world, map, resources);
    seedRng(5);
    time = 0;
  }
  beforeEach(setUp);
  afterEach(() => { simulation.dispose(); });

  function run(ticks: number, watch?: () => void): void {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
    for (let i = 0; i < ticks; i++) {
      time += STEP;
      simulation.step({
        dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: () => 0, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
      });
      watch?.();
    }
  }
  const TYPES = [UnitType.Marine, UnitType.Marauder, UnitType.Hellion, UnitType.SiegeTank];
  const army = (count: number, col: number, row: number): number[] => Array.from({ length: count }, (_, i) => {
    const tile = findNearestWalkableTile(map, col + (i % 16) - 8, row + Math.floor(i / 16) - 6)!;
    const at = tileToWorld(tile.col, tile.row);
    return spawner.spawnUnitAt(TYPES[i % 4], Faction.Terran, at.x, at.y);
  });
  const order = (units: number[], col: number, row: number): void => { const at = tileToWorld(col, row); giveOrder(world, { type: CommandType.Move, units, wx: at.x, wy: at.y }); };
  const goalOf = (eid: number): [number, number] => getPathWaypoint(eid, pathLengths[eid] - 1)!;
  const lengthOf = (eid: number, way: Array<[number, number]>): number => {
    let sum = 0, x = posX[eid], y = posY[eid];
    for (const [nextX, nextY] of way) { sum += Math.hypot(nextX - x, nextY - y); x = nextX; y = nextY; }
    return sum / TILE_SIZE;
  };
  const wayOf = (eid: number): Array<[number, number]> => Array.from({ length: pathLengths[eid] - movePathIndex[eid] }, (_, i) => getPathWaypoint(eid, movePathIndex[eid] + i)!);

  it.each([[64, 64, 92, 26], [30, 100, 87, 33], [40, 24, 96, 100]])('from %i,%i to %i,%i sets all of them off in the same tick, on ways that suit each', (col, row, toCol, toRow) => {
    const units = army(200, col, row);
    run(60);
    order(units, toCol, toRow);
    run(1);
    expect(units.filter((eid) => velX[eid] === 0 && velY[eid] === 0)).toEqual([]);
    // Whoever gets a better way within the next ticks does not turn around for it. A few are pushed aside in the crowd, as ever
    const heading = units.map((eid) => Math.atan2(velY[eid], velX[eid]));
    const turned = new Set<number>();
    const ends = units.map((eid) => goalOf(eid).join());
    run(20, () => units.forEach((eid, i) => {
      const now = Math.atan2(velY[eid], velX[eid]);
      if (Math.cos(now - heading[i]) < 0.5) turned.add(eid);
      heading[i] = now;
    }));
    expect(turned.size).toBeLessThan(8);
    expect(units.map((eid) => goalOf(eid).join())).toEqual(ends);
    const extra = units.map((eid) => lengthOf(eid, wayOf(eid)) - lengthOf(eid, routeTo(eid, ...goalOf(eid), map)));
    expect(Math.max(...extra)).toBeLessThan(3.5);
    expect(extra.reduce((sum, more) => sum + more, 0) / extra.length).toBeLessThan(0.1);
  });

  it('gives nobody a way to where it was sent before', () => {
    const units = army(200, 30, 100);
    order(units, 87, 33);
    run(1);
    const others = units.slice(150);
    const at = tileToWorld(40, 60);
    for (const eid of others) giveOrder(world, { type: CommandType.Move, units: [eid], wx: at.x, wy: at.y });
    run(20);
    for (const eid of others) expect(Math.hypot(goalOf(eid)[0] - at.x, goalOf(eid)[1] - at.y)).toBeLessThan(2 * TILE_SIZE);
  });

  it('leads nobody into ground that dug-in tanks close, two groups in the same tick included', () => {
    const units = army(120, 40, 64);
    const others = army(60, 90, 64);
    for (let i = 0; i < 8; i++) {
      const tile = findNearestWalkableTile(map, 64, 50 + i * 4)!;
      const at = tileToWorld(tile.col, tile.row);
      siegeMode[spawner.spawnUnitAt(UnitType.SiegeTank, Faction.Terran, at.x, at.y)] = SiegeMode.Sieged;
    }
    run(2);
    order(units, 92, 60);
    order(others, 36, 66);
    const check = (): void => { for (const eid of [...units, ...others]) for (const [x, y] of wayOf(eid)) expect(map.walkable[Math.floor(y / TILE_SIZE) * map.cols + Math.floor(x / TILE_SIZE)]).toBe(1); };
    run(1);
    check();
    expect([...units, ...others].filter((eid) => velX[eid] === 0 && velY[eid] === 0)).toEqual([]);
    run(20);
    check();
  });

  it('comes out the same every time', () => {
    const march = (): string => {
      const units = army(200, 30, 100);
      order(units.slice(0, 160), 87, 33);
      order(units.slice(160), 60, 60);
      run(30);
      order(units, 92, 26);
      run(90);
      return units.map((eid) => `${posX[eid]},${posY[eid]}`).join(' ');
    };
    const once = march();
    simulation.dispose();
    setUp();
    expect(march() === once).toBe(true);
  });
});
