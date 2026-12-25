import { BURROW_TIME, BuildingType, UNBURROW_TIME, UnitType, UpgradeType } from '../constants';
import { CommandType } from '../input/CommandQueue';

/**
 * Every upgrade of StarCraft II's Terran and Zerg, with Blizzard's own prices, times and requirements: UpgradeData, AbilData and
 * RequirementData of patch 5.0.16, with the changes of patch 5.0.17 (7 October 2026) from its notes. Times are at Faster speed, that is
 * Blizzard's seconds divided by 1.4 and rounded. Left out, because their abilities are not in this game: Microbial Shroud and
 * Nanomuscular Swell.
 */
export interface UpgradeCost { minerals: number; gas: number; time: number }

export interface UpgradeDef {
  readonly costs: readonly UpgradeCost[];
  /** Who can do the research. */
  readonly at: readonly BuildingType[];
  /** It is done by the Tech Lab, beside whatever the structure trains. */
  readonly lab?: true;
  /** The structure needed for each level, where one is. */
  readonly needs?: ReadonlyArray<BuildingType | null>;
}

const once = (price: number, time: number, at: BuildingType, needs?: BuildingType): UpgradeDef => ({ costs: [{ minerals: price, gas: price, time }], at: [at], needs: needs && [needs] });
const lab = (price: number, time: number, at: BuildingType, needs?: BuildingType): UpgradeDef => ({ ...once(price, time, at, needs), lab: true });
/** 160, 190 and 220 Blizzard seconds. */
const LEVEL_TIMES = [114, 136, 157] as const;
const levels = (prices: readonly [number, number, number], at: BuildingType, needs?: UpgradeDef['needs']): UpgradeDef => ({
  costs: prices.map((price, i) => ({ minerals: price, gas: price, time: LEVEL_TIMES[i] })), at: [at], needs,
});
const CHEAP = [100, 150, 200] as const;
const DEAR = [100, 175, 250] as const;
const ARMORY = [null, BuildingType.Armory, BuildingType.Armory];
const HIVE = [null, BuildingType.Lair, BuildingType.Hive];
const SPIRES = [BuildingType.Spire, BuildingType.GreaterSpire];
const HATCHERIES = [BuildingType.Hatchery, BuildingType.Lair, BuildingType.Hive];

type RealUpgrade = Exclude<UpgradeType, UpgradeType.COUNT>;
export const UPGRADE_DEFS: Readonly<Record<RealUpgrade, UpgradeDef>> = {
  [UpgradeType.InfantryWeapons]: levels(CHEAP, BuildingType.EngineeringBay, ARMORY),
  [UpgradeType.InfantryArmor]: levels(CHEAP, BuildingType.EngineeringBay, ARMORY),
  [UpgradeType.HiSecTracking]: once(100, 57, BuildingType.EngineeringBay),
  [UpgradeType.BuildingArmor]: once(150, 100, BuildingType.EngineeringBay),
  [UpgradeType.VehicleWeapons]: levels(DEAR, BuildingType.Armory),
  [UpgradeType.ShipWeapons]: levels(DEAR, BuildingType.Armory),
  [UpgradeType.VehicleArmor]: levels(DEAR, BuildingType.Armory),
  [UpgradeType.StimPack]: lab(100, 100, BuildingType.Barracks),
  [UpgradeType.CombatShield]: lab(100, 79, BuildingType.Barracks),
  [UpgradeType.ConcussiveShells]: lab(50, 43, BuildingType.Barracks),
  [UpgradeType.InfernalPreIgniter]: lab(100, 79, BuildingType.Factory),
  [UpgradeType.MagFieldAccelerator]: lab(100, 100, BuildingType.Factory),
  [UpgradeType.DrillingClaws]: lab(75, 79, BuildingType.Factory, BuildingType.Armory),
  [UpgradeType.SmartServos]: lab(100, 79, BuildingType.Factory, BuildingType.Armory),
  [UpgradeType.HyperflightRotors]: lab(125, 79, BuildingType.Starport),
  [UpgradeType.InterferenceMatrix]: lab(50, 57, BuildingType.Starport),
  [UpgradeType.BansheeCloak]: lab(100, 79, BuildingType.Starport),
  [UpgradeType.PersonalCloaking]: once(150, 86, BuildingType.GhostAcademy),
  [UpgradeType.WeaponRefit]: once(150, 100, BuildingType.FusionCore),
  [UpgradeType.CaduceusReactor]: once(100, 50, BuildingType.FusionCore),
  [UpgradeType.AdvancedBallistics]: once(150, 79, BuildingType.FusionCore),

  [UpgradeType.ZergMelee]: levels(CHEAP, BuildingType.EvolutionChamber, HIVE),
  [UpgradeType.ZergRanged]: levels(CHEAP, BuildingType.EvolutionChamber, HIVE),
  [UpgradeType.ZergCarapace]: levels([150, 200, 250], BuildingType.EvolutionChamber, HIVE),
  [UpgradeType.FlyerAttacks]: { ...levels(DEAR, BuildingType.Spire, HIVE), at: SPIRES },
  [UpgradeType.FlyerCarapace]: { ...levels(DEAR, BuildingType.Spire, HIVE), at: SPIRES },
  [UpgradeType.Burrow]: { ...once(100, 71, BuildingType.Hatchery), at: HATCHERIES },
  [UpgradeType.PneumatizedCarapace]: { ...once(100, 43, BuildingType.Hatchery), at: HATCHERIES },
  [UpgradeType.MetabolicBoost]: once(100, 79, BuildingType.SpawningPool),
  [UpgradeType.AdrenalGlands]: once(200, 93, BuildingType.SpawningPool, BuildingType.Hive),
  [UpgradeType.CentrifugalHooks]: once(100, 71, BuildingType.BanelingNest, BuildingType.Lair),
  [UpgradeType.GlialReconstitution]: once(100, 79, BuildingType.RoachWarren, BuildingType.Lair),
  [UpgradeType.TunnelingClaws]: once(100, 79, BuildingType.RoachWarren, BuildingType.Lair),
  [UpgradeType.GroovedSpines]: once(75, 50, BuildingType.HydraliskDen),
  [UpgradeType.MuscularAugments]: once(100, 64, BuildingType.HydraliskDen),
  [UpgradeType.AdaptiveTalons]: once(100, 57, BuildingType.LurkerDen, BuildingType.Hive),
  [UpgradeType.SeismicSpines]: once(150, 57, BuildingType.LurkerDen, BuildingType.Hive),
  [UpgradeType.NeuralParasite]: once(150, 79, BuildingType.InfestationPit),
  [UpgradeType.ChitinousPlating]: once(150, 79, BuildingType.UltraliskCavern),
  [UpgradeType.AnabolicSynthesis]: once(150, 43, BuildingType.UltraliskCavern),
};

export const upgradeDef = (type: number): UpgradeDef | undefined => (UPGRADE_DEFS as Partial<Record<number, UpgradeDef>>)[type];
/** Weapons, armour and carapace come in three levels; everything else is done once. */
export const isLevelled = (type: number): boolean => (upgradeDef(type)?.costs.length ?? 0) > 1;

/** What each structure researches. What needs a Tech Lab is done by the lab, for the structure it stands beside. */
export const BUILDING_RESEARCH: Partial<Record<BuildingType, UpgradeType[]>> = {};
for (let type = 0; type < UpgradeType.COUNT; type++) for (const building of upgradeDef(type)?.lab ? [BuildingType.TechLab] : upgradeDef(type)?.at ?? []) (BUILDING_RESEARCH[building] ??= []).push(type);

// ── What a finished upgrade does ──

/** Marks on a unit for upgrades that the rules ask about while it lives. */
export const enum Trait {
  MagField = 1, DrillingClaws = 2, SmartServos = 4, Caduceus = 8, Ballistics = 16,
  /** A Baneling with Centrifugal Hooks: it rolls instead of walking. */
  Rolling = 32,
  Glial = 64, Tunneling = 128, Talons = 256,
}

/** Changes to a unit's own values. Speeds and ranges in tiles. */
export interface Boost {
  readonly hp?: number;
  readonly armor?: number;
  readonly speed?: number;
  /** The new speed, whatever it was before. */
  readonly speedTo?: number;
  readonly range?: number;
  /** Factor on the time between attacks. */
  readonly cooldown?: number;
  readonly trait?: Trait;
}

export const UNIT_BOOSTS: Partial<Record<UpgradeType, Partial<Record<UnitType, Boost>>>> = {
  [UpgradeType.CombatShield]: { [UnitType.Marine]: { hp: 10 } },
  [UpgradeType.HiSecTracking]: { [UnitType.AutoTurret]: { range: 1 } },
  [UpgradeType.MagFieldAccelerator]: { [UnitType.Cyclone]: { trait: Trait.MagField } },
  [UpgradeType.DrillingClaws]: { [UnitType.WidowMine]: { trait: Trait.DrillingClaws } },
  [UpgradeType.SmartServos]: { [UnitType.Hellion]: { trait: Trait.SmartServos }, [UnitType.Viking]: { trait: Trait.SmartServos }, [UnitType.Thor]: { trait: Trait.SmartServos } },
  [UpgradeType.HyperflightRotors]: { [UnitType.Banshee]: { speed: 1.4 } },
  [UpgradeType.CaduceusReactor]: { [UnitType.Medivac]: { trait: Trait.Caduceus } },
  [UpgradeType.AdvancedBallistics]: { [UnitType.Liberator]: { trait: Trait.Ballistics } },
  [UpgradeType.MetabolicBoost]: { [UnitType.Zergling]: { speed: 2.45 } },
  // A rate of 1.4
  [UpgradeType.AdrenalGlands]: { [UnitType.Zergling]: { cooldown: 0.712 } },
  [UpgradeType.CentrifugalHooks]: { [UnitType.Baneling]: { speed: 0.63, hp: 5, trait: Trait.Rolling } },
  [UpgradeType.GlialReconstitution]: { [UnitType.Roach]: { speed: 1.05, trait: Trait.Glial } },
  [UpgradeType.TunnelingClaws]: { [UnitType.Roach]: { trait: Trait.Tunneling } },
  [UpgradeType.GroovedSpines]: { [UnitType.Hydralisk]: { range: 1 } },
  [UpgradeType.MuscularAugments]: { [UnitType.Hydralisk]: { speed: 0.98 } },
  [UpgradeType.PneumatizedCarapace]: { [UnitType.Overlord]: { speedTo: 2.63 }, [UnitType.OverlordTransport]: { speedTo: 3 }, [UnitType.Overseer]: { speed: 2.1 } },
  [UpgradeType.AdaptiveTalons]: { [UnitType.Lurker]: { trait: Trait.Talons } },
  [UpgradeType.SeismicSpines]: { [UnitType.Lurker]: { range: 2 } },
  [UpgradeType.ChitinousPlating]: { [UnitType.Ultralisk]: { armor: 2 } },
  [UpgradeType.AnabolicSynthesis]: { [UnitType.Ultralisk]: { speed: 0.59 } },
};

/** Infernal Pre-Igniter: more against light units, by form. */
export const PRE_IGNITER = { hellion: 5, hellbat: 12 } as const;
/** Structures that shoot further with Hi-Sec Auto Tracking, in tiles. */
export const HI_SEC_RANGE = 1;
export const HI_SEC_STRUCTURES: ReadonlySet<number> = new Set([BuildingType.MissileTurret, BuildingType.PlanetaryFortress]);
/** Neosteel Armor: for every Terran structure and Auto-Turret, and more room in a Bunker. */
export const NEOSTEEL = { armor: 2, bunkerSlots: 2 } as const;
/** Advanced Ballistics, in tiles. */
export const BALLISTICS_RANGE = 2;
/** Mag-Field Accelerator: every hit of Lock On does 30 instead of 20. */
export const MAG_FIELD_DAMAGE = 1.5;
/** Caduceus Reactor: factor on a Medivac's energy regeneration. */
export const CADUCEUS_REGEN = 2;

// ── Weapon and armour levels ──

const INFANTRY = [UnitType.SCV, UnitType.MULE, UnitType.Marine, UnitType.Marauder, UnitType.Reaper, UnitType.Ghost];
const VEHICLES = [UnitType.Hellion, UnitType.WidowMine, UnitType.SiegeTank, UnitType.Cyclone, UnitType.Thor];
const SHIPS = [UnitType.Viking, UnitType.Medivac, UnitType.Liberator, UnitType.Raven, UnitType.Banshee, UnitType.Battlecruiser];
const FLYERS = [UnitType.Overlord, UnitType.OverlordTransport, UnitType.Overseer, UnitType.Mutalisk, UnitType.Corruptor, UnitType.BroodLord, UnitType.Viper];

const ARMOR: Partial<Record<number, UpgradeType>> = {};
for (const type of INFANTRY) ARMOR[type] = UpgradeType.InfantryArmor;
for (const type of [...VEHICLES, ...SHIPS]) ARMOR[type] = UpgradeType.VehicleArmor;
for (const type of FLYERS) ARMOR[type] = UpgradeType.FlyerCarapace;
/** Which upgrade adds to a unit's armour, one point for each level. Structures and Auto-Turrets have Neosteel Armor instead. */
/** The research without levels that changes a unit or unlocks something it does, for the panel of a selected one. */
export const UNIT_UPGRADES: Partial<Record<number, readonly UpgradeType[]>> = {
  [UnitType.Marine]: [UpgradeType.StimPack, UpgradeType.CombatShield], [UnitType.Marauder]: [UpgradeType.StimPack, UpgradeType.ConcussiveShells],
  [UnitType.Ghost]: [UpgradeType.PersonalCloaking], [UnitType.Hellion]: [UpgradeType.InfernalPreIgniter, UpgradeType.SmartServos],
  [UnitType.WidowMine]: [UpgradeType.DrillingClaws], [UnitType.Cyclone]: [UpgradeType.MagFieldAccelerator], [UnitType.Thor]: [UpgradeType.SmartServos],
  [UnitType.Viking]: [UpgradeType.SmartServos], [UnitType.Medivac]: [UpgradeType.CaduceusReactor], [UnitType.Liberator]: [UpgradeType.AdvancedBallistics],
  [UnitType.Raven]: [UpgradeType.InterferenceMatrix], [UnitType.Banshee]: [UpgradeType.BansheeCloak, UpgradeType.HyperflightRotors],
  [UnitType.Battlecruiser]: [UpgradeType.WeaponRefit],
  [UnitType.Zergling]: [UpgradeType.MetabolicBoost, UpgradeType.AdrenalGlands, UpgradeType.Burrow],
  [UnitType.Baneling]: [UpgradeType.CentrifugalHooks, UpgradeType.Burrow],
  [UnitType.Roach]: [UpgradeType.GlialReconstitution, UpgradeType.TunnelingClaws, UpgradeType.Burrow], [UnitType.Ravager]: [UpgradeType.Burrow],
  [UnitType.Hydralisk]: [UpgradeType.GroovedSpines, UpgradeType.MuscularAugments, UpgradeType.Burrow],
  [UnitType.Lurker]: [UpgradeType.AdaptiveTalons, UpgradeType.SeismicSpines], [UnitType.Infestor]: [UpgradeType.NeuralParasite, UpgradeType.Burrow],
  [UnitType.Ultralisk]: [UpgradeType.ChitinousPlating, UpgradeType.AnabolicSynthesis, UpgradeType.Burrow],
  [UnitType.Queen]: [UpgradeType.Burrow], [UnitType.Drone]: [UpgradeType.Burrow], [UnitType.SwarmHost]: [UpgradeType.Burrow],
  [UnitType.Overlord]: [UpgradeType.PneumatizedCarapace], [UnitType.Overseer]: [UpgradeType.PneumatizedCarapace], [UnitType.OverlordTransport]: [UpgradeType.PneumatizedCarapace],
  [UnitType.AutoTurret]: [UpgradeType.HiSecTracking, UpgradeType.BuildingArmor],
};

export const armorUpgrade = (type: number, zerg: boolean): UpgradeType | null => ARMOR[type] ?? (zerg ? UpgradeType.ZergCarapace : null);

/** What one level adds to one shot: its damage, and its bonus against the weapon's favourite targets. */
export type Step = readonly [damage: number, bonus: number];
interface WeaponSteps {
  readonly by: UpgradeType;
  readonly ground: Step;
  /** Against flyers, where the unit has another weapon for them. */
  readonly air?: Step;
  /** Sieged, as a Hellbat, landed or over a Defender Mode circle. */
  readonly alt?: Step;
  /** Thor only: Explosive Payload. */
  readonly burst?: Step;
}
const { InfantryWeapons, VehicleWeapons, ShipWeapons, ZergMelee, ZergRanged, FlyerAttacks } = UpgradeType;
/** SCVs, Drones, Auto-Turrets, Widow Mines and structures are missing: nothing adds to their damage. */
export const WEAPON_STEPS: Partial<Record<number, WeaponSteps>> = {
  [UnitType.Marine]: { by: InfantryWeapons, ground: [1, 0] },
  [UnitType.Marauder]: { by: InfantryWeapons, ground: [1, 1] },
  [UnitType.Reaper]: { by: InfantryWeapons, ground: [1, 0] },
  [UnitType.Ghost]: { by: InfantryWeapons, ground: [1, 1] },
  [UnitType.Hellion]: { by: VehicleWeapons, ground: [1, 1], alt: [2, 0] },
  [UnitType.SiegeTank]: { by: VehicleWeapons, ground: [2, 1], alt: [4, 1] },
  [UnitType.Cyclone]: { by: VehicleWeapons, ground: [2, 0] },
  [UnitType.Thor]: { by: VehicleWeapons, ground: [3, 0], air: [3, 1], burst: [1, 1] },
  [UnitType.Viking]: { by: ShipWeapons, ground: [1, 0], alt: [1, 1] },
  [UnitType.Banshee]: { by: ShipWeapons, ground: [1, 0] },
  [UnitType.Battlecruiser]: { by: ShipWeapons, ground: [1, 0] },
  [UnitType.Liberator]: { by: ShipWeapons, ground: [1, 0], alt: [5, 0] },
  [UnitType.Zergling]: { by: ZergMelee, ground: [1, 0] },
  [UnitType.Baneling]: { by: ZergMelee, ground: [2, 0] },
  [UnitType.Ultralisk]: { by: ZergMelee, ground: [3, 0] },
  [UnitType.Broodling]: { by: ZergMelee, ground: [1, 0] },
  [UnitType.Roach]: { by: ZergRanged, ground: [2, 0] },
  [UnitType.Ravager]: { by: ZergRanged, ground: [2, 0] },
  [UnitType.Hydralisk]: { by: ZergRanged, ground: [1, 0] },
  [UnitType.Lurker]: { by: ZergRanged, ground: [2, 1] },
  [UnitType.Queen]: { by: ZergRanged, ground: [1, 0] },
  [UnitType.Locust]: { by: ZergRanged, ground: [1, 0] },
  [UnitType.Mutalisk]: { by: FlyerAttacks, ground: [1, 0] },
  [UnitType.Corruptor]: { by: FlyerAttacks, ground: [1, 1] },
  [UnitType.BroodLord]: { by: FlyerAttacks, ground: [2, 0] },
};
/** What a melee level adds to a Baneling's damage against structures. */
export const BANELING_BUILDING_STEP = 5;

// ── Locked until researched ──

const HIDING_LURKER: ReadonlySet<number> = new Set([UnitType.Lurker, UnitType.WidowMine]);
/** The research a unit's ability waits for, or null. Coming up or decloaking (data 2) never needs any. */
export function abilityUpgrade(command: CommandType, unit: number, data?: number): UpgradeType | null {
  switch (command) {
    case CommandType.Stim: return UpgradeType.StimPack;
    case CommandType.Cloak: return data === 2 ? null : unit === UnitType.Banshee ? UpgradeType.BansheeCloak : UpgradeType.PersonalCloaking;
    case CommandType.InterferenceMatrix: return UpgradeType.InterferenceMatrix;
    case CommandType.Yamato: return UpgradeType.WeaponRefit;
    case CommandType.NeuralParasite: return UpgradeType.NeuralParasite;
    case CommandType.Burrow: case CommandType.BanelingBurrow: case CommandType.RoachBurrow: return data === 2 || HIDING_LURKER.has(unit) ? null : UpgradeType.Burrow;
    default: return null;
  }
}

/**
 * The structure a unit's ability waits for, or null. Hellbats and back both need an Armory (MorphToHellionTank, MorphToHellion),
 * and Generate Creep needs a Lair or better to be switched on, not off (`HaveLair`).
 */
export function abilityStructure(command: CommandType, unit: number, data?: number): BuildingType | null {
  if (command === CommandType.SiegeToggle && unit === UnitType.Hellion) return BuildingType.Armory;
  return command === CommandType.GenerateCreep && data !== 2 ? BuildingType.Lair : null;
}

// ── Burrowing and changing shape ──

const faster = (seconds: number): number => Math.round((seconds / 1.4) * 100) / 100;
export interface BurrowTimes { readonly down: number; readonly up: number }
/** Seconds until a unit is hidden, and until it is up again. From the Burrow abilities in AbilData. */
export const BURROW_TIMES: Partial<Record<number, BurrowTimes>> = {
  [UnitType.WidowMine]: { down: BURROW_TIME[UnitType.WidowMine]!, up: UNBURROW_TIME[UnitType.WidowMine]! },
  [UnitType.Lurker]: { down: BURROW_TIME[UnitType.Lurker]!, up: UNBURROW_TIME[UnitType.Lurker]! },
  [UnitType.Drone]: { down: faster(1.1665), up: faster(1) },
  [UnitType.Zergling]: { down: faster(1), up: faster(0.5) },
  [UnitType.Baneling]: { down: faster(1), up: faster(1) },
  [UnitType.Queen]: { down: faster(0.6665), up: faster(1) },
  [UnitType.Roach]: { down: faster(0.31), up: faster(0.7517) },
  [UnitType.Ravager]: { down: faster(0.5556), up: faster(0.4443) },
  [UnitType.Hydralisk]: { down: faster(1.166), up: faster(0.5) },
  [UnitType.Infestor]: { down: faster(0.5), up: faster(0.5) },
  [UnitType.SwarmHost]: { down: faster(2.5), up: faster(1.5) },
  [UnitType.Ultralisk]: { down: faster(1.1457), up: faster(1.25) },
};
/** What Drilling Claws and Adaptive Talons take off. */
export const DRILLING_CLAWS = { down: faster(2), up: faster(0.5) } as const;
export const ADAPTIVE_TALONS = { down: faster(1), up: 0 } as const;
/** Tiles per second underground. A Roach needs Tunneling Claws for it. */
export const TUNNEL_SPEED = { infestor: 2.8, roach: 1.97, glial: 1.18 } as const;

/** Seconds that a change of shape takes, without and with Smart Servos. */
export const TRANSFORM_TIMES: Partial<Record<number, readonly [slow: number, quick: number]>> = {
  [UnitType.Hellion]: [faster(4), faster(2)], [UnitType.Viking]: [faster(2.34), faster(1)], [UnitType.Thor]: [faster(2.5), faster(1)],
};
