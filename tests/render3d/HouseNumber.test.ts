import { describe, expect, it } from 'vitest';
import { supplyDepot } from '../../src/render3d/models/structures/terran/supplyDepot';
import { showNumber } from '../../src/render3d/models/structures/terran/houseNumber';

/** As `seedOf` in EntityRenderer. */
const seedOf = (eid: number): number => ((eid * 73) % 97) / 97;
const DIGITS = ['ABCDEF', 'BC', 'ABDEG', 'ABCDG', 'BCFG', 'ACDFG', 'ACDEFG', 'ABC', 'ABCDEFG', 'ABCDFG'];

describe('painted numbers', () => {
  const { poses } = supplyDepot();
  const digit = (place: string): number => DIGITS.indexOf([...'ABCDEFG'].filter((stroke) => poses[place + stroke].sx > 0.5).join(''));
  const numberOf = (eid: number): number => { showNumber(poses, seedOf(eid)); return digit('tens') * 10 + digit('ones'); };

  it('are all different for 97 entities in a row, and in no order that would tell how much was made before', () => {
    const numbers = Array.from({ length: 97 }, (_, i) => numberOf(i + 1));
    expect(new Set(numbers).size).toBe(97);
    expect(Math.min(...numbers)).toBe(1);
    expect(Math.max(...numbers)).toBe(97);
    const rises = numbers.filter((n, i) => i > 0 && n > numbers[i - 1]).length;
    expect(rises).toBeLessThan(48);
    expect(numbers.slice(0, 4)).toEqual([73, 49, 25, 1]);
  });
});
