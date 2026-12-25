import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmorClass, BuildingType, BuildState, CommandMode, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { isLevelled } from '../../src/data/upgrades';
import {
  atkDamage, abilityReadyAt, armorClass, bileLandTime, blindingCloudEndTime, bodyRadius, burrowed, castAbility, commandMode, digState, draggedUntil, energy, fungalEnd, hpCurrent, injectTimer, isAir, jammedUntil,
  jumpCooldownEnd, loadedInto, mindHome, neuralEndTime, neuralTarget, parasiticBombEndTime, posX, posY, resetComponents,
} from '../../src/ecs/components';
import { castProgress, inTransit } from '../../src/ecs/casting';
import { disposeEntity } from '../../src/ecs/EntityLifecycle';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import type { SimulationEvent } from '../../src/simulation/SimulationEvents';
import { abilitySystem } from '../../src/systems/AbilitySystem';
import { activeClouds } from '../../src/systems/CastSystem';
import { combatSystem } from '../../src/systems/CombatSystem';
import { commandSystem } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import { mindControlSystem } from '../../src/systems/MindControl';
import { inFlight } from '../../src/systems/Projectiles';
import { specialistSystem } from '../../src/systems/SpecialistSystem';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 64;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let time: number;
let events: SimulationEvent[];
let map: MapData;
/** Everything but the levels of weapons and armour is researched. */
const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: Uint8Array.from({ length: UpgradeType.COUNT }, (_, type) => (isLevelled(type) ? 0 : 1)) });
let resources: Record<number, PlayerResources>;

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 1;
  events = [];
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  map = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE).fill(1), elevation: new Uint8Array(128 * 128), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

function step(commands: GameCommand[] = []): void {
  time += STEP;
  const sink = { emit: (event: SimulationEvent) => { events.push(event); } };
  commandSystem(world, commands, null as never, map, time, resources, Faction.Terran, sink);
  movementSystem(world, STEP, map, time);
  combatSystem(world, STEP, time, map, resources, sink);
  abilitySystem(world, STEP, time, sink, map);
  mindControlSystem(world, time, resources, sink);
  specialistSystem(world, STEP, time, map, () => 0, () => {});
}
/** Seconds until something is so, to the tick; Infinity if it never is. */
function until(done: () => boolean, most = 20): number {
  const start = time;
  while (!done()) { if (time - start > most) return Infinity; step(); }
  return time - start;
}
function run(seconds: number): void { for (let i = Math.round(seconds * 60); i > 0; i--) step(); }

function unit(type: UnitType, side: Faction, col: number, row = 20, hp?: number): number {
  const eid = spawnUnit(world, { x: at(col), y: at(row), unitTypeId: type, factionId: side, ...(hp ? { hp } : {}) });
  energy[eid] = 200;
  return eid;
}
/** Stands there with a lot of life and hurts nobody. */
function dummy(col: number, row = 20, type = UnitType.Overlord, side = Faction.Zerg): number {
  const eid = unit(type, side, col, row, 5000);
  isAir[eid] = 0;
  return eid;
}
const cast = (type: CommandType, caster: number, target: number, extra: Partial<GameCommand> = {}): GameCommand => ({ type, units: [caster], targetEid: target, wx: posX[target], wy: posY[target], ...extra });
const spot = (type: CommandType, caster: number, col: number, row = 20): GameCommand => ({ type, units: [caster], targetEid: 0, wx: at(col), wy: at(row) });
const move = (eid: number, col: number, row = 20, shiftHeld = false): GameCommand => ({ type: CommandType.Move, units: [eid], wx: at(col), wy: at(row), shiftHeld });

describe('Yamato Cannon', () => {
  function duel(): [ship: number, prey: number] {
    return [unit(UnitType.Battlecruiser, Faction.Terran, 20, 20, 550), dummy(28)];
  }

  it('charges for 2.14 seconds, then its shell has to fly', () => {
    const [ship, prey] = duel();
    step([cast(CommandType.Yamato, ship, prey)]);
    const begun = time;
    expect(castProgress(ship, time)).toBeCloseTo(0, 1);
    run(1.07);
    expect(castProgress(ship, time)).toBeCloseTo(0.5, 1);
    expect([hpCurrent[prey], abilityReadyAt[ship]]).toEqual([5000, 0]);
    until(() => inFlight(world).length > 0);
    expect(time - begun).toBeCloseTo(2.143, 1);
    expect(castProgress(ship, time)).toBe(0);
    expect(abilityReadyAt[ship]).toBeCloseTo(time + 71.43, 1);
    until(() => hpCurrent[prey] < 5000);
    expect(5000 - hpCurrent[prey]).toBe(240);
    expect(time - begun).toBeCloseTo(2.143 + 8 / 28, 1);
  });

  it('stands and holds its fire, whatever it is told, and then does as told', () => {
    const [ship, prey] = duel();
    unit(UnitType.Zergling, Faction.Zerg, 22, 20, 5000);
    step([cast(CommandType.Yamato, ship, prey)]);
    step([move(ship, 10)]);
    step([{ type: CommandType.Stop, units: [ship] }]);
    step([move(ship, 40)]);
    const wounds = hpCurrent[3];
    run(2);
    expect(posX[ship]).toBe(at(20));
    expect(hpCurrent[3]).toBe(wounds);
    until(() => hpCurrent[prey] < 5000);
    run(2);
    expect(posX[ship]).toBeGreaterThan(at(21));
  });

  it('is lost with the ship, but a shell in the air still arrives', () => {
    const [ship, prey] = duel();
    step([cast(CommandType.Yamato, ship, prey)]);
    run(1);
    hpCurrent[ship] = 0;
    disposeEntity(world, ship);
    run(3);
    expect(hpCurrent[prey]).toBe(5000);
    const next = unit(UnitType.Battlecruiser, Faction.Terran, 20, 20, 550);
    step([cast(CommandType.Yamato, next, prey)]);
    until(() => inFlight(world).length > 0);
    hpCurrent[next] = 0;
    disposeEntity(world, next);
    run(1);
    expect(hpCurrent[prey]).toBe(4760);
  });

  it.each([
    ['a stun', (ship: number) => { draggedUntil[ship] = time + 1; }],
    ['an Interference Matrix', (ship: number) => { jammedUntil[ship] = time + 1; }],
    ['the death of its target', (_: number, prey: number) => { hpCurrent[prey] = 0; }],
    ['a target that hides', (_: number, prey: number) => { burrowed[prey] = 1; }],
    ['a target that flees out of sight', (_: number, prey: number) => { posX[prey] = at(45); }],
  ])('is broken off by %s, and costs its cooldown', (_, upset) => {
    const [ship, prey] = duel();
    step([cast(CommandType.Yamato, ship, prey)]);
    run(1);
    upset(ship, prey);
    step();
    expect(castAbility[ship]).toBe(0);
    expect(abilityReadyAt[ship]).toBeCloseTo(time + 71.43, 1);
    run(3);
    expect(inFlight(world)).toHaveLength(0);
  });

  it('does not begin, and costs nothing, under a stun or a matrix', () => {
    const [ship, prey] = duel();
    draggedUntil[ship] = time + 1;
    step([cast(CommandType.Yamato, ship, prey)]);
    draggedUntil[ship] = 0;
    jammedUntil[ship] = time + 1;
    step([{ type: CommandType.TacticalJump, units: [ship], wx: at(50), wy: at(40) }]);
    expect([castAbility[ship], abilityReadyAt[ship], jumpCooldownEnd[ship]]).toEqual([0, 0, 0]);
  });

  it('is dodged by nobody who only steps out of range', () => {
    const [ship, prey] = duel();
    step([cast(CommandType.Yamato, ship, prey)]);
    run(1);
    posX[prey] = at(31);
    run(2.5);
    expect(hpCurrent[prey]).toBe(4760);
  });

  it('lets the rest of the group go on when one ship is charging', () => {
    const [ship, prey] = duel();
    const other = unit(UnitType.Marine, Faction.Terran, 20, 30);
    step([cast(CommandType.Yamato, ship, prey)]);
    step([{ ...move(ship, 20, 40), units: [ship, other] }]);
    run(1);
    expect(posY[ship]).toBe(at(20));
    expect(posY[other]).toBeGreaterThan(at(31));
  });
});

describe('queues with Shift', () => {
  it('walks on after a cast, and casts again after that', () => {
    const queen = unit(UnitType.Queen, Faction.Zerg, 20);
    const hall = spawnBuilding(world, { x: at(20), y: at(24), factionId: Faction.Zerg, buildingTypeId: BuildingType.Hatchery, buildStateId: BuildState.Complete, width: 96, height: 96 });
    const next = spawnBuilding(world, { x: at(40), y: at(24), factionId: Faction.Zerg, buildingTypeId: BuildingType.Hatchery, buildStateId: BuildState.Complete, width: 96, height: 96 });
    const inject = (hatchery: number, shiftHeld: boolean): GameCommand => cast(CommandType.InjectLarva, queen, hatchery, { shiftHeld });
    // All three in one step, as a quick hand or a slow frame gives them
    step([inject(hall, false), move(queen, 30, 20, true), inject(next, true)]);
    until(() => injectTimer[hall] > 0);
    const there = posX[queen];
    run(1.5);
    expect(posX[queen]).toBe(there);
    until(() => posX[queen] > at(29), 40);
    expect(until(() => injectTimer[next] > 0, 60)).toBeLessThan(60);
  });

  it('forgets what was queued when a plain order comes', () => {
    const [ship, prey] = [unit(UnitType.Battlecruiser, Faction.Terran, 20), dummy(28)];
    step([cast(CommandType.Yamato, ship, prey)]);
    step([move(ship, 10, 20, true)]);
    step([move(ship, 20, 30)]);
    run(8);
    expect(Math.hypot(posX[ship] - at(20), posY[ship] - at(30))).toBeLessThan(TILE_SIZE / 2);
  });
});

describe('Steady Targeting', () => {
  it('fires at a target in sight and gives the energy back when it is stopped', () => {
    const ghost = unit(UnitType.Ghost, Faction.Terran, 20);
    const prey = dummy(27, 20, UnitType.Roach);
    armorClass[prey] = ArmorClass.Biological;
    energy[ghost] = 60;
    step([cast(CommandType.Snipe, ghost, prey)]);
    expect(energy[ghost]).toBeCloseTo(10, 0);
    run(0.5);
    step([{ type: CommandType.Stop, units: [ghost] }]);
    expect([castAbility[ghost], energy[ghost]]).toEqual([0, expect.closeTo(60.5, 0)]);
    step([cast(CommandType.Snipe, ghost, prey)]);
    expect(until(() => hpCurrent[prey] < 5000)).toBeCloseTo(1.43, 1);
  });
});

describe('spells that fly', () => {
  it.each([
    { name: 'EMP', type: CommandType.EMP, caster: UnitType.Ghost, side: Faction.Terran, seconds: 0.007 + 8 / 42, hit: (prey: number) => energy[prey] < 150 },
    { name: 'Fungal Growth', type: CommandType.FungalGrowth, caster: UnitType.Infestor, side: Faction.Terran, seconds: 8 / 16.8, hit: (prey: number) => fungalEnd[prey] > 0 },
  ])('$name reaches its spot after a flight, even without its caster', ({ type, caster, side, seconds, hit }) => {
    const eid = unit(caster, side, 20);
    const prey = dummy(28);
    step([spot(type, eid, 28)]);
    const begun = time;
    step();
    hpCurrent[eid] = 0;
    disposeEntity(world, eid);
    until(() => hit(prey));
    expect(Math.abs(time - begun - seconds)).toBeLessThan(0.04);
  });

  it('Fungal Growth costs 75 energy and has no cooldown', () => {
    const eid = unit(UnitType.Infestor, Faction.Zerg, 20);
    step([spot(CommandType.FungalGrowth, eid, 28)]);
    step([spot(CommandType.FungalGrowth, eid, 26)]);
    expect(energy[eid]).toBeCloseTo(50, 0);
    expect(inFlight(world)).toHaveLength(2);
  });

  it('Corrosive Bile lands after its Ravager has died', () => {
    const eid = unit(UnitType.Ravager, Faction.Terran, 20);
    const prey = dummy(27);
    step([spot(CommandType.CorrosiveBile, eid, 27)]);
    expect(bileLandTime[eid]).toBeCloseTo(time + 2.143, 2);
    expect(abilityReadyAt[eid]).toBeCloseTo(time + 7.14, 2);
    hpCurrent[eid] = 0;
    disposeEntity(world, eid);
    expect(until(() => hpCurrent[prey] < 5000)).toBeCloseTo(2.14, 1);
  });

  it('Corrosive Bile hits half a tile around its spot, counted to the edge of a body', () => {
    const eid = unit(UnitType.Ravager, Faction.Terran, 20);
    atkDamage[eid] = 0;
    const [hit, brushed, missed] = [dummy(27), dummy(27, 21), dummy(27, 22)];
    for (const other of [hit, brushed, missed]) bodyRadius[other] = 0.6 * TILE_SIZE;
    step([spot(CommandType.CorrosiveBile, eid, 27)]);
    run(2.3);
    expect([hit, brushed, missed].map((other) => hpCurrent[other])).toEqual([4940, 4940, 5000]);
  });

  it('Parasitic Bomb hits after its flight and bites 0.71 seconds later', () => {
    const eid = unit(UnitType.Viper, Faction.Terran, 20);
    const prey = dummy(27);
    isAir[prey] = 1;
    step([cast(CommandType.ParasiticBomb, eid, prey)]);
    expect(until(() => parasiticBombEndTime[prey] > 0)).toBeCloseTo(7 / 18.2, 1);
    expect(until(() => hpCurrent[prey] < 5000)).toBeCloseTo(0.71, 1);
    run(8);
    expect(5000 - hpCurrent[prey]).toBeCloseTo(120, -1);
  });

  it('a unit that gets aboard something is missed', () => {
    const ship = unit(UnitType.Battlecruiser, Faction.Terran, 20);
    const prey = dummy(28);
    step([cast(CommandType.Yamato, ship, prey)]);
    until(() => inFlight(world).length > 0);
    loadedInto[prey] = ship;
    run(1);
    expect(hpCurrent[prey]).toBe(5000);
  });
});

describe('Blinding Cloud', () => {
  it('hangs there for 5.36 seconds and blinds whoever is under it', () => {
    const eid = unit(UnitType.Viper, Faction.Terran, 20);
    const early = dummy(28);
    const late = dummy(28, 30);
    step([spot(CommandType.BlindingCloud, eid, 28)]);
    expect(blindingCloudEndTime[early]).toBeGreaterThan(time);
    run(3);
    posY[early] = at(30);
    posY[late] = at(20);
    run(1);
    expect(blindingCloudEndTime[early]).toBeLessThan(time);
    expect(blindingCloudEndTime[late]).toBeGreaterThan(time);
    run(2);
    expect(activeClouds(world)).toHaveLength(0);
    expect(blindingCloudEndTime[late]).toBeLessThan(time);
  });
});

describe('Abduct', () => {
  it('catches its prey with the tongue and pulls it in over 0.71 seconds', () => {
    const viper = unit(UnitType.Viper, Faction.Terran, 20);
    isAir[viper] = 1;
    const prey = dummy(28, 20, UnitType.WidowMine);
    burrowed[prey] = 1;
    energy[viper] = 100;
    // Seen by a detector
    step();
    burrowed[prey] = 0; digState[prey] = 1;
    step([cast(CommandType.Abduct, viper, prey)]);
    expect(energy[viper]).toBeCloseTo(25, 0);
    expect(posX[prey]).toBe(at(28));
    const reach = until(() => draggedUntil[prey] > 0);
    expect(reach).toBeCloseTo(8 / 26.25, 1);
    expect(digState[prey]).toBe(0);
    step([move(prey, 40)]);
    run(0.4);
    expect(posX[prey]).toBeLessThan(at(27));
    expect(posX[prey]).toBeGreaterThan(at(21));
    until(() => draggedUntil[prey] === 0);
    expect(Math.hypot(posX[prey] - posX[viper], posY[prey] - posY[viper])).toBeLessThan(TILE_SIZE);
  });

  it('comes to nothing when the Viper dies before the tongue arrives, and goes on when it dies after', () => {
    for (const after of [false, true]) {
      const viper = unit(UnitType.Viper, Faction.Terran, 20);
      const prey = dummy(28);
      step([cast(CommandType.Abduct, viper, prey)]);
      if (after) until(() => draggedUntil[prey] > 0); else run(0.1);
      hpCurrent[viper] = 0;
      disposeEntity(world, viper);
      run(1.5);
      expect(Math.abs(posX[prey] - at(after ? 20 : 28)), String(after)).toBeLessThan(TILE_SIZE);
      hpCurrent[prey] = 0;
      disposeEntity(world, prey);
    }
  });

  it('leaves Ultralisks and structures where they are', () => {
    const viper = unit(UnitType.Viper, Faction.Terran, 20);
    const beast = dummy(27, 20, UnitType.Ultralisk);
    step([cast(CommandType.Abduct, viper, beast)]);
    expect([castAbility[viper], energy[viper]]).toEqual([0, 200]);
  });
});

describe('Neural Parasite', () => {
  it('holds a mind for 10.71 seconds; orders wait, Stop lets go', () => {
    const infestor = unit(UnitType.Infestor, Faction.Terran, 20);
    const prey = dummy(27);
    step([cast(CommandType.NeuralParasite, infestor, prey)]);
    until(() => neuralTarget[infestor] === prey);
    expect(neuralEndTime[infestor]).toBeCloseTo(time + 10.71, 1);
    expect(mindHome[prey]).toBeGreaterThan(0);
    step([move(infestor, 10)]);
    run(5);
    expect(posX[infestor]).toBe(at(20));
    expect(mindHome[prey]).toBeGreaterThan(0);
    step([{ type: CommandType.Stop, units: [infestor] }]);
    expect(mindHome[prey]).toBe(0);
    expect(neuralTarget[infestor]).toBe(-1);
  });

  it('ends by itself', () => {
    const infestor = unit(UnitType.Infestor, Faction.Terran, 20);
    const prey = dummy(27);
    step([cast(CommandType.NeuralParasite, infestor, prey)]);
    until(() => neuralTarget[infestor] === prey);
    expect(until(() => mindHome[prey] === 0)).toBeCloseTo(10.71, 1);
    expect(castAbility[infestor]).toBe(0);
  });
});

describe('Consume', () => {
  it('takes 150 life for 50 energy over 14.3 seconds, and an order ends it', () => {
    const viper = unit(UnitType.Viper, Faction.Zerg, 20);
    const meal = spawnBuilding(world, { x: at(24), y: at(20), factionId: Faction.Zerg, buildingTypeId: BuildingType.EvolutionChamber, buildStateId: BuildState.Complete, hp: 750 });
    energy[viper] = 0;
    step([cast(CommandType.ViperConsume, viper, meal)]);
    run(0.3);
    expect(hpCurrent[meal]).toBe(750);
    expect(until(() => castAbility[viper] === 0)).toBeCloseTo(14.2, 0);
    expect(hpCurrent[meal]).toBe(600);
    expect(energy[viper] - 0.5625 * (time - 1)).toBeCloseTo(50, 0);
    step([cast(CommandType.ViperConsume, viper, meal)]);
    run(3);
    step([move(viper, 10)]);
    const left = hpCurrent[meal];
    expect(left).toBeGreaterThan(560);
    run(2);
    expect(hpCurrent[meal]).toBe(left);
    expect(posX[viper]).toBeLessThan(at(19));
  });
});

describe('Caustic Spray', () => {
  it('has a cooldown that counts from its end', () => {
    const eater = unit(UnitType.Corruptor, Faction.Zerg, 20);
    const hall = spawnBuilding(world, { x: at(25), y: at(20), factionId: Faction.Terran, buildingTypeId: BuildingType.CommandCenter, buildStateId: BuildState.Complete, hp: 1500 });
    step([cast(CommandType.CausticSpray, eater, hall)]);
    run(4.2);
    expect(1500 - hpCurrent[hall]).toBeCloseTo(7 * 4.2, -1);
    run(2);
    expect(1500 - hpCurrent[hall]).toBeGreaterThan(80);
    expect(abilityReadyAt[eater]).toBe(0);
    step([move(eater, 10)]);
    expect(abilityReadyAt[eater]).toBeCloseTo(time + 32.14, 1);
    const left = hpCurrent[hall];
    step([cast(CommandType.CausticSpray, eater, hall)]);
    run(1);
    expect(hpCurrent[hall]).toBe(left);
  });
});

describe('Transfuse', () => {
  it('heals after 0.14 seconds and keeps the Queen busy for 0.57 more', () => {
    const queen = unit(UnitType.Queen, Faction.Zerg, 20);
    const friend = unit(UnitType.Ultralisk, Faction.Zerg, 24, 20, 500);
    hpCurrent[friend] = 100;
    step([cast(CommandType.Transfuse, queen, friend)]);
    expect(until(() => hpCurrent[friend] >= 175)).toBeCloseTo(0.14, 1);
    step([move(queen, 10)]);
    run(0.4);
    expect(posX[queen]).toBe(at(20));
    run(0.5);
    expect(posX[queen]).toBeLessThan(at(20));
  });

  it('is called off for nothing by an order in the first moment, except that the computer waits for itself', () => {
    for (const computer of [false, true]) {
      const queen = unit(UnitType.Queen, Faction.Zerg, 20);
      const friend = unit(UnitType.Ultralisk, Faction.Zerg, 24, 20, 500);
      hpCurrent[friend] = 100;
      step([cast(CommandType.Transfuse, queen, friend)]);
      step([{ ...move(queen, 10), computer }]);
      run(0.5);
      // The healed one goes on healing after the first gulp
      expect(Math.min(175, hpCurrent[friend]), String(computer)).toBe(computer ? 175 : 100);
      expect(energy[queen] < 160, String(computer)).toBe(computer);
      for (const eid of [queen, friend]) { hpCurrent[eid] = 0; disposeEntity(world, eid); }
    }
  });
});

describe('Tactical Jump', () => {
  it('charges for a second, is out of reach for 3.86, and arrives', () => {
    const ship = unit(UnitType.Battlecruiser, Faction.Terran, 10, 20, 550);
    step([{ type: CommandType.TacticalJump, units: [ship], wx: at(50), wy: at(40) }]);
    const begun = time;
    until(() => inTransit(ship));
    expect(time - begun).toBeCloseTo(1, 1);
    expect(posX[ship]).toBe(at(10));
    step([move(ship, 40, 40)]);
    until(() => !inTransit(ship));
    expect(time - begun).toBeCloseTo(4.857, 1);
    expect(Math.abs(posX[ship] - at(50))).toBeLessThan(TILE_SIZE);
    expect(jumpCooldownEnd[ship]).toBeCloseTo(begun + 1 + 71.43, 1);
    expect(events.filter((event) => event.type === 'warp')).toHaveLength(2);
    // The order given on the way was kept
    run(3);
    expect(posX[ship]).toBeLessThan(at(49));
  });

  it('does not begin under a Fungal Growth, and one in the charge ends it', () => {
    const ship = unit(UnitType.Battlecruiser, Faction.Terran, 10, 20, 550);
    const jump: GameCommand = { type: CommandType.TacticalJump, units: [ship], wx: at(50), wy: at(40) };
    fungalEnd[ship] = time + 1;
    step([jump]);
    expect(castAbility[ship]).toBe(0);
    run(1.2);
    step([jump]);
    run(0.5);
    fungalEnd[ship] = time + 3;
    step();
    expect(castAbility[ship]).toBe(0);
    expect(jumpCooldownEnd[ship]).toBeCloseTo(time + 85.71, 1);
    expect(commandMode[ship]).toBe(CommandMode.Idle);
  });
});

describe('Widow Mine', () => {
  const warnings = (): number => events.filter((event) => event.type === 'warning' && event.faction === Faction.Zerg).length;
  const dig = (mine: number): GameCommand => ({ type: CommandType.Burrow, units: [mine], data: 1 });

  it('warns the enemy when it burrows beside ground units that see it', () => {
    const mine = unit(UnitType.WidowMine, Faction.Terran, 20);
    dummy(24);
    dummy(24, 22);
    step([dig(mine)]);
    expect(warnings()).toBe(1);
    run(3);
    expect(warnings()).toBe(1);
  });

  it('says nothing when nobody is near, only flyers are, or they come later', () => {
    const mine = unit(UnitType.WidowMine, Faction.Terran, 20);
    const flyer = dummy(23);
    isAir[flyer] = 1;
    const walker = dummy(28);
    step([dig(mine)]);
    run(2.5);
    posX[walker] = at(24);
    run(0.5);
    expect(warnings()).toBe(0);
  });
});
