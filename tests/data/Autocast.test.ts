import { describe, expect, it } from 'vitest';
import { LOCKON_RANGE, MEDIVAC_HEAL_RANGE, MEDIVAC_SEEK_RANGE, MINE_RANGE, UnitType } from '../../src/constants';
import { Autocast, autocastData, autocastsOf, LOCK_ON_SEEK, onAtFirst, readAutocast, REPAIR_SEEK, SURFACING } from '../../src/data/autocast';
import { UNIT_DEFS } from '../../src/data/units';

/** From AbilData.xml of github.com/SC2Mapster/SC2GameData, the last of core, liberty, swarm, void and their multiplayer mods that says something. */
describe('abilities that units use by themselves', () => {
  it('stand as Blizzard sets them at first (AutoCastOn)', () => {
    expect(onAtFirst(Autocast.Heal)).toBe(true); // MedivacHeal
    expect(onAtFirst(Autocast.LockOn)).toBe(true); // LockOn
    expect(onAtFirst(Autocast.Sentinel)).toBe(true); // WidowMineAttack
    expect(onAtFirst(Autocast.Repair)).toBe(false); // Repair, MULERepair
    expect(onAtFirst(Autocast.Unburrow)).toBe(false); // Burrow...Up
  });

  it('look as far as Blizzard lets them (AutoCastRange, AutoCastAcquireLevel)', () => {
    expect([MEDIVAC_SEEK_RANGE, MEDIVAC_HEAL_RANGE]).toEqual([6, 4]);
    expect([LOCK_ON_SEEK, LOCKON_RANGE]).toEqual([7.5, 7]);
    expect(MINE_RANGE).toBe(5);
    expect(REPAIR_SEEK).toBe(7);
    const near = (range: number) => ({ range, anything: false });
    const far = { range: 5, anything: true };
    expect(SURFACING).toEqual({
      [UnitType.Baneling]: near(1), [UnitType.Zergling]: near(2), [UnitType.Roach]: near(2), [UnitType.Ravager]: near(2), [UnitType.Ultralisk]: near(2),
      [UnitType.Hydralisk]: far, [UnitType.Queen]: far, [UnitType.Infestor]: far,
    });
  });

  it('belong to these units and no others', () => {
    const having = (ability: Autocast): number[] => Object.keys(UNIT_DEFS).map(Number).filter((type) => (autocastsOf(type) & ability) !== 0);
    expect(having(Autocast.Heal)).toEqual([UnitType.Medivac]);
    expect(having(Autocast.LockOn)).toEqual([UnitType.Cyclone]);
    expect(having(Autocast.Sentinel)).toEqual([UnitType.WidowMine]);
    expect(having(Autocast.Repair).sort()).toEqual([UnitType.SCV, UnitType.MULE].sort());
    for (const type of [UnitType.Drone, UnitType.Lurker, UnitType.SwarmHost]) expect(autocastsOf(type)).toBe(0);
  });

  it('are switched by one number that says which and how', () => {
    for (const ability of [Autocast.Heal, Autocast.Repair, Autocast.LockOn, Autocast.Unburrow, Autocast.Sentinel]) {
      for (const on of [true, false]) expect(readAutocast(autocastData(ability, on))).toEqual({ ability, on });
    }
    for (const nonsense of [-3, 0, 1, 6, 7, 64, 100]) expect(readAutocast(nonsense)).toBeNull();
  });
});
