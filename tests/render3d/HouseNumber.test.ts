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

  it('counts up with the entities and repeats only after 97', () => {
    for (let eid = 1; eid <= 97; eid++) expect(numberOf(eid)).toBe(eid);
    expect(numberOf(98)).toBe(1);
  });
});
