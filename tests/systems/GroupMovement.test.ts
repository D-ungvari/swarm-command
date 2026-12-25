import { afterEach, describe, expect, it } from 'vitest';
import { Faction, MAX_ENTITIES, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { getPathWaypoint, movePathIndex, posX, posY, resetComponents, vanished, velX, velY } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { generateMap, type MapData } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

interface Walk {
  /** Ticks until every unit walks towards the second goal. */
  turn: number;
  /** Seconds until nobody has an order left. */
  arrival: number;
  /** Tiles from the clicked spot, and from the unit's own place in the group, at most. */
  fromSpot: number;
  fromPlace: number;
  /** Tiles that anybody moved in the ten seconds after the group came to rest, and the longest way it made in them. */
  shifted: number;
  wandered: number;
}

/** What a player feels: 12 Marines and 24 Zerglings, sent off and called elsewhere a moment later. */
describe('a group under orders', () => {
  let simulation: Simulation | undefined;
  afterEach(() => { simulation?.dispose(); simulation = undefined; });

  function walk(first: readonly [number, number], second: readonly [number, number], type: CommandType, build: (map: MapData) => void): Walk {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    const world: World = createWorld();
    const map = generateMap(0);
    map.walkable.fill(1);
    build(map);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    const spawner = new Spawner(world, map, resources);
    const group = [
      ...Array.from({ length: 12 }, (_, i) => spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(38 + (i % 4)), at(38 + Math.floor(i / 4)))),
      ...Array.from({ length: 24 }, (_, i) => spawner.spawnUnitAt(UnitType.Zergling, Faction.Terran, at(36 + (i % 8)), at(41 + Math.floor(i / 8)))),
    ];
    let time = 0;
    const tick = (commands: GameCommand[] = []): void => {
      time += STEP;
      const spawnUnit = (kind: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(kind, owner, x, y);
      simulation!.step({
        dt: STEP, gameTime: time, commands, viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: () => 0, clearEntity: (eid) => { vanished[eid] = 1; },
      });
    };
    for (let i = 0; i < 60; i++) tick();
    tick([{ type, wx: at(first[0]), wy: at(first[1]), units: group }]);
    for (let i = 1; i < 18; i++) tick();

    const spot = { x: at(second[0]), y: at(second[1]) };
    let turn = 0;
    tick([{ type, wx: spot.x, wy: spot.y, units: group }]);
    const place = new Map(group.map((eid) => { const order = unitOrders(world).active(eid)!; return [eid, { x: order.x, y: order.y }] as const; }));
    const heads = (eid: number): boolean => {
      const next = movePathIndex[eid] >= 0 ? getPathWaypoint(eid, movePathIndex[eid]) : null;
      if (!next) return false;
      const dx = next[0] - posX[eid], dy = next[1] - posY[eid];
      return dx * velX[eid] + dy * velY[eid] > 0.8 * Math.hypot(dx, dy) * Math.hypot(velX[eid], velY[eid]) && Math.hypot(velX[eid], velY[eid]) > 1;
    };
    for (turn = 1; turn < 120 && !group.every(heads); turn++) tick();

    let arrival = turn * STEP;
    for (; arrival < 60 && group.some((eid) => unitOrders(world).active(eid)); arrival += STEP) tick();
    const rest = group.map((eid) => [posX[eid], posY[eid]]);
    let previous = rest;
    const way = group.map(() => 0);
    let shifted = 0;
    for (let i = 0; i < 600; i++) {
      tick();
      const now = group.map((eid) => [posX[eid], posY[eid]]);
      for (let k = 0; k < group.length; k++) {
        shifted = Math.max(shifted, Math.hypot(now[k][0] - rest[k][0], now[k][1] - rest[k][1]));
        way[k] += Math.hypot(now[k][0] - previous[k][0], now[k][1] - previous[k][1]);
      }
      previous = now;
    }
    return {
      turn, arrival,
      fromSpot: Math.max(...group.map((eid) => Math.hypot(posX[eid] - spot.x, posY[eid] - spot.y))) / TILE_SIZE,
      fromPlace: Math.max(...group.map((eid) => Math.hypot(posX[eid] - place.get(eid)!.x, posY[eid] - place.get(eid)!.y))) / TILE_SIZE,
      shifted: shifted / TILE_SIZE, wandered: Math.max(...way) / TILE_SIZE,
    };
  }

  /** A wall below the group with an opening three tiles wide. */
  const choke = (map: MapData): void => { for (let col = 0; col < map.cols; col++) if (col < 50 || col > 52) for (const row of [54, 55]) map.walkable[row * map.cols + col] = 0; };
  /** A long wall right of the second goal. */
  const wall = (map: MapData): void => { for (let row = 58; row < 90; row++) map.walkable[row * map.cols + 61] = map.walkable[row * map.cols + 62] = 0; };

  for (const type of [CommandType.Move, CommandType.AttackMove]) {
    const order = type === CommandType.Move ? 'move' : 'attack-move';
    const scenes = [
      ['turns round on open ground', [70, 40], [15, 45], () => { /* open */ }, 6],
      ['through a choke', [70, 40], [51, 75], choke, 6],
      ['to a spot beside a wall', [20, 40], [60, 70], wall, 8],
      ['through a choke to a spot beside a wall', [20, 40], [60, 70], (map: MapData) => { choke(map); wall(map); }, 8],
    ] as const;
    for (const [name, first, second, build, reach] of scenes) {
      it(`${name}: ${order}`, () => {
        const result = walk(first, second, type, build);
        expect(result.turn).toBe(1);
        expect(result.arrival).toBeLessThan(30);
        expect(result.fromSpot).toBeLessThan(reach);
        expect(result.shifted).toBeLessThan(0.5);
      });
    }
  }
});
