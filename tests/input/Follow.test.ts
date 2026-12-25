import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, setActivePlayerFaction, TILE_SIZE, UnitType } from '../../src/constants';
import { cloaked, commandMode, burrowed, hpCurrent, hpMax, loadedInto, posX, revealed, targetEntity, workerTargetEid } from '../../src/ecs/components';
import { findEnemyAt } from '../../src/ecs/queries';
import { CommandType } from '../../src/input/CommandQueue';
import { unitOrders } from '../../src/simulation/Orders';
import { resetFogSystem } from '../../src/systems/FogSystem';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { bench = new Bench(); });
afterEach(() => { bench.dispose(); resetFogSystem(); });
const kind = (eid: number): string | undefined => unitOrders(bench.world).active(eid)?.kind;

describe('a right click on an own unit', () => {
  it('makes the others follow it wherever it goes, until it is gone', () => {
    const [marine, tank] = [bench.unit(UnitType.Marine, 10, 10), bench.unit(UnitType.SiegeTank, 14, 10)];
    new Hands(bench, [marine]).click(14, 10, 'right');
    expect(kind(marine)).toBe('Follow');
    new Hands(bench, [tank]).click(30, 10, 'right');
    bench.run(12);
    expect(bench.away(tank, 30, 10)).toBeLessThan(1);
    expect(bench.away(marine, 30, 10)).toBeLessThan(2.5);
    hpCurrent[tank] = 0;
    bench.run(0.5);
    expect(kind(marine)).toBeUndefined();
  });

  it('M and a click do the same, and Shift lines it up', () => {
    const [marine, tank] = [bench.unit(UnitType.Marine, 10, 10), bench.unit(UnitType.SiegeTank, 20, 10)];
    const hands = new Hands(bench, [marine]);
    hands.click(10, 16, 'right');
    hands.key('M');
    hands.click(20, 10, 'left', true);
    expect(unitOrders(bench.world).snapshot(marine).map((order) => order.kind)).toEqual(['Move', 'Follow']);
    bench.run(12);
    expect(bench.away(marine, 20, 10)).toBeLessThan(2.5);
    expect(kind(marine)).toBe('Follow');
    expect(hpCurrent[tank]).toBeGreaterThan(0);
  });

  it('beside it, or on one of their own, is only a place to go to', () => {
    const [a, b, other] = [bench.unit(UnitType.Marine, 10, 10), bench.unit(UnitType.Marine, 14, 10), bench.unit(UnitType.Marine, 20, 10)];
    const hands = new Hands(bench, [a, b]);
    hands.click(14, 10, 'right');
    expect(kind(a)).toBe('Move');
    bench.run(1 / 60, { type: CommandType.Move, units: [a, b], wx: at(20), wy: at(10) + 0.7 * TILE_SIZE });
    expect(kind(a)).toBe('Move');
    expect(hpCurrent[other]).toBeGreaterThan(0);
  });

  it('SCVs mend what is damaged and follow what is not', () => {
    const [scv, tank] = [bench.unit(UnitType.SCV, 10, 10), bench.unit(UnitType.SiegeTank, 14, 10)];
    const hands = new Hands(bench, [scv]);
    hands.click(14, 10, 'right');
    expect(kind(scv)).toBe('Follow');
    hpCurrent[tank] = hpMax[tank] / 2;
    hands.click(14, 10, 'right');
    expect(workerTargetEid[scv]).toBe(tank);
  });

  it('a Medivac takes the unit in, and its company comes along', () => {
    const [medivac, escort, marine] = [bench.unit(UnitType.Medivac, 10, 10), bench.unit(UnitType.Viking, 10, 13), bench.unit(UnitType.Marine, 16, 10)];
    new Hands(bench, [medivac, escort]).click(16, 10, 'right');
    expect(kind(escort)).toBe('Follow');
    bench.run(5);
    expect(loadedInto[marine]).toBe(medivac);
  });
});

describe('orders on enemies that the player cannot see', () => {
  const attack = (marine: number, col: number, row: number): void => { new Hands(bench, [marine]); bench.run(1 / 60, { type: CommandType.Move, units: [marine], wx: at(col), wy: at(row) }); };

  it('give away neither a cloaked nor a burrowed one', () => {
    const [marine, ghost, roach] = [bench.unit(UnitType.Marine, 10, 10), bench.unit(UnitType.Mutalisk, 13, 10, Faction.Zerg), bench.unit(UnitType.Roach, 10, 13, Faction.Zerg)];
    cloaked[ghost] = burrowed[roach] = 1;
    for (const [col, row] of [[13, 10], [10, 13]]) {
      expect(findEnemyAt(bench.world, at(col), at(row), Faction.Terran)).toBe(0);
      attack(marine, col, row);
      expect(kind(marine)).toBe('Move');
      expect(targetEntity[marine]).toBeLessThan(1);
    }
    revealed[ghost] = 1;
    expect(findEnemyAt(bench.world, at(13), at(10), Faction.Terran)).toBe(ghost);
  });

  it('nor one in the fog', () => {
    // The fog has the size of a true map
    bench.dispose();
    setActivePlayerFaction(Faction.Terran);
    bench = new Bench(Faction.Terran, 128);
    bench.fog = true;
    const marine = bench.unit(UnitType.Marine, 10, 10);
    const [near, far] = [bench.unit(UnitType.Overlord, 14, 10, Faction.Zerg), bench.unit(UnitType.Overlord, 40, 10, Faction.Zerg)];
    const hall = bench.structure(BuildingType.Hatchery, 60, 60, Faction.Zerg);
    bench.run(0.5);
    expect(findEnemyAt(bench.world, posX[near], at(10), Faction.Terran)).toBe(near);
    expect(findEnemyAt(bench.world, posX[far], at(10), Faction.Terran)).toBe(0);
    expect(findEnemyAt(bench.world, posX[hall], at(60), Faction.Terran)).toBe(0);
    attack(marine, 40, 10);
    expect(kind(marine)).toBe('Move');
    expect(commandMode[marine]).not.toBe(0);
    // The computer sees with its own units
    expect(findEnemyAt(bench.world, at(10), at(10), Faction.Zerg)).toBe(marine);
  });
});
