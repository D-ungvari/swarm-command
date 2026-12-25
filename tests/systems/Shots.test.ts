import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmorClass, CommandMode, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { unitRadius } from '../../src/data/bodies';
import { UNIT_DEFS } from '../../src/data/units';
import { spatialHash } from '../../src/ecs/SpatialHash';
import {
  armorClass, baseArmor, bodyRadius, canTargetAir, canTargetGround, cloaked, commandMode, hpCurrent, isAir, killCount, loadedInto, posX, posY, resetComponents,
  slowEndTime, targetEntity,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import { combatSystem } from '../../src/systems/CombatSystem';
import {
  shotArrive, shotAway, shotCount, shotFrom, shotId, shotIndex, shotLaunch, shotTarget, shotToX, shotWeapon, shotX,
} from '../../src/systems/Shots';
import type { PlayerResources } from '../../src/types';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 64;
const at = (tile: number): number => tile * TILE_SIZE;
let world: World;
let time: number;
let map: MapData;
let resources: Record<number, PlayerResources>;
let events: SimulationEventQueue;

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 50;
  events = new SimulationEventQueue();
  const player = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(UpgradeType.COUNT) });
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  map = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE), elevation: new Uint8Array(SIZE * SIZE), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

/** With the weapon of its kind; it attacks once in the whole test. */
function unit(type: UnitType, side: Faction, x: number, y = 20): number {
  const def = UNIT_DEFS[type]!;
  const eid = spawnUnit(world, {
    x: at(x), y: at(y), unitTypeId: type, factionId: side, hp: 1000, damage: def.damage, range: def.range * TILE_SIZE, cooldown: 60_000,
    bonusDamage: def.bonusDamage, bonusVsTag: def.bonusVsTag, isAirUnit: def.isAir === 1, canTargetGroundUnit: def.canTargetGround === 1, canTargetAirUnit: def.canTargetAir === 1,
  });
  bodyRadius[eid] = unitRadius(type);
  baseArmor[eid] = 0;
  return eid;
}
/** Neither walks nor shoots. */
const dummy = (x: number, y = 20): number => { const eid = unit(UnitType.Infestor, Faction.Zerg, x, y); commandMode[eid] = CommandMode.HoldPosition; return eid; };
function step(times = 1): void {
  for (let i = 0; i < times; i++) { time += STEP; spatialHash.rebuild(world); combatSystem(world, STEP, time, map, resources, events); }
}
/** Until `done`, at most a few seconds. */
function until(done: () => boolean): void { for (let i = 0; i < 300 && !done(); i++) step(); expect(done()).toBe(true); }
const lost = (eid: number): number => 1000 - hpCurrent[eid];

describe('a shot under way', () => {
  it('leaves at the damage point and does its harm on arrival', () => {
    const marauder = unit(UnitType.Marauder, Faction.Terran, 20);
    const target = dummy(26);
    step();
    expect([shotCount, shotFrom[0], shotTarget[0], shotWeapon[0], shotIndex[0], shotAway[0]]).toEqual([1, marauder, target, UnitType.Marauder, 0, 1]);
    const [left, due] = [shotLaunch[0], shotArrive[0]];
    let x = shotX[0];
    while (shotCount > 0) {
      expect(lost(target)).toBe(0);
      step();
      if (shotCount > 0) { expect(shotX[0]).toBeGreaterThan(x); x = shotX[0]; expect(shotArrive[0]).toBeCloseTo(due, 5); }
    }
    expect(lost(target)).toBe(10);
    expect(Math.abs(time - due)).toBeLessThan(STEP);
    expect(due - left).toBeGreaterThan(0.12);
  });

  it('counts armour, upgrades and shells as they are when it arrives', () => {
    unit(UnitType.Marauder, Faction.Terran, 20);
    const target = dummy(26);
    step();
    baseArmor[target] = 3;
    armorClass[target] = ArmorClass.Armored;
    resources[Faction.Terran].upgrades[UpgradeType.InfantryWeapons] = 1;
    resources[Faction.Terran].upgrades[UpgradeType.ConcussiveShells] = 1;
    expect(slowEndTime[target]).toBe(0);
    until(() => shotCount === 0);
    expect(lost(target)).toBe(20 + 2 - 3);
    expect(slowEndTime[target]).toBeGreaterThan(time);
  });

  it('cannot be dodged: it follows out of range and hits what has cloaked meanwhile', () => {
    unit(UnitType.Marauder, Faction.Terran, 20);
    const target = dummy(25);
    step(2);
    posX[target] = at(32); posY[target] = at(24);
    cloaked[target] = 1;
    until(() => shotCount === 0);
    expect(lost(target)).toBe(10);
  });

  it('counts although its attacker has died, and gives no credit then', () => {
    const marauder = unit(UnitType.Marauder, Faction.Terran, 20);
    const target = dummy(26);
    hpCurrent[target] = 5;
    step(2);
    hpCurrent[marauder] = 0;
    step();
    expect(shotFrom[0]).toBe(0);
    until(() => shotCount === 0);
    expect(hpCurrent[target]).toBeLessThanOrEqual(0);
    expect(killCount[marauder]).toBe(0);
  });

  it.each([['dies', (eid: number) => { hpCurrent[eid] = 0; }], ['goes aboard', (eid: number) => { loadedInto[eid] = eid; }]])('is lost with a target that %s, and hurts nobody at the spot', (_how, go) => {
    unit(UnitType.Marauder, Faction.Terran, 20);
    const target = dummy(25);
    const next = dummy(25, 20.2);
    targetEntity[1] = target;
    step(2);
    go(target);
    const before = [hpCurrent[target], hpCurrent[next]];
    step();
    expect([shotTarget[0], shotToX[0]]).toEqual([0, at(25)]);
    until(() => shotCount === 0);
    expect([hpCurrent[target], hpCurrent[next]]).toEqual(before);
  });

  it('bursts where its target was if it has a blast', () => {
    const liberator = unit(UnitType.Liberator, Faction.Terran, 20);
    const target = unit(UnitType.Overlord, Faction.Zerg, 24);
    const next = unit(UnitType.Overlord, Faction.Zerg, 25);
    targetEntity[liberator] = target;
    until(() => shotCount === 2 && shotAway[1] === 1);
    hpCurrent[target] = 0;
    until(() => shotCount === 0);
    expect(lost(next)).toBe(10);
  });

  it('is nothing that others take into account: they fire at a target that is as good as dead', () => {
    for (const y of [19, 20, 21]) unit(UnitType.Marauder, Faction.Terran, 20, y);
    const target = dummy(25);
    dummy(25.5);
    hpCurrent[target] = 5;
    step(2);
    expect([shotCount, ...shotTarget.slice(0, 3)]).toEqual([3, target, target, target]);
  });
});

it('lets its attacker turn to the next target in the tick in which it kills', () => {
  const marauder = unit(UnitType.Marauder, Faction.Terran, 20);
  commandMode[marauder] = CommandMode.AttackMove;
  const [first, second] = [dummy(24), dummy(25)];
  hpCurrent[first] = 5;
  until(() => hpCurrent[first] <= 0);
  expect(targetEntity[marauder]).toBe(second);
});

describe('volleys', () => {
  it('land one after the other', () => {
    unit(UnitType.Banshee, Faction.Terran, 20);
    const target = dummy(25);
    until(() => lost(target) > 0);
    expect(lost(target)).toBe(12);
    const first = time;
    until(() => lost(target) > 12);
    expect(lost(target)).toBe(24);
    expect(Math.abs(time - first - 0.15 / 1.4)).toBeLessThan(STEP * 1.1);
  });

  it.each([['Thor', UnitType.Thor, 30, 30], ['Queen', UnitType.Queen, 4, 4], ['Banshee', UnitType.Banshee, 12, 24]] as const)('%s dies between its two shots', (_name, type, _one, whole) => {
    const attacker = unit(type, Faction.Terran, 20);
    const target = dummy(23.5);
    until(() => shotCount > 0);
    step();
    hpCurrent[attacker] = 0;
    until(() => shotCount === 0);
    expect(lost(target)).toBe(whole);
  });

  it('save the second shot when the first one was enough', () => {
    const reaper = unit(UnitType.Reaper, Faction.Terran, 20);
    const target = dummy(23);
    const next = dummy(23, 21);
    targetEntity[reaper] = target;
    hpCurrent[target] = 3;
    step(20);
    expect([hpCurrent[target] <= 0, lost(next), shotCount]).toEqual([true, 0, 0]);
  });
});

describe('a glaive', () => {
  it('jumps on only when it has hit, a third each time, to nobody twice', () => {
    unit(UnitType.Mutalisk, Faction.Terran, 20);
    const [a, b, c] = [dummy(22.5), dummy(24.5), dummy(26.5)];
    until(() => lost(a) > 0);
    expect([lost(a), lost(b), lost(c), shotCount, shotTarget[0], shotIndex[0]]).toEqual([9, 0, 0, 1, b, 1]);
    until(() => lost(b) > 0);
    expect([lost(a), lost(b), lost(c), shotTarget[0], shotIndex[0]]).toEqual([9, 3, 0, c, 2]);
    until(() => shotCount === 0);
    expect([lost(a), lost(b), lost(c)]).toEqual([9, 3, 1]);
  });

  it('jumps on from where its target died in the meantime', () => {
    unit(UnitType.Mutalisk, Faction.Terran, 20);
    const [a, b] = [dummy(22.5), dummy(24.5)];
    step(2);
    hpCurrent[a] = 0;
    until(() => shotCount > 0 && shotIndex[0] === 1);
    until(() => shotCount === 0);
    expect(lost(b)).toBe(3);
  });
});

it('Brood Lords throw both young at once, and those hurt on arrival', () => {
  unit(UnitType.BroodLord, Faction.Terran, 20);
  const target = dummy(29);
  step();
  expect([shotCount, shotAway[0], shotAway[1], lost(target)]).toEqual([2, 1, 1, 0]);
  step(30);
  expect(lost(target)).toBe(0);
  until(() => shotCount === 0);
  expect(lost(target)).toBe(40);
});

it('is heard where it arrives, when it arrives', () => {
  unit(UnitType.Marauder, Faction.Terran, 20);
  dummy(26);
  step();
  const cues = (): string[] => events.drain().flatMap((event) => (event.type === 'sound' ? [event.cue] : []));
  expect(cues()).toEqual(['attack-at']);
  until(() => shotCount === 0);
  expect(cues()).toEqual(['hit-at']);
});

it('comes out the same every time, and starts afresh with every match', () => {
  const play = (): number[] => {
    const other = createWorld();
    for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
    world = other;
    time = 50;
    const simulation = new Simulation({ world, map, resources, events });
    for (let i = 0; i < 6; i++) { unit(UnitType.Marauder, Faction.Terran, 20, 17 + i); unit(UnitType.Hydralisk, Faction.Zerg, 24, 17 + i); }
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) { step(); for (let n = 0; n < shotCount; n++) seen.push(shotId[n], shotX[n], shotArrive[n]); }
    simulation.dispose();
    return seen;
  };
  const first = play();
  expect(first.length).toBeGreaterThan(100);
  expect(first[0]).toBe(1);
  expect(play()).toEqual(first);
});
