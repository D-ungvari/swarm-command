import { beforeEach, describe, expect, it } from 'vitest';
import { hpCurrent, hpMax, siegeMode } from '../../src/ecs/components';
import type { World } from '../../src/ecs/world';
import { SiegeMode, TILE_SIZE } from '../../src/constants';
import { fightingWorth, forceNear, fullPrice } from '../../src/systems/ArmyWorth';
import { createTestWorld, Faction, spawnUnit, UnitType } from '../helpers';

const unit = (world: World, unitTypeId: number, x = 0, factionId: number = Faction.Terran): number => {
  const eid = spawnUnit(world, { unitTypeId, factionId, x: x * TILE_SIZE + 100, y: 100, hp: 100 });
  hpMax[eid] = 100;
  siegeMode[eid] = SiegeMode.Mobile;
  return eid;
};

describe('ArmyWorth', () => {
  let world: World;
  beforeEach(() => { world = createTestWorld(); });

  it('counts a morphed unit with everything it was made from', () => {
    expect(fullPrice(UnitType.Baneling)).toBe(fullPrice(UnitType.Zergling) + 25 + 25);
    expect(fullPrice(UnitType.Ravager)).toBeGreaterThan(fullPrice(UnitType.Roach));
  });

  it('leaves workers out, discounts wounds and rates dug-in tanks higher', () => {
    expect(fightingWorth(world, unit(world, UnitType.SCV))).toBe(0);
    const tank = unit(world, UnitType.SiegeTank);
    const whole = fightingWorth(world, tank);
    expect(whole).toBe(fullPrice(UnitType.SiegeTank));
    hpCurrent[tank] = 50;
    expect(fightingWorth(world, tank)).toBeCloseTo(whole * 0.7);
    hpCurrent[tank] = 100;
    siegeMode[tank] = SiegeMode.Sieged;
    expect(fightingWorth(world, tank)).toBe(whole * 1.5);
    hpCurrent[tank] = 0;
    expect(fightingWorth(world, tank)).toBe(0);
  });

  it('adds up one side within reach', () => {
    unit(world, UnitType.Marine);
    unit(world, UnitType.Marine, 4);
    unit(world, UnitType.Marine, 30);
    unit(world, UnitType.Roach, 1, Faction.Zerg);
    expect(forceNear(world, Faction.Terran, 100, 100, 10)).toBe(2 * fullPrice(UnitType.Marine));
  });
});
