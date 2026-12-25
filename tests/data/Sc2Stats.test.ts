import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmorClass, BuildingType, Faction, GAS_PER_GEYSER, MINERAL_PER_PATCH, MINERAL_PER_PATCH_LARGE, SNIPE_CHANNEL_TIME, SNIPE_ENERGY_COST, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { CRAWLER_RADIUS, WEAPON_RADII } from '../../src/data/bodies';
import { damagePointOf } from '../../src/data/damagePoints';
import { UNIT_DEFS } from '../../src/data/units';
import { armorClass, baseArmor, bonusVsTag, energy, hpCurrent, resetComponents, snipeEnd, thorMode } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { abilitySystem } from '../../src/systems/AbilitySystem';
import { combatSystem } from '../../src/systems/CombatSystem';
import { shotCount } from '../../src/systems/Shots';
import { commandSystem } from '../../src/systems/CommandSystem';
import { transformSystem } from '../../src/systems/Transform';
import { getUpgradeCost } from '../../src/systems/UpgradeSystem';
import { weaponCooldown, weaponRange } from '../../src/systems/weapons';
import type { PlayerResources } from '../../src/types';
import { spawnUnit, strikeBy } from '../helpers';

/**
 * StarCraft II's own numbers (patch 5.0.17, "Faster" seconds), so that no balancing here drifts away from them.
 * Damage and bonus are for a whole volley, cooldown is in milliseconds, melee reach is ours (half a tile).
 */
const TABLE: [name: string, minerals: number, gas: number, supply: number, time: number, hp: number, armor: number, speed: number, damage: number, bonus: number, cooldown: number, range: number][] = [
  ['SCV', 50, 0, 1, 12, 45, 0, 3.94, 5, 0, 1070, 0.5],
  ['Marine', 50, 0, 1, 18, 45, 0, 3.15, 6, 0, 610, 5],
  ['Marauder', 100, 25, 2, 21, 125, 1, 3.15, 10, 10, 1070, 6],
  ['Siege Tank', 150, 125, 3, 32, 175, 1, 3.15, 15, 10, 740, 7],
  ['Medivac', 100, 100, 2, 30, 150, 1, 3.5, 0, 0, 0, 4],
  ['Ghost', 150, 125, 2, 29, 125, 0, 3.94, 10, 10, 1070, 6],
  ['Hellion', 100, 0, 2, 21, 90, 0, 5.95, 8, 6, 1790, 5],
  ['Drone', 50, 0, 1, 12, 40, 0, 3.94, 5, 0, 1070, 0.5],
  ['Zergling', 25, 0, 0.5, 17, 35, 0, 4.13, 5, 0, 497, 0.5],
  ['Baneling', 25, 25, 0.5, 14, 30, 0, 3.5, 16, 19, 0, 0.5],
  ['Hydralisk', 100, 50, 2, 24, 90, 0, 3.15, 12, 0, 590, 5],
  ['Roach', 75, 25, 2, 19, 145, 1, 3.15, 16, 0, 1430, 4],
  ['Mutalisk', 100, 100, 2, 24, 120, 0, 5.6, 9, 0, 1090, 3],
  ['Queen', 175, 0, 2, 36, 175, 1, 1.31, 9, 0, 710, 7],
  ['Overlord', 100, 0, 0, 18, 200, 0, 0.902, 0, 0, 0, 0],
  ['Reaper', 50, 50, 1, 32, 60, 0, 5.25, 8, 0, 790, 5],
  ['Viking', 125, 75, 2, 30, 135, 0, 3.85, 20, 8, 1430, 9],
  ['Widow Mine', 75, 25, 2, 21, 90, 0, 3.94, 125, 0, 29000, 5],
  ['Cyclone', 150, 100, 3, 32, 120, 1, 4.725, 18, 0, 710, 5],
  ['Thor', 300, 200, 6, 43, 400, 1, 2.62, 60, 0, 910, 7],
  ['Battlecruiser', 400, 300, 6, 64, 550, 3, 2.62, 8, 0, 160, 6],
  ['Ravager', 25, 75, 3, 12, 120, 1, 3.85, 16, 0, 1140, 6],
  ['Lurker', 50, 100, 3, 18, 190, 1, 4.13, 20, 10, 1430, 8],
  ['Infestor', 100, 150, 2, 36, 90, 0, 3.15, 0, 0, 0, 0],
  ['Ultralisk', 275, 200, 6, 39, 500, 2, 4.13, 35, 0, 610, 1],
  ['Corruptor', 150, 100, 2, 29, 200, 2, 4.725, 14, 6, 1360, 6],
  ['Viper', 100, 200, 3, 29, 150, 1, 4.13, 0, 0, 0, 0],
  ['Banshee', 150, 100, 3, 43, 140, 0, 3.85, 24, 0, 890, 6],
  ['Liberator', 150, 125, 3, 43, 180, 0, 4.72, 10, 0, 1290, 5],
  ['Raven', 100, 150, 2, 34, 140, 1, 4.13, 0, 0, 0, 0],
  ['Overlord Transport', 25, 25, 0, 15, 200, 0, 1.28, 0, 0, 0, 0],
  ['Overseer', 50, 50, 0, 12, 200, 1, 2.62, 0, 0, 0, 0],
  ['Brood Lord', 150, 150, 4, 24, 225, 1, 2.24, 40, 0, 1790, 10],
  ['Swarm Host', 100, 75, 3, 29, 160, 1, 3.15, 0, 0, 0, 0],
  ['MULE', 0, 0, 0, 0, 60, 0, 3.94, 0, 0, 1000, 0],
  ['Locust', 0, 0, 0, 0, 50, 0, 2.62, 10, 0, 430, 3],
  ['Broodling', 0, 0, 0, 0, 20, 0, 4.13, 4, 0, 570, 0.1],
  ['Auto-Turret', 0, 0, 0, 0, 100, 0, 0, 18, 0, 570, 6],
];

let world: World;
const map = { tiles: new Uint8Array(3600), walkable: new Uint8Array(3600).fill(1), destructibleHP: new Uint16Array(3600), creepMap: new Uint8Array(3600), elevation: new Uint8Array(3600), watchtowerPositions: [], cols: 60, rows: 60 };
const bank = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });

beforeEach(() => { world = createWorld(); configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS); });
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

describe('resources', () => {
  it('hold what fields and geysers of a multiplayer map hold', () => expect([MINERAL_PER_PATCH_LARGE, MINERAL_PER_PATCH, GAS_PER_GEYSER]).toEqual([1600, 1100, 2500]));
});

describe('StarCraft II stats', () => {
  it.each(TABLE)('%s', (name, minerals, gas, supply, time, hp, armor, speed, damage, bonus, cooldown, range) => {
    const def = Object.values(UNIT_DEFS).find((unit) => unit!.name === name)!;
    expect([def.costMinerals, def.costGas, def.supply, def.buildTime, def.hp, def.baseArmor, def.speed, def.damage, def.bonusDamage, def.attackCooldown, def.range])
      .toEqual([minerals, gas, supply, time, hp, armor, speed, damage, bonus, cooldown, range]);
  });

  it('covers every unit', () => expect(TABLE.map(([name]) => name).sort()).toEqual(Object.values(UNIT_DEFS).map((unit) => unit!.name).sort()));

  it.each([
    [BuildingType.PlanetaryFortress, 40, undefined, undefined, 1430, 6],
    [BuildingType.MissileTurret, 24, 2, undefined, 610, 7],
    [BuildingType.SpineCrawler, 25, undefined, 5, 1320, 7],
    [BuildingType.SporeCrawler, 20, undefined, 10, 610, 7],
  ])('armed structure %i', (type, damage, shots, bonus, cooldown, range) => {
    const def = BUILDING_DEFS[type];
    expect([def.damage, def.shots, def.bonusDamage, def.attackCooldown, def.range]).toEqual([damage, shots, bonus, cooldown, range]);
  });

  it('charges what the upgrades cost', () => {
    const price = (type: UpgradeType, level: number): number => getUpgradeCost(type, level)!.minerals;
    expect([0, 1, 2].map((level) => price(UpgradeType.InfantryWeapons, level))).toEqual([100, 150, 200]);
    expect([0, 1, 2].map((level) => price(UpgradeType.ZergCarapace, level))).toEqual([150, 200, 250]);
    expect(getUpgradeCost(UpgradeType.GroovedSpines, 0)).toEqual({ minerals: 75, gas: 75, time: 50 });
  });
});

/**
 * Tiles a structure takes, from the `Footprint` / `PlacementFootprint` of UnitData.xml and the rows of FootprintData.xml
 * (SC2Mapster/SC2GameData, liberty, swarm, void and voidmulti). Footprint6x5DropOffCreepSourceContour of the Hatchery is 5x5
 * despite its name. The last number is `Radius`, listed for structures that shoot.
 */
const FOOTPRINTS: [type: BuildingType, tiles: number, footprint: string, radius?: number][] = [
  [BuildingType.CommandCenter, 5, 'Footprint5x5Contour'], [BuildingType.OrbitalCommand, 5, 'Footprint5x5Contour'], [BuildingType.PlanetaryFortress, 5, 'Footprint5x5Contour', 2.5],
  [BuildingType.Hatchery, 5, 'Footprint6x5DropOffCreepSourceContour'], [BuildingType.Lair, 5, 'Footprint6x5DropOffCreepSourceContour'], [BuildingType.Hive, 5, 'Footprint6x5DropOffCreepSourceContour'],
  [BuildingType.Barracks, 3, 'Footprint3x3Contour'], [BuildingType.Factory, 3, 'Footprint3x3Contour'], [BuildingType.Starport, 3, 'Footprint3x3Contour'],
  [BuildingType.Bunker, 3, 'Footprint3x3Contour', 1.25], [BuildingType.EngineeringBay, 3, 'Footprint3x3Contour'], [BuildingType.Armory, 3, 'Footprint3x3Contour'],
  [BuildingType.GhostAcademy, 3, 'Footprint3x3Contour'], [BuildingType.FusionCore, 3, 'Footprint3x3Contour'],
  [BuildingType.Refinery, 3, 'FootprintGeyserRoundedBuilt'], [BuildingType.Extractor, 3, 'FootprintGeyserRoundedBuilt'],
  [BuildingType.SpawningPool, 3, 'Footprint3x3CreepContour'], [BuildingType.EvolutionChamber, 3, 'Footprint3x3CreepContour'], [BuildingType.RoachWarren, 3, 'Footprint3x3CreepContour'],
  [BuildingType.BanelingNest, 3, 'Footprint3x3CreepContour'], [BuildingType.HydraliskDen, 3, 'Footprint3x3CreepContour'], [BuildingType.LurkerDen, 3, 'Footprint3x3CreepContour'],
  [BuildingType.InfestationPit, 3, 'Footprint3x3CreepContour'], [BuildingType.UltraliskCavern, 3, 'Footprint3x3CreepContour'],
  [BuildingType.SupplyDepot, 2, 'Footprint2x2Contour'], [BuildingType.MissileTurret, 2, 'Footprint2x2Contour', 0.75], [BuildingType.TechLab, 2, 'Footprint2x2Contour'], [BuildingType.Reactor, 2, 'Footprint2x2Contour'],
  [BuildingType.Spire, 2, 'Footprint2x2CreepContour'], [BuildingType.GreaterSpire, 2, 'Footprint2x2IgnoreCreepContour'], [BuildingType.SpineCrawler, 2, 'Footprint2x2ZergSpineCrawler', 0.875], [BuildingType.SporeCrawler, 2, 'Footprint2x2Contour2', 0.875],
  [BuildingType.CreepTumor, 1, 'CreepTumorBurrowed'], [BuildingType.SensorTower, 1, 'Footprint1x1'],
];

describe('footprints', () => {
  it.each(FOOTPRINTS)('structure %i takes %i tiles each way (%s)', (type, tiles, _footprint, radius) => {
    expect([BUILDING_DEFS[type]!.tileWidth, BUILDING_DEFS[type]!.tileHeight, WEAPON_RADII[type]]).toEqual([tiles, tiles, radius]);
  });

  it('cover every structure but our own rocks', () => {
    const own = Object.values(BUILDING_DEFS).map((def) => def!.type).filter((type) => type !== BuildingType.Rock);
    expect(FOOTPRINTS.map(([type]) => type).sort()).toEqual(own.sort());
  });

  // SeparationRadius of SpineCrawlerUprooted and SporeCrawlerUprooted
  it('leave an uprooted Crawler its own body', () => expect(CRAWLER_RADIUS).toBe(0.875));
});

/** Blizzard's WeaponData.xml, in its own "normal" seconds. [on its own, against flyers if that differs, in its other form] */
const DAMAGE_POINTS: Record<string, [point: number, air?: number, form?: number]> = {
  SCV: [0.167], Marine: [0.05], Marauder: [0], Reaper: [0], Ghost: [0.083], Hellion: [0.25, undefined, 0.167], 'Siege Tank': [0.167, undefined, 0.167], Cyclone: [0.167],
  Thor: [0.831, 0.167], Viking: [0.05, undefined, 0.167], Banshee: [0.167], Liberator: [0.167, undefined, 0.125], Battlecruiser: [0.167], 'Auto-Turret': [0.167], 'Widow Mine': [1.5],
  Drone: [0.167], Zergling: [0.167], Baneling: [0], Queen: [0.167], Roach: [0.167], Ravager: [0.2], Hydralisk: [0.14], Lurker: [0], Ultralisk: [0.3332], Mutalisk: [0],
  Corruptor: [0.0625], 'Brood Lord': [0], Locust: [0.2666], Broodling: [0.167],
};

describe('damage points', () => {
  it.each(Object.entries(DAMAGE_POINTS))('%s', (name, [point, air = point, form]) => {
    const def = Object.values(UNIT_DEFS).find((unit) => unit!.name === name)!;
    expect(damagePointOf(def.type, 0, false)).toBeCloseTo(point / 1.4, 6);
    expect(damagePointOf(def.type, 0, false, true)).toBeCloseTo(air / 1.4, 6);
    if (form !== undefined) expect(damagePointOf(def.type, 0, true)).toBeCloseTo(form / 1.4, 6);
    // Damage falls before the next attack starts
    if (def.attackCooldown > 0) expect(point / 1.4).toBeLessThan(def.attackCooldown / 1000);
  });

  it('covers every unit with a weapon', () => expect(Object.keys(DAMAGE_POINTS).sort()).toEqual(Object.values(UNIT_DEFS).filter((unit) => unit!.damage > 0).map((unit) => unit!.name).sort()));

  it.each([[BuildingType.PlanetaryFortress, 0.167], [BuildingType.MissileTurret, 0.167], [BuildingType.SpineCrawler, 0.3332], [BuildingType.SporeCrawler, 0.167]])('armed structure %i', (type, point) => {
    expect(damagePointOf(0, type, false)).toBeCloseTo(point / 1.4, 6);
  });
});

describe('weapons', () => {
  let row = 0;
  function volley(type: UnitType, side: number, tags: number, level = 0, air = true): number {
    const def = UNIT_DEFS[type]!;
    // Each pair far from the last one
    const y = 100 + 500 * (row++ % 3);
    const shooter = spawnUnit(world, {
      x: 320, y, unitTypeId: type, factionId: side, damage: def.damage, range: def.range * 32, cooldown: def.attackCooldown,
      bonusDamage: def.bonusDamage, bonusVsTag: def.bonusVsTag, canTargetAirUnit: true, canTargetGroundUnit: true,
    });
    const other = side === Faction.Terran ? Faction.Zerg : Faction.Terran;
    const victim = spawnUnit(world, { x: 400, y, unitTypeId: other === Faction.Zerg ? UnitType.Mutalisk : UnitType.Medivac, factionId: other, hp: 1000, armorClassId: tags, isAirUnit: air });
    const resources = { [Faction.Terran]: bank(), [Faction.Zerg]: bank() };
    resources[side as Faction.Terran].upgrades.fill(level, 0, 6);
    baseArmor[victim] = 0;
    strikeBy(world, 1 / 60, 5, map as never, resources);
    for (let now = 5; shotCount > 0;) combatSystem(world, 1 / 60, now += 1 / 60, map as never, resources);
    return 1000 - hpCurrent[victim];
  }

  it('gives a Thor two different answers to flyers', () => {
    expect(volley(UnitType.Thor, Faction.Terran, ArmorClass.Armored)).toBe(25);
    expect(volley(UnitType.Thor, Faction.Terran, ArmorClass.Armored | ArmorClass.Massive)).toBe(35);
    const thor = spawnUnit(world, { x: 1500, y: 900, unitTypeId: UnitType.Thor, factionId: Faction.Terran, cooldown: 910, range: 7 * 32 });
    expect([weaponCooldown(thor, true), weaponRange(thor, true) / 32]).toEqual([910, 11]);
    thorMode[thor] = 1;
    expect([weaponCooldown(thor, true), weaponRange(thor, true) / 32]).toEqual([2140, 10]);
    expect(weaponCooldown(thor, false)).toBe(910);
  });

  it('adds weapon levels to the bonus as well where StarCraft II does', () => {
    expect(volley(UnitType.Marauder, Faction.Terran, ArmorClass.Armored, 0, false)).toBe(20);
    expect(volley(UnitType.Marauder, Faction.Terran, ArmorClass.Armored, 1, false)).toBe(22);
    expect(volley(UnitType.Marauder, Faction.Terran, ArmorClass.Light, 1, false)).toBe(11);
  });

  it('tells flesh from machines', () => {
    const viking = spawnUnit(world, { x: 100, y: 100, unitTypeId: UnitType.Viking, factionId: Faction.Terran, isAirUnit: true });
    commandSystem(world, [{ type: CommandType.SiegeToggle, units: [viking] }], null as never, map as never, 1, { [Faction.Terran]: bank(), [Faction.Zerg]: bank() }, Faction.Terran);
    transformSystem(world, 4, {});
    expect(bonusVsTag[viking]).toBe(ArmorClass.Mechanical);
  });
});

describe('Steady Targeting', () => {
  const resources = { [Faction.Terran]: bank(), [Faction.Zerg]: bank() };
  function aim(type: UnitType, tags: number): [ghost: number, target: number] {
    const ghost = spawnUnit(world, { x: 320, y: 320, unitTypeId: UnitType.Ghost, factionId: Faction.Terran, hp: 125 });
    energy[ghost] = 100;
    const target = spawnUnit(world, { x: 500, y: 320, unitTypeId: type, factionId: Faction.Zerg, hp: 500 });
    armorClass[target] = tags;
    commandSystem(world, [{ type: CommandType.Snipe, units: [ghost], targetEid: target, wx: 500, wy: 320 }], null as never, map as never, 1, resources, Faction.Terran);
    return [ghost, target];
  }

  it('fires after taking aim, harder at psionics', () => {
    const [ghost, target] = aim(UnitType.Queen, ArmorClass.Biological | ArmorClass.Psionic);
    abilitySystem(world, 1 / 60, 1 + SNIPE_CHANNEL_TIME - 0.1);
    // Paid at the start, given back if it comes to nothing
    expect([hpCurrent[target], energy[ghost]]).toEqual([500, expect.closeTo(100 - SNIPE_ENERGY_COST, 0)]);
    abilitySystem(world, 1 / 60, 1.01 + SNIPE_CHANNEL_TIME);
    expect(hpCurrent[target]).toBe(500 - 170);
    expect(energy[ghost]).toBeCloseTo(100 - SNIPE_ENERGY_COST, 0);
  });

  it('is broken off by damage and by Stop, but not by another order, and costs nothing then', () => {
    const [steady, prey] = aim(UnitType.Roach, ArmorClass.Biological);
    commandSystem(world, [{ type: CommandType.Move, units: [steady], wx: 100, wy: 100 }], null as never, map as never, 1.5, resources, Faction.Terran);
    abilitySystem(world, 1 / 60, 1.01 + SNIPE_CHANNEL_TIME);
    expect(hpCurrent[prey]).toBe(500 - 130);
    for (const upset of ['damage', 'order']) {
      const [ghost, target] = aim(UnitType.Roach, ArmorClass.Biological);
      if (upset === 'damage') hpCurrent[ghost] -= 5;
      else commandSystem(world, [{ type: CommandType.Stop, units: [ghost] }], null as never, map as never, 1.5, resources, Faction.Terran);
      abilitySystem(world, 1 / 60, 3);
      expect([snipeEnd[ghost], hpCurrent[target]], upset).toEqual([0, 500]);
      expect(energy[ghost], upset).toBeGreaterThanOrEqual(100);
    }
  });

  it('works on living targets only', () => {
    const [ghost] = aim(UnitType.Roach, ArmorClass.Armored);
    expect(snipeEnd[ghost]).toBe(0);
  });
});
