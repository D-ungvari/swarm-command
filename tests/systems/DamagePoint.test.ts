import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, DEFENDER_ZONE, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { unitRadius } from '../../src/data/bodies';
import { damagePointOf } from '../../src/data/damagePoints';
import { flightOver, volleyOf } from '../../src/data/missiles';
import { UNIT_DEFS } from '../../src/data/units';
import { bodyGap } from '../../src/ecs/bodies';
import { shotCount } from '../../src/systems/Shots';
import { atkLastTime, blowTarget, bodyRadius, burrowed, commandMode, hpCurrent, killCount, neuralStunEndTime, posX, resetComponents, targetEntity } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { type SimulationEvent, SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import type { PlayerResources } from '../../src/types';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let simulation: Simulation;
let events: SimulationEventQueue;
let time: number;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  const map: MapData = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
  events = new SimulationEventQueue();
  simulation = new Simulation({ world, map, resources: { [Faction.Terran]: player(), [Faction.Zerg]: player() }, events });
  time = 10;
});

afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

/** A unit with its real stats. */
function unit(type: UnitType, side: number, x: number, y: number): number {
  const def = UNIT_DEFS[type]!;
  const eid = spawnUnit(world, {
    x, y, unitTypeId: type, factionId: side, hp: def.hp, damage: def.damage, range: def.range * TILE_SIZE, cooldown: def.attackCooldown, splash: def.splashRadius, speed: def.speed * TILE_SIZE,
    bonusDamage: def.bonusDamage, bonusVsTag: def.bonusVsTag, armorClassId: def.armorClass, isAirUnit: def.isAir === 1, canTargetGroundUnit: def.canTargetGround === 1, canTargetAirUnit: def.canTargetAir === 1,
  });
  bodyRadius[eid] = unitRadius(type);
  return eid;
}

/** Something to shoot at that neither walks nor shoots back. */
function dummy(x: number, y = at(20), hp = 1000): number {
  const eid = unit(UnitType.Infestor, Faction.Zerg, x, y);
  hpCurrent[eid] = hp;
  return eid;
}

function step(seconds = STEP, commands: GameCommand[] = []): SimulationEvent[] {
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: unit, spawnProducedUnit: unit, clearEntity: () => {},
    });
  }
  return events.drain();
}

/** Runs until the attacker has started a blow and gives the time it started. */
function untilSwing(eid: number): number {
  for (let i = 0; i < 300 && blowTarget[eid] === 0; i++) step();
  expect(blowTarget[eid]).toBeGreaterThan(0);
  return atkLastTime[eid];
}

/** Seconds from the start of the first attack until its damage. */
function delayOf(attacker: number, target: number): number {
  const before = hpCurrent[target];
  const start = untilSwing(attacker);
  for (let i = 0; i < 120 && hpCurrent[target] === before; i++) step();
  expect(hpCurrent[target]).toBeLessThan(before);
  return time - start;
}

/** What a missile needs from edge to edge, on top of the damage point. */
const flight = (type: UnitType, form: boolean, tiles: number): number => { const { missile } = volleyOf(type, 0, form, false, false); return missile ? flightOver(missile, tiles) : 0; };

describe('damage point', () => {
  it.each([
    ['Marine', UnitType.Marine, 4], ['Zergling', UnitType.Zergling, 1.1], ['Hellion', UnitType.Hellion, 4], ['Ultralisk', UnitType.Ultralisk, 2.5], ['Thor', UnitType.Thor, 5], ['Locust', UnitType.Locust, 3],
  ] as const)('%s: damage falls at the point, or a flight later, to the nearest tick', (_name, type, distance) => {
    const attacker = unit(type, Faction.Terran, at(20), at(20));
    const target = dummy(at(20 + distance));
    const away = bodyGap(attacker, target) / TILE_SIZE;
    expect(Math.abs(delayOf(attacker, target) - damagePointOf(type, 0, false) - flight(type, false, away))).toBeLessThan(STEP * 1.1);
  });

  it('brings shot, sound and damage together', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    events.drain();
    const start = untilSwing(tank);
    const kinds = (list: SimulationEvent[]): string[] => list.map((event) => (event.type === 'sound' ? event.cue : event.type)).filter((kind) => ['attack-at', 'projectile', 'damage-indicator'].includes(kind));
    expect(kinds(events.drain())).toEqual([]);
    let seen: string[] = [];
    while (hpCurrent[target] === 1000) { expect(seen).toEqual([]); seen = kinds(step()); }
    expect(seen.sort()).toEqual(['attack-at', 'damage-indicator']);
    expect(atkLastTime[tank]).toBe(start);
  });

  it.each([['Marauder', UnitType.Marauder], ['Reaper', UnitType.Reaper], ['Mutalisk', UnitType.Mutalisk]] as const)('%s fires in the tick it attacks', (_name, type) => {
    const attacker = unit(type, Faction.Terran, at(20), at(20));
    const target = dummy(at(22));
    step();
    expect(hpCurrent[target] < 1000 || shotCount === 1).toBe(true);
    expect(blowTarget[attacker]).toBe(0);
  });

  it('leaves the damage per second alone', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25), at(20), 10_000);
    const start = untilSwing(tank);
    const period = UNIT_DEFS[UnitType.SiegeTank]!.attackCooldown / 1000;
    let hits = 0;
    let hp = hpCurrent[target];
    let last = 0;
    while (hits < 21) { step(); if (hpCurrent[target] < hp) { hits++; hp = hpCurrent[target]; last = time; } }
    // Twenty periods between the first blow and the 21st, give or take a tick each
    expect(last - start - damagePointOf(UnitType.SiegeTank, 0, false)).toBeGreaterThan(20 * period - STEP);
    expect(last - start - damagePointOf(UnitType.SiegeTank, 0, false)).toBeLessThan(20 * (period + STEP) + STEP);
  });
});

describe('a blow called off', () => {
  const walkAway = (eid: number): GameCommand => ({ type: CommandType.Move, wx: at(8), wy: at(20), units: [eid] });

  it('by moving before the point, and the weapon is ready again at once', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    untilSwing(tank);
    const x = posX[tank];
    step(0.05);
    expect(posX[tank]).toBeCloseTo(x, 3);
    step(0.2, [walkAway(tank)]);
    expect(hpCurrent[target]).toBe(1000);
    expect(posX[tank]).toBeLessThan(x);
    // Far less than its 0.74 s between shots
    step(0.2, [{ type: CommandType.AttackMove, wx: at(25), wy: at(20), units: [tank] }]);
    expect(hpCurrent[target]).toBeLessThan(1000);
  });

  it('but not by moving after it', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    delayOf(tank, target);
    const hp = hpCurrent[target];
    const shot = atkLastTime[tank];
    const x = posX[tank];
    step(0.3, [walkAway(tank)]);
    expect(posX[tank]).toBeLessThan(x - TILE_SIZE / 2);
    expect([hpCurrent[target], atkLastTime[tank]]).toEqual([hp, shot]);
    // and the next one still has to wait
    step(0.2, [{ type: CommandType.AttackMove, wx: at(25), wy: at(20), units: [tank] }]);
    expect(hpCurrent[target]).toBe(hp);
  });

  it('by Stop', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    untilSwing(tank);
    for (let i = 0; i < 40; i++) step(0.05, [{ type: CommandType.Stop, units: [tank] }]);
    expect(hpCurrent[target]).toBe(1000);
  });

  it('but not by attack-moving over and over', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    untilSwing(tank);
    for (let i = 0; i < 4; i++) step(0.05, [{ type: CommandType.AttackMove, wx: at(30), wy: at(20), units: [tank] }]);
    expect(hpCurrent[target]).toBeLessThan(1000);
  });

  it('by a stun', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    untilSwing(tank);
    neuralStunEndTime[tank] = time + 1;
    step(0.5);
    expect(hpCurrent[target]).toBe(1000);
  });

  it('by the death of the attacker', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const target = dummy(at(25));
    untilSwing(tank);
    hpCurrent[tank] = 0;
    step(0.5);
    expect(hpCurrent[target]).toBe(1000);
  });

  it('by the death of the target: no credit, and the next enemy is attacked without waiting for the weapon', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, at(20), at(20));
    const first = dummy(at(25), at(20), 10);
    const second = dummy(at(25), at(23));
    targetEntity[tank] = first;
    untilSwing(tank);
    hpCurrent[first] = 0;
    step(0.35);
    expect(killCount[tank]).toBe(0);
    expect(hpCurrent[second]).toBeLessThan(1000);
  });

  it('by a target that gets more than a tile out of reach, not by one that steps slightly out', () => {
    const reach = UNIT_DEFS[UnitType.SiegeTank]!.range * TILE_SIZE + unitRadius(UnitType.SiegeTank) + unitRadius(UnitType.Infestor);
    for (const [beyond, lands] of [[0.8, true], [1.3, false]] as const) {
      const y = at(lands ? 10 : 40);
      const tank = unit(UnitType.SiegeTank, Faction.Terran, at(10), y);
      const target = dummy(at(10) + reach - 4, y);
      untilSwing(tank);
      posX[target] = at(10) + reach + beyond * TILE_SIZE;
      step(0.14);
      expect(hpCurrent[target] < 1000, `${beyond} tiles`).toBe(lands);
    }
  });

  it('gives back no more than the shot: an ability keeps its own wait', () => {
    const ravager = unit(UnitType.Ravager, Faction.Terran, at(20), at(20));
    dummy(at(25));
    atkLastTime[ravager] = time - 2;
    const cast = atkLastTime[ravager];
    untilSwing(ravager);
    step(STEP, [walkAway(ravager)]);
    expect(atkLastTime[ravager]).toBe(cast);
    expect(commandMode[ravager]).toBe(CommandMode.Move);
  });
});

it('a Liberator over its zone waits for the point as well', () => {
  const ship = unit(UnitType.Liberator, Faction.Terran, at(20), at(20));
  const target = dummy(at(28));
  step(STEP, [{ type: CommandType.DefenderZone, wx: at(25), wy: at(20), units: [ship] }]);
  step(DEFENDER_ZONE.deploy - 0.1);
  const away = bodyGap(ship, target) / TILE_SIZE;
  expect(Math.abs(delayOf(ship, target) - 0.125 / 1.4 - flight(UnitType.Liberator, true, away))).toBeLessThan(STEP * 1.1);
});

describe('Widow Mine', () => {
  const mine = (x: number): number => { const eid = unit(UnitType.WidowMine, Faction.Terran, x, at(20)); burrowed[eid] = 1; return eid; };

  it('locks on, fires 1.07 seconds later, hits after the flight, then reloads', () => {
    const eid = mine(at(20));
    const target = dummy(at(23));
    const delay = delayOf(eid, target);
    expect(Math.abs(delay - 1.5 / 1.4 - flight(UnitType.WidowMine, false, bodyGap(eid, target) / TILE_SIZE))).toBeLessThan(STEP * 1.1);
    expect(hpCurrent[target]).toBe(1000 - 125);
    step(5);
    expect(hpCurrent[target]).toBe(1000 - 125);
  });

  it('loses a target that gets out of reach and takes the next one at once', () => {
    const eid = mine(at(20));
    const first = dummy(at(23));
    untilSwing(eid);
    step(0.5);
    posX[first] = at(40);
    const second = dummy(at(24));
    step(1.8);
    expect([hpCurrent[first], hpCurrent[second]]).toEqual([1000, 1000 - 125]);
  });

  it('leaves a target alone that another mine has locked on to', () => {
    const [a, b] = [mine(at(20)), mine(at(21))];
    const near = dummy(at(22));
    dummy(at(24), at(22));
    step(0.1);
    expect(new Set([blowTarget[a], blowTarget[b]]).size).toBe(2);
    expect([blowTarget[a], blowTarget[b]]).toContain(near);
  });
});
