import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { burrowed, hpCurrent, killCount, posX } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { bench = new Bench(Faction.Zerg); });
afterEach(() => bench.dispose());
const foe = (type: UnitType, col: number, row = 20): number => bench.unit(type, col, row, Faction.Terran);

describe('Explode', () => {
  it('sets every selected Baneling off where it is', () => {
    const [near, far] = [foe(UnitType.Marauder, 21), foe(UnitType.Marauder, 26)];
    const banes = [bench.unit(UnitType.Baneling, 20, 20), bench.unit(UnitType.Baneling, 20, 21), bench.unit(UnitType.Baneling, 40, 40)];
    const life = hpCurrent[near];
    new Hands(bench, banes).key('X');
    expect(banes.map((eid) => hpCurrent[eid])).toEqual([0, 0, 0]);
    // Two blasts of 16 (+19 light) against 1 armour
    expect(hpCurrent[near]).toBe(life - 30);
    expect(hpCurrent[far]).toBe(life);
  });

  it('kills once, and counts it', () => {
    const marine = foe(UnitType.Marine, 21);
    hpCurrent[marine] = 30;
    const bane = bench.unit(UnitType.Baneling, 20, 20);
    bench.run(1 / 60, { type: CommandType.Explode, units: [bane] });
    expect([hpCurrent[marine] <= 0, killCount[bane]]).toEqual([true, 1]);
  });

  it('works from underground', () => {
    const near = foe(UnitType.Marauder, 21);
    const bane = bench.unit(UnitType.Baneling, 20, 20);
    burrowed[bane] = 1;
    const life = hpCurrent[near];
    new Hands(bench, [bane]).key('X');
    expect(hpCurrent[near]).toBe(life - 15);
  });

  it('waits for the way with Shift', () => {
    const bane = bench.unit(UnitType.Baneling, 20, 20);
    const hands = new Hands(bench, [bane]);
    hands.click(26, 20, 'right');
    hands.key('X', true);
    bench.run(0.5);
    expect(hpCurrent[bane]).toBeGreaterThan(0);
    bench.run(3);
    expect(hpCurrent[bane]).toBeLessThanOrEqual(0);
  });
});

describe('Banelings and structures', () => {
  let depot: number;
  let bane: number;
  beforeEach(() => {
    depot = bench.structure(BuildingType.SupplyDepot, 26, 20, Faction.Terran);
    bane = bench.unit(UnitType.Baneling, 20, 20);
  });
  const march = { type: CommandType.AttackMove, wx: at(40), wy: at(20) };

  it('roll past them', () => {
    const life = hpCurrent[depot];
    bench.run(8, { ...march, units: [bane] });
    expect([hpCurrent[depot], posX[bane] > at(30)]).toEqual([life, true]);
  });

  it('go for them once told to, until told not to', () => {
    const second = bench.unit(UnitType.Baneling, 20, 22);
    const life = hpCurrent[depot];
    const hands = new Hands(bench, [bane, second]);
    hands.key('F');
    new Hands(bench, [second]).key('G');
    bench.run(8, { ...march, units: [bane, second] });
    expect(hpCurrent[bane]).toBeLessThanOrEqual(0);
    expect(hpCurrent[second]).toBeGreaterThan(0);
    expect(hpCurrent[depot]).toBe(life - 80);
  });

  it('go for one they are ordered at', () => {
    const life = hpCurrent[depot];
    new Hands(bench, [bane]).click(26, 20, 'right');
    bench.run(5);
    expect(hpCurrent[depot]).toBe(life - 80);
  });
});
