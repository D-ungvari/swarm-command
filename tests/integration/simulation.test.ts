import { afterEach, describe, expect, it } from 'vitest';
import { addEntity, createWorld } from '../../src/ecs/world';
import { Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { CommandType } from '../../src/input/CommandQueue';
import { addUnitComponents, faction, hpCurrent, hpMax, moveSpeed, posX, posY, resetComponents, selected, setPath, unitType } from '../../src/ecs/components';
import { Simulation } from '../../src/simulation/Simulation';
import { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import { selectionSystem } from '../../src/systems/SelectionSystem';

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
    const viewport = { toWorld: (x: number, y: number) => ({ x, y }) } as never;

    selectionSystem(world, [{ type: CommandType.BoxSelect, sx: 0, sy: 0, sx2: 20, sy2: 20 }], viewport, Faction.Terran, 0, events);

    expect(selected[unit]).toBe(1);
    expect(events.drain()).toEqual([{ type: 'sound', cue: 'select' }]);
  });
});
