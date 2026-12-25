import { expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import { inArmy } from '../../src/data/army';

it('counts neither workers nor Overlords to the army that F2 selects', () => {
  for (const type of [UnitType.SCV, UnitType.Drone, UnitType.MULE, UnitType.Overlord, UnitType.OverlordTransport, UnitType.AutoTurret, UnitType.Queen, UnitType.Broodling]) expect(inArmy(type)).toBe(false);
  for (const type of [UnitType.Marine, UnitType.Medivac, UnitType.Raven, UnitType.Overseer, UnitType.Zergling]) expect(inArmy(type)).toBe(true);
});
