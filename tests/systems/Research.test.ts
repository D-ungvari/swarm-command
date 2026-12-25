import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, UnitType, UpgradeType } from '../../src/constants';
import { buildState, BUILDING, buildingType, faction, HEALTH, hpCurrent, POSITION, prodUnitType, resetComponents } from '../../src/ecs/components';
import { addEntity, createWorld, type World } from '../../src/ecs/world';
import { cancelLastProduction, enqueueProduction } from '../../src/systems/ProductionQueue';
import { tieAddon } from '../../src/ecs/addons';
import { whyItStays } from '../../src/systems/MobileStructures';
import { canBuildingResearch, researchAt, startResearch, upgradeSystem } from '../../src/systems/UpgradeSystem';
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

function withLab(host: number): number {
  const lab = structure(BuildingType.TechLab);
  tieAddon(host, lab);
  return lab;
}

describe('Tech Lab research', () => {
  it('runs in the lab, beside unit production, and keeps its Barracks on the ground', () => {
    const barracks = structure(BuildingType.Barracks);
    const lab = withLab(barracks);
    enqueueProduction(barracks, UnitType.Marine);
    expect(startResearch(world, lab, UpgradeType.StimPack, bank)).toBe('started');
    expect(researchAt(lab)).toBe(UpgradeType.StimPack);
    expect(prodUnitType[barracks]).toBe(UnitType.Marine);
    expect(startResearch(world, lab, UpgradeType.CombatShield, bank)).toBe('busy');
    prodUnitType[barracks] = 0;
    expect(whyItStays(barracks)).toBe('Finish the research first');
    prodUnitType[barracks] = UnitType.Marine;
    upgradeSystem(world, 101, { [Faction.Terran]: bank });
    expect(bank.upgrades[UpgradeType.StimPack]).toBe(1);
    expect(prodUnitType[barracks]).toBe(UnitType.Marine);
  });

  it('goes by what the lab stands beside, and gives a full refund when cancelled', () => {
    const lab = structure(BuildingType.TechLab);
    expect(startResearch(world, lab, UpgradeType.StimPack, bank)).toBe('missing-tech');
    tieAddon(structure(BuildingType.Starport), lab);
    expect(startResearch(world, lab, UpgradeType.StimPack, bank)).toBe('missing-tech');
    expect(canBuildingResearch(lab, UpgradeType.BansheeCloak)).toBe(true);
    const barracks = structure(BuildingType.Barracks);
    const own = withLab(barracks);
    expect(startResearch(world, barracks, UpgradeType.StimPack, bank)).toBe('missing-tech');
    startResearch(world, own, UpgradeType.StimPack, bank);
    expect(bank.minerals).toBe(900);
    expect(cancelLastProduction(own, bank)).toBe(true);
    expect(researchAt(own)).toBe(null);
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
