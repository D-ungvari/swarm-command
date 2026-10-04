import { afterEach, describe, expect, it } from 'vitest';
import { createWorld } from '../../src/ecs/world';
import { CommandMode } from '../../src/constants';
import { CommandType } from '../../src/input/CommandQueue';
import { commandSystem, issuePathCommand } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import { combatSystem } from '../../src/systems/CombatSystem';
import { UnitOrderStore, unitOrders, activateUnitOrder } from '../../src/simulation/Orders';
import { commandMode, movePathIndex, pathLengths, posX, setPath, targetEntity } from '../../src/ecs/components';
import { cleanupEntities, createTestMap, createTestWorld, Faction, spawnUnit } from '../helpers';
import type { World } from '../../src/ecs/world';
import type { MapData } from '../../src/map/MapData';

describe('semantic unit orders', () => {
  let world: World;
  let map: MapData;
  const eids: number[] = [];

  afterEach(() => {
    cleanupEntities(eids);
    eids.length = 0;
  });

  function setup() {
    world = createTestWorld();
    map = createTestMap();
    const unit = spawnUnit(world, { x: 100, y: 100, factionId: Faction.Terran, speed: 90 });
    eids.push(unit);
    return unit;
  }

  it('resolves a shifted move from the first destination instead of the original position', () => {
    const unit = setup();
    expect(issuePathCommand(world, [unit], 200, 100, map, CommandMode.Move)).toBe(true);
    expect(issuePathCommand(world, [unit], 400, 100, map, CommandMode.Move, true)).toBe(true);
    expect(unitOrders(world).count(unit)).toBe(2);

    for (let i = 0; i < 100; i++) movementSystem(world, 0.1, map, (i + 1) / 10);

    expect(posX[unit]).toBeGreaterThan(380);
    expect(unitOrders(world).count(unit)).toBe(0);
    expect(commandMode[unit]).toBe(CommandMode.Idle);
  });

  it('activates a shifted move issued while the unit is idle', () => {
    const unit = setup();
    expect(issuePathCommand(world, [unit], 300, 100, map, CommandMode.Move, true)).toBe(true);
    expect(movePathIndex[unit]).toBe(0);
    movementSystem(world, 0.2, map, 0.2);
    expect(posX[unit]).toBeGreaterThan(100);
  });

  it('resumes an attack-move objective after the engaged target dies and completes it once', () => {
    const unit = setup();
    const enemy = spawnUnit(world, { x: 140, y: 100, factionId: Faction.Zerg, hp: 5 });
    eids.push(enemy);
    const queued = unitOrders(world).issue(unit, {
      kind: 'AttackMove', x: 420, y: 100,
      target: { id: enemy, generation: world.generation[enemy] },
    }, false);
    expect(queued.accepted).toBe(true);
    expect(activateUnitOrder(world, unit, map)).toBe(true);
    expect(commandMode[unit]).toBe(CommandMode.AttackTarget);

    combatSystem(world, 1, 1, map);
    expect(targetEntity[unit]).toBe(-1);
    expect(commandMode[unit]).toBe(CommandMode.Idle);
    for (let i = 0; i < 100; i++) movementSystem(world, 0.1, map, 1.1 + (i + 1) / 10);

    expect(posX[unit]).toBeGreaterThan(400);
    expect(unitOrders(world).count(unit)).toBe(0);
    movementSystem(world, 0.1, map, 12);
    expect(unitOrders(world).count(unit)).toBe(0);
  });

  it('preserves both patrol legs when combat clears the compatibility command mode', () => {
    const unit = setup();
    expect(issuePathCommand(world, [unit], 300, 100, map, CommandMode.Patrol)).toBe(true);
    const origin = posX[unit];
    commandMode[unit] = CommandMode.Idle;
    targetEntity[unit] = -1;
    movePathIndex[unit] = -1;
    movementSystem(world, 0.1, map, 0.1);
    expect(commandMode[unit]).toBe(CommandMode.Patrol);
    expect(movePathIndex[unit]).toBe(0);

    for (let i = 0; i < 100; i++) movementSystem(world, 0.1, map, 0.2 + (i + 1) / 10);
    expect(posX[unit]).toBeLessThan(300);
    expect(unitOrders(world).count(unit)).toBe(1);
    expect(origin).toBeLessThan(300);
  });

  it('Stop clears active and queued intents along with the temporary target', () => {
    const unit = setup();
    const enemy = spawnUnit(world, { x: 140, y: 100, factionId: Faction.Zerg });
    eids.push(enemy);
    issuePathCommand(world, [unit], 300, 100, map, CommandMode.AttackMove);
    issuePathCommand(world, [unit], 400, 100, map, CommandMode.Move, true);
    targetEntity[unit] = enemy;
    commandMode[unit] = CommandMode.AttackTarget;

    commandSystem(world, [{ type: CommandType.Stop, units: [unit] }], null as never, map, 1);

    expect(unitOrders(world).count(unit)).toBe(0);
    expect(targetEntity[unit]).toBe(-1);
    expect(commandMode[unit]).toBe(CommandMode.Idle);
    expect(movePathIndex[unit]).toBe(-1);
  });

  it('uses stable order tokens and reports bounded queue overflow without touching path capacity', () => {
    const unit = setup();
    const store = new UnitOrderStore(world, 2);
    const first = store.issue(unit, { kind: 'Move', x: 200, y: 100, target: null }, false);
    const second = store.issue(unit, { kind: 'Move', x: 300, y: 100, target: null }, true);
    const overflow = store.issue(unit, { kind: 'Move', x: 400, y: 100, target: null }, true);
    expect(first.token).toBeDefined();
    expect(second.token).toBeDefined();
    expect(second.token).not.toBe(first.token);
    expect(overflow).toEqual({ accepted: false, activated: false });
    setPath(unit, Array.from({ length: 64 }, (_, index) => [index, index] as [number, number]));
    expect(pathLengths[unit]).toBe(64);
    expect(store.count(unit)).toBe(2);
  });

  it('fails closed when a world has no configured queue capacity', () => {
    expect(() => unitOrders(createWorld())).toThrow('Unit orders require a capacity');
  });

  it('rejects a queued group command atomically when any unit is at capacity', () => {
    const first = setup();
    const second = spawnUnit(world, { x: 100, y: 140, factionId: Faction.Terran });
    eids.push(second);
    for (let i = 0; i < unitOrders(world).capacity; i++) {
      expect(unitOrders(world).issue(second, { kind: 'Move', x: 200 + i, y: 140, target: null }, i > 0).accepted).toBe(true);
    }
    expect(issuePathCommand(world, [first, second], 300, 200, map, CommandMode.Move, true)).toBe(false);
    expect(unitOrders(world).count(first)).toBe(0);
    expect(unitOrders(world).count(second)).toBe(unitOrders(world).capacity);
  });

  it('surfaces queue overflow as an explicit command rejection', () => {
    const unit = setup();
    for (let i = 0; i < unitOrders(world).capacity; i++) {
      expect(unitOrders(world).issue(unit, { kind: 'Move', x: 200 + i, y: 100, target: null }, i > 0).accepted).toBe(true);
    }
    const effects = commandSystem(world, [{
      type: CommandType.Move, units: [unit], wx: 420, wy: 100, shiftHeld: true,
    }], null as never, map, 1);
    expect(effects).toEqual([{ status: 'rejected', reason: 'queue-full' }]);
    expect(unitOrders(world).count(unit)).toBe(unitOrders(world).capacity);
  });
});
