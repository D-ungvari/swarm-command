import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import {
  buildProgress, buildState, hpCurrent, larvaCount, posX, prodQueueLen, prodUnitType, resetComponents, workerBaseX, workerBaseY, workerCarrying, workerState,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { markBuildingTiles, type MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnResource, spawnUnit, spawnWorker } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

describe('order and economy rules', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let simulation: Simulation;
  let time: number;
  let born: number[];
  let structures: number[];

  beforeEach(() => {
    world = createWorld();
    const area = SIZE * SIZE;
    map = {
      tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
      creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
    };
    const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
    resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    simulation = new Simulation({ world, map, resources });
    time = 0;
    born = [];
    structures = [];
  });

  afterEach(() => {
    simulation.dispose();
    for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
  });

  function structure(type: BuildingType, owner: Faction, col: number, row: number): number {
    const def = BUILDING_DEFS[type]!;
    const eid = spawnBuilding(world, { factionId: owner, buildingTypeId: type, x: at(col), y: at(row), hp: def.hp, buildStateId: BuildState.Complete });
    markBuildingTiles(map, col, row, def.tileWidth, def.tileHeight);
    return eid;
  }

  function step(commands: GameCommand[] = [], owner: Faction = Faction.Terran): void {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands, viewport: null as never, playerFaction: owner, fogEnabled: false,
      spawnUnit: () => 0,
      spawnProducedUnit: (type, fac, x, y) => { born.push(type); return spawnUnit(world, { x, y, unitTypeId: type, factionId: fac, damage: 0 }); },
      spawnBuilding: (type, fac, col, row) => {
        const eid = spawnBuilding(world, { factionId: fac, buildingTypeId: type, x: at(col), y: at(row), buildTime: 5 });
        structures.push(eid);
        return eid;
      },
      clearEntity: () => {},
    });
  }
  const run = (seconds: number, owner: Faction = Faction.Terran): void => { for (let i = 0; i < seconds * 60; i++) step([], owner); };
  const train = (type: BuildingType, unit: UnitType, hall: number): GameCommand =>
    ({ type: CommandType.Produce, data: BUILDING_DEFS[type]!.produces.indexOf(unit), units: [hall] });
  const effect = (): unknown => simulation.lastCommandResults[0].effect;

  it('picks the attack-move up again after the enemy on the way is dead', () => {
    const marine = spawnUnit(world, { x: at(5), y: at(10), unitTypeId: UnitType.Marine, factionId: Faction.Terran, damage: 20, range: 5 * TILE_SIZE, speed: 100 });
    const zergling = spawnUnit(world, { x: at(20), y: at(10), unitTypeId: UnitType.Zergling, factionId: Faction.Zerg, damage: 0, hp: 35 });
    step([{ type: CommandType.AttackMove, wx: at(40), wy: at(10), units: [marine] }]);
    run(20);
    expect(hpCurrent[zergling]).toBeLessThanOrEqual(0);
    expect(posX[marine]).toBeGreaterThan(at(38));
  });

  it('takes nothing when an order is refused', () => {
    const barracks = structure(BuildingType.Barracks, Faction.Terran, 10, 10);
    const hatchery = structure(BuildingType.Hatchery, Faction.Zerg, 40, 40);
    const worker = spawnWorker(world, { x: at(20), y: at(20) });
    larvaCount[hatchery] = 3;
    const check = (owner: Faction, change: Partial<PlayerResources>, command: GameCommand, reason: string): void => {
      Object.assign(resources[owner], { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50 }, change);
      const before = { ...resources[owner] };
      step([command], owner);
      expect(effect()).toEqual({ status: 'rejected', reason });
      expect(resources[owner]).toEqual(before);
    };
    check(Faction.Terran, { minerals: 49 }, train(BuildingType.Barracks, UnitType.Marine, barracks), 'insufficient-minerals');
    check(Faction.Terran, { supplyProvided: 0 }, train(BuildingType.Barracks, UnitType.Marine, barracks), 'insufficient-supply');
    check(Faction.Terran, { minerals: 10 }, { type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: at(20), wy: at(22), units: [worker] }, 'insufficient-minerals');
    check(Faction.Terran, { gas: 0 }, { type: CommandType.Addon, data: 1, units: [barracks] }, 'insufficient-gas');
    check(Faction.Zerg, { minerals: 10 }, train(BuildingType.Hatchery, UnitType.Drone, hatchery), 'insufficient-minerals');
    expect([prodUnitType[barracks], prodQueueLen[barracks], prodUnitType[hatchery], prodQueueLen[hatchery], larvaCount[hatchery]]).toEqual([0, 0, 0, 0, 3]);
  });

  it('uses one larva, one payment and one egg per Zerg order, and gives the larva back on cancel', () => {
    const hatchery = structure(BuildingType.Hatchery, Faction.Zerg, 20, 20);
    larvaCount[hatchery] = 3;
    step([train(BuildingType.Hatchery, UnitType.Drone, hatchery), train(BuildingType.Hatchery, UnitType.Drone, hatchery)], Faction.Zerg);
    expect(larvaCount[hatchery]).toBe(1);
    expect(resources[Faction.Zerg].minerals).toBe(900);
    step([{ type: CommandType.Cancel, units: [hatchery] }], Faction.Zerg);
    expect(larvaCount[hatchery]).toBe(2);
    expect(resources[Faction.Zerg].minerals).toBe(950);
    run(13, Faction.Zerg);
    expect(born).toEqual([UnitType.Drone]);
  });

  it('stops a structure when its SCV is called away, and lets it continue later', () => {
    const worker = spawnWorker(world, { x: at(20), y: at(20), speed: 100 });
    step([{ type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: at(21), wy: at(20), units: [worker] }]);
    run(2);
    expect(structures).toHaveLength(1);
    step([{ type: CommandType.Move, wx: at(40), wy: at(20), units: [worker] }]);
    const reached = buildProgress[structures[0]];
    expect(reached).toBeGreaterThan(0);
    run(6);
    expect(buildProgress[structures[0]]).toBeCloseTo(reached);
    expect(posX[worker]).toBeGreaterThan(at(30));
    // Another right click sends it back to finish the job
    step([{ type: CommandType.Move, wx: at(21), wy: at(20), targetEid: structures[0], units: [worker] }]);
    run(14);
    expect(buildState[structures[0]]).toBe(BuildState.Complete);
  });

  it('brings minerals to the town hall next to the patch, not to the one the worker came from', () => {
    structure(BuildingType.CommandCenter, Faction.Terran, 8, 30);
    structure(BuildingType.CommandCenter, Faction.Terran, 48, 30);
    const worker = spawnWorker(world, { x: at(12), y: at(30), speed: 100, baseX: at(8), baseY: at(30) });
    const patch = spawnResource(world, { x: at(48), y: at(23), remaining: 1500 });
    step([{ type: CommandType.Move, wx: at(48), wy: at(23), targetEid: patch, units: [worker] }]);
    run(15);
    const before = resources[Faction.Terran].minerals;
    let west = Infinity;
    for (let i = 0; i < 60 * 30; i++) { step(); west = Math.min(west, posX[worker]); }
    expect(west).toBeGreaterThan(at(38));
    expect(resources[Faction.Terran].minerals - before).toBeGreaterThanOrEqual(20);
  });

  it('keeps cargo through other orders, and only a finished town hall takes it', () => {
    const near = structure(BuildingType.CommandCenter, Faction.Terran, 20, 30);
    const worker = spawnWorker(world, { x: at(30), y: at(30), speed: 100, baseX: at(20), baseY: at(30) });
    workerCarrying[worker] = 5;
    step([{ type: CommandType.Move, wx: at(32), wy: at(30), units: [worker] }]);
    run(2);
    expect(workerCarrying[worker]).toBe(5);

    step([{ type: CommandType.ReturnCargo, units: [worker] }]);
    expect(workerState[worker]).toBe(WorkerState.ReturningToBase);
    hpCurrent[near] = 0;
    run(6);
    expect(resources[Faction.Terran].minerals).toBe(1000);
    expect(workerCarrying[worker]).toBe(5);

    const next = structure(BuildingType.CommandCenter, Faction.Terran, 40, 30);
    step([{ type: CommandType.Move, wx: at(40), wy: at(30), targetEid: next, units: [worker] }]);
    run(8);
    expect(resources[Faction.Terran].minerals).toBe(1005);
    expect(workerCarrying[worker]).toBe(0);
    expect([workerBaseX[worker], workerBaseY[worker]]).toEqual([at(40), at(30)]);
  });
});
