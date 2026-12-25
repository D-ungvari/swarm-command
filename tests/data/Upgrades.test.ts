import { describe, expect, it } from 'vitest';
import { BuildingType, UnitType, UpgradeType } from '../../src/constants';
import { UPGRADE_TEXT } from '../../src/data/descriptions';
import { UPGRADE_NAMES } from '../../src/data/techTree';
import { armorUpgrade, isLevelled, UPGRADE_DEFS, WEAPON_STEPS } from '../../src/data/upgrades';
import { UPGRADE_IDS } from '../../src/input/sc2Ids';
import { upgradeGlyph } from '../../src/input/CommandCard';
import { glyphSvg } from '../../src/ui/console/glyphs';
import { UNIT_DEFS } from '../../src/data/units';

/**
 * StarCraft II patch 5.0.16 (UpgradeData, AbilData and RequirementData) with the changes of 5.0.17: price of each level (always as much
 * gas as minerals), Blizzard's own seconds, where it is done, and what it needs for each level.
 */
type Row = [name: string, prices: number[], seconds: number[], at: BuildingType, needs?: Array<BuildingType | null>];
const LEVELS = [160, 190, 220];
const Armory = BuildingType.Armory;
const Lair = BuildingType.Lair;
const Hive = BuildingType.Hive;
const TABLE: Row[] = [
  ['Infantry Weapons', [100, 150, 200], LEVELS, BuildingType.EngineeringBay, [null, Armory, Armory]],
  ['Infantry Armor', [100, 150, 200], LEVELS, BuildingType.EngineeringBay, [null, Armory, Armory]],
  ['Hi-Sec Auto Tracking', [100], [80], BuildingType.EngineeringBay],
  ['Neosteel Armor', [150], [140], BuildingType.EngineeringBay],
  ['Vehicle Weapons', [100, 175, 250], LEVELS, Armory],
  ['Ship Weapons', [100, 175, 250], LEVELS, Armory],
  ['Vehicle and Ship Plating', [100, 175, 250], LEVELS, Armory],
  ['Stimpack', [100], [140], BuildingType.Barracks],
  ['Combat Shield', [100], [110], BuildingType.Barracks],
  ['Concussive Shells', [50], [60], BuildingType.Barracks],
  ['Infernal Pre-Igniter', [100], [110], BuildingType.Factory],
  ['Mag-Field Accelerator', [100], [140], BuildingType.Factory],
  ['Drilling Claws', [75], [110], BuildingType.Factory, [Armory]],
  ['Smart Servos', [100], [110], BuildingType.Factory, [Armory]],
  ['Hyperflight Rotors', [125], [110], BuildingType.Starport],
  ['Interference Matrix', [50], [80], BuildingType.Starport],
  ['Cloaking Field', [100], [110], BuildingType.Starport],
  ['Personal Cloaking', [150], [120], BuildingType.GhostAcademy],
  ['Weapon Refit', [150], [140], BuildingType.FusionCore],
  ['Caduceus Reactor', [100], [70], BuildingType.FusionCore],
  ['Advanced Ballistics', [150], [110], BuildingType.FusionCore],
  ['Melee Attacks', [100, 150, 200], LEVELS, BuildingType.EvolutionChamber, [null, Lair, Hive]],
  ['Missile Attacks', [100, 150, 200], LEVELS, BuildingType.EvolutionChamber, [null, Lair, Hive]],
  ['Ground Carapace', [150, 200, 250], LEVELS, BuildingType.EvolutionChamber, [null, Lair, Hive]],
  ['Flyer Attacks', [100, 175, 250], LEVELS, BuildingType.Spire, [null, Lair, Hive]],
  ['Flyer Carapace', [100, 175, 250], LEVELS, BuildingType.Spire, [null, Lair, Hive]],
  ['Burrow', [100], [100], BuildingType.Hatchery],
  ['Pneumatized Carapace', [100], [60], BuildingType.Hatchery],
  ['Metabolic Boost', [100], [110], BuildingType.SpawningPool],
  ['Adrenal Glands', [200], [130], BuildingType.SpawningPool, [Hive]],
  ['Centrifugal Hooks', [100], [100], BuildingType.BanelingNest, [Lair]],
  ['Glial Reconstitution', [100], [110], BuildingType.RoachWarren, [Lair]],
  ['Tunneling Claws', [100], [110], BuildingType.RoachWarren, [Lair]],
  ['Grooved Spines', [75], [70], BuildingType.HydraliskDen],
  ['Muscular Augments', [100], [90], BuildingType.HydraliskDen],
  ['Adaptive Talons', [100], [80], BuildingType.LurkerDen, [Hive]],
  ['Seismic Spines', [150], [80], BuildingType.LurkerDen, [Hive]],
  ['Neural Parasite', [150], [110], BuildingType.InfestationPit],
  ['Chitinous Plating', [150], [110], BuildingType.UltraliskCavern],
  ['Anabolic Synthesis', [150], [60], BuildingType.UltraliskCavern],
];
const typeOf = (name: string): keyof typeof UPGRADE_DEFS => Number(Object.keys(UPGRADE_NAMES).find((type) => UPGRADE_NAMES[Number(type)] === name)) as keyof typeof UPGRADE_DEFS;

/** 10 was Siege Tech, which StarCraft II no longer has. */
const ALL = Array.from({ length: UpgradeType.COUNT }, (_, type) => type).filter((type) => type !== 10);

describe('upgrades', () => {
  it.each(TABLE)('%s', (name, prices, seconds, at, needs) => {
    const def = UPGRADE_DEFS[typeOf(name)];
    expect(def.costs).toEqual(prices.map((price, i) => ({ minerals: price, gas: price, time: Math.round(seconds[i] / 1.4) })));
    expect(def.at).toContain(at);
    expect(def.needs).toEqual(needs);
    expect(isLevelled(typeOf(name))).toBe(prices.length === 3);
    expect(def.lab === true).toBe([BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport].includes(at));
  });

  it('are all in the table, named, described, drawn and bound to an id of StarCraft II', () => {
    expect(TABLE.map(([name]) => typeOf(name)).sort((a, b) => a - b)).toEqual(ALL);
    for (const type of ALL) {
      expect(UPGRADE_TEXT[type], UPGRADE_NAMES[type]).toBeTruthy();
      expect(UPGRADE_IDS[type]?.length, UPGRADE_NAMES[type]).toBeGreaterThan(0);
      expect(glyphSvg(upgradeGlyph(type)), UPGRADE_NAMES[type]).toContain('<path');
    }
    const ids = Object.values(UPGRADE_IDS).flat();
    expect(new Set(ids).size).toBe(ids.length);
  });
});

/** What a level adds, from WeaponData and UpgradeData: damage and bonus, then for the other weapon where there is one. */
const STEPS: Record<string, [upgrade: string, ground: number[], other?: number[]]> = {
  Marine: ['Infantry Weapons', [1, 0]], Marauder: ['Infantry Weapons', [1, 1]], Reaper: ['Infantry Weapons', [1, 0]], Ghost: ['Infantry Weapons', [1, 1]],
  Hellion: ['Vehicle Weapons', [1, 1], [2, 0]], 'Siege Tank': ['Vehicle Weapons', [2, 1], [4, 1]], Cyclone: ['Vehicle Weapons', [2, 0]], Thor: ['Vehicle Weapons', [3, 0]],
  Viking: ['Ship Weapons', [1, 0], [1, 1]], Banshee: ['Ship Weapons', [1, 0]], Battlecruiser: ['Ship Weapons', [1, 0]], Liberator: ['Ship Weapons', [1, 0], [5, 0]],
  Zergling: ['Melee Attacks', [1, 0]], Baneling: ['Melee Attacks', [2, 0]], Ultralisk: ['Melee Attacks', [3, 0]], Broodling: ['Melee Attacks', [1, 0]],
  Roach: ['Missile Attacks', [2, 0]], Ravager: ['Missile Attacks', [2, 0]], Hydralisk: ['Missile Attacks', [1, 0]], Lurker: ['Missile Attacks', [2, 1]], Queen: ['Missile Attacks', [1, 0]],
  Locust: ['Missile Attacks', [1, 0]], Mutalisk: ['Flyer Attacks', [1, 0]], Corruptor: ['Flyer Attacks', [1, 1]], 'Brood Lord': ['Flyer Attacks', [2, 0]],
};

describe('weapon and armour levels', () => {
  it('add what StarCraft II adds, unit by unit', () => {
    const found: typeof STEPS = {};
    for (const [type, steps] of Object.entries(WEAPON_STEPS)) found[UNIT_DEFS[Number(type)]!.name] = [UPGRADE_NAMES[steps!.by]!, [...steps!.ground], ...(steps!.alt ? [[...steps!.alt]] : [])] as (typeof STEPS)[string];
    expect(found).toEqual(STEPS);
  });

  it('leave the damage of workers, Widow Mines and Auto-Turrets alone', () => {
    const armed = Object.values(UNIT_DEFS).filter((unit) => unit!.damage > 0 && !WEAPON_STEPS[unit!.type]).map((unit) => unit!.name);
    expect(armed.sort()).toEqual(['Auto-Turret', 'Drone', 'SCV', 'Widow Mine']);
  });

  it('follow the right armour', () => {
    expect([UnitType.SCV, UnitType.Marine].map((type) => armorUpgrade(type, false))).toEqual([UpgradeType.InfantryArmor, UpgradeType.InfantryArmor]);
    expect([UnitType.Thor, UnitType.Medivac].map((type) => armorUpgrade(type, false))).toEqual([UpgradeType.VehicleArmor, UpgradeType.VehicleArmor]);
    expect([UnitType.Drone, UnitType.Ultralisk].map((type) => armorUpgrade(type, true))).toEqual([UpgradeType.ZergCarapace, UpgradeType.ZergCarapace]);
    expect([UnitType.Overlord, UnitType.Mutalisk].map((type) => armorUpgrade(type, true))).toEqual([UpgradeType.FlyerCarapace, UpgradeType.FlyerCarapace]);
  });
});
