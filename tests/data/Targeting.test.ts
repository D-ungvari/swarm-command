import { describe, expect, it } from 'vitest';
import { BuildingType, UnitType } from '../../src/constants';
import {
  ALWAYS_THREATENS, BY_ANGLE, CALL_FOR_HELP_PERIOD, CALL_FOR_HELP_RADIUS, COCOON_PRIORITY, DEFENSIVE, FLEE_RANGE, FLEES, LEASH, LESSER_PRIORITY, minScan, STRUCTURE_PRIORITY,
  structurePriority, UNIT_PRIORITY,
} from '../../src/data/targeting';

describe("Blizzard's numbers for whom a unit picks", () => {
  it('AttackTargetPriority', () => {
    expect([UNIT_PRIORITY, LESSER_PRIORITY, STRUCTURE_PRIORITY, COCOON_PRIORITY]).toEqual([20, 19, 11, 10]);
    const of = (type: BuildingType, finished = true, walking = false): number => structurePriority(type, finished, walking);
    expect([BuildingType.PlanetaryFortress, BuildingType.SpineCrawler].map((type) => of(type))).toEqual([20, 20]);
    expect([BuildingType.Bunker, BuildingType.MissileTurret, BuildingType.SporeCrawler, BuildingType.CreepTumor].map((type) => of(type))).toEqual([19, 19, 19, 19]);
    expect([BuildingType.CommandCenter, BuildingType.Hatchery, BuildingType.SupplyDepot, BuildingType.Barracks].map((type) => of(type))).toEqual([11, 11, 11, 11]);
    expect(of(BuildingType.CreepTumor, false)).toBe(11);
    expect(of(BuildingType.SpineCrawler, true, true)).toBe(19);
  });

  it('AlwaysThreatens, DefaultAcquireLevel and Response', () => {
    const sorted = (set: ReadonlySet<number>): number[] => [...set].sort((a, b) => a - b);
    expect(sorted(ALWAYS_THREATENS)).toEqual([UnitType.WidowMine, UnitType.Lurker, UnitType.Infestor, UnitType.Viper, UnitType.Raven, UnitType.SwarmHost]);
    expect(sorted(DEFENSIVE)).toEqual([UnitType.SCV, UnitType.Drone, UnitType.MULE]);
    expect(sorted(FLEES)).toEqual([UnitType.SCV, UnitType.Drone, UnitType.Overlord, UnitType.Viper, UnitType.Overseer, UnitType.MULE, UnitType.OverlordTransport]);
    expect(FLEE_RANGE).toBe(5);
    expect(LEASH).toBe(21);
    expect(CALL_FOR_HELP_RADIUS).toBe(4);
    expect(CALL_FOR_HELP_PERIOD * 1.4).toBeCloseTo(2);
  });

  it('MinScanRange and AcquirePrioritization', () => {
    const ground: [UnitType, number][] = [
      [UnitType.Marine, 5.5], [UnitType.Marauder, 6.5], [UnitType.Reaper, 5.5], [UnitType.Ghost, 6.5], [UnitType.Hellion, 5.5], [UnitType.SiegeTank, 7.5], [UnitType.Cyclone, 5.5],
      [UnitType.Thor, 7.5], [UnitType.Banshee, 6], [UnitType.Zergling, 5], [UnitType.Baneling, 5], [UnitType.Roach, 5], [UnitType.Ravager, 6.5], [UnitType.Hydralisk, 5.5],
      [UnitType.Queen, 5.5], [UnitType.Ultralisk, 5], [UnitType.Mutalisk, 5], [UnitType.BroodLord, 10.5], [UnitType.Broodling, 15], [UnitType.Locust, 6],
    ];
    for (const [type, tiles] of ground) expect([type, minScan(type, false)]).toEqual([type, tiles]);
    expect([minScan(UnitType.Queen, true), minScan(UnitType.Thor, true)]).toEqual([8.5, 10.5]);
    expect([minScan(UnitType.Hellion, false, true), minScan(UnitType.Viking, false, true)]).toEqual([5, 6.5]);
    expect([...BY_ANGLE]).toEqual([UnitType.Thor, UnitType.Battlecruiser, UnitType.Ultralisk]);
  });
});
