import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, Faction, UnitType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { addonType, larvaCount, prodQueueLen, prodUnitType, resetComponents } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import type { CommandEffectResult } from '../../src/simulation/Commands';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { commandSystem } from '../../src/systems/CommandSystem';
import { queuedCount, queueSlots, supplyInProduction } from '../../src/systems/ProductionQueue';
import { productionSystem } from '../../src/systems/ProductionSystem';
import type { PlayerResources } from '../../src/types';
import { createTestMap, spawnBuilding } from '../helpers';

describe('production queues', () => {
  let world: World;
  let resources: Record<number, PlayerResources>;
  let born: number[];
  let time: number;
  const map = createTestMap();

  beforeEach(() => {
    world = createWorld();
    configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
    const player = (): PlayerResources => ({ minerals: 2000, gas: 2000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
    resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    born = [];
    time = 0;
  });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

  it('shows more slots with a reactor', () => {
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, factionId: Faction.Terran, buildStateId: BuildState.Complete });
    expect(queueSlots(barracks)).toBe(5);
    addonType[barracks] = AddonType.Reactor;
    expect(queueSlots(barracks)).toBe(8);
  });

  const structure = (type: BuildingType, owner: Faction): number =>
    spawnBuilding(world, { buildingTypeId: type, factionId: owner, buildStateId: BuildState.Complete });

  function hatchery(larvae: number): number {
    const eid = structure(BuildingType.Hatchery, Faction.Zerg);
    larvaCount[eid] = larvae;
    return eid;
  }

  function train(buildings: number[], building: BuildingType, unit: UnitType, owner: Faction): CommandEffectResult | undefined {
    const data = BUILDING_DEFS[building]!.produces.indexOf(unit);
    return commandSystem(world, [{ type: CommandType.Produce, data, units: buildings }], null as never, map, time, resources, owner)[0];
  }
  const cancel = (eid: number, owner: Faction): CommandEffectResult | undefined =>
    commandSystem(world, [{ type: CommandType.Cancel, units: [eid] }], null as never, map, time, resources, owner)[0];

  function run(seconds: number): void {
    for (let i = 0; i < seconds * 10; i++) {
      time += 0.1;
      productionSystem(world, 0.1, resources, map, (type) => { born.push(type); return 0; }, time);
    }
  }

  it('spreads orders over the selected Barracks', () => {
    const barracks = [1, 2, 3].map(() => structure(BuildingType.Barracks, Faction.Terran));
    for (let i = 0; i < 7; i++) expect(train(barracks, BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'applied' });
    expect(barracks.map(queuedCount)).toEqual([3, 2, 2]);
    expect(resources[Faction.Terran].minerals).toBe(2000 - 7 * 50);
  });

  it('gives a Reactor twice the work and a longer queue', () => {
    const plain = structure(BuildingType.Barracks, Faction.Terran);
    const reactor = structure(BuildingType.Barracks, Faction.Terran);
    addonType[reactor] = AddonType.Reactor;
    for (let i = 0; i < 6; i++) train([plain, reactor], BuildingType.Barracks, UnitType.Marine, Faction.Terran);
    expect([plain, reactor].map(queuedCount)).toEqual([2, 4]);
    for (let i = 0; i < 7; i++) expect(train([plain, reactor], BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'applied' });
    expect([plain, reactor].map(queuedCount)).toEqual([5, 8]);
    expect(train([plain, reactor], BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'rejected', reason: 'queue-full' });
    expect(resources[Faction.Terran].minerals).toBe(2000 - 13 * 50);
  });

  it('sells Zerglings in pairs: 50 minerals and 1 supply for two', () => {
    structure(BuildingType.SpawningPool, Faction.Zerg);
    const base = hatchery(1);
    expect(train([base], BuildingType.Hatchery, UnitType.Zergling, Faction.Zerg)).toEqual({ status: 'applied' });
    expect(resources[Faction.Zerg].minerals).toBe(1950);
    expect(supplyInProduction(world, Faction.Zerg)).toBe(1);
    run(30);
    expect(born).toEqual([UnitType.Zergling, UnitType.Zergling]);
    expect(supplyInProduction(world, Faction.Zerg)).toBe(0);
  });

  it('counts supply that is still in production', () => {
    const barracks = [1, 2, 3].map(() => structure(BuildingType.Barracks, Faction.Terran));
    resources[Faction.Terran].supplyUsed = 8;
    resources[Faction.Terran].supplyProvided = 10;
    expect(train(barracks, BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'applied' });
    expect(train(barracks, BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'applied' });
    expect(supplyInProduction(world, Faction.Terran)).toBe(2);
    expect(train(barracks, BuildingType.Barracks, UnitType.Marine, Faction.Terran)).toEqual({ status: 'rejected', reason: 'insufficient-supply' });
    expect(resources[Faction.Terran].minerals).toBe(1900);
  });

  it('refunds cancelled orders in full, newest first', () => {
    const barracks = structure(BuildingType.Barracks, Faction.Terran);
    addonType[barracks] = AddonType.TechLab;
    train([barracks], BuildingType.Barracks, UnitType.Marine, Faction.Terran);
    train([barracks], BuildingType.Barracks, UnitType.Marauder, Faction.Terran);
    expect(resources[Faction.Terran]).toMatchObject({ minerals: 1850, gas: 1975 });
    expect(cancel(barracks, Faction.Terran)).toEqual({ status: 'applied' });
    expect(resources[Faction.Terran]).toMatchObject({ minerals: 1950, gas: 2000 });
    expect([prodUnitType[barracks], prodQueueLen[barracks]]).toEqual([UnitType.Marine, 0]);
    expect(cancel(barracks, Faction.Terran)).toEqual({ status: 'applied' });
    expect(cancel(barracks, Faction.Terran)).toEqual({ status: 'rejected', reason: 'invalid-state' });
    expect(resources[Faction.Terran]).toMatchObject({ minerals: 2000, gas: 2000 });
  });

  it('hatches every egg at once and stops at the last larva', () => {
    const base = hatchery(3);
    for (let i = 0; i < 3; i++) expect(train([base], BuildingType.Hatchery, UnitType.Drone, Faction.Zerg)).toEqual({ status: 'applied' });
    expect(larvaCount[base]).toBe(0);
    expect(train([base], BuildingType.Hatchery, UnitType.Drone, Faction.Zerg)).toEqual({ status: 'rejected', reason: 'no-larva' });
    run(13);
    expect(born).toEqual([UnitType.Drone, UnitType.Drone, UnitType.Drone]);
  });

  it('takes larvae from the fullest hatchery', () => {
    const low = hatchery(1);
    const high = hatchery(3);
    for (let i = 0; i < 2; i++) train([low, high], BuildingType.Hatchery, UnitType.Drone, Faction.Zerg);
    expect([larvaCount[low], larvaCount[high]]).toEqual([1, 1]);
  });

  it('grows Queens one after another, without larvae and beside the eggs', () => {
    structure(BuildingType.SpawningPool, Faction.Zerg);
    const base = hatchery(1);
    for (let i = 0; i < 2; i++) expect(train([base], BuildingType.Hatchery, UnitType.Queen, Faction.Zerg)).toEqual({ status: 'applied' });
    expect(larvaCount[base]).toBe(1);
    train([base], BuildingType.Hatchery, UnitType.Drone, Faction.Zerg);
    run(35);
    expect(born).toEqual([UnitType.Drone]);
    run(3);
    expect(born).toEqual([UnitType.Drone, UnitType.Queen]);
    run(33);
    expect(born).toHaveLength(2);
    run(5);
    expect(born).toEqual([UnitType.Drone, UnitType.Queen, UnitType.Queen]);
  });
});
