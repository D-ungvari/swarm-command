// ── World ──
export const TILE_SIZE = 32;
export const MAP_COLS = 128;
export const MAP_ROWS = 128;
export const MAP_WIDTH = MAP_COLS * TILE_SIZE;
export const MAP_HEIGHT = MAP_ROWS * TILE_SIZE;

// ── ECS ──
/** Length of every component array. */
export const MAX_ENTITIES = 4352;
/** Ids from here on are the viewer's eggs (systems/Eggs.ts). */
export const FIRST_EGG = 4096;
/** Ids from here on are not entities but structures that the player remembers (systems/Memory.ts). */
export const MAX_LIVE_ENTITIES = FIRST_EGG - 400;

// ── Timing ──
export const TICKS_PER_SECOND = 60;
export const MS_PER_TICK = 1000 / TICKS_PER_SECOND;

// ── Camera ──
export const EDGE_SCROLL_ZONE = 20; // px from screen edge
export const EDGE_SCROLL_SPEED = 12; // px per frame
export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 2.0;

// ── Factions ──
export const enum Faction {
  None = 0,
  Terran = 1,
  Zerg = 2,
}

/** Which faction the human player controls (set at game init, default Terran) */
export let activePlayerFaction: number = Faction.Terran;
export function setActivePlayerFaction(f: number): void { activePlayerFaction = f; }

// ── Tile types ──
export const enum TileType {
  Ground = 0,
  Minerals = 1,
  Gas = 2,
  Ramp = 3,
  Unbuildable = 4,
  Water = 5,
  Destructible = 6,
}

// ── Unit types ──
export const enum UnitType {
  // Terran
  SCV = 1,
  Marine = 2,
  Marauder = 3,
  SiegeTank = 4,
  Medivac = 5,
  Ghost = 6,
  Hellion = 7,
  // Zerg
  Drone = 10,
  Zergling = 11,
  Baneling = 12,
  Hydralisk = 13,
  Roach = 14,
  Mutalisk = 15,
  Queen    = 16,
  Overlord = 17,
  // Additional Terran
  Reaper = 18,
  Viking = 19,
  WidowMine = 20,
  Cyclone = 21,
  Thor = 22,
  Battlecruiser = 23,
  // Additional Zerg
  Ravager   = 24,
  Lurker    = 25,
  Infestor  = 26,
  Ultralisk = 27,
  Corruptor = 28,
  Viper     = 29,
  // Additional Terran
  Banshee    = 30,
  Liberator  = 31,
  Raven      = 32,
  // Additional Zerg
  Overseer   = 33,
  BroodLord  = 34,
  SwarmHost  = 35,
  MULE       = 36,
  Locust     = 37,
  Broodling  = 38,
  AutoTurret = 39,
  /** An Overlord that has grown ventral sacs. */
  OverlordTransport = 40,
}

// ── Command modes ──
export const enum CommandMode {
  Idle = 0,
  Move = 1,
  AttackMove = 2,
  AttackTarget = 3,
  Gather = 4,
  Build = 5,
  HoldPosition = 6,
  Patrol = 7,
}

// ── Building types ──
export const enum BuildingType {
  CommandCenter = 20,
  SupplyDepot = 21,
  Barracks = 22,
  Refinery = 23,
  Factory = 24,
  Starport = 25,
  EngineeringBay = 26,
  MissileTurret = 27,
  Armory = 28,
  GhostAcademy = 29,
  // Zerg
  Hatchery = 30,
  SpawningPool = 31,
  EvolutionChamber = 32,
  Extractor = 33,
  RoachWarren = 34,
  HydraliskDen = 35,
  Spire = 36,
  InfestationPit = 37,
  SpineCrawler = 38,
  SporeCrawler = 39,
  // Zerg Advanced (upgrade-in-place from Hatchery)
  Lair = 41,
  Hive = 42,
  BanelingNest = 45,
  UltraliskCavern = 46,
  LurkerDen = 47,
  /** Upgrade in place from the Spire. */
  GreaterSpire = 53,
  // Neutral / Map objects
  Rock = 40,
  // Terran Advanced
  FusionCore = 44,
  OrbitalCommand = 43,
  PlanetaryFortress = 50,
  Bunker = 48,
  CreepTumor = 49,
  /** An add-on standing by itself, left behind by the structure that built it. */
  TechLab = 51,
  Reactor = 52,
  SensorTower = 54,
}

/** A Command Center in any of its forms. */
export function isCommandCenter(bt: number): boolean {
  return bt === BuildingType.CommandCenter || bt === BuildingType.OrbitalCommand || bt === BuildingType.PlanetaryFortress;
}

/** Anything workers bring resources to. */
export function isTownHall(bt: number): boolean {
  return isCommandCenter(bt) || isHatchType(bt);
}

/** Returns true if the building type is Hatchery, Lair, or Hive (Zerg base building) */
export function isHatchType(bt: number): boolean {
  return bt === BuildingType.Hatchery || bt === BuildingType.Lair || bt === BuildingType.Hive;
}

/** An Overlord in any of its forms: each provides supply. */
export function isOverlord(type: number): boolean {
  return type === UnitType.Overlord || type === UnitType.Overseer || type === UnitType.OverlordTransport;
}

/** What a standing structure can turn into. */
export const NEXT_FORMS: Partial<Record<number, readonly BuildingType[]>> = {
  [BuildingType.Hatchery]: [BuildingType.Lair], [BuildingType.Lair]: [BuildingType.Hive], [BuildingType.Spire]: [BuildingType.GreaterSpire],
  [BuildingType.CommandCenter]: [BuildingType.OrbitalCommand, BuildingType.PlanetaryFortress],
};
/** Whether a structure counts as `wanted`: it does as every form it has been before, and a Command Center as any of its own. */
export function countsAs(type: number, wanted: number): boolean {
  if (type === wanted) return true;
  if (wanted === BuildingType.CommandCenter) return isCommandCenter(type);
  if (wanted === BuildingType.Hatchery) return isHatchType(type);
  return (type === BuildingType.Hive && wanted === BuildingType.Lair) || (type === BuildingType.GreaterSpire && wanted === BuildingType.Spire);
}

/** Units that require a TechLab addon on the producing building */
export const TECHLAB_UNITS: ReadonlySet<number> = new Set([
  UnitType.Marauder, UnitType.Ghost,       // Barracks
  UnitType.SiegeTank, UnitType.Thor, UnitType.Cyclone, // Factory
  UnitType.Battlecruiser,                  // Starport
  UnitType.Banshee, UnitType.Raven,  // Starport + TechLab
]);

// ── Addon types ──
export const enum AddonType {
  None = 0,
  TechLab = 1,
  Reactor = 2,
}

// ── Structures that leave their place ──
export const enum Mobility {
  /** Standing where it was built, landed or rooted. */
  Fixed = 0,
  /** Lifting off or pulling its roots out. */
  Rising = 1,
  /** Flying, or walking about on its roots. */
  Loose = 2,
  /** Coming down or taking root again; the ground is taken already. */
  Settling = 3,
}

// ── Building states ──
export const enum BuildState {
  UnderConstruction = 1,
  Complete = 2,
}

// ── Resource types ──
export const enum ResourceType {
  Mineral = 1,
  Gas = 2,
}

// ── Worker states ──
export const enum WorkerState {
  Idle = 0,
  MovingToResource = 1,
  Mining = 2,
  ReturningToBase = 3,
  Repairing = 4,
}

// ── Siege mode states ──
export const enum SiegeMode {
  Mobile = 0,
  Sieged = 1,
  Packing = 2,
  Unpacking = 3,
}

/** Tags that bonus damage looks for, as bits: a Thor is Armored and Massive, a Queen has none of them. */
export const enum ArmorClass {
  None = 0,
  Light = 1,
  Armored = 2,
  Massive = 4,
  Biological = 8,
  Mechanical = 16,
  Psionic = 32,
}

/** What Zerg are always made of; Terrans are listed one by one. */
const TERRAN_FLESH: ReadonlySet<UnitType> = new Set([UnitType.Marine, UnitType.Marauder, UnitType.Reaper, UnitType.Ghost]);
const PSIONIC: ReadonlySet<UnitType> = new Set([UnitType.Ghost, UnitType.Queen, UnitType.Infestor, UnitType.Viper]);
/** Biological, Mechanical and Psionic bits of a unit. */
export function makeup(type: UnitType, owner: number): number {
  const both = type === UnitType.SCV ? ArmorClass.Biological | ArmorClass.Mechanical : 0;
  const flesh = owner === Faction.Zerg || TERRAN_FLESH.has(type);
  return both || ((flesh ? ArmorClass.Biological : ArmorClass.Mechanical) | (PSIONIC.has(type) ? ArmorClass.Psionic : 0));
}

// ── Upgrade types ──
export enum UpgradeType {
  InfantryWeapons = 0,
  InfantryArmor   = 1,
  VehicleWeapons  = 2,
  ZergMelee       = 3,
  ZergRanged      = 4,
  ZergCarapace    = 5,
  VehicleArmor    = 6,
  // Research with a single step (0 = not researched, 1 = researched)
  StimPack         = 7,
  CombatShield     = 8,
  ConcussiveShells = 9,
  // 10 was Siege Tech; tanks siege without research
  MetabolicBoost   = 11,
  AdrenalGlands    = 12,
  GroovedSpines    = 13,
  MuscularAugments = 14,
  // Appended in the order they came: recordings store the numbers. `isLevelled` in data/upgrades.ts tells which have levels.
  ShipWeapons         = 15,
  HiSecTracking       = 16,
  BuildingArmor       = 17,
  InfernalPreIgniter  = 18,
  MagFieldAccelerator = 19,
  DrillingClaws       = 20,
  SmartServos         = 21,
  BansheeCloak        = 22,
  HyperflightRotors   = 23,
  InterferenceMatrix  = 24,
  PersonalCloaking    = 25,
  WeaponRefit         = 26,
  CaduceusReactor     = 27,
  AdvancedBallistics  = 28,
  FlyerAttacks        = 29,
  FlyerCarapace       = 30,
  CentrifugalHooks    = 31,
  GlialReconstitution = 32,
  TunnelingClaws      = 33,
  Burrow              = 34,
  PneumatizedCarapace = 35,
  NeuralParasite      = 36,
  AdaptiveTalons      = 37,
  SeismicSpines       = 38,
  ChitinousPlating    = 39,
  AnabolicSynthesis   = 40,
  COUNT               = 41,
}

// ── Morph definitions ──
export interface MorphDef {
  from: UnitType;
  to: UnitType;
  minerals: number;
  gas: number;
  time: number;
  requires: BuildingType;
  /** A second form that can turn into the same. */
  alsoFrom?: UnitType;
}

export const MORPH_DEFS: MorphDef[] = [
  { from: UnitType.Zergling,   to: UnitType.Baneling,   minerals: 25,  gas: 25,  time: 14, requires: BuildingType.BanelingNest },
  { from: UnitType.Roach,      to: UnitType.Ravager,    minerals: 25,  gas: 75,  time: 12, requires: BuildingType.RoachWarren },
  { from: UnitType.Hydralisk,  to: UnitType.Lurker,     minerals: 50,  gas: 100, time: 18, requires: BuildingType.LurkerDen },
  { from: UnitType.Overlord,   to: UnitType.Overseer,   minerals: 50,  gas: 50,  time: 12, requires: BuildingType.Lair, alsoFrom: UnitType.OverlordTransport },
  { from: UnitType.Overlord,   to: UnitType.OverlordTransport, minerals: 25, gas: 25, time: 15, requires: BuildingType.Lair },
  { from: UnitType.Corruptor,  to: UnitType.BroodLord,  minerals: 150, gas: 150, time: 24, requires: BuildingType.GreaterSpire },
];

export const morphsFrom = (def: MorphDef, type: number): boolean => def.from === type || def.alsoFrom === type;
/** Everything a unit type can turn into. */
export const morphsOf = (type: number): MorphDef[] => MORPH_DEFS.filter((def) => morphsFrom(def, type));

// ── Ability constants ──
// Medivac Boost (Afterburners)
export const MEDIVAC_BOOST_DURATION = 4.3;
export const MEDIVAC_BOOST_COOLDOWN = 14;
export const MEDIVAC_BOOST_SPEED_MULT = 1.7; // 3.5 to 5.95

// BC Tactical Jump
export const TACTICAL_JUMP_CHANNEL = 1.0;

// Ghost Steady Targeting; its times are in data/castTimes.ts
export const SNIPE_DAMAGE = 130;
export const SNIPE_PSIONIC_BONUS = 40;
export const SNIPE_ENERGY_COST = 50;
export const SNIPE_RANGE = 10; // tiles
export const SNIPE_CHANNEL_TIME = 1.43; // seconds of aiming; any damage breaks it off

// Corruptor Caustic Spray
export const CAUSTIC_SPRAY_DPS = 7;
/** Once it has eaten in for this many seconds, the acid does far more. */
export const CAUSTIC_SPRAY_WARM_UP = 4.29;
export const CAUSTIC_SPRAY_FULL_DPS = 35;
export const CAUSTIC_SPRAY_RANGE = 6; // tiles

// Cyclone Lock-On
export const LOCKON_TOTAL_DAMAGE = 400;
export const LOCKON_DURATION = 14.29; // seconds
export const LOCKON_RANGE = 7; // tiles (activation range)
export const LOCKON_BREAK_RANGE = 15; // tiles (lock breaks beyond this)

// Orbital Command (Liquipedia, Legacy of the Void)
export const ORBITAL_ENERGY_START = 50;
export const ORBITAL_ENERGY_MAX = 200;
export const ORBITAL_ENERGY_REGEN = 0.7875;  // per second
export const ORBITAL_CALL_COST = 50;         // MULE, scan and extra supplies all cost the same
export const MULE_LIFETIME = 64;             // seconds
export const MULE_DROP_TIME = 2.86;          // seconds until the pod is down, also that of extra supplies
export const MULE_CARRY = 25;
export const MULE_MINE_MULT = 2.05;          // times an SCV's mining time
export const SCAN_RADIUS = 13;               // tiles
export const RADAR_RANGE = 22;               // tiles, Sensor Tower
export const SCAN_DURATION = 8.77;           // seconds
export const EXTRA_SUPPLIES = 8;
export const EXTRA_SUPPLIES_HP = 500;

// Queen Transfuse
/** Life a Zerg unit or structure grows back each second (LifeRegenRate, times the game speed). */
export const ZERG_REGEN = 0.2734 * 1.4;
export const MUTALISK_REGEN = 1 * 1.4;
export const TRANSFUSE_HEAL = 75;
/** And this much more, spread over ten normal seconds. */
export const TRANSFUSE_OVER = 50;
export const TRANSFUSE_OVER_TIME = 10 / 1.4;
export const TRANSFUSE_ENERGY_COST = 50;
export const TRANSFUSE_RANGE = 7; // tiles

// Stim Pack (Marine + Marauder)
export const CLOAK_ENERGY_COST = 25;
export const STIM_DURATION = 7.5;
export const STIM_HP_COST = 10;            // Marine HP cost
export const STIM_HP_COST_MARAUDER = 20;   // Marauder HP cost
/** Hydralisks with Muscular Augments run at 4.13 and gain less from creep than others: 4.83. */
/** An Ultralisk with Anabolic Synthesis is no faster on creep than one without. */
export const ANABOLIC_ON_CREEP = 1.1375;
export const MUSCULAR_AUGMENTS_ON_CREEP = 4.83 / 4.13;

export const STIM_SPEED_MULT = 1.5;
export const STIM_COOLDOWN_MULT = 1 / 1.5;

// Concussive Shells (Marauder)
export const SLOW_DURATION = 1.07;
export const SLOW_FACTOR = 0.5;

// Siege Mode (Siege Tank)
/** Seconds to dig in and to get up again: SiegeMode 0.5 + 3.5417 and Unsiege 3.5417 of the data. */
export const SIEGE_PACK_TIME = 2.89;
export const SIEGE_UNPACK_TIME = 2.53;
export const SIEGE_DAMAGE = 40;
export const SIEGE_RANGE = 13;
export const SIEGE_SPLASH = 1.25;
export const SIEGE_BONUS_DAMAGE = 30;      // +30 vs Armored
export const SIEGE_COOLDOWN = 2140;        // ms (mobile is 740ms)
export const SIEGE_MIN_RANGE = 2;          // tiles

// Medivac Heal
/** 12.6 health per second to one patient at a time, three health for each energy. */
export const MEDIVAC_HEAL_RATE = 12.6;
export const MEDIVAC_HEAL_PER_ENERGY = 3;
export const MEDIVAC_ENERGY_MAX = 200;
export const MEDIVAC_ENERGY_REGEN = 0.7875;
export const MEDIVAC_HEAL_RANGE = 4;
/** Within this distance a Medivac that is idle or on an attack-move flies to a patient by itself. From memory of the game's data (AutoCastRange), not confirmed by a source. */
export const MEDIVAC_SEEK_RANGE = 6;
/** Reach of Sentinel Missiles, in tiles. */
export const MINE_RANGE = 5;

// Roach Regen
export const ROACH_REGEN_COMBAT = 0.38;
export const ROACH_REGEN_IDLE = 7.0;
export const ROACH_COMBAT_TIMEOUT = 3.0;

// Reaper Regen (passive out-of-combat only)
export const REAPER_REGEN_RATE = 2.8;      // HP per second
export const REAPER_REGEN_TIMEOUT = 7.0;   // seconds after last damage

// Larva / Queen (Hatchery mechanics)
export const STARTING_WORKERS = 12;
export const STARTING_LARVA = 3;
export const LARVA_ON_NEW_HATCHERY = 1;  // a freshly built Hatchery spawns one larva
export const LARVA_MAX = 3;            // natural regen cap per Hatchery
export const LARVA_INJECT_MAX = 19;    // max larva including injects
export const LARVA_REGEN_TIME = 10.7;        // seconds per larva
export const QUEEN_ENERGY_MAX = 200;
export const QUEEN_ENERGY_REGEN = 0.7875;  // per second
/** Ranges and radii in tiles, times in seconds. */
/** `range` is how far away the middle of the circle may be put down; with its radius the ship then shoots 10 tiles far. */
export const DEFENDER_ZONE = { range: 5, radius: 5, damage: 75, cooldown: 1.14, deploy: 2.86, leave: 1.07 } as const;
export const LOCUST = { cooldown: 42.86, life: 17.86, flight: 0.36, unfold: 1.43 } as const;
export const BROODLING = { life: 3.57 } as const;
export const AUTO_TURRET = { energy: 50, range: 2, life: 7.86 } as const;
export const INTERFERENCE = { energy: 75, range: 9, duration: 8 } as const;
export const ANTI_ARMOR = { energy: 75, range: 10, radius: 2.88, duration: 21, armor: 2 } as const;
export const RAVEN_ENERGY_MAX = 200;
export const RAVEN_ENERGY_REGEN = 0.7875;
/** Seconds a Widow Mine reloads. */
export const MINE_COOLDOWN = 29;
export const MINE_DAMAGE = 125;
export const MINE_SPLASH_DAMAGE = 40;
/** Seconds a Widow Mine or Lurker needs to dig in and to come up; the others are in `BURROW_TIMES` (data/upgrades.ts). */
export const BURROW_TIME: Partial<Record<UnitType, number>> = { [UnitType.WidowMine]: 2.23, [UnitType.Lurker]: 1.79 };
export const UNBURROW_TIME: Partial<Record<UnitType, number>> = { [UnitType.WidowMine]: 0.8, [UnitType.Lurker]: 0.45 };
export const CREEP_TUMOR_COST = 25;
/** Tiles: how far a tumor can plant the next one. */
export const CREEP_TUMOR_RANGE = 10;
/** Seconds after a tumor has grown before it can plant (patch 5.0.11). */
export const CREEP_TUMOR_COOLDOWN = 13.57;
export const ABDUCT_COST = 75;
export const YAMATO_DAMAGE = 240;
export const INJECT_LARVA_COST = 25;       // energy cost
export const INJECT_LARVA_BONUS = 3;       // extra larva added after inject
export const INJECT_LARVA_TIME = 29;       // seconds for inject to complete

// ── Building constants ──
export const SUPPLY_PER_DEPOT = 8;
export const SUPPLY_PER_UNIT = 1;
export const BUILDING_COLOR = 0x3377bb;

// ── Economy constants ──
/** Contents of the two kinds of field on a multiplayer map: MineralFieldMinerals750 and MineralFieldMinerals in Blizzard's data. */
export const MINERAL_PER_PATCH = 1100;
export const MINERAL_PER_PATCH_LARGE = 1600;
export const GAS_PER_GEYSER = 2500;
export const WORKER_CARRY_MINERALS = 5;
export const WORKER_CARRY_GAS = 4;
export const MINE_DURATION = 1.99; // seconds a mineral patch is occupied per trip (2.786 "normal" seconds / 1.4)
export const GAS_MINE_DURATION = 1.42; // seconds a geyser is occupied per trip
/** Seconds a worker stands at the minerals with its load before it turns home (`ReturnDelay` 0.5 / 1.4). The next one can mine by then. */
export const MINERAL_RETURN_DELAY = 0.357;
/** Workers are the slowest starters of all: `Acceleration` 2.5 of SCV, Probe and Drone, in tiles per real second squared (x 1.4 x 1.4). */
export const WORKER_ACCELERATION = 4.9;
/** Tiles of the way between a mineral field and the middle of a town hall that a worker need not walk: `Radius` 2.5 of the hall and 0.375 of its own at both ends. */
export const GATHER_REACH = 3.25;
/** Pixels short of a waypoint at which it counts as reached. */
export const ARRIVAL_THRESHOLD = 8;
export const STARTING_MINERALS = 50;
export const STARTING_GAS = 0;
/** A worker whose field is gone looks this far for another, and no further: `AcquireRadius` 10 of CAbilHarvest. */
export const HARVEST_SEARCH = 10 * TILE_SIZE;
export const WORKER_MINE_RANGE = 48; // px (~1.5 tiles)

// ── Repair constants ──
export const REPAIR_RATE = 22.4;       // HP per second (SC2 SCV repair rate)
export const REPAIR_COST_RATIO = 0.25; // minerals per HP restored (approximate)

// Reaper KD8 Charge
export const KD8_DAMAGE = 5;
export const KD8_RADIUS = 2;      // tiles
export const KD8_RANGE = 5;         // tiles
export const KD8_DELAY = 1.43;      // seconds from the throw to the explosion

// Ghost EMP Round
export const EMP_RANGE = 10;        // tiles (cast range)
export const EMP_RADIUS = 1.5;      // tiles (effect area)
export const EMP_ENERGY_DRAIN = 100; // energy drained from targets
export const EMP_ENERGY_COST = 75;   // energy cost to cast

// Viper: Blinding Cloud
export const BLINDING_CLOUD_RANGE = 11;      // tiles (cast range)
export const BLINDING_CLOUD_RADIUS = 2;      // tiles (effect area)
export const BLINDING_CLOUD_DURATION = 0.45;   // seconds that a unit stays blind once it is out of the cloud
export const BLINDING_CLOUD_TIME = 5.36;     // seconds that the cloud hangs there
export const BLINDING_CLOUD_COST = 100;      // energy

// Viper: Parasitic Bomb
export const PARASITIC_BOMB_RANGE = 8;       // tiles (cast range)
export const PARASITIC_BOMB_RADIUS = 3;      // tiles (damage area)
export const PARASITIC_BOMB_DURATION = 7;    // seconds
export const PARASITIC_BOMB_DPS = 17.14;     // ≈120 total over 7s
export const PARASITIC_BOMB_COST = 125;      // energy

// Viper Consume
export const VIPER_CONSUME_RANGE = 7;       // tiles
export const VIPER_CONSUME_STEP = { seconds: 1 / 1.4, life: 7.5, energy: 2.5 } as const; // twenty times: 150 life of an own structure for 50 energy

// Infestor
export const FUNGAL_COST = 75;              // energy cost
export const FUNGAL_RADIUS = 2.25;          // tiles
export const NEURAL_PARASITE_RANGE = 8;     // tiles (cast range)
export const NEURAL_PARASITE_DURATION = 10.71;  // seconds
export const NEURAL_PARASITE_COST = 100;    // energy cost

// ── Game speed ──
/** Veterancy system toggle — set false to disable kill-based stat bonuses */
export let veterancyEnabled = false;

export const GAME_SPEEDS = [0.5, 1.0, 1.5, 2.0] as const;
export type GameSpeed = typeof GAME_SPEEDS[number];

// ── Difficulty ──
export enum Difficulty {
  Easy = 0,
  Normal = 1,
  Hard = 2,
  Brutal = 3,
}

// ── Colors ──
export const TERRAN_COLOR = 0x55aaff;
export const ZERG_COLOR = 0xee4444;
export const MINERAL_COLOR = 0x55ddff;
export const GAS_COLOR = 0x66ff88;
export const GROUND_COLOR = 0x5aa830;
export const UNBUILDABLE_COLOR = 0x554433;
export const WATER_COLOR = 0x2288dd;
export const ROCK_COLOR = 0x998877;
export const SELECTION_COLOR = 0x00ff00;

// ── Unified Colour Palette ──
export const TERRAN_VISOR     = 0x22ffff;
export const TERRAN_METAL     = 0x667788;
export const TERRAN_DARK      = 0x223355;
export const TERRAN_HIGHLIGHT = 0x88bbee;
export const TERRAN_WARNING   = 0xff7733;
export const ZERG_ACID        = 0x99ff44;
export const ZERG_EYE         = 0xff4422;
export const ZERG_FLESH       = 0xaa3355;
export const MINERAL_CRYSTAL  = 0x55ddff;
export const GAS_GREEN        = 0x66ff88;
export const NEUTRAL_STONE    = 0xaaaaaa;
