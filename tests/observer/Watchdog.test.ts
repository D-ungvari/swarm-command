import { beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, CommandMode, Faction, MAX_ENTITIES, TILE_SIZE, UnitType, UpgradeType, WorkerState } from '../../src/constants';
import { atkLastTime, buildState, commandMode, hpCurrent, movePathIndex, posX, posY, resetComponents, setPath, stoppedAt, workerState } from '../../src/ecs/components';
import { createWorld } from '../../src/ecs/world';
import { generateMap, type MapData } from '../../src/map/MapData';
import { Watchdog } from '../../src/observer/Watchdog';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { Spawner } from '../../src/simulation/Spawner';

const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;
let spawner: Spawner;
let dog: Watchdog;
const watch = (from: number, to: number, each?: (time: number) => void): void => { for (let t = from; t < to; t += 0.5) { each?.(t); dog.update(t); } };

let map: MapData;

describe('Watchdog', () => {
  beforeEach(() => {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    const pool = () => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    map = generateMap(0);
    map.walkable.fill(1);
    spawner = new Spawner(createWorld(), map, { [Faction.Terran]: pool(), [Faction.Zerg]: pool() });
    configureUnitOrders(spawner.world, DEVELOPMENT_MAX_UNIT_ORDERS);
    dog = new Watchdog(spawner.world, map);
  });

  it('reports a unit that has a route but does not move, once', () => {
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(40), at(40));
    setPath(marine, [[at(60), at(40)]]);
    commandMode[marine] = CommandMode.Move;
    watch(1, 30);
    expect(dog.reports.map(({ kind, eid }) => [kind, eid])).toEqual([['stuck', marine]]);
  });

  it('says nothing about a unit that walks', () => {
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(20), at(40));
    setPath(marine, [[at(110), at(40)]]);
    commandMode[marine] = CommandMode.Move;
    watch(1, 20, () => { posX[marine] += 1.6 * TILE_SIZE; });
    expect(dog.reports).toEqual([]);
  });

  it('tells a unit that was told to stop from one that gave up', () => {
    const halted = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(20), at(40));
    const lost = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(20), at(60));
    for (const eid of [halted, lost]) {
      setPath(eid, [[at(110), posY[eid]]]);
      commandMode[eid] = CommandMode.Move;
      unitOrders(spawner.world).issue(eid, { kind: 'Move', x: at(110), y: posY[eid], target: null }, false);
    }
    watch(1, 12, (t) => {
      if (t < 6) { posX[halted] += 1.6 * TILE_SIZE; posX[lost] += 1.6 * TILE_SIZE; return; }
      if (t > 6) return;
      for (const eid of [halted, lost]) { movePathIndex[eid] = -1; commandMode[eid] = CommandMode.Idle; unitOrders(spawner.world).clear(eid); }
      stoppedAt[halted] = t;
    });
    expect(dog.reports.map(({ kind, eid }) => [kind, eid])).toEqual([['gave-up', lost]]);
  });

  it('does not blame a unit whose way a wall has closed', () => {
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(20), at(40));
    setPath(marine, [[at(110), at(40)]]);
    commandMode[marine] = CommandMode.Move;
    unitOrders(spawner.world).issue(marine, { kind: 'Move', x: at(110), y: at(40), target: null }, false);
    watch(1, 12, (t) => {
      if (t < 6) { posX[marine] += 1.6 * TILE_SIZE; return; }
      if (t > 6) return;
      for (let row = 0; row < map.rows; row++) map.walkable[row * map.cols + 60] = 0;
      movePathIndex[marine] = -1;
      commandMode[marine] = CommandMode.Idle;
      unitOrders(spawner.world).clear(marine);
    });
    expect(dog.reports).toEqual([]);
  });

  it('notices a unit that runs back and forth', () => {
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(40), at(40));
    commandMode[marine] = CommandMode.AttackMove;
    watch(1, 30, (t) => { posX[marine] = at(40) + (Math.round(t * 2) % 2) * TILE_SIZE; });
    expect(dog.tally().get('jitter')).toBe(1);
    // One that shoots in between is in a fight
    const fighter = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(40), at(60));
    commandMode[fighter] = CommandMode.AttackMove;
    watch(30, 60, (t) => { posX[fighter] = at(40) + (Math.round(t * 2) % 2) * TILE_SIZE; if (t % 3 === 0) atkLastTime[fighter] = t; });
    expect(dog.reports.filter(({ eid }) => eid === fighter)).toEqual([]);
    // A Drone that mines on a short way and flees at the end of the window has not been running on the spot
    const drone = spawner.spawnUnitAt(UnitType.Drone, Faction.Zerg, at(80), at(60));
    watch(60, 90, (t) => {
      const mining = t % 6 < 3;
      workerState[drone] = mining ? WorkerState.MovingToResource : WorkerState.Idle;
      commandMode[drone] = mining ? CommandMode.Gather : CommandMode.Move;
      posX[drone] = at(80) + (Math.round(t * 2) % 2) * TILE_SIZE;
    });
    expect(dog.reports.filter(({ eid, kind }) => eid === drone && kind === 'jitter')).toEqual([]);
  });

  it('hears an order that is carried out between two looks', () => {
    const roach = spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(20), at(40));
    const orders = unitOrders(spawner.world);
    orders.issue(roach, { kind: 'AttackMove', x: at(110), y: at(40), target: null }, false);
    commandMode[roach] = CommandMode.AttackMove;
    watch(1, 12, (t) => {
      if (t < 6) posX[roach] += 1.6 * TILE_SIZE;
      if (t !== 6) return;
      // Called to where it already is: done at once
      orders.issue(roach, { kind: 'AttackMove', x: posX[roach], y: posY[roach], target: null }, false);
      orders.clear(roach);
      commandMode[roach] = CommandMode.Idle;
    });
    expect(dog.reports).toEqual([]);
  });

  it('notices a unit that is sent back and forth, and not one that is sent on', () => {
    const torn = spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(40), at(40));
    const busy = spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(40), at(80));
    let turn = 0;
    watch(1, 8, () => {
      turn++;
      unitOrders(spawner.world).issue(torn, { kind: 'Move', x: at(turn % 2 ? 60 : 20), y: at(40), target: null }, false);
      unitOrders(spawner.world).issue(busy, { kind: 'Move', x: at(20 + turn * 5), y: at(80), target: null }, false);
    });
    expect(dog.reports.filter(({ kind }) => kind === 'torn').map(({ eid }) => eid)).toEqual([torn]);
  });

  it('lets workers hide while soldiers stand at their only town hall', () => {
    const hall = spawner.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, 40, 40);
    const drone = spawner.spawnUnitAt(UnitType.Drone, Faction.Zerg, at(100), at(100));
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, posX[hall] + 6 * TILE_SIZE, posY[hall]);
    watch(1, 15);
    expect(dog.reports.filter(({ eid }) => eid === drone)).toEqual([]);
    // Still so when they only bar the way: far from the Drone and from the town hall
    posX[marine] = (posX[hall] + posX[drone]) / 2;
    posY[marine] = (posY[hall] + posY[drone]) / 2;
    watch(15, 30);
    expect(dog.reports.filter(({ eid }) => eid === drone)).toEqual([]);
    // The danger is over and it still does nothing
    hpCurrent[marine] = 0;
    watch(30, 50);
    expect(dog.reports.filter(({ eid }) => eid === drone).map(({ kind }) => kind)).toEqual(['idle-worker']);
  });

  it('notices units inside walls, bystanders and idle workers', () => {
    const inside = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(40), at(40));
    spawner.map.walkable[40 * spawner.map.cols + 40] = 0;
    const roach = spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(80), at(80));
    spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(82), at(80));
    const worker = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(20), at(100));
    watch(1, 12);
    const found = dog.reports.map(({ kind, eid }) => `${kind} ${eid}`);
    expect(found).toContain(`wall ${inside}`);
    expect(found).toContain(`passive ${roach}`);
    expect(found).toContain(`idle-worker ${worker}`);
    expect(posY[worker]).toBe(at(100));
  });

  it('notices an unfinished structure that nobody works on, but not one that the enemy holds', () => {
    const depot = spawner.spawnBuilding(BuildingType.SupplyDepot, Faction.Terran, 60, 60);
    buildState[depot] = BuildState.UnderConstruction;
    const roach = spawner.spawnUnitAt(UnitType.Roach, Faction.Zerg, at(63), at(60));
    const sites = (): number => dog.reports.filter(({ kind, eid }) => kind === 'construction' && eid === depot).length;
    watch(0, 40);
    expect(sites()).toBe(0);
    hpCurrent[roach] = 0;
    watch(40, 80);
    expect(sites()).toBe(1);
  });
});
