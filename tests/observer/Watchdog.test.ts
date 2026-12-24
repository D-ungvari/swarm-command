import { beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, MAX_ENTITIES, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { commandMode, movePathIndex, posX, posY, resetComponents, setPath, stoppedAt } from '../../src/ecs/components';
import { createWorld } from '../../src/ecs/world';
import { generateMap } from '../../src/map/MapData';
import { Watchdog } from '../../src/observer/Watchdog';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { Spawner } from '../../src/simulation/Spawner';

const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;
let spawner: Spawner;
let dog: Watchdog;
const watch = (from: number, to: number, each?: (time: number) => void): void => { for (let t = from; t < to; t += 0.5) { each?.(t); dog.update(t); } };

describe('Watchdog', () => {
  beforeEach(() => {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    const pool = () => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    const map = generateMap(0);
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

  it('notices a unit that runs back and forth', () => {
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(40), at(40));
    commandMode[marine] = CommandMode.AttackMove;
    watch(1, 30, (t) => { posX[marine] = at(40) + (Math.round(t * 2) % 2) * TILE_SIZE; });
    expect(dog.tally().get('jitter')).toBe(1);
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
});
