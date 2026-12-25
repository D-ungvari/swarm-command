import { afterEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, Faction, UnitType } from '../../src/constants';
import { addonPending, hpCurrent, loadedInto, rallyX, targetEntity, upgradingTo } from '../../src/ecs/components';
import { board } from '../../src/systems/CargoSystem';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench | undefined;
afterEach(() => { bench?.dispose(); bench = undefined; });

function manned(count = 2): { field: Bench; hands: Hands; bunker: number; men: number[] } {
  const field = bench = new Bench();
  const bunker = field.structure(BuildingType.Bunker, 20, 20);
  const men = Array.from({ length: count }, (_, i) => field.unit(UnitType.Marine, 18 + i, 24));
  for (const eid of men) expect(board(field.world, bunker, eid)).toBe(true);
  return { field, hands: new Hands(field, [bunker]), bunker, men };
}

describe('the card of a Bunker', () => {
  it('offers Attack and Stop only with somebody inside, and always a rally point', () => {
    const empty = manned(0);
    expect(empty.hands.button('Attack')).toBeUndefined();
    expect(empty.hands.button('Stop')).toBeUndefined();
    expect(empty.hands.button('Set Rally Point')?.slot).toBe(9);
    bench!.dispose();
    const { hands } = manned();
    expect(hands.button('Attack')?.slot).toBe(4);
    expect(hands.button('Stop')?.slot).toBe(1);
  });

  it('Attack: the whole garrison shoots at the one clicked on, not at the nearest, and stays inside', () => {
    const { field, hands, bunker, men } = manned();
    const near = field.unit(UnitType.Roach, 24, 20, Faction.Zerg);
    const far = field.unit(UnitType.Roach, 26, 20, Faction.Zerg);
    hpCurrent[near] = hpCurrent[far] = 5000;
    field.run(0.5);
    expect(men.map((eid) => targetEntity[eid])).toEqual([near, near]);
    hands.key('A');
    hands.click(26, 20);
    expect(hands.refused).toEqual([]);
    field.run(1);
    expect(men.map((eid) => targetEntity[eid])).toEqual([far, far]);
    expect(men.map((eid) => loadedInto[eid])).toEqual([bunker, bunker]);
  });

  it('Attack: says so when nobody inside reaches it, and keeps the cursor for another try', () => {
    const { field, hands } = manned();
    field.unit(UnitType.Roach, 34, 20, Faction.Zerg);
    field.run(0.1);
    hands.key('A');
    hands.click(34, 20);
    expect(hands.refused).toEqual(['Target is out of range']);
    expect(hands.armed).toBe('attackMove');
  });

  it('whoever leaves goes to the rally point', () => {
    const { field, hands, bunker, men } = manned();
    hands.key('Y');
    hands.click(32, 24);
    field.run(0.1);
    expect(rallyX[bunker]).toBeCloseTo(at(32), 5);
    hands.key('D');
    field.run(8);
    for (const eid of men) {
      expect(loadedInto[eid]).toBe(0);
      expect(field.away(eid, 32, 24)).toBeLessThan(1.5);
    }
  });
});

describe('a structure that is busy with itself', () => {
  it('greys its trainees and says why, unless another of the group is free', () => {
    const field = bench = new Bench();
    const first = field.structure(BuildingType.Barracks, 20, 20);
    const second = field.structure(BuildingType.Barracks, 28, 20);
    addonPending[first] = AddonType.Reactor;
    expect(new Hands(field, [first]).button('Marine')?.locked).toBe('Building a Reactor');
    expect(new Hands(field, [first, second]).button('Marine')?.locked).toBeUndefined();
    const centre = field.structure(BuildingType.CommandCenter, 36, 30);
    upgradingTo[centre] = BuildingType.OrbitalCommand;
    expect(new Hands(field, [centre]).button('SCV')?.locked).toBe('Becoming an Orbital Command');
  });
});
