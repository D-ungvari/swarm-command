import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { fitsBunker } from '../../src/data/cargo';
import { UNIT_DEFS } from '../../src/data/units';
import { upgradeDef } from '../../src/data/upgrades';
import { tieAddon } from '../../src/ecs/addons';
import {
  atkRange, baseArmor, bodyRadius, bonusDmg, buildState, BUILDING, buildingType, burrowed, cargoCapacity, cargoCount, cloaked, energy, faction, HEALTH, hellbatMode, hpCurrent, hpMax, labResearch, loadedInto, moveSpeed,
  POSITION, posX, posY, researchWaitingLen, resetComponents,
} from '../../src/ecs/components';
import { addEntity, createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { cancelResearch, startResearch, upgradeSystem } from '../../src/systems/UpgradeSystem';
import { rolls, upgradeNewUnit } from '../../src/systems/UnitTraits';
import type { PlayerResources } from '../../src/types';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let map: MapData;
let simulation: Simulation;
let time: number;
let owner: Faction;
let banks: Record<number, PlayerResources>;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  map = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 2000, gas: 2000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(UpgradeType.COUNT) });
  banks = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  simulation = new Simulation({ world, map, resources: banks });
  time = 10;
  owner = Faction.Terran;
});
afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function unit(type: UnitType, side: number, x: number, y: number): number {
  const def = UNIT_DEFS[type]!;
  const eid = spawnUnit(world, {
    x, y, unitTypeId: type, factionId: side, hp: def.hp, damage: def.damage, range: def.range * TILE_SIZE, cooldown: def.attackCooldown, splash: def.splashRadius, speed: def.speed * TILE_SIZE,
    bonusDamage: def.bonusDamage, bonusVsTag: def.bonusVsTag, armorClassId: def.armorClass, isAirUnit: def.isAir === 1, canTargetGroundUnit: def.canTargetGround === 1, canTargetAirUnit: def.canTargetAir === 1,
  });
  baseArmor[eid] = def.baseArmor;
  bodyRadius[eid] = TILE_SIZE / 2;
  upgradeNewUnit(eid, banks[side].upgrades);
  return eid;
}
function structure(type: BuildingType, side: Faction): number {
  const eid = addEntity(world);
  world.mask[eid] = POSITION | HEALTH | BUILDING;
  posX[eid] = posY[eid] = at(5);
  buildingType[eid] = type;
  buildState[eid] = BuildState.Complete;
  faction[eid] = side;
  hpCurrent[eid] = hpMax[eid] = 1000;
  return eid;
}
function step(seconds = STEP, commands: GameCommand[] = []): void {
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: owner, fogEnabled: false,
      spawnUnit: unit, spawnProducedUnit: unit, clearEntity: () => {},
    });
  }
}
/** Research done the regular way, at the structure it belongs to. */
function finish(type: UpgradeType, building: BuildingType, side: Faction): void {
  const host = structure(building, side);
  const place = upgradeDef(type)?.lab ? structure(BuildingType.TechLab, side) : host;
  if (place !== host) tieAddon(host, place);
  expect(startResearch(world, place, type, banks[side])).toBe('started');
  upgradeSystem(world, 1000, banks);
  expect(banks[side].upgrades[type]).toBe(1);
  hpCurrent[place] = hpCurrent[host] = 0;
}

describe('waiting research', () => {
  it('is paid at once, begins on its own and is given back last first', () => {
    const bay = structure(BuildingType.EngineeringBay, Faction.Terran);
    const bank = banks[Faction.Terran];
    expect(startResearch(world, bay, UpgradeType.InfantryWeapons, bank, true)).toBe('started');
    expect(startResearch(world, bay, UpgradeType.HiSecTracking, bank, true)).toBe('queued');
    expect(startResearch(world, bay, UpgradeType.BuildingArmor, bank, true)).toBe('queued');
    expect(startResearch(world, bay, UpgradeType.HiSecTracking, bank, true)).toBe('busy');
    expect(bank.minerals).toBe(2000 - 100 - 100 - 150);
    cancelResearch(bay, bank);
    expect([bank.minerals, bank.gas, researchWaitingLen[bay]]).toEqual([1800, 1800, 1]);
    upgradeSystem(world, 114, banks);
    expect(bank.upgrades[UpgradeType.InfantryWeapons]).toBe(1);
    upgradeSystem(world, 57, banks);
    expect([bank.upgrades[UpgradeType.HiSecTracking], bank.upgrades[UpgradeType.BuildingArmor], bank.minerals]).toEqual([1, 0, 1800]);
  });

  it('runs in a Hatchery beside its larvae', () => {
    const hatchery = structure(BuildingType.Hatchery, Faction.Zerg);
    expect(startResearch(world, hatchery, UpgradeType.Burrow, banks[Faction.Zerg])).toBe('started');
    expect(labResearch[hatchery]).toBe(UpgradeType.Burrow + 1);
  });
});

describe('locked abilities', () => {
  it('refuse until the research is done: cloak', () => {
    const ghost = unit(UnitType.Ghost, Faction.Terran, at(20), at(20));
    energy[ghost] = 100;
    const cloak: GameCommand = { type: CommandType.Cloak, data: 1, units: [ghost] };
    step(0.2, [cloak]);
    expect(cloaked[ghost]).toBe(0);
    banks[Faction.Terran].upgrades[UpgradeType.PersonalCloaking] = 1;
    step(0.2, [cloak]);
    expect(cloaked[ghost]).toBe(1);
  });

  it('refuse until the research is done: burrow', () => {
    owner = Faction.Zerg;
    const roach = unit(UnitType.Roach, Faction.Zerg, at(20), at(20));
    const mine = unit(UnitType.Lurker, Faction.Zerg, at(30), at(30));
    const down: GameCommand = { type: CommandType.Burrow, data: 1, units: [roach, mine] };
    step(2, [down]);
    expect([burrowed[roach], burrowed[mine]]).toEqual([0, 1]);
    banks[Faction.Zerg].upgrades[UpgradeType.Burrow] = 1;
    step(2, [{ ...down, units: [roach] }]);
    expect(burrowed[roach]).toBe(1);
  });
});

describe('underground', () => {
  it('a Roach moves only with Tunneling Claws', () => {
    owner = Faction.Zerg;
    banks[Faction.Zerg].upgrades[UpgradeType.Burrow] = 1;
    const roach = unit(UnitType.Roach, Faction.Zerg, at(20), at(20));
    step(1, [{ type: CommandType.Burrow, data: 1, units: [roach] }]);
    const go: GameCommand = { type: CommandType.Move, wx: at(40), wy: at(20), units: [roach] };
    step(1, [go]);
    expect(posX[roach]).toBe(at(20));
    structure(BuildingType.Lair, Faction.Zerg);
    finish(UpgradeType.TunnelingClaws, BuildingType.RoachWarren, Faction.Zerg);
    step(1, [go]);
    expect(posX[roach]).toBeGreaterThan(at(21));
    expect(moveSpeed[roach] / TILE_SIZE).toBeCloseTo(1.97, 2);
  });

  it('nobody but a Lurker fights', () => {
    owner = Faction.Zerg;
    banks[Faction.Zerg].upgrades[UpgradeType.Burrow] = 1;
    const ling = unit(UnitType.Zergling, Faction.Zerg, at(20), at(20));
    const marine = unit(UnitType.Medivac, Faction.Terran, at(21), at(20));
    step(3, [{ type: CommandType.Burrow, data: 1, units: [ling] }]);
    expect(hpCurrent[marine]).toBe(UNIT_DEFS[UnitType.Medivac]!.hp);
  });
});

describe('changing shape', () => {
  it('takes a moment, less with Smart Servos', () => {
    const slow = unit(UnitType.Hellion, Faction.Terran, at(20), at(20));
    structure(BuildingType.Armory, Faction.Terran);
    step(2, [{ type: CommandType.SiegeToggle, units: [slow] }]);
    expect(hellbatMode[slow]).toBe(0);
    step(1);
    expect(hellbatMode[slow]).toBe(1);
    finish(UpgradeType.SmartServos, BuildingType.Factory, Faction.Terran);
    step(1.6, [{ type: CommandType.SiegeToggle, units: [slow] }]);
    expect(hellbatMode[slow]).toBe(0);
  });

  it('needs an Armory for the Hellbat, and for the way back', () => {
    const car = unit(UnitType.Hellion, Faction.Terran, at(20), at(20));
    step(4, [{ type: CommandType.SiegeToggle, units: [car], data: 1 }]);
    expect(hellbatMode[car]).toBe(0);
    const armory = structure(BuildingType.Armory, Faction.Terran);
    step(4, [{ type: CommandType.SiegeToggle, units: [car], data: 1 }]);
    expect(hellbatMode[car]).toBe(1);
    hpCurrent[armory] = 0;
    step(4, [{ type: CommandType.SiegeToggle, units: [car], data: 2 }]);
    expect(hellbatMode[car]).toBe(1);
    structure(BuildingType.Armory, Faction.Terran);
    step(4, [{ type: CommandType.SiegeToggle, units: [car], data: 2 }]);
    expect(hellbatMode[car]).toBe(0);
  });

  it('makes a Hellbat of four slots out of a Hellion of two, outside of the transport only', () => {
    structure(BuildingType.Armory, Faction.Terran);
    const carrier = unit(UnitType.Medivac, Faction.Terran, at(20), at(20));
    cargoCapacity[carrier] = 8;
    const load = (eid: number): GameCommand => ({ type: CommandType.LoadTransport, units: [carrier], data: eid });
    const shift = (eid: number, data: number): GameCommand => ({ type: CommandType.SiegeToggle, units: [eid], data });
    const cars = [0, 1, 2].map((i) => unit(UnitType.Hellion, Faction.Terran, at(20) + i, at(20)));
    // Nobody steps in halfway through the change
    step(0.5, [shift(cars[0], 1)]);
    step(0.5, [load(cars[0])]);
    expect(loadedInto[cars[0]]).toBe(0);
    step(4, [shift(cars[1], 1)]);
    expect(cars.map((eid) => hellbatMode[eid])).toEqual([1, 1, 0]);
    for (const eid of [cars[0], cars[2]]) step(1, [load(eid)]);
    expect(cargoCount[carrier]).toBe(6);
    // Two slots are free: enough for a Hellion, too little for the second Hellbat
    step(1, [load(cars[1])]);
    expect([loadedInto[cars[1]], cargoCount[carrier]]).toEqual([0, 6]);
    // Inside, orders to change shape come to nothing
    step(4, [shift(cars[0], 2), shift(cars[2], 1)]);
    expect([hellbatMode[cars[0]], hellbatMode[cars[2]], cargoCount[carrier]]).toEqual([1, 0, 6]);
    step(4, [shift(cars[1], 2)]);
    step(1, [load(cars[1])]);
    expect(cargoCount[carrier]).toBe(8);
    step(10, [{ type: CommandType.UnloadTransport, units: [carrier] }]);
    expect([cargoCount[carrier], ...cars.map((eid) => loadedInto[eid])]).toEqual([0, 0, 0, 0]);
    // Neither shape is let into a Bunker (Biological, IsNotHellionTank)
    expect([UnitType.Hellion, UnitType.WidowMine].some(fitsBunker)).toBe(false);
  });

  it('keeps Infernal Pre-Igniter right in both forms', () => {
    const car = unit(UnitType.Hellion, Faction.Terran, at(20), at(20));
    structure(BuildingType.Armory, Faction.Terran);
    finish(UpgradeType.InfernalPreIgniter, BuildingType.Factory, Faction.Terran);
    expect(bonusDmg[car]).toBe(UNIT_DEFS[UnitType.Hellion]!.bonusDamage + 5);
    step(3, [{ type: CommandType.SiegeToggle, units: [car] }]);
    expect(bonusDmg[car]).toBe(12);
    step(3, [{ type: CommandType.SiegeToggle, units: [car] }]);
    expect(bonusDmg[car]).toBe(UNIT_DEFS[UnitType.Hellion]!.bonusDamage + 5);
  });
});

describe('upgrades on units', () => {
  it('reach those that live and those that come later, alike', () => {
    structure(BuildingType.Lair, Faction.Zerg);
    const before = unit(UnitType.Baneling, Faction.Zerg, at(20), at(20));
    const old = unit(UnitType.Ultralisk, Faction.Zerg, at(30), at(30));
    expect(rolls(before)).toBe(false);
    finish(UpgradeType.CentrifugalHooks, BuildingType.BanelingNest, Faction.Zerg);
    finish(UpgradeType.ChitinousPlating, BuildingType.UltraliskCavern, Faction.Zerg);
    const after = unit(UnitType.Baneling, Faction.Zerg, at(22), at(20));
    const young = unit(UnitType.Ultralisk, Faction.Zerg, at(40), at(30));
    for (const eid of [before, after]) expect([rolls(eid), hpMax[eid], hpCurrent[eid], moveSpeed[eid] / TILE_SIZE]).toEqual([true, 35, 35, expect.closeTo(4.13, 2)]);
    for (const eid of [old, young]) expect(baseArmor[eid]).toBe(UNIT_DEFS[UnitType.Ultralisk]!.baseArmor + 2);
  });

  it('make an Ultralisk faster everywhere but on creep', () => {
    structure(BuildingType.Hive, Faction.Zerg);
    owner = Faction.Zerg;
    const way = (beast: number): number => {
      const from = posX[beast];
      step(1.5, [{ type: CommandType.Move, wx: at(50), wy: posY[beast], units: [beast] }]);
      return (posX[beast] - from) / TILE_SIZE;
    };
    const [plain, plainOnCreep] = [25, 32].map((row) => { if (row === 32) map.creepMap.fill(1); return way(unit(UnitType.Ultralisk, Faction.Zerg, at(10), at(row))); });
    finish(UpgradeType.AnabolicSynthesis, BuildingType.UltraliskCavern, Faction.Zerg);
    const onCreep = way(unit(UnitType.Ultralisk, Faction.Zerg, at(10), at(39)));
    map.creepMap.fill(0);
    const off = way(unit(UnitType.Ultralisk, Faction.Zerg, at(10), at(46)));
    expect(off / plain).toBeCloseTo(4.72 / 4.13, 1);
    expect(onCreep / plainOnCreep).toBeCloseTo(1, 2);
  });

  it('give Lurkers 2 more range and leave the other side alone', () => {
    structure(BuildingType.Hive, Faction.Zerg);
    const lurker = unit(UnitType.Lurker, Faction.Zerg, at(20), at(20));
    const marine = unit(UnitType.Marine, Faction.Terran, at(50), at(50));
    finish(UpgradeType.SeismicSpines, BuildingType.LurkerDen, Faction.Zerg);
    expect(atkRange[lurker] / TILE_SIZE).toBe(UNIT_DEFS[UnitType.Lurker]!.range + 2);
    expect(atkRange[marine] / TILE_SIZE).toBe(UNIT_DEFS[UnitType.Marine]!.range);
  });
});
