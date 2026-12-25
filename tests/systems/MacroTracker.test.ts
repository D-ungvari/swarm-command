import { describe, expect, it } from 'vitest';
import { addEntity, createWorld, type World } from '../../src/ecs/world';
import { BUILDING, HEALTH, POSITION, UNIT_TYPE, WORKER, buildState, buildingType, faction, hpCurrent, unitType, workerState } from '../../src/ecs/components';
import { BuildState, BuildingType, Faction, UnitType } from '../../src/constants';
import { BUILD_ORDERS } from '../../src/training/buildOrders';
import { MacroTracker } from '../../src/training/MacroTracker';

const structure = (world: World, type: BuildingType, state = BuildState.Complete): number => {
  const eid = addEntity(world);
  world.mask[eid] |= POSITION | HEALTH | BUILDING;
  buildingType[eid] = type; faction[eid] = Faction.Terran; hpCurrent[eid] = 100; buildState[eid] = state;
  return eid;
};
const resources = () => ({ minerals: 100, gas: 0, supplyUsed: 12, supplyProvided: 15, upgrades: new Uint8Array(20) });

describe('MacroTracker', () => {
  it('lists steps in time order with rising totals', () => {
    for (const order of BUILD_ORDERS) for (let i = 1; i < order.steps.length; i++) expect(order.steps[i].time).toBeGreaterThanOrEqual(order.steps[i - 1].time);
  });

  it('ticks a step off when ground is broken and records when', () => {
    const world = createWorld();
    structure(world, BuildingType.CommandCenter);
    const tracker = new MacroTracker(Faction.Terran, BUILD_ORDERS.find((order) => order.faction === Faction.Terran)!);
    expect(tracker.update(world, resources(), 10)).toBe(false);
    expect(tracker.nextStep(10)).toBe(0);
    structure(world, BuildingType.SupplyDepot, BuildState.UnderConstruction);
    expect(tracker.update(world, resources(), 19)).toBe(true);
    expect(tracker.nextStep(19)).toBe(1);
    expect(tracker.report().steps[0]).toMatchObject({ target: 17, done: 19 });
  });

  it('passes over a step that was left out, and is done once the build is long past', () => {
    const world = createWorld();
    structure(world, BuildingType.CommandCenter);
    const order = BUILD_ORDERS.find((one) => one.id === 'reaper-expand')!;
    const tracker = new MacroTracker(Faction.Terran, order);
    // Depot and Refinery, no Barracks: that comes first as long as it could still be meant
    structure(world, BuildingType.SupplyDepot);
    structure(world, BuildingType.Refinery);
    tracker.update(world, resources(), 45);
    expect(order.steps[1].label).toBe('Barracks');
    expect(tracker.nextStep(50)).toBe(1);
    expect(tracker.nextStep(70)).toBe(3);
    expect(tracker.leftOut(1, 70)).toBe(true);
    // Nobody is hurried past a step only because they are slow
    expect(tracker.leftOut(3, order.steps[3].time + 100)).toBe(false);
    // Done after all, it counts
    structure(world, BuildingType.Barracks);
    tracker.update(world, resources(), 80);
    expect(tracker.leftOut(1, 80)).toBe(false);
    expect(tracker.nextStep(4300)).toBe(-1);
  });

  it('adds up supply block, idle town hall and idle workers', () => {
    const world = createWorld();
    structure(world, BuildingType.CommandCenter);
    const scv = addEntity(world);
    world.mask[scv] |= POSITION | HEALTH | UNIT_TYPE | WORKER;
    unitType[scv] = UnitType.SCV; faction[scv] = Faction.Terran; hpCurrent[scv] = 45; workerState[scv] = 0;
    const tracker = new MacroTracker(Faction.Terran, null);
    const res = { ...resources(), supplyUsed: 15 };
    for (let t = 1; t <= 60; t++) tracker.update(world, res, t);
    const report = tracker.report();
    expect(report.supplyBlocked).toBeCloseTo(60);
    expect(report.townHallIdle).toBeCloseTo(60);
    expect(report.idleWorkerSeconds).toBeCloseTo(60);
    expect(report.averageMinerals).toBeCloseTo(100);
    expect(report.workersByMinute).toEqual([1]);
  });
});
