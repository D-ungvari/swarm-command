import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Faction, UnitType } from '../../src/constants';
import { energy, hpCurrent } from '../../src/ecs/components';
import { getSelectionController } from '../../src/input/SelectionController';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
let hands: Hands;
let queen: number;
let roach: number;
beforeEach(() => {
  bench = new Bench(Faction.Zerg);
  bench.map.creepMap.fill(1);
  queen = bench.unit(UnitType.Queen, 20, 20);
  energy[queen] = 100;
  roach = bench.unit(UnitType.Roach, 22, 20);
  hpCurrent[roach] = 20;
  hands = new Hands(bench, [queen]);
  hands.key(hands.button('Transfusion')!.key.replace('Key', ''));
});
afterEach(() => bench.dispose());

describe('a box dragged while a spell is armed', () => {
  it('drops the spell and selects the units in it', () => {
    hands.drag(19, 19, 23, 21);
    expect(hands.armed).toBeNull();
    bench.run(1);
    expect(hpCurrent[roach]).toBeLessThan(30);
    expect(getSelectionController(bench.world).getSelectedEntityIds()).toContain(roach);
  });

  it('is a cast by an unsteady hand when it is short', () => {
    hands.drag(22, 20, 22, 20.5);
    bench.run(1);
    expect(hpCurrent[roach]).toBeGreaterThan(90);
  });

  it('with nobody in it goes where the button went down', () => {
    // Open ground is no target for Transfusion: it stays armed for another try
    hands.drag(30, 30, 33, 33);
    expect(hands.armed).toBe('transfuse');
    expect(hands.refused).toHaveLength(1);
  });

  it('leaves a plain click casting', () => {
    hands.click(22, 20);
    bench.run(1);
    expect(hpCurrent[roach]).toBeGreaterThan(90);
  });
});
