import { describe, expect, it } from 'vitest';
import { BuildingType, UnitType } from '../../src/constants';
import { damagePointOf } from '../../src/data/damagePoints';
import { unitModel } from '../../src/render3d/entityModels';
import { chainedAttack, contactTime, flightTime, lungeFor, lungeLimit, squareEdge, travelTime, usualReach, volleyGap } from '../../src/render3d/fx/attackTiming';
import { HitFlash, hitStrength, Tint } from '../../src/render3d/fx/HitFlash';
import { isMelee, weaponLook } from '../../src/render3d/fx/weapons';

describe('attack timing', () => {
  it('lands at the damage point, but never later than most of the period', () => {
    expect(contactTime(0.12, 1)).toBeCloseTo(0.12);
    expect(contactTime(0.5, 0.4)).toBeCloseTo(0.28);
    expect(contactTime(0, 1)).toBeGreaterThan(0);
  });

  it('chains attacks that follow each other and lets the first one start from rest', () => {
    expect(chainedAttack(5, 0, 0.6)).toBe(0);
    expect(chainedAttack(5, 4.4, 0.6)).toBe(1);
    expect(chainedAttack(5, 4.0, 0.6)).toBe(0);
  });
});

describe('flight', () => {
  it('brings every shot to its target soon after the damage of the rules', () => {
    for (const distance of [0.5, 2, 5, 9, 13]) {
      expect(flightTime(distance, weaponLook(UnitType.Marine, 0, false).speed, true)).toBeLessThanOrEqual(0.07);
      expect(flightTime(distance, weaponLook(UnitType.Roach, 0, false).speed, false)).toBeLessThanOrEqual(0.15);
      expect(flightTime(distance, 20, true)).toBeGreaterThanOrEqual(0.03);
    }
  });
});

describe('a shot and its damage', () => {
  const lands = (type: number, distance: number): number => {
    const look = weaponLook(type, 0, false);
    return Math.max(0, travelTime(look.delivery, distance, look.speed, 6) - damagePointOf(type, 0, false));
  };

  it('arrive together where the wind-up is long enough for the flight', () => {
    for (const type of [UnitType.Roach, UnitType.Hydralisk, UnitType.Queen, UnitType.SiegeTank, UnitType.Thor, UnitType.Hellion, UnitType.Banshee, UnitType.Battlecruiser]) {
      expect(lands(type, 5), `unit ${type}`).toBeLessThanOrEqual(0.034);
    }
  });

  it('keeps a volley close together', () => {
    expect(volleyGap(0.16, 2)).toBeLessThanOrEqual(0.1);
    expect(volleyGap(0.1, 4) * 3).toBeLessThanOrEqual(0.1001);
    expect(volleyGap(0.05, 2)).toBe(0.05);
    expect(volleyGap(0.05, 1)).toBe(0);
    // One hand after the other, but done long before the next attack
    const reaper = weaponLook(UnitType.Reaper, 0, false);
    expect(volleyGap(reaper.gap!, reaper.burst!, reaper.spread)).toBeCloseTo(0.065);
  });
});

describe('lunge', () => {
  it('covers what is missing between the weapon and the target', () => {
    expect(lungeFor(0.8, 0.6, 0.35)).toBeCloseTo(0.2);
  });

  it('stays within limits, and heavy bodies move least', () => {
    expect(lungeFor(5, 0.5, 0.35)).toBe(lungeLimit(0.35));
    expect(lungeFor(0, 1, 0.35)).toBeCloseTo(-0.1);
    expect(lungeLimit(1.4)).toBeLessThan(lungeLimit(0.4));
    expect(lungeLimit(1.4)).toBeGreaterThanOrEqual(0.2);
    expect(usualReach(0.4)).toBeGreaterThan(0.4);
  });

  it('ends at the wall of a square structure', () => {
    expect(squareEdge(1.5, 1, 0)).toBeCloseTo(1.5);
    expect(squareEdge(1.5, Math.SQRT1_2, Math.SQRT1_2)).toBeCloseTo(1.5 * Math.SQRT2);
    expect(Number.isFinite(squareEdge(1.5, 0, 0))).toBe(true);
  });
});

describe('hit flash', () => {
  it('shows heavy hits more strongly than light ones', () => {
    expect(hitStrength(40, 50)).toBeGreaterThan(hitStrength(6, 500));
    expect(hitStrength(1000, 10)).toBe(1);
  });

  it('dies away quickly', () => {
    const flash = new HitFlash();
    flash.hit(1, 0, 0.6, Tint.Hot, 0, 0, 0, 0.4);
    for (let i = 0; i < 20; i++) flash.fade(1, 1 / 60);
    expect(flash.level[1]).toBeLessThan(0.05);
  });

  it('does not light a body up for good when forty weapons fire at it', () => {
    const flash = new HitFlash();
    let sum = 0;
    let first = 0;
    for (let tick = 0; tick < 180; tick++) {
      flash.hit(1, tick / 60, hitStrength(6, 500), Tint.Plain, 0, 0, 0, 0.4);
      flash.fade(1, 1 / 60);
      if (tick === 0) first = flash.level[1];
      if (tick >= 60) sum += flash.level[1];
    }
    expect(first).toBeGreaterThan(0.3);
    expect(sum / 120).toBeLessThan(0.16);
  });
});

describe('weapon looks', () => {
  it('gives every weapon with two forms a look for each', () => {
    const units: UnitType[] = [UnitType.SiegeTank, UnitType.Hellion, UnitType.Viking, UnitType.Liberator];
    for (const unit of units) expect(weaponLook(unit, 0, true)).not.toBe(weaponLook(unit, 0, false));
    expect(weaponLook(UnitType.Thor, 0, false, true)).not.toBe(weaponLook(UnitType.Thor, 0, false));
    expect(weaponLook(UnitType.Queen, 0, false, true)).not.toBe(weaponLook(UnitType.Queen, 0, false));
  });

  it('fires at flyers from the weapon that the mode of the Thor names', () => {
    const explosive = weaponLook(UnitType.Thor, 0, true, true);
    const impact = weaponLook(UnitType.Thor, 0, false, true);
    expect(explosive.splash).toBeGreaterThan(0);
    expect(impact.splash ?? 0).toBe(0);
    const names = unitModel(UnitType.Thor)!.partIndex;
    for (const { part } of [...explosive.ports!, ...impact.ports!]) expect(names.has(part)).toBe(true);
    expect(weaponLook(UnitType.Thor, 0, true)).toBe(weaponLook(UnitType.Thor, 0, false));
  }, 60_000);

  it('names no muzzle that the model does not have', () => {
    for (const unit of [UnitType.Viking, UnitType.SiegeTank, UnitType.Liberator, UnitType.Thor, UnitType.Battlecruiser]) {
      for (const form of [false, true]) {
        const [first, count] = weaponLook(unit, 0, form).muzzles ?? [0, 1];
        expect(first + count).toBeLessThanOrEqual(unitModel(unit)!.meta.muzzles!.length);
      }
    }
  }, 60_000);

  it('knows who has to touch its target', () => {
    for (const unit of [UnitType.Zergling, UnitType.Ultralisk, UnitType.SCV, UnitType.Drone, UnitType.Broodling, UnitType.Baneling]) expect(isMelee(weaponLook(unit, 0, false))).toBe(true);
    for (const unit of [UnitType.Marine, UnitType.Roach, UnitType.Lurker]) expect(isMelee(weaponLook(unit, 0, false))).toBe(false);
  });

  it('lets no armed structure fire like a rifle by accident', () => {
    const looks = [BuildingType.MissileTurret, BuildingType.PlanetaryFortress, BuildingType.SpineCrawler, BuildingType.SporeCrawler].map((type) => weaponLook(0, type, false));
    expect(new Set(looks).size).toBe(4);
    expect(looks).not.toContain(weaponLook(UnitType.Marine, 0, false));
  });

  it('has a contact moment for all of them', () => {
    for (const unit of [UnitType.Marine, UnitType.Zergling, UnitType.Lurker]) expect(damagePointOf(unit, 0, unit === UnitType.Lurker)).toBeGreaterThanOrEqual(0);
  });
});
