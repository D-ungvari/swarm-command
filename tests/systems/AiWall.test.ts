import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { depotLowered, hpCurrent, posX, posY, resetComponents } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { enemyStart, generateMap, playerStart, SKIRMISH_MAPS, type MapData, type MapType } from '../../src/map/MapData';
import { findPath } from '../../src/map/Pathfinder';
import { CommandType } from '../../src/input/CommandQueue';
import { giveOrder } from '../../src/simulation/AiOrders';
import { unitOrders } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { keepWall, wallParts, wallSite, type WallPart } from '../../src/systems/AiWall';
import { addonProblem, canPlace } from '../../src/systems/Construction';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;
const isDepot = (part: WallPart): boolean => part.type === BuildingType.SupplyDepot;

let world: World;
let map: MapData;
let simulation: Simulation | undefined;
let spawner: Spawner;
let time = 0;
let minerals = 0;
/** Whether the computer works its gate. */
let guarded = true;

function start(type: number, side: 0 | 1): readonly WallPart[] {
  world = createWorld();
  map = generateMap(type as MapType);
  const pool = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
  const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
  simulation = new Simulation({ world, map, resources });
  spawner = new Spawner(world, map, resources);
  time = 0;
  minerals = 0;
  guarded = true;
  const hall = (side === 0 ? playerStart : enemyStart)(map);
  spawner.spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, hall.col, hall.row);
  return wallParts(map, side);
}

afterEach(() => {
  simulation?.dispose();
  simulation = undefined;
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

/** Play on while the computer keeps its gate. */
function play(seconds: number): void {
  const spawn = (type: number, side: number, x: number, y: number): number => spawner.spawnUnitAt(type, side, x, y);
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    time += STEP;
    simulation!.step({
      dt: STEP, gameTime: time, commands: [], viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: () => {}, spawnBuilding: (type, side, col, row) => spawner.spawnBuilding(type, side, col, row),
      afterDeath: () => { if (guarded) keepWall(world, map, Faction.Terran, time, minerals); },
    });
  }
}

const build = ({ type, col, row }: WallPart): number => spawner.spawnCompletedBuilding(type, Faction.Terran, col, row);
/** The foot of the main ramp. */
const foot = (side: 0 | 1): [number, number] => side === 0 ? [31, 41] : [96, 86];

/** Whether somebody `wide` tiles across gets from the foot of the ramp into the main. */
function opens(side: 0 | 1, wide = 1): boolean {
  const hall = (side === 0 ? playerStart : enemyStart)(map);
  const goal: [number, number] = [hall.col + (side === 0 ? 5 : -5), hall.row + (side === 0 ? 5 : -5)];
  if (wide === 1) return findPath(map, ...foot(side), ...goal).at(-1)?.join() === goal.join();
  const free = (col: number, row: number): boolean => {
    for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) if (map.walkable[(row + r) * map.cols + col + c] !== 1) return false;
    return true;
  };
  const seen = new Set<string>([foot(side).join()]);
  const queue = [foot(side)];
  for (const [col, row] of queue) {
    if (Math.abs(col - goal[0]) < 2 && Math.abs(row - goal[1]) < 2) return true;
    for (const next of [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]] as Array<[number, number]>) {
      if (seen.has(next.join()) || !free(...next)) continue;
      seen.add(next.join());
      queue.push(next);
    }
  }
  return false;
}

const WALLED = SKIRMISH_MAPS.filter(({ type }) => wallParts(generateMap(type), 0).length > 0).flatMap(({ name, type }) => [[name, type, 0], [name, type, 1]] as Array<[string, MapType, 0 | 1]>);

describe('a shut gate of the own side', () => {
  /** The wall stands and nobody works the gate. */
  const sent = (type: CommandType): { gate: number; marine: number } => {
    const parts = start(1, 0);
    const built = parts.map(build);
    guarded = false;
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(24), at(26));
    giveOrder(world, { type, units: [marine], wx: at(31), wy: at(41), targetEid: 0 });
    return { gate: built[parts.findIndex(isDepot)], marine };
  };

  it.each([CommandType.Move, CommandType.AttackMove])('is where a unit waits with its order until it opens (%i)', (type) => {
    const { gate, marine } = sent(type);
    play(8);
    expect(unitOrders(world).active(marine)).toBeTruthy();
    expect(Math.hypot(posX[marine] - posX[gate], posY[marine] - posY[gate])).toBeLessThan(2.5 * TILE_SIZE);
    giveOrder(world, { type: CommandType.DepotLower, units: [gate] });
    play(6);
    expect(Math.hypot(posX[marine] - at(31), posY[marine] - at(41))).toBeLessThan(TILE_SIZE);
    expect(unitOrders(world).active(marine)).toBeFalsy();
  });

  it('holds up a whole group that is sent off together, which goes on once it opens', () => {
    const { gate, marine } = sent(CommandType.Move);
    const group = [marine];
    for (let i = 0; i < 5; i++) group.push(spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, posX[marine] + (i % 3) * TILE_SIZE, posY[marine] - TILE_SIZE * (i < 3 ? 1 : 2)));
    giveOrder(world, { type: CommandType.Move, units: group, wx: at(31), wy: at(41), targetEid: 0 });
    play(8);
    for (const eid of group) {
      expect(unitOrders(world).active(eid)).toBeTruthy();
      expect(Math.hypot(posX[eid] - posX[gate], posY[eid] - posY[gate])).toBeLessThan(4 * TILE_SIZE);
    }
    giveOrder(world, { type: CommandType.DepotLower, units: [gate] });
    play(8);
    for (const eid of group) expect(Math.hypot(posX[eid] - at(31), posY[eid] - at(41))).toBeLessThan(4 * TILE_SIZE);
  });

  it('is no reason to wait for a Zergling, whose order ends at the wall', () => {
    start(1, 0).forEach(build);
    guarded = false;
    const zergling = spawner.spawnUnitAt(UnitType.Zergling, Faction.Zerg, at(31), at(41));
    giveOrder(world, { type: CommandType.Move, units: [zergling], wx: at(24), wy: at(26), targetEid: 0 });
    play(8);
    expect(unitOrders(world).active(zergling)).toBeFalsy();
  });
});

describe('the wall of the computer', () => {
  it('is planned on every map with a ramp of five tiles', () => { start(0, 0); expect(WALLED).toHaveLength(10); });

  it.each(WALLED)('on %s (map %i, start %i) shuts the ramp, opens two tiles wide and leaves room for the add-on', (_name, type, side) => {
    const parts = start(type, side);
    const built = parts.map((part) => {
      expect(canPlace(map, Faction.Terran, part.type, part.col, part.row), `${part.type} at ${part.col},${part.row}`).toBe(true);
      return build(part);
    });
    expect(opens(side)).toBe(false);
    for (const part of parts) if (!isDepot(part)) expect(addonProblem(map, part.col, part.row)).toBeNull();
    play(0.5);
    parts.forEach((part, i) => { if (isDepot(part)) expect(depotLowered[built[i]]).toBe(1); });
    expect(opens(side, 2)).toBe(true);
  });

  it('gives each kind of structure its site, and the last one only once a gate can open', () => {
    const [barracks, first, second] = start(0, 0);
    const site = (type: BuildingType, underWay: WallPart[] = []): unknown => wallSite(world, map, Faction.Terran, type, 60, underWay);
    const spot = ({ col, row }: WallPart): unknown => ({ col, row });
    expect(site(BuildingType.EngineeringBay)).toBeNull();
    expect(site(BuildingType.SupplyDepot)).toEqual(spot(first));
    expect(site(BuildingType.SupplyDepot, [first])).toEqual(spot(second));
    expect(site(BuildingType.SupplyDepot, [barracks, first])).toBeNull();
    build(first);
    expect(site(BuildingType.SupplyDepot, [barracks])).toEqual(spot(second));
    expect(site(BuildingType.Barracks)).toEqual(spot(barracks));
    expect(wallSite(world, map, Faction.Zerg, BuildingType.SupplyDepot, 60, [])).toBeNull();
    expect(wallSite(world, map, Faction.Terran, BuildingType.SupplyDepot, 600, [])).toBeNull();
  });

  it('has the first builder at the ramp when the money is there', () => {
    const [, first] = start(0, 0);
    const scv = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(20), at(21));
    play(1);
    expect(posX[scv]).toBe(at(20));
    minerals = 60;
    play(5);
    expect(Math.hypot(posX[scv] - first.col * TILE_SIZE, posY[scv] - first.row * TILE_SIZE)).toBeLessThan(TILE_SIZE);
  });

  it('shuts when Zerglings come and opens once they are gone', () => {
    const [barracks, first, second] = start(0, 0);
    build(barracks);
    const gates = [build(first), build(second)];
    const down = (): number[] => gates.map((eid) => depotLowered[eid]);
    play(0.5);
    expect(down()).toEqual([1, 1]);
    const zerglings = [0, 1, 2, 3].map((i) => spawner.spawnUnitAt(UnitType.Zergling, Faction.Zerg, at(30 + i), at(39)));
    play(0.5);
    expect(down()).toEqual([0, 0]);
    expect(opens(0)).toBe(false);
    for (const eid of zerglings) hpCurrent[eid] = 0;
    play(3);
    expect(down()).toEqual([1, 1]);
  });

  it('stops Zerglings that already had their way up the ramp', () => {
    const parts = start(1, 0);
    parts.forEach(build);
    play(0.5);
    const zergling = spawner.spawnUnitAt(UnitType.Zergling, Faction.Zerg, at(35), at(41));
    const { col, row } = playerStart(map);
    giveOrder(world, { type: CommandType.Move, units: [zergling], wx: at(col + 5), wy: at(row + 5), targetEid: 0 });
    play(4);
    expect(posY[zergling]).toBeGreaterThan(31 * TILE_SIZE);
    expect(posY[zergling]).toBeLessThan(36 * TILE_SIZE);
  });

  it('opens for its own while no Zerg is near enough to slip in, and shuts behind them', () => {
    const parts = start(1, 0);
    const built = parts.map(build);
    const gate = built[parts.findIndex(isDepot)];
    spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(30), at(39));
    play(0.5);
    expect(depotLowered[gate]).toBe(0);
    const scv = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(26), at(27));
    giveOrder(world, { type: CommandType.Move, units: [scv], wx: at(36), wy: at(38), targetEid: 0 });
    play(5);
    expect(posY[scv]).toBeGreaterThan(33 * TILE_SIZE);
    expect(depotLowered[gate]).toBe(0);
  });

  it('stays open for its own troops before it, and for those behind it that are strong enough to go out', () => {
    const parts = start(0, 0);
    const [, gate] = parts.map(build);
    play(0.5);
    spawner.spawnUnitAt(UnitType.Zergling, Faction.Zerg, at(31), at(39));
    const outside = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(32), at(38));
    play(0.3);
    expect(depotLowered[gate]).toBe(1);
    hpCurrent[outside] = 0;
    play(0.4);
    expect(depotLowered[gate]).toBe(0);
    for (let i = 0; i < 3; i++) spawner.spawnUnitAt(UnitType.Marauder, Faction.Terran, at(29 + i), at(27));
    play(2.5);
    expect(depotLowered[gate]).toBe(1);
  });
});
