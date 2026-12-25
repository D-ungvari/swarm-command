import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import {
  abilityReadyAt, burrowed, castAbility, energy, hpCurrent, isAir, jammedUntil, jumpCooldownEnd, loadedInto, lockOnTarget, posX, posY, resetComponents, siegeMode, stimEndTime, tumorReadyAt, zoneState,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { UNIT_DEFS } from '../../src/data/units';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { abilitySystem } from '../../src/systems/AbilitySystem';
import { assignCasters, CASTERS } from '../../src/systems/CasterChoice';
import { CAST_RANGE } from '../../src/systems/castRanges';
import { commandSystem } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import { inFlight } from '../../src/systems/Projectiles';
import { specialistSystem } from '../../src/systems/SpecialistSystem';
import { spawnBuilding, spawnUnit } from '../helpers';

/** One caster per click, as Blizzard's flag "BestUnit" has it; see systems/CasterChoice.ts. */
const STEP = 1 / 60;
const SIZE = 64;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;
let world: World;
let time: number;
let map: MapData;
const resources = { [Faction.Terran]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32).fill(0) } };

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 1;
  resources[Faction.Terran].upgrades[UpgradeType.StimPack] = 1;
  resources[Faction.Terran].upgrades[UpgradeType.WeaponRefit] = 1;
  map = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE).fill(1), elevation: new Uint8Array(128 * 128), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

function step(commands: GameCommand[] = []): void {
  time += STEP;
  commandSystem(world, commands, null as never, map, time, resources, Faction.Terran);
  movementSystem(world, STEP, map, time);
  abilitySystem(world, STEP, time, undefined, map);
  specialistSystem(world, STEP, time, map, () => 0, () => {});
}
function run(seconds: number): void { for (let i = Math.round(seconds * 60); i > 0; i--) step(); }
function unit(type: UnitType, col: number, row = 20, side = Faction.Terran): number {
  const eid = spawnUnit(world, { x: at(col), y: at(row), unitTypeId: type, factionId: side, hp: 500 });
  energy[eid] = 200;
  return eid;
}
const prey = (col: number, row = 20): number => { const eid = unit(UnitType.Roach, col, row, Faction.Zerg); isAir[eid] = 0; return eid; };
const aim = (type: CommandType, units: number[], col: number, targetEid = 0, shiftHeld = false): GameCommand => ({ type, units, wx: at(col), wy: at(20), ...(targetEid ? { targetEid } : {}), ...(shiftHeld ? { shiftHeld } : {}) });

const SINGLE = Object.entries(CASTERS).filter(([, casters]) => !casters.all && casters.unit !== undefined).map(([type, casters]) => [UNIT_DEFS[casters.unit!].name, Number(type) as CommandType, casters.unit!] as const);

describe('one caster per click', () => {
  it('covers every ability with an aim', () => {
    for (const type of Object.keys(CAST_RANGE).map(Number)) if (type !== CommandType.LoadTransport) expect(CASTERS[type as CommandType], `ability ${type}`).toBeDefined();
    expect(Object.entries(CASTERS).filter(([, casters]) => casters.all).map(([type]) => Number(type)).sort()).toEqual([CommandType.TacticalJump, CommandType.ViperConsume].sort());
  });

  it.each(SINGLE)('%s, ability %i: the nearest that can, and the next one with the next click', (_, type, caster) => {
    const [far, near, middle, empty] = [unit(caster, 10), unit(caster, 18), unit(caster, 14), unit(caster, 19)];
    energy[empty] = 0;
    abilityReadyAt[empty] = zoneState[empty] = 99;
    lockOnTarget[empty] = 1;
    if (caster === UnitType.WidowMine) burrowed[far] = burrowed[near] = burrowed[middle] = 1;
    const other = unit(UnitType.Marine, 20);
    const target = prey(24);
    const click = aim(type, [other, far, empty, near, middle], 24, target);
    // Four clicks in one step: three can, and what a unit with a cooldown has been given it cannot be given again
    const chosen = assignCasters(world, [click, click, click], time, () => []).map(({ units }) => units);
    expect(chosen).toEqual([[near], [middle], [far]]);
    // Already on their way to an earlier cast
    expect(assignCasters(world, [click], time, (eid) => (eid === near ? [CommandType.LoadTransport] : []))[0].units).toEqual([middle]);
  });

  it('leaves out who is stunned by a matrix or sits in something', () => {
    const [jammed, aboard, free] = [unit(UnitType.Ghost, 19), unit(UnitType.Ghost, 18), unit(UnitType.Ghost, 10)];
    jammedUntil[jammed] = 99;
    loadedInto[aboard] = jammed;
    const target = prey(24);
    expect(assignCasters(world, [aim(CommandType.Snipe, [jammed, aboard, free], 24, target)], time, () => [])[0].units).toEqual([free]);
    expect(assignCasters(world, [aim(CommandType.Snipe, [jammed, aboard], 24, target)], time, () => [])[0].units).toEqual([]);
  });

  it('a wounded Queen is healed by another', () => {
    const [hurt, helper] = [unit(UnitType.Queen, 20), unit(UnitType.Queen, 24)];
    hpCurrent[hurt] = 100;
    step([aim(CommandType.Transfuse, [hurt, helper], 20, hurt)]);
    expect([castAbility[hurt], castAbility[helper]]).toEqual([0, CommandType.Transfuse]);
  });

  it('orbital calls spend from the fullest', () => {
    const halls = [60, 120, 90].map((full, i) => {
      const eid = spawnBuilding(world, { x: at(10 + 8 * i), y: at(10), factionId: Faction.Terran, buildingTypeId: BuildingType.OrbitalCommand, buildStateId: BuildState.Complete });
      energy[eid] = full;
      return eid;
    });
    step([CommandType.ScannerSweep, CommandType.ScannerSweep, CommandType.ScannerSweep].map((type) => aim(type, halls, 40)));
    expect(halls.map((eid) => Math.floor(energy[eid]))).toEqual([60, 20, 40]);
  });

  it('only a tumor that reaches the spot plants there', () => {
    const tumors = [10, 30, 34].map((col) => spawnBuilding(world, { x: at(col), y: at(20), factionId: Faction.Zerg, buildingTypeId: BuildingType.CreepTumor, buildStateId: BuildState.Complete }));
    for (const eid of tumors) tumorReadyAt[eid] = 0.5;
    const click = aim(CommandType.PlantTumor, tumors, 26);
    expect(assignCasters(world, [click, click], time, () => []).map(({ units }) => units)).toEqual([[tumors[1]], [tumors[2]]]);
  });
});

describe('in a match', () => {
  it('Ravagers spread the shots of quick presses, and nobody shoots twice', () => {
    const ravagers = [16, 17, 18].map((col) => unit(UnitType.Ravager, col));
    step([aim(CommandType.CorrosiveBile, ravagers, 24)]);
    expect(inFlight(world)).toHaveLength(1);
    step([aim(CommandType.CorrosiveBile, ravagers, 23), aim(CommandType.CorrosiveBile, ravagers, 22), aim(CommandType.CorrosiveBile, ravagers, 21)]);
    expect(inFlight(world).map(({ toX }) => toX)).toEqual([at(24), at(23), at(22)]);
    expect(ravagers.every((eid) => abilityReadyAt[eid] > time)).toBe(true);
  });

  it('three Ghosts, three clicks on one target: three shots, 50 energy each', () => {
    const ghosts = [16, 17, 18].map((col) => unit(UnitType.Ghost, col));
    const target = prey(24);
    hpCurrent[target] = 5000;
    for (let i = 0; i < 3; i++) { step([aim(CommandType.Snipe, ghosts, 24, target)]); run(0.1); }
    expect(ghosts.map((eid) => Math.floor(energy[eid] / 10))).toEqual([15, 15, 15]);
    run(2);
    expect(hpCurrent[target]).toBe(5000 - 3 * 130);
  });

  it('those out of reach walk there one by one', () => {
    const ghosts = [4, 6].map((col) => unit(UnitType.Ghost, col));
    const target = prey(30);
    step([aim(CommandType.Snipe, ghosts, 30, target)]);
    run(0.5);
    expect(posX[ghosts[0]]).toBe(at(4));
    expect(posX[ghosts[1]]).toBeGreaterThan(at(6));
    step([aim(CommandType.Snipe, ghosts, 30, target)]);
    run(0.5);
    expect(posX[ghosts[0]]).toBeGreaterThan(at(4));
  });

  it('with Shift different units first, then the same ones again as far as their energy goes', () => {
    const queens = [16, 17].map((col) => unit(UnitType.Queen, col));
    for (const eid of queens) energy[eid] = 101;
    const friends = [0, 1, 2, 3, 4].map((i) => { const eid = unit(UnitType.Ultralisk, 20, 18 + i); hpCurrent[eid] = 100; return eid; });
    step(friends.map((eid) => aim(CommandType.Transfuse, queens, 20, eid, true)));
    run(0.4);
    expect(friends.map((eid) => hpCurrent[eid] >= 175)).toEqual([true, true, false, false, false]);
    run(1.5);
    expect(friends.map((eid) => hpCurrent[eid] >= 175)).toEqual([true, true, true, true, false]);
  });

  it('Yamato Cannons: one click, one ship; the next click finds the next', () => {
    const ships = [20, 21, 22].map((col) => unit(UnitType.Battlecruiser, col));
    const target = prey(28);
    step([aim(CommandType.Yamato, ships, 28, target)]);
    expect(ships.map((eid) => castAbility[eid])).toEqual([0, 0, CommandType.Yamato]);
    step([aim(CommandType.Yamato, ships, 28, target)]);
    expect(ships.map((eid) => castAbility[eid])).toEqual([0, CommandType.Yamato, CommandType.Yamato]);
  });

  it('all Battlecruisers jump and all Vipers consume, each from its own place', () => {
    const ships = [20, 22].map((col) => unit(UnitType.Battlecruiser, col));
    step([aim(CommandType.TacticalJump, ships, 50)]);
    run(1.1);
    expect(ships.every((eid) => jumpCooldownEnd[eid] > time)).toBe(true);
    const vipers = [10, 40].map((col) => unit(UnitType.Viper, col, 40));
    for (const eid of vipers) energy[eid] = 20;
    const meal = spawnBuilding(world, { x: at(24), y: at(40), factionId: Faction.Terran, buildingTypeId: BuildingType.Hatchery, buildStateId: BuildState.Complete, hp: 1500 });
    step([{ type: CommandType.ViperConsume, units: vipers, targetEid: meal, wx: at(24), wy: at(40) }]);
    run(5);
    expect(vipers.map((eid) => castAbility[eid])).toEqual([CommandType.ViperConsume, CommandType.ViperConsume]);
  });

  it('what has no aim still goes to everybody', () => {
    const marines = [10, 11].map((col) => unit(UnitType.Marine, col));
    const tanks = [14, 16].map((col) => unit(UnitType.SiegeTank, col));
    step([{ type: CommandType.Stim, units: marines }, { type: CommandType.SiegeToggle, units: tanks, data: 1 }]);
    expect(marines.every((eid) => stimEndTime[eid] > time)).toBe(true);
    expect(tanks.every((eid) => siegeMode[eid] !== 0)).toBe(true);
    expect(posY[marines[0]]).toBe(at(20));
  });
});
