import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, Faction, UnitType, UpgradeType } from '../../src/constants';
import { addonType, buildState, BUILDING, buildingType, faction, HEALTH, hpCurrent, labResearch, POSITION, prodUnitType, resetComponents } from '../../src/ecs/components';
import { addEntity, createWorld, type World } from '../../src/ecs/world';
import { cancelLastProduction, enqueueProduction } from '../../src/systems/ProductionQueue';
import { researchAt, startResearch, upgradeSystem } from '../../src/systems/UpgradeSystem';
import type { PlayerResources } from '../../src/types';

let world: World;
let bank: PlayerResources;

beforeEach(() => {
  world = createWorld();
  bank = { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

function structure(type: BuildingType, owner = Faction.Terran): number {
  const eid = addEntity(world);
  world.mask[eid] = POSITION | HEALTH | BUILDING;
  buildingType[eid] = type;
  buildState[eid] = BuildState.Complete;
  faction[eid] = owner;
  hpCurrent[eid] = 1000;
  return eid;
}

describe('Tech Lab research', () => {
  it('runs beside unit production', () => {
    const barracks = structure(BuildingType.Barracks);
    addonType[barracks] = AddonType.TechLab;
    enqueueProduction(barracks, UnitType.Marine);
    expect(startResearch(world, barracks, UpgradeType.StimPack, bank)).toBe('started');
    expect(prodUnitType[barracks]).toBe(UnitType.Marine);
    expect(startResearch(world, barracks, UpgradeType.CombatShield, bank)).toBe('busy');
    upgradeSystem(world, 101, { [Faction.Terran]: bank });
    expect(bank.upgrades[UpgradeType.StimPack]).toBe(1);
    expect(prodUnitType[barracks]).toBe(UnitType.Marine);
  });

  it('needs the Tech Lab, and gives a full refund when cancelled', () => {
    const barracks = structure(BuildingType.Barracks);
    expect(startResearch(world, barracks, UpgradeType.StimPack, bank)).toBe('missing-tech');
    addonType[barracks] = AddonType.TechLab;
    startResearch(world, barracks, UpgradeType.StimPack, bank);
    expect(bank.minerals).toBe(900);
    expect(cancelLastProduction(barracks, bank)).toBe(true);
    expect(labResearch[barracks]).toBe(0);
    expect([bank.minerals, bank.gas]).toEqual([1000, 1000]);
  });
});

describe('levelled upgrades', () => {
  it('cannot be researched twice at once', () => {
    const first = structure(BuildingType.EngineeringBay);
    const second = structure(BuildingType.EngineeringBay);
    expect(startResearch(world, first, UpgradeType.InfantryWeapons, bank)).toBe('started');
    expect(startResearch(world, second, UpgradeType.InfantryWeapons, bank)).toBe('busy');
    expect(startResearch(world, second, UpgradeType.InfantryArmor, bank)).toBe('started');
    expect(researchAt(second)).toBe(UpgradeType.InfantryArmor);
  });

  it('asks for an Armory, a Lair and a Hive', () => {
    const bay = structure(BuildingType.EngineeringBay);
    bank.upgrades[UpgradeType.InfantryWeapons] = 1;
    expect(startResearch(world, bay, UpgradeType.InfantryWeapons, bank)).toBe('missing-tech');
    structure(BuildingType.Armory);
    expect(startResearch(world, bay, UpgradeType.InfantryWeapons, bank)).toBe('started');

    const chamber = structure(BuildingType.EvolutionChamber, Faction.Zerg);
    bank.upgrades[UpgradeType.ZergMelee] = 2;
    structure(BuildingType.Lair, Faction.Zerg);
    expect(startResearch(world, chamber, UpgradeType.ZergMelee, bank)).toBe('missing-tech');
    structure(BuildingType.Hive, Faction.Zerg);
    expect(startResearch(world, chamber, UpgradeType.ZergMelee, bank)).toBe('started');
  });
});
