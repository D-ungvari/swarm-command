import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import {
  addonEid, addonHost, addonPending, addonType, baseArmor, buildProgress, buildState, hpCurrent, hpMax, mobility, posX, posY, prodQueueLen, prodSlot2UnitType, prodUnitType, resetComponents,
} from '../../src/ecs/components';
import { createWorld, entityExists, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import type { CameraView } from '../../src/input/CameraView';
import { getSelectionController } from '../../src/input/SelectionController';
import { selectionSystem } from '../../src/systems/SelectionSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
const SIZE = 64;
const FALL = 0.5;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let map: MapData;
let bank: PlayerResources;
let simulation: Simulation;
let spawner: Spawner;
let time: number;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  map = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(64) });
  bank = player();
  const resources = { [Faction.Terran]: bank, [Faction.Zerg]: player() };
  simulation = new Simulation({ world, map, resources, events: { emit: () => {} } });
  spawner = new Spawner(world, map, resources);
  time = 0;
});
afterEach(() => { simulation.dispose(); for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

function step(seconds = STEP, ...commands: GameCommand[]): void {
  const spawn = (type: number, side: number, x: number, y: number): number => spawner.spawnUnitAt(type, side, x, y);
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: () => {}, spawnBuilding: (type, side, col, row) => spawner.spawnBuilding(type, side, col, row),
    });
  }
}
const outcome = (): string | undefined => { const { effect } = simulation.lastCommandResults[0]; return effect?.status === 'rejected' ? effect.reason : effect?.status; };
const place = (type: BuildingType, col = 20, row = 20): number => spawner.spawnCompletedBuilding(type, Faction.Terran, col, row);
const add = (eid: number, data: AddonType): GameCommand => ({ type: CommandType.Addon, units: [eid], data });
const train = (eid: number, data: number): GameCommand => ({ type: CommandType.Produce, units: [eid], data });

describe('an add-on is a structure', () => {
  it('from its first second on, with 400 life and armour 1, and grows without an SCV', () => {
    const barracks = place(BuildingType.Barracks);
    step(STEP, add(barracks, AddonType.TechLab));
    const lab = addonEid[barracks];
    expect([buildState[lab], addonHost[lab], hpMax[lab], baseArmor[lab]]).toEqual([BuildState.UnderConstruction, barracks, 400, 1]);
    expect(hpCurrent[lab]).toBeLessThan(45);
    step(9);
    expect(buildProgress[lab]).toBeCloseTo(0.5, 1);
    expect(addonPending[barracks]).toBe(AddonType.TechLab);
    step(9.1);
    expect([buildState[lab], hpCurrent[lab], addonType[barracks], addonPending[barracks]]).toEqual([BuildState.Complete, 400, AddonType.TechLab, AddonType.None]);
  });

  it('keeps the hits it takes while it goes up, and falls to them', () => {
    const barracks = place(BuildingType.Barracks);
    step(9, add(barracks, AddonType.TechLab));
    const lab = addonEid[barracks];
    hpCurrent[lab] -= 100;
    step(9.1);
    expect(hpCurrent[lab]).toBeCloseTo(300, 0);
    hpCurrent[lab] = 0;
    step(FALL);
    expect([addonType[barracks], addonEid[barracks], entityExists(world, lab)]).toEqual([AddonType.None, 0, false]);
    step(STEP, add(barracks, AddonType.Reactor));
    expect(outcome()).toBe('applied');
  });

  it('is called off at either of the two for 75 % of its price', () => {
    const barracks = place(BuildingType.Barracks);
    for (const target of [(): number => barracks, (): number => addonEid[barracks]]) {
      bank.minerals = bank.gas = 1000;
      step(STEP, add(barracks, AddonType.TechLab));
      expect([bank.minerals, bank.gas]).toEqual([950, 975]);
      step(FALL, { type: CommandType.Cancel, units: [target()] });
      expect([bank.minerals, bank.gas, addonPending[barracks], addonEid[barracks]]).toEqual([987, 993, AddonType.None, 0]);
    }
  });

  it('takes no SCV to work on it', () => {
    const barracks = place(BuildingType.Barracks);
    step(STEP, add(barracks, AddonType.TechLab));
    const scv = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(30), at(20));
    step(1, { type: CommandType.Move, units: [scv], wx: 23 * TILE_SIZE, wy: 21 * TILE_SIZE });
    expect(buildProgress[addonEid[barracks]]).toBeCloseTo(1 / 18, 2);
  });
});

describe('selecting', () => {
  const view = { toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }), screenWidth: SIZE * TILE_SIZE, screenHeight: SIZE * TILE_SIZE } as unknown as CameraView;
  const picked = (): number[] => getSelectionController(world).getSelectedEntityIds();
  const select = (command: Omit<GameCommand, 'units'>): void => selectionSystem(world, [command], view, Faction.Terran);

  it('takes the add-on alone, all labs of a kind on a double click, and remembers them in a control group while the Barracks flies', () => {
    const barracks = place(BuildingType.Barracks, 10, 10);
    const [a, b, other] = [spawner.spawnAddon(barracks, AddonType.TechLab), spawner.spawnAddon(place(BuildingType.Barracks, 10, 20), AddonType.TechLab), spawner.spawnAddon(place(BuildingType.Factory, 10, 30), AddonType.TechLab)];
    select({ type: CommandType.Select, sx: posX[a], sy: posY[a] });
    expect(picked()).toEqual([a]);
    select({ type: CommandType.DoubleClickSelect, sx: posX[other], sy: posY[other] });
    expect(picked()).toEqual([other]);
    select({ type: CommandType.DoubleClickSelect, sx: posX[a], sy: posY[a] });
    expect(picked()).toEqual([a, b]);
    select({ type: CommandType.ControlGroupAssign, data: 4 });
    step(2, { type: CommandType.LeaveGround, units: [barracks] });
    select({ type: CommandType.Select, sx: posX[other], sy: posY[other] });
    select({ type: CommandType.ControlGroupRecall, data: 4 });
    expect(picked()).toEqual([a, b]);
  });
});

describe('the death of one of the two', () => {
  it('leaves a finished add-on standing for the next structure, damage and all', () => {
    const barracks = place(BuildingType.Barracks);
    const lab = spawner.spawnAddon(barracks, AddonType.TechLab);
    hpCurrent[lab] = 250;
    hpCurrent[barracks] = 0;
    step(FALL);
    expect([entityExists(world, lab), addonHost[lab], hpCurrent[lab]]).toEqual([true, 0, 250]);
    const factory = place(BuildingType.Factory, 20, 28);
    step(2, { type: CommandType.LeaveGround, units: [factory] });
    step(12, { type: CommandType.Settle, units: [factory], wx: at(20), wy: at(20), data: BuildingType.Factory });
    expect([mobility[factory], addonEid[factory], addonHost[lab], addonType[factory], hpCurrent[lab]]).toEqual([0, lab, factory, AddonType.TechLab, 250]);
  });

  it('takes half an add-on along', () => {
    const barracks = place(BuildingType.Barracks);
    step(5, add(barracks, AddonType.Reactor));
    const reactor = addonEid[barracks];
    hpCurrent[barracks] = 0;
    step(FALL * 2);
    expect(entityExists(world, reactor)).toBe(false);
    expect(map.walkable[20 * SIZE + 22]).toBe(1);
  });

  it('stops nothing that has begun; what waited for the Tech Lab is paid back', () => {
    const barracks = place(BuildingType.Barracks);
    const lab = spawner.spawnAddon(barracks, AddonType.TechLab);
    step(STEP, train(barracks, 1), train(barracks, 1), train(barracks, 0));
    expect([prodUnitType[barracks], prodQueueLen[barracks]]).toEqual([UnitType.Marauder, 2]);
    const before = bank.minerals;
    hpCurrent[lab] = 0;
    step(1);
    expect(prodUnitType[barracks]).toBe(UnitType.Marauder);
    step(22);
    expect([prodUnitType[barracks], prodQueueLen[barracks], bank.minerals]).toEqual([UnitType.Marine, 0, before + 100]);
  });

  it('lets the second of a Reactor finish, but takes no other', () => {
    const barracks = place(BuildingType.Barracks);
    const reactor = spawner.spawnAddon(barracks, AddonType.Reactor);
    step(STEP, train(barracks, 0), train(barracks, 0), train(barracks, 0));
    hpCurrent[reactor] = 0;
    step(19);
    expect([prodUnitType[barracks], prodSlot2UnitType[barracks], prodQueueLen[barracks]]).toEqual([UnitType.Marine, 0, 0]);
  });
});
