import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, INJECT_LARVA_COST, UnitType } from '../../src/constants';
import { energy, injectQueue, injectTimer } from '../../src/ecs/components';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
afterEach(() => bench.dispose());

describe('spawn larva ordered twice on one Hatchery', () => {
  for (const [where, col] of [['beside it', 27], ['a walk away', 18]] as const) {
    it(`stacks with Shift from a Queen ${where}`, () => {
      bench = new Bench(Faction.Zerg);
      const hatchery = bench.structure(BuildingType.Hatchery, 30, 30);
      const queen = bench.unit(UnitType.Queen, col, 29);
      energy[queen] = 100;
      const hands = new Hands(bench, [queen]);
      for (let n = 0; n < 2; n++) {
        hands.key('V', true);
        hands.click(30, 30, 'left', true);
      }
      bench.run(10);
      expect(injectTimer[hatchery]).toBeGreaterThan(0);
      expect(injectQueue[hatchery]).toBe(1);
      expect(energy[queen]).toBeLessThan(100 - 2 * INJECT_LARVA_COST + 10);
    });
  }
});
