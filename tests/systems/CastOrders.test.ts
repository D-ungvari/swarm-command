import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, CommandMode, EMP_ENERGY_COST, EMP_RANGE, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { abilityReadyAt, atkLastTime, bileLandTime, cargoCapacity, commandMode, energy, hpCurrent, injectQueue, injectTimer, kd8LandTime, loadedInto, lockOnEndTime, posX, posY, resetComponents, snipeEnd } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { castTimes, faster } from '../../src/data/castTimes';
import { breakOff, castSystem } from '../../src/systems/CastSystem';
import { commandSystem } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

describe('casts on something out of reach', () => {
  let world: World;
  let time: number;
  let owner: Faction;
  const map: MapData = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE), elevation: new Uint8Array(SIZE * SIZE), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
  const resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  resources[Faction.Terran].upgrades[UpgradeType.WeaponRefit] = 1;

  beforeEach(() => {
    world = createWorld();
    configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
    time = 1;
    owner = Faction.Terran;
  });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

  function step(commands: GameCommand[] = []): void {
    time += STEP;
    commandSystem(world, commands, null as never, map, time, resources, owner);
    movementSystem(world, STEP, map, time);
    castSystem(world, STEP, time, undefined, map);
  }
  function run(seconds: number, done: () => boolean = () => false): void {
    for (let i = 0; i < seconds * 60 && !done(); i++) step();
  }
  function ghost(tile: number): number {
    const eid = spawnUnit(world, { x: at(tile), y: at(5), unitTypeId: UnitType.Ghost });
    energy[eid] = 100;
    return eid;
  }
  const emp = (units: number[], tile: number): GameCommand => ({ type: CommandType.EMP, wx: at(tile), wy: at(5), units });

  // Weapon and ability once shared one clock, so a unit in a fight could not use its ability
  it.each([
    { name: 'Corrosive Bile', caster: UnitType.Ravager, side: Faction.Zerg, type: CommandType.CorrosiveBile, used: (eid: number) => bileLandTime[eid] > 0 },
    { name: 'KD8 Charge', caster: UnitType.Reaper, side: Faction.Terran, type: CommandType.KD8Charge, used: (eid: number) => kd8LandTime[eid] > 0 },
    { name: 'Lock On', caster: UnitType.Cyclone, side: Faction.Terran, type: CommandType.LockOn, used: (eid: number) => lockOnEndTime[eid] > 0 },
    { name: 'Yamato', caster: UnitType.Battlecruiser, side: Faction.Terran, type: CommandType.Yamato, used: (_: number, victim: number) => hpCurrent[victim] === 260 },
  ])('$name can be used right after a shot, does not delay the next one, and has its own cooldown', ({ caster, side, type, used }) => {
    owner = side;
    const eid = spawnUnit(world, { x: at(5), y: at(5), unitTypeId: caster, factionId: side });
    const victim = spawnUnit(world, { x: at(8), y: at(5), hp: 500, unitTypeId: UnitType.Roach, factionId: side === Faction.Zerg ? Faction.Terran : Faction.Zerg });
    atkLastTime[eid] = time;
    step([{ type, units: [eid], wx: at(8), wy: at(5) }]);
    run(1.5 * (castTimes(type).prep ?? 0), () => used(eid, victim));
    expect(used(eid, victim)).toBe(true);
    expect(atkLastTime[eid]).toBe(1);
    const flight = type === CommandType.Yamato ? 3 / 28 : 0;
    expect(Math.abs(abilityReadyAt[eid] - (time - flight + faster(castTimes(type).cooldown!)))).toBeLessThan(0.05);
  });

  it('casts at once when in range', () => {
    const caster = ghost(5);
    step([emp([caster], 12)]);
    step();
    expect(energy[caster]).toBe(100 - EMP_ENERGY_COST);
    expect(posX[caster]).toBe(at(5));
  });

  it('walks up, fires at the edge of its range and stops there', () => {
    const caster = ghost(5);
    const victim = spawnUnit(world, { x: at(30), y: at(5), unitTypeId: UnitType.Infestor, factionId: Faction.Zerg });
    energy[victim] = 150;
    step([emp([caster], 30)]);
    expect(energy[caster]).toBe(100);
    expect(commandMode[caster]).toBe(CommandMode.Move);

    run(15, () => energy[caster] < 100);
    expect(energy[caster]).toBe(100 - EMP_ENERGY_COST);
    run(0.5);
    expect(energy[victim]).toBeLessThan(150);
    const distance = (at(30) - posX[caster]) / TILE_SIZE;
    expect(distance).toBeLessThanOrEqual(EMP_RANGE);
    expect(distance).toBeGreaterThan(EMP_RANGE - 0.5);
    const stoppedAt = posX[caster];
    run(2);
    expect(energy[caster]).toBe(100 - EMP_ENERGY_COST);
    expect(posX[caster]).toBe(stoppedAt);
    expect(commandMode[caster]).toBe(CommandMode.Idle);
  });

  it.each([
    ['Move', { type: CommandType.Move, wx: at(28), wy: at(5) }],
    ['Stop', { type: CommandType.Stop }],
    ['Hold Position', { type: CommandType.HoldPosition }],
  ])('forgets the cast when %s follows', (_, order) => {
    const caster = ghost(5);
    step([emp([caster], 30)]);
    run(1);
    expect(posX[caster]).toBeGreaterThan(at(5));
    step([{ ...order, units: [caster] }]);
    run(15);
    expect(energy[caster]).toBe(100);
  });

  it('follows a target that moves, and gives up when it dies', () => {
    const caster = ghost(5);
    const target = spawnUnit(world, { x: at(25), y: at(5), unitTypeId: UnitType.Roach, factionId: Faction.Zerg });
    const snipe: GameCommand = { type: CommandType.Snipe, wx: at(25), wy: at(5), targetEid: target, units: [caster] };
    step([snipe]);
    posY[target] = at(25);
    run(20, () => snipeEnd[caster] > 0);
    expect(snipeEnd[caster]).toBeGreaterThan(0);
    expect(posY[caster]).toBeGreaterThan(at(6));

    energy[caster] = 100;
    breakOff(world, caster, time);
    energy[caster] = 100;
    posX[target] = at(55);
    step([{ ...snipe, wx: at(55), wy: at(25) }]);
    run(0.5);
    hpCurrent[target] = 0;
    step();
    const stoppedAt = posX[caster];
    run(3);
    expect(posX[caster]).toBeCloseTo(stoppedAt, 0);
    expect(energy[caster]).toBe(100);
  });

  it('lets only the units in range answer a group cast', () => {
    const near = ghost(20);
    const far = ghost(5);
    step([emp([far, near], 25)]);
    run(1);
    expect([energy[far], energy[near]]).toEqual([100, 100 - EMP_ENERGY_COST]);
    expect(posX[far]).toBe(at(5));
  });

  it('sends a Queen to the hatchery and queues a second inject', () => {
    owner = Faction.Zerg;
    const hatchery = spawnBuilding(world, { x: at(25), y: at(5), factionId: Faction.Zerg, buildingTypeId: BuildingType.Hatchery, buildStateId: BuildState.Complete, width: 96, height: 96 });
    const queen = spawnUnit(world, { x: at(5), y: at(5), unitTypeId: UnitType.Queen, factionId: Faction.Zerg });
    energy[queen] = 50;
    const inject: GameCommand = { type: CommandType.InjectLarva, wx: at(25), wy: at(5), units: [queen] };
    step([inject]);
    expect(energy[queen]).toBe(50);
    run(15, () => energy[queen] < 50);
    expect(energy[queen]).toBe(25);
    expect(injectTimer[hatchery]).toBeGreaterThan(time);
    // She is busy for a moment; the next one waits for that
    step([{ ...inject, wx: posX[queen], wy: posY[queen] }]);
    expect(energy[queen]).toBe(25);
    run(1.7);
    expect(energy[queen]).toBe(0);
    expect(injectQueue[hatchery]).toBe(1);
  });

  it('walks a passenger to its Medivac', () => {
    const medivac = spawnUnit(world, { x: at(20), y: at(5), unitTypeId: UnitType.Medivac, isAirUnit: true });
    cargoCapacity[medivac] = 8;
    const marine = spawnUnit(world, { x: at(5), y: at(5) });
    step([{ type: CommandType.LoadTransport, units: [medivac], data: marine }]);
    expect(loadedInto[marine]).toBe(0);
    run(15, () => loadedInto[marine] > 0);
    expect(loadedInto[marine]).toBe(medivac);
    // The Medivac comes to meet them, as in StarCraft II
    expect(posX[medivac]).toBeLessThan(at(20));
  });
});
