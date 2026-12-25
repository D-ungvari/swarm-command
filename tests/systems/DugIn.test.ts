import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, SiegeMode, UnitType, UpgradeType } from '../../src/constants';
import { burrowed, hpCurrent, isAir, posX, siegeMode, targetEntity, unitType } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
afterEach(() => bench.dispose());

describe('a tank that has dug in', () => {
  const sieged = (): [number, Hands] => {
    bench = new Bench();
    const tank = bench.unit(UnitType.SiegeTank, 20, 20);
    const hands = new Hands(bench, [tank]);
    hands.key('E');
    bench.run(4);
    expect(siegeMode[tank]).toBe(SiegeMode.Sieged);
    return [tank, hands];
  };

  it('offers Stop and Attack but no way to walk, unless somebody in the group can', () => {
    const [tank, hands] = sieged();
    for (const label of ['Move', 'Hold Position', 'Patrol']) expect(hands.button(label), label).toBeUndefined();
    expect(hands.button('Stop')).toBeDefined();
    expect(hands.button('Attack')).toBeDefined();
    hands.selection = [tank, bench.unit(UnitType.Marine, 18, 20)];
    expect(hands.button('Move')).toBeDefined();
  });

  it('says why a right click moves nobody, and still takes aim at an enemy', () => {
    const [tank, hands] = sieged();
    hands.click(30, 30, 'right');
    expect(hands.refused).toEqual(["Can't move while dug in"]);
    const roach = bench.unit(UnitType.Roach, 30, 20, Faction.Zerg);
    const other = bench.unit(UnitType.Roach, 28, 20, Faction.Zerg);
    hpCurrent[roach] = hpCurrent[other] = 5000;
    hands.click(30, 20, 'right');
    expect(hands.refused).toHaveLength(1);
    expect(targetEntity[tank]).toBe(roach);
  });

  it('drives off as soon as it is up when told so on the way', () => {
    const [tank, hands] = sieged();
    hands.key('D');
    bench.run(0.5);
    expect(siegeMode[tank]).toBe(SiegeMode.Packing);
    hands.click(30, 30, 'right');
    hands.click(35, 20, 'right');
    expect(hands.refused).toEqual([]);
    const x = posX[tank];
    bench.run(1);
    expect(posX[tank]).toBe(x);
    bench.run(12);
    expect(bench.away(tank, 35, 20)).toBeLessThan(1);
  });

  it('digs in where a chain of orders ends', () => {
    bench = new Bench();
    const tank = bench.unit(UnitType.SiegeTank, 20, 20);
    const hands = new Hands(bench, [tank]);
    hands.click(26, 20, 'right');
    hands.key('E', true);
    bench.run(1);
    expect(siegeMode[tank]).toBe(SiegeMode.Mobile);
    bench.run(8);
    expect(bench.away(tank, 26, 20)).toBeLessThan(0.5);
    expect(siegeMode[tank]).toBe(SiegeMode.Sieged);
    // Up, away and down again
    hands.key('D', true);
    hands.click(32, 20, 'right', true);
    hands.key('E', true);
    bench.run(14);
    expect(bench.away(tank, 32, 20)).toBeLessThan(0.5);
    expect(siegeMode[tank]).toBe(SiegeMode.Sieged);
  });
});

describe('orders in the middle of a change of shape', () => {
  it('wait for a Viking that lands', () => {
    bench = new Bench();
    const viking = bench.unit(UnitType.Viking, 20, 20);
    const hands = new Hands(bench, [viking]);
    hands.key('D');
    bench.run(0.3);
    hands.click(26, 20, 'right');
    bench.run(10);
    expect(isAir[viking]).toBe(0);
    expect(bench.away(viking, 26, 20)).toBeLessThan(1);
  });

  it('wait for a Zergling that comes up; below it has no orders but that one', () => {
    bench = new Bench(Faction.Zerg);
    bench.resources[Faction.Zerg].upgrades[UpgradeType.Burrow] = 1;
    const ling = bench.unit(UnitType.Zergling, 20, 20);
    const hands = new Hands(bench, [ling]);
    bench.run(3, { type: CommandType.Burrow, data: 1, units: [ling] });
    expect(burrowed[ling]).toBe(1);
    for (const label of ['Move', 'Stop', 'Hold Position', 'Patrol', 'Attack']) expect(hands.button(label), label).toBeUndefined();
    bench.run(0.05, { type: CommandType.Burrow, data: 2, units: [ling] });
    hands.click(30, 20, 'right');
    bench.run(6);
    expect(bench.away(ling, 30, 20)).toBeLessThan(1);
  });
});

describe('a burrowed Lurker', () => {
  it('takes aim at the enemy it is shown, but goes nowhere', () => {
    bench = new Bench(Faction.Zerg);
    const lurker = bench.unit(UnitType.Lurker, 20, 20);
    const [near, far] = [24, 26].map((col) => bench.unit(UnitType.Thor, col, 20, Faction.Terran));
    for (const thor of [near, far]) hpCurrent[thor] = 50000;
    bench.run(4, { type: CommandType.Burrow, data: 1, units: [lurker] });
    expect(targetEntity[lurker]).toBe(near);
    const hands = new Hands(bench, [lurker]);
    expect(hands.button('Move')).toBeUndefined();
    expect(hands.button('Attack')).toBeDefined();
    hands.click(26, 20, 'right');
    bench.run(0.5);
    expect(targetEntity[lurker]).toBe(far);
    hands.click(20, 30, 'right');
    expect(hands.refused).toEqual(["Can't move while dug in"]);
    expect(bench.away(lurker, 20, 20)).toBeLessThan(0.1);
  });
});

describe('the last supply', () => {
  it('lets two Hydralisks grow into Lurkers beyond the limit, as the morph asks for none (AbilData: MorphToLurker)', () => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.LurkerDen, 40, 40);
    const purse = bench.resources[Faction.Zerg];
    const hydras = [bench.unit(UnitType.Hydralisk, 20, 20), bench.unit(UnitType.Hydralisk, 24, 20)];
    purse.supplyProvided = purse.supplyUsed;
    const before = purse.supplyUsed;
    bench.run(25, { type: CommandType.Morph, data: UnitType.Lurker, units: hydras });
    const alive = Array.from({ length: bench.world.nextEid }, (_, eid) => eid).filter((eid) => hpCurrent[eid] > 0);
    expect(alive.filter((eid) => unitType[eid] === UnitType.Lurker)).toHaveLength(2);
    expect(purse.supplyUsed).toBe(before + 2);
  });
});
