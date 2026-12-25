import { describe, expect, it } from 'vitest';
import { BuildingType, UnitType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { flightOver, volleyOf, type Volley } from '../../src/data/missiles';

const of = (unit: UnitType, air = false, form = false, burst = false): Volley => volleyOf(unit, 0, form, air, burst);
const structure = (type: BuildingType): Volley => volleyOf(0, type, false, type !== BuildingType.SpineCrawler, false);

/** Seconds of a match over the full range, reckoned by hand from the movers in Blizzard's MoverData.xml: [range, seconds]. */
const FLIGHTS: Record<string, [Volley, range: number, seconds: number]> = {
  Hydralisk: [of(UnitType.Hydralisk), 5, 5 / 40 / 1.4],
  'Queen, ground': [of(UnitType.Queen), 5, 5 / 40 / 1.4],
  'Queen, air': [of(UnitType.Queen, true), 7, 7 / 40 / 1.4],
  Mutalisk: [of(UnitType.Mutalisk), 3, 3 / 18.75 / 1.4],
  Marauder: [of(UnitType.Marauder), 6, 6 / 20 / 1.4],
  Roach: [of(UnitType.Roach), 4, 4 / 18.75 / 1.4],
  Ravager: [of(UnitType.Ravager), 6, 6 / 18.75 / 1.4],
  Locust: [of(UnitType.Locust), 3, 3 / 18.75 / 1.4],
  Corruptor: [of(UnitType.Corruptor), 6, 6 / 18.75 / 1.4],
  'Thor, Explosive Payload': [of(UnitType.Thor, true, false, true), 10, 10 / 20 / 1.4],
  Cyclone: [of(UnitType.Cyclone), 5, 0.173],
  Battlecruiser: [of(UnitType.Battlecruiser), 6, 0.273],
  Banshee: [of(UnitType.Banshee), 6, 0.301],
  'Viking, air': [of(UnitType.Viking, true), 9, 0.549],
  'Liberator, air': [of(UnitType.Liberator, true), 5, 0.402],
  'Liberator, zone': [of(UnitType.Liberator, false, true), 10, 10 / 40 / 1.4],
  'Brood Lord': [of(UnitType.BroodLord), 10, 0.818],
  'Widow Mine': [of(UnitType.WidowMine), 5, 0.605],
  'Spore Crawler': [structure(BuildingType.SporeCrawler), 7, 7 / 18.75 / 1.4],
  'Missile Turret': [structure(BuildingType.MissileTurret), 7, 0.366],
  'Spine Crawler': [structure(BuildingType.SpineCrawler), 7, 0.173],
};

describe('missiles', () => {
  it.each(Object.entries(FLIGHTS))('%s', (_name, [volley, range, seconds]) => {
    expect(flightOver(volley.missile!, range)).toBeCloseTo(seconds, 2);
    expect(flightOver(volley.missile!, range / 2)).toBeLessThan(seconds);
  });

  it('hits at once with everything that has no missile in the data', () => {
    for (const type of [
      UnitType.Marine, UnitType.Reaper, UnitType.Ghost, UnitType.SiegeTank, UnitType.Hellion, UnitType.SCV, UnitType.Drone,
      UnitType.Zergling, UnitType.Baneling, UnitType.Ultralisk, UnitType.Lurker, UnitType.Broodling, UnitType.AutoTurret,
    ]) expect(of(type).missile).toBeUndefined();
    expect([of(UnitType.Thor), of(UnitType.Thor, true), of(UnitType.Viking, false, true), structure(BuildingType.PlanetaryFortress)].map((volley) => volley.missile)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('has the pauses within a volley, and which of them end with the attacker', () => {
    const volleys = [of(UnitType.Reaper), of(UnitType.Queen), of(UnitType.Thor), of(UnitType.Thor, true, false, true), of(UnitType.Viking, true), of(UnitType.Banshee), of(UnitType.Liberator, true), structure(BuildingType.MissileTurret)];
    expect(volleys.map(({ shots }) => shots)).toEqual([[0, 0.122], [0, 0.3], [0, 0.375], [0, 0.125, 0.375, 0.5], [0, 0.21], [0, 0.15], [0.05, 0.1], [0, 0.1]]);
    expect(volleys.map(({ channelled }) => channelled === true)).toEqual([true, true, true, true, false, false, true, true]);
  });

  it('knows as many shots as the armed structures fire', () => {
    for (const def of Object.values(BUILDING_DEFS)) if (def?.damage) expect(structure(def.type).shots, def.name).toHaveLength(def.shots ?? 1);
  });
});
