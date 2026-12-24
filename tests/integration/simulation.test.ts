import { afterEach, describe, expect, it } from 'vitest';
import { addEntity, createWorld } from '../../src/ecs/world';
import { BuildState, BuildingType, Faction, TILE_SIZE, UnitType, UpgradeType, WorkerState } from '../../src/constants';
import { CommandType } from '../../src/input/CommandQueue';
import { addUnitComponents, buildProgress, deathTime, faction, groupSpeed, hpCurrent, hpMax, moveSpeed, posX, posY, prodProgress, prodTimeTotal, prodUnitType, resetComponents, selected, setPath, targetEntity, unitType, workerBaseX, workerBaseY, workerCarrying, workerCountOnResource, workerMineTimer, workerState, workerTargetEid } from '../../src/ecs/components';
import { disposeEntity } from '../../src/ecs/EntityLifecycle';
import { entityIsAlive } from '../../src/ecs/world';
import { Simulation } from '../../src/simulation/Simulation';
import { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import { selectionSystem } from '../../src/systems/SelectionSystem';
import { spawnBuilding, spawnResource, spawnUnit, spawnWorker } from '../helpers';

const resources = {
  [Faction.Terran]: { minerals: 50, gas: 0, supplyUsed: 0, supplyProvided: 15, upgrades: new Uint8Array(16) },
  [Faction.Zerg]: { minerals: 50, gas: 0, supplyUsed: 0, supplyProvided: 15, upgrades: new Uint8Array(16) },
};

const map = {
  tiles: new Uint8Array(100),
  walkable: new Uint8Array(100).fill(1),
  destructibleHP: new Uint16Array(100),
  creepMap: new Uint8Array(100),
  elevation: new Uint8Array(100),
  watchtowerPositions: [],
  cols: 10,
  rows: 10,
};

describe('simulation session', () => {
  let simulation: Simulation | undefined;
  afterEach(() => simulation?.dispose());

  it('owns one production tick and returns the player economy delta', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
    const world = createWorld();
    const unit = addEntity(world);
    resetComponents(unit);
    addUnitComponents(world, unit);
    const startX = TILE_SIZE * 1.5;
    const startY = TILE_SIZE * 1.5;
    posX[unit] = startX;
    posY[unit] = startY;
    hpCurrent[unit] = 45;
    hpMax[unit] = 45;
    moveSpeed[unit] = 100;
    faction[unit] = Faction.Terran;
    unitType[unit] = UnitType.Marine;
    setPath(unit, [[startX, startY], [TILE_SIZE * 8.5, TILE_SIZE * 8.5]]);
    simulation = new Simulation({ world, map, resources });
    const tick = (gameTime: number) => simulation!.step({
      dt: 1 / 60,
      gameTime,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: true,
      spawnUnit: () => { throw new Error('this movement tick should not spawn'); },
      spawnProducedUnit: () => { throw new Error('this movement tick should not produce'); },
      clearEntity: () => {},
    });
    tick(1 / 60);
    const result = tick(2 / 60);

    expect(result).toEqual({ gatheredResources: 0 });
    expect(world.entityCount).toBe(1);
    expect(posX[unit]).toBeGreaterThan(startX);
    expect(posY[unit]).toBeGreaterThan(startY);
  });

  it('rejects a second active session and releases ownership on dispose', () => {
    simulation = new Simulation({ world: createWorld(), map, resources });
    expect(() => new Simulation({ world: createWorld(), map, resources })).toThrow('Only one active simulation session');
    simulation.dispose();
    expect(Simulation.hasActiveSession()).toBe(false);
    simulation = new Simulation({ world: createWorld(), map, resources });
  });

  it('emits command sound effects as data without invoking browser audio', () => {
    const world = createWorld();
    const unit = addEntity(world);
    resetComponents(unit);
    addUnitComponents(world, unit);
    faction[unit] = Faction.Terran;
    unitType[unit] = UnitType.Marine;
    hpCurrent[unit] = hpMax[unit] = 45;
    const testResources = {
      [Faction.Terran]: { ...resources[Faction.Terran], upgrades: new Uint8Array(resources[Faction.Terran].upgrades) },
      [Faction.Zerg]: { ...resources[Faction.Zerg], upgrades: new Uint8Array(resources[Faction.Zerg].upgrades) },
    };
    testResources[Faction.Terran].upgrades[UpgradeType.StimPack] = 1;
    const events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources: testResources, events });

    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [{ type: CommandType.Stim, units: [unit] }],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('stim should not spawn'); },
      spawnProducedUnit: () => { throw new Error('stim should not produce'); },
      clearEntity: () => {},
    });

    expect(events.drain()).toEqual([{ type: 'sound', cue: 'stim-activation' }]);
  });

  it('emits selection sound effects as data and updates selection synchronously', () => {
    const world = createWorld();
    const unit = addEntity(world);
    resetComponents(unit);
    addUnitComponents(world, unit);
    faction[unit] = Faction.Terran;
    unitType[unit] = UnitType.Marine;
    hpCurrent[unit] = hpMax[unit] = 45;
    posX[unit] = 10;
    posY[unit] = 10;
    const events = new SimulationEventQueue();
    const viewport = { toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }) } as never;

    selectionSystem(world, [{ type: CommandType.BoxSelect, sx: 0, sy: 0, sx2: 20, sy2: 20 }], viewport, Faction.Terran, 0, events);

    expect(selected[unit]).toBe(1);
    expect(events.drain()).toEqual([
      { type: 'sound', cue: 'select-unit', unitType: UnitType.Marine },
    ]);
  });

  it('logically kills a cancelled building before construction can advance', () => {
    const world = createWorld();
    const building = spawnBuilding(world, {
      factionId: Faction.Zerg,
      buildingTypeId: BuildingType.Hatchery,
      progress: 0.5,
    });
    selected[building] = 1;
    const progressBefore = buildProgress[building];
    simulation = new Simulation({ world, map, resources });

    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [{ type: CommandType.Cancel }],
      viewport: null as never,
      playerFaction: Faction.Zerg,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('cancelled construction should not spawn'); },
      spawnProducedUnit: () => { throw new Error('cancelled construction should not produce'); },
      clearEntity: () => {},
    });

    expect(hpCurrent[building]).toBe(0);
    expect(entityIsAlive(world, building)).toBe(false);
    expect(buildProgress[building]).toBe(progressBefore);
  });

  it('resets group speed when a disposed entity slot is reused', () => {
    const world = createWorld();
    const first = addEntity(world);
    addUnitComponents(world, first);
    groupSpeed[first] = 2;

    expect(disposeEntity(world, first)).toBe(true);
    const replacement = addEntity(world);
    addUnitComponents(world, replacement);

    expect(replacement).toBe(first);
    expect(groupSpeed[replacement]).toBe(0);
  });

  it('emits combat audio, projectile and damage visuals without mutating presentation stores', () => {
    const world = createWorld();
    const attacker = spawnUnit(world, { x: 32, y: 32, factionId: Faction.Terran, unitTypeId: UnitType.Marauder, range: 128, damage: 6, hp: 45 });
    const target = spawnUnit(world, { x: 64, y: 32, factionId: Faction.Zerg, unitTypeId: UnitType.Zergling, damage: 0, hp: 35 });
    targetEntity[attacker] = target;

    const events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources, events });
    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('combat should not spawn'); },
      spawnProducedUnit: () => { throw new Error('combat should not produce'); },
      clearEntity: () => {},
    });

    const emitted = events.drain();
    expect(hpCurrent[target], JSON.stringify(emitted)).toBeLessThan(35);
    expect(emitted).toContainEqual(expect.objectContaining({ type: 'sound', cue: 'attack-at', x: 32, y: 32, unitType: UnitType.Marauder }));
    expect(emitted.some((event) => event.type === 'projectile')).toBe(true);
    expect(emitted.some((event) => event.type === 'damage-indicator')).toBe(true);
  });

  it('bounds cosmetic event bursts without interrupting simulation work', () => {
    const events = new SimulationEventQueue(2);
    events.emit({ type: 'sound', cue: 'select' });
    events.emit({ type: 'sound', cue: 'stim-activation' });
    events.emit({ type: 'sound', cue: 'siege-mode' });

    expect(events.length).toBe(2);
    expect(events.droppedCount).toBe(1);
    expect(events.drain()).toEqual([
      { type: 'sound', cue: 'stim-activation' },
      { type: 'sound', cue: 'siege-mode' },
    ]);
  });

  it('keeps authoritative damage totals when cosmetic event retention overflows', () => {
    const world = createWorld();
    const target = spawnUnit(world, { x: 64, y: 64, factionId: Faction.Zerg, unitTypeId: UnitType.Zergling, damage: 0, hp: 100_000 });
    const attackers = Array.from({ length: 600 }, () => spawnUnit(world, {
      x: 32, y: 64, factionId: Faction.Terran, unitTypeId: UnitType.Marauder, damage: 1, range: 128, cooldown: 0,
    }));
    attackers.forEach((attacker) => { targetEntity[attacker] = target; });
    const events = new SimulationEventQueue(2);
    simulation = new Simulation({ world, map, resources, events });
    let damageDealt = 0;
    let damageTaken = 0;

    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('combat should not spawn'); },
      spawnProducedUnit: () => { throw new Error('combat should not produce'); },
      clearEntity: () => {},
      afterGather: (_gathered, dealt, taken) => { damageDealt = dealt; damageTaken = taken; },
    });

    expect(events.droppedCount).toBeGreaterThan(0);
    expect(damageDealt).toBeGreaterThan(512);
    expect(damageTaken).toBe(0);
  });

  it('emits death presentation data while still removing gameplay entities on simulation time', () => {
    const world = createWorld();
    const unit = spawnUnit(world, { x: 32, y: 32, factionId: Faction.Zerg, unitTypeId: UnitType.Zergling, hp: 0 });
    deathTime[unit] = 0;
    const events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources, events });

    const step = (gameTime: number) => simulation!.step({
      dt: 1 / 60,
      gameTime,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('death should not spawn'); },
      spawnProducedUnit: () => { throw new Error('death should not produce'); },
      clearEntity: () => {},
    });
    step(1);

    const emitted = events.drain();
    expect(emitted).toContainEqual({
      type: 'death', x: 32, y: 32, faction: Faction.Zerg, time: 1, size: 12, unitType: UnitType.Zergling,
    });
    expect(emitted).toContainEqual({ type: 'sound', cue: 'death' });
    step(1.31);
    expect(world.entityCount).toBe(0);
  });

  it('prevents a combat-killed worker from depositing during the later gather phase', () => {
    const world = createWorld();
    const attacker = spawnUnit(world, {
      x: 32, y: 32, factionId: Faction.Terran, unitTypeId: UnitType.Marauder,
      damage: 10, range: 128, cooldown: 0,
    });
    const worker = spawnWorker(world, {
      x: 32, y: 32, factionId: Faction.Zerg, hp: 1, baseX: 32, baseY: 32,
    });
    targetEntity[attacker] = worker;
    workerState[worker] = WorkerState.ReturningToBase;
    workerCarrying[worker] = 10;
    workerBaseX[worker] = 32;
    workerBaseY[worker] = 32;
    const testResources = {
      [Faction.Terran]: { ...resources[Faction.Terran] },
      [Faction.Zerg]: { ...resources[Faction.Zerg] },
    };
    const zergMinerals = testResources[Faction.Zerg].minerals;
    simulation = new Simulation({ world, map, resources: testResources });

    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('combat death should not morph'); },
      spawnProducedUnit: () => { throw new Error('combat death should not produce'); },
      clearEntity: () => {},
    });

    expect(hpCurrent[worker]).toBeLessThanOrEqual(0);
    expect(entityIsAlive(world, worker)).toBe(false);
    expect(testResources[Faction.Zerg].minerals).toBe(zergMinerals);
  });

  it('records a resource death caused by gathering in the same simulation tick', () => {
    const world = createWorld();
    const worker = spawnWorker(world, {
      x: 32, y: 32, factionId: Faction.Terran, baseX: 32, baseY: 32, damage: 0,
    });
    const resource = spawnResource(world, { x: 32, y: 32, remaining: 1 });
    deathTime[worker] = 0;
    deathTime[resource] = 0;
    workerState[worker] = WorkerState.Mining;
    workerTargetEid[worker] = resource;
    workerMineTimer[worker] = 0;
    workerCountOnResource[resource] = 1;
    const events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources, events });

    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('gather should not morph'); },
      spawnProducedUnit: () => { throw new Error('gather should not produce'); },
      clearEntity: () => {},
    });

    expect(hpCurrent[resource]).toBeLessThanOrEqual(0);
    expect(entityIsAlive(world, resource)).toBe(false);
    expect(events.drain()).toContainEqual(expect.objectContaining({ type: 'death', x: 32, y: 32, time: 1 / 60 }));
  });

  it('emits production completion audio through the simulation event sink', () => {
    const world = createWorld();
    const barracks = spawnBuilding(world, {
      x: 200, y: 200, factionId: Faction.Terran,
      buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete,
      progress: 1, buildTime: 40, hp: 1000,
    });
    prodUnitType[barracks] = UnitType.Marine;
    prodProgress[barracks] = 0.5;
    prodTimeTotal[barracks] = 18;
    const events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources, events });

    simulation.step({
      dt: 1,
      gameTime: 1,
      commands: [],
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => 1,
      spawnProducedUnit: () => 1,
      clearEntity: () => {},
    });

    expect(events.drain()).toContainEqual({ type: 'sound', cue: 'production-complete', unitType: UnitType.Marine, faction: Faction.Terran });
  });
});
