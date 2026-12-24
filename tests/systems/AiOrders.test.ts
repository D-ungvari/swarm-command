import { beforeEach, describe, expect, it } from 'vitest';
import { cleanupEntities, createTestMap, createTestWorld, spawnUnit, CommandMode, Faction, UnitType } from '../helpers';
import { commandMode } from '../../src/ecs/components';
import type { World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { CommandType } from '../../src/input/CommandQueue';
import { giveOrder, takeOrders } from '../../src/simulation/AiOrders';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import type { SimulationEvent } from '../../src/simulation/SimulationEvents';
import { commandSystem } from '../../src/systems/CommandSystem';

describe('orders of a computer player', () => {
  let world: World;
  const eids: number[] = [];
  beforeEach(() => {
    cleanupEntities(eids);
    eids.length = 0;
    world = createTestWorld();
    configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  });
  const unit = (factionId: number, unitTypeId: number, x: number): number => {
    const eid = spawnUnit(world, { factionId, unitTypeId, x, y: 200, hp: 50 });
    eids.push(eid);
    return eid;
  };
  const run = (commands: ReturnType<typeof takeOrders>): SimulationEvent[] => {
    const seen: SimulationEvent[] = [];
    commandSystem(world, [...commands], {} as CameraView, createTestMap(), 1, undefined, Faction.Terran, { emit: (event) => seen.push(event) });
    return seen;
  };

  it('are handed out once', () => {
    giveOrder(world, { type: CommandType.Stop, units: [1] });
    expect(takeOrders(world)).toHaveLength(1);
    expect(takeOrders(world)).toHaveLength(0);
  });

  it('treat the other side as the enemy, whoever the player is', () => {
    const ling = unit(Faction.Zerg, UnitType.Zergling, 100);
    const marine = unit(Faction.Terran, UnitType.Marine, 300);
    giveOrder(world, { type: CommandType.Move, units: [ling], wx: 300, wy: 200, targetEid: marine });
    run(takeOrders(world));
    expect(commandMode[ling]).toBe(CommandMode.AttackTarget);
  });

  it('leave no pings and voice lines behind', () => {
    const ling = unit(Faction.Zerg, UnitType.Zergling, 100);
    giveOrder(world, { type: CommandType.Move, units: [ling], wx: 300, wy: 200 });
    expect(run(takeOrders(world))).toEqual([]);
    expect(run([{ type: CommandType.Move, units: [ling], wx: 300, wy: 200 }]).length).toBeGreaterThan(0);
  });
});
