import { describe, expect, it } from 'vitest';
import { UNIT_BOOSTS, UNIT_UPGRADES } from '../../src/data/upgrades';

describe('the upgrades a selected unit lists', () => {
  it('holds every research that boosts it', () => {
    for (const [upgrade, units] of Object.entries(UNIT_BOOSTS)) {
      for (const unit of Object.keys(units!)) expect(UNIT_UPGRADES[Number(unit)], `unit ${unit}`).toContain(Number(upgrade));
    }
  });
});
