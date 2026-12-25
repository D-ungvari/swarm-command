import { isEgg } from '../systems/Eggs';
import { countOf } from '../systems/ProductionQueue';
import { AddonType, BuildingType, BuildState, Faction, morphsOf, NEXT_FORMS, isHatchType, SiegeMode, TECHLAB_UNITS, UnitType, UpgradeType, ORBITAL_CALL_COST, ANTI_ARMOR, AUTO_TURRET, BLINDING_CLOUD_COST, FUNGAL_COST, CREEP_TUMOR_COST, EMP_ENERGY_COST, INJECT_LARVA_COST, INTERFERENCE, NEURAL_PARASITE_COST, PARASITIC_BOMB_COST, SNIPE_ENERGY_COST, TRANSFUSE_ENERGY_COST } from '../constants';
import { Autocast, autocastsOf } from '../data/autocast';
import { BUILDING_DEFS } from '../data/buildings';
import { salvageable } from '../data/cargo';
import { castTimes } from '../data/castTimes';
import { ADDON_TEXT, BUILDING_TEXT, ORDER_TEXT, UNIT_TEXT, UPGRADE_TEXT } from '../data/descriptions';
import { MOBILE_FORMS } from '../data/mobileStructures';
import { abilityStructure, abilityUpgrade, isLevelled } from '../data/upgrades';
import { ADDON_DEFS, productionOrder, UNIT_TECH, UPGRADE_NAMES } from '../data/techTree';
import { UNIT_DEFS } from '../data/units';
import { addonPending, addonType, buildingType, buildState, burrowed, cargoCount, castAbility, castStage, cloaked, creepGen, depotLowered, hellbatMode, isAir, siegeMode, thorMode, labResearch, larvaCount, researchWaitingLen, prodUnitType, upgradingTo, energy, loadedInto, mindHome, tumorReadyAt, unitType, workerCarrying } from '../ecs/components';
import { CastStage } from '../ecs/casting';
import { hasCompletedBuilding } from '../ecs/queries';
import type { World } from '../ecs/world';
import { autocasts } from '../systems/Autocast';
import { standing, type Standing } from '../systems/CasterChoice';
import { canFight, planted } from '../systems/SpecialistSystem';
import { canRepair } from '../systems/QueuedOrders';
import { rallies } from '../systems/Rally';
import { takesMoves, whyItStays } from '../systems/MobileStructures';
import { canBuildingResearch, canStartResearch, getUpgradeCost, isResearching, researchRequirement } from '../systems/UpgradeSystem';
import type { PlayerResources } from '../types';
import { CommandType } from './CommandQueue';
import { chordLabel, matches, type KeyPress } from './KeyChord';
import { Keymap } from './Keymap';
import {
  arePair, BUILDING_IDS, BUNKER_RALLY, FORTRESS_STOP, LAB_IDS, LIBERATOR_FIGHTER, LURKER_BURROW, LURKER_UNBURROW, MORPH_IDS, ORDER_IDS, REACTOR_IDS, ROOT_IDS, SAC_LOAD, SAC_UNLOAD, TRAIN_IDS, UPGRADE_IDS, UPROOT_IDS,
} from './sc2Ids';
import { TARGET_COMMANDS, type CommandTarget } from './InteractionMode';
import type { Subgroup } from './Subgroups';

export type CardPage = 'main' | 'build' | 'advanced' | 'larva' | 'targeting';

export type CardIcon =
  | { kind: 'unit'; type: number }
  | { kind: 'building'; type: number }
  | { kind: 'glyph'; name: string };

export type CardAction =
  | { kind: 'command'; command: CommandType; data?: number; actors: number[] }
  | { kind: 'target'; target: CommandTarget }
  | { kind: 'page'; page: 'build' | 'advanced' | 'larva' }
  | { kind: 'place'; building: number }
  | { kind: 'settle'; building: number }
  | { kind: 'cancel' };

export interface CardButton {
  /** Position in the 5x3 grid, row by row. */
  slot: number;
  /** The key shown on the button, as a chord. Empty when the player's layout leaves it without one. */
  key: string;
  /** Every key that presses it. */
  keys?: readonly string[];
  /** The key comes from an imported profile. */
  custom?: boolean;
  /** StarCraft II's names for it, where the text does not tell. */
  ids?: readonly string[];
  label: string;
  icon: CardIcon;
  action: CardAction;
  minerals?: number;
  gas?: number;
  supply?: number;
  energy?: number;
  time?: number;
  /** What it does, for the tooltip. */
  text?: string;
  /** Why the button cannot work yet, such as a missing structure. */
  locked?: string;
  /** Nobody of the group can use it this moment. */
  tired?: Standing['refusal'];
  /** 1 to 0: how much of the cooldown is left. */
  cooldown?: number;
  /** Units can use it by themselves: how the switch of these stands. On means that all of them do. */
  autocast?: { ability: Autocast; on: boolean; actors: number[] };
  /** Repeats while the key is held. */
  repeat?: boolean;
}

export interface CardContext {
  world: World;
  owner: Faction;
  page: CardPage;
  /** Selection split by type, focused group first. */
  groups: readonly Subgroup[];
  resources?: PlayerResources;
  allowBuilding?: boolean;
  allowProduction?: boolean;
  gameTime?: number;
  keymap?: Keymap;
}

const key = (letter: string): string => (letter.length === 1 ? `Key${letter}` : letter);
const glyph = (name: string): CardIcon => ({ kind: 'glyph', name });

const UNIT_KEYS: Record<number, string> = {
  [UnitType.SCV]: 'S', [UnitType.Marine]: 'A', [UnitType.Marauder]: 'D', [UnitType.Reaper]: 'R', [UnitType.Ghost]: 'G',
  [UnitType.Hellion]: 'E', [UnitType.WidowMine]: 'D', [UnitType.SiegeTank]: 'S', [UnitType.Cyclone]: 'N', [UnitType.Thor]: 'T',
  [UnitType.Viking]: 'V', [UnitType.Medivac]: 'D', [UnitType.Liberator]: 'N', [UnitType.Raven]: 'R', [UnitType.Banshee]: 'E', [UnitType.Battlecruiser]: 'B',
  [UnitType.Queen]: 'Q', [UnitType.Drone]: 'D', [UnitType.Overlord]: 'V', [UnitType.Zergling]: 'Z', [UnitType.Roach]: 'R', [UnitType.Hydralisk]: 'H',
  [UnitType.Infestor]: 'F', [UnitType.Mutalisk]: 'T', [UnitType.Corruptor]: 'C', [UnitType.SwarmHost]: 'A', [UnitType.Ultralisk]: 'U', [UnitType.Viper]: 'E',
};

/** [building, hotkey] in card order. */
const BUILD_PAGES: Record<'build' | 'advanced', Partial<Record<Faction, ReadonlyArray<readonly [BuildingType, string]>>>> = {
  build: {
    [Faction.Terran]: [
      [BuildingType.CommandCenter, 'C'], [BuildingType.Refinery, 'R'], [BuildingType.SupplyDepot, 'S'], [BuildingType.Barracks, 'B'],
      [BuildingType.EngineeringBay, 'E'], [BuildingType.Bunker, 'U'], [BuildingType.MissileTurret, 'T'], [BuildingType.SensorTower, 'N'],
    ],
    [Faction.Zerg]: [
      [BuildingType.Hatchery, 'H'], [BuildingType.Extractor, 'E'], [BuildingType.SpawningPool, 'S'], [BuildingType.EvolutionChamber, 'V'],
      [BuildingType.RoachWarren, 'R'], [BuildingType.BanelingNest, 'B'], [BuildingType.SpineCrawler, 'C'], [BuildingType.SporeCrawler, 'A'],
    ],
  },
  advanced: {
    [Faction.Terran]: [
      [BuildingType.GhostAcademy, 'G'], [BuildingType.Factory, 'F'], [BuildingType.Armory, 'A'], [BuildingType.Starport, 'S'], [BuildingType.FusionCore, 'C'],
    ],
    [Faction.Zerg]: [
      [BuildingType.HydraliskDen, 'H'], [BuildingType.LurkerDen, 'D'], [BuildingType.InfestationPit, 'I'], [BuildingType.Spire, 'S'], [BuildingType.UltraliskCavern, 'U'],
    ],
  },
};

/** Where StarCraft II has each unit or structure on the card that makes it, so a grid key is the same there as here. */
const TRAIN_SLOTS: Partial<Record<number, number>> = {
  [UnitType.SCV]: 0,
  [UnitType.Marine]: 0, [UnitType.Reaper]: 1, [UnitType.Marauder]: 2, [UnitType.Ghost]: 3,
  [UnitType.Hellion]: 0, [UnitType.WidowMine]: 1, [UnitType.Cyclone]: 2, [UnitType.SiegeTank]: 3, [UnitType.Thor]: 6,
  [UnitType.Viking]: 0, [UnitType.Medivac]: 1, [UnitType.Liberator]: 2, [UnitType.Raven]: 3, [UnitType.Banshee]: 4, [UnitType.Battlecruiser]: 5,
  [UnitType.Queen]: 1,
  [UnitType.Drone]: 0, [UnitType.Overlord]: 1, [UnitType.Zergling]: 2, [UnitType.Roach]: 3, [UnitType.Hydralisk]: 5, [UnitType.Mutalisk]: 6,
  [UnitType.Corruptor]: 7, [UnitType.Infestor]: 8, [UnitType.SwarmHost]: 9, [UnitType.Viper]: 10, [UnitType.Ultralisk]: 11,
};
const BUILD_SLOTS: Partial<Record<number, number>> = {
  [BuildingType.CommandCenter]: 0, [BuildingType.Refinery]: 1, [BuildingType.SupplyDepot]: 2, [BuildingType.Barracks]: 5, [BuildingType.EngineeringBay]: 6,
  [BuildingType.Bunker]: 10, [BuildingType.MissileTurret]: 11, [BuildingType.SensorTower]: 12,
  [BuildingType.GhostAcademy]: 0, [BuildingType.Factory]: 5, [BuildingType.Armory]: 6, [BuildingType.Starport]: 10, [BuildingType.FusionCore]: 11,
  [BuildingType.Hatchery]: 0, [BuildingType.Extractor]: 1, [BuildingType.SpawningPool]: 5, [BuildingType.EvolutionChamber]: 6, [BuildingType.RoachWarren]: 7,
  [BuildingType.BanelingNest]: 8, [BuildingType.SpineCrawler]: 10, [BuildingType.SporeCrawler]: 11,
  [BuildingType.HydraliskDen]: 0, [BuildingType.InfestationPit]: 1, [BuildingType.LurkerDen]: 2, [BuildingType.Spire]: 5, [BuildingType.UltraliskCavern]: 10,
};
const slotOf = (slots: Partial<Record<number, number>>, type: number): number => slots[type] ?? 0;

/** Upgrade, key and place on the card; without a place they follow one another. */
type ResearchRow = readonly [upgrade: UpgradeType, letter: string, slot?: number];
const HATCHERY_RESEARCH: readonly ResearchRow[] = [[UpgradeType.Burrow, 'B', 4], [UpgradeType.PneumatizedCarapace, 'P', 5]];
const SPIRE_RESEARCH: readonly ResearchRow[] = [[UpgradeType.FlyerAttacks, 'A'], [UpgradeType.FlyerCarapace, 'C']];
/** Letters for what a Zerg structure mutates into. */
const MUTATE_KEYS: Partial<Record<number, string>> = { [BuildingType.Hatchery]: 'L', [BuildingType.Lair]: 'H', [BuildingType.Spire]: 'G' };
const RESEARCH: Partial<Record<number, readonly ResearchRow[]>> = {
  [BuildingType.EngineeringBay]: [[UpgradeType.InfantryWeapons, 'E'], [UpgradeType.InfantryArmor, 'A'], [UpgradeType.HiSecTracking, 'H', 5], [UpgradeType.BuildingArmor, 'B', 6]],
  [BuildingType.Armory]: [[UpgradeType.VehicleWeapons, 'E'], [UpgradeType.VehicleArmor, 'V'], [UpgradeType.ShipWeapons, 'S', 5]],
  [BuildingType.GhostAcademy]: [[UpgradeType.PersonalCloaking, 'C', 5]],
  [BuildingType.FusionCore]: [[UpgradeType.WeaponRefit, 'R'], [UpgradeType.CaduceusReactor, 'A'], [UpgradeType.AdvancedBallistics, 'N']],
  [BuildingType.Hatchery]: HATCHERY_RESEARCH, [BuildingType.Lair]: HATCHERY_RESEARCH, [BuildingType.Hive]: HATCHERY_RESEARCH,
  [BuildingType.EvolutionChamber]: [[UpgradeType.ZergMelee, 'M'], [UpgradeType.ZergRanged, 'A'], [UpgradeType.ZergCarapace, 'C']],
  [BuildingType.SpawningPool]: [[UpgradeType.MetabolicBoost, 'M'], [UpgradeType.AdrenalGlands, 'A']],
  [BuildingType.BanelingNest]: [[UpgradeType.CentrifugalHooks, 'C']],
  [BuildingType.RoachWarren]: [[UpgradeType.GlialReconstitution, 'G'], [UpgradeType.TunnelingClaws, 'T']],
  [BuildingType.HydraliskDen]: [[UpgradeType.GroovedSpines, 'G'], [UpgradeType.MuscularAugments, 'A']],
  [BuildingType.LurkerDen]: [[UpgradeType.AdaptiveTalons, 'D'], [UpgradeType.SeismicSpines, 'S']],
  [BuildingType.InfestationPit]: [[UpgradeType.NeuralParasite, 'E']],
  [BuildingType.Spire]: SPIRE_RESEARCH, [BuildingType.GreaterSpire]: SPIRE_RESEARCH,
  [BuildingType.UltraliskCavern]: [[UpgradeType.ChitinousPlating, 'C'], [UpgradeType.AnabolicSynthesis, 'A']],
};
/** On the card of a Tech Lab, by what it works for: StarCraft II's own keys and places. */
const LAB_RESEARCH: Partial<Record<number, readonly ResearchRow[]>> = {
  [BuildingType.Barracks]: [[UpgradeType.CombatShield, 'C'], [UpgradeType.StimPack, 'T'], [UpgradeType.ConcussiveShells, 'G']],
  [BuildingType.Factory]: [[UpgradeType.InfernalPreIgniter, 'I'], [UpgradeType.MagFieldAccelerator, 'R'], [UpgradeType.DrillingClaws, 'C'], [UpgradeType.SmartServos, 'S']],
  [BuildingType.Starport]: [[UpgradeType.BansheeCloak, 'C', 1], [UpgradeType.HyperflightRotors, 'B', 2], [UpgradeType.InterferenceMatrix, 'E', 0]],
};

const UPGRADE_GLYPHS: Partial<Record<number, string>> = {
  [UpgradeType.InfantryArmor]: 'shield', [UpgradeType.VehicleArmor]: 'plating', [UpgradeType.ZergCarapace]: 'carapace', [UpgradeType.FlyerCarapace]: 'wingcase', [UpgradeType.CombatShield]: 'shield',
  [UpgradeType.StimPack]: 'stim', [UpgradeType.ConcussiveShells]: 'shell', [UpgradeType.MetabolicBoost]: 'boost',
  [UpgradeType.MuscularAugments]: 'boost', [UpgradeType.ZergMelee]: 'claw', [UpgradeType.AdrenalGlands]: 'adrenal', [UpgradeType.GroovedSpines]: 'spines', [UpgradeType.ZergRanged]: 'spit',
  [UpgradeType.VehicleWeapons]: 'barrel', [UpgradeType.ShipWeapons]: 'shipgun', [UpgradeType.HiSecTracking]: 'tracking', [UpgradeType.BuildingArmor]: 'neosteel',
  [UpgradeType.InfernalPreIgniter]: 'flame', [UpgradeType.MagFieldAccelerator]: 'magnet', [UpgradeType.DrillingClaws]: 'drill', [UpgradeType.SmartServos]: 'servo',
  [UpgradeType.BansheeCloak]: 'cloak', [UpgradeType.PersonalCloaking]: 'cloak', [UpgradeType.HyperflightRotors]: 'rotor', [UpgradeType.InterferenceMatrix]: 'jammer',
  [UpgradeType.WeaponRefit]: 'yamato', [UpgradeType.CaduceusReactor]: 'caduceus', [UpgradeType.AdvancedBallistics]: 'ballistics', [UpgradeType.FlyerAttacks]: 'wings',
  [UpgradeType.CentrifugalHooks]: 'rolling', [UpgradeType.GlialReconstitution]: 'legs', [UpgradeType.TunnelingClaws]: 'tunnel', [UpgradeType.Burrow]: 'burrow',
  [UpgradeType.PneumatizedCarapace]: 'bladder', [UpgradeType.NeuralParasite]: 'neural', [UpgradeType.AdaptiveTalons]: 'talons', [UpgradeType.SeismicSpines]: 'seismic',
  [UpgradeType.ChitinousPlating]: 'chitin', [UpgradeType.AnabolicSynthesis]: 'muscle',
};
export const upgradeGlyph = (type: number): string => UPGRADE_GLYPHS[type] ?? 'weapon';

interface AbilityDef {
  key: string;
  label: string;
  glyph: string;
  slot: number;
  target?: CommandTarget;
  command?: CommandType;
  data?: number;
  ids?: readonly string[];
  auto?: Autocast;
}

const BURROW: readonly AbilityDef[] = [
  { key: 'D', label: 'Burrow', glyph: 'burrow', slot: 13, command: CommandType.Burrow, data: 1 }, { key: 'R', label: 'Unburrow', glyph: 'unburrow', slot: 14, command: CommandType.Burrow, data: 2, auto: Autocast.Unburrow },
];
/** Both halves sit on one button, as in StarCraft II: the card shows the one that has something to do. */
const GENERATE_CREEP: readonly AbilityDef[] = [
  { key: 'G', label: 'Generate Creep', glyph: 'tumor', slot: 11, command: CommandType.GenerateCreep, data: 1 },
  { key: 'C', label: 'Stop Generate Creep', glyph: 'stop', slot: 11, command: CommandType.GenerateCreep, data: 2 },
];

const UNIT_ABILITIES: Partial<Record<number, readonly AbilityDef[]>> = {
  [UnitType.Overlord]: GENERATE_CREEP,
  [UnitType.Marine]: [{ key: 'T', label: 'Use Stimpack', glyph: 'stim', slot: 10, command: CommandType.Stim }],
  [UnitType.Marauder]: [{ key: 'T', label: 'Use Stimpack', glyph: 'stim', slot: 10, command: CommandType.Stim }],
  [UnitType.Reaper]: [{ key: 'D', label: 'KD8 Charge', glyph: 'grenade', slot: 10, target: 'kd8Charge' }],
  [UnitType.Ghost]: [
    { key: 'R', label: 'Steady Targeting', glyph: 'snipe', slot: 10, target: 'snipe' }, { key: 'E', label: 'EMP Round', glyph: 'emp', slot: 11, target: 'emp' },
    { key: 'C', label: 'Cloak', glyph: 'cloak', slot: 12, command: CommandType.Cloak, data: 1 }, { key: 'D', label: 'Decloak', glyph: 'decloak', slot: 13, command: CommandType.Cloak, data: 2 },
  ],
  [UnitType.Banshee]: [
    { key: 'C', label: 'Cloak', glyph: 'cloak', slot: 10, command: CommandType.Cloak, data: 1 }, { key: 'D', label: 'Decloak', glyph: 'decloak', slot: 11, command: CommandType.Cloak, data: 2 },
  ],
  [UnitType.Hellion]: [
    { key: 'D', label: 'Hellbat Mode', glyph: 'transform', slot: 11, command: CommandType.SiegeToggle, data: 1 }, { key: 'E', label: 'Hellion Mode', glyph: 'wheel', slot: 10, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.SiegeTank]: [
    { key: 'E', label: 'Siege Mode', glyph: 'siege', slot: 10, command: CommandType.SiegeToggle, data: 1 }, { key: 'D', label: 'Tank Mode', glyph: 'wheel', slot: 11, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.Viking]: [
    { key: 'E', label: 'Fighter Mode', glyph: 'fly', slot: 10, command: CommandType.SiegeToggle, data: 1 }, { key: 'D', label: 'Assault Mode', glyph: 'transform', slot: 11, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.Thor]: [
    { key: 'E', label: 'High Impact Payload', glyph: 'shell', slot: 10, command: CommandType.SiegeToggle, data: 2 }, { key: 'D', label: 'Explosive Payload', glyph: 'payload', slot: 11, command: CommandType.SiegeToggle, data: 1 },
  ],
  [UnitType.Cyclone]: [{ key: 'C', label: 'Lock On', glyph: 'lockon', slot: 10, target: 'lockOn', auto: Autocast.LockOn }],
  [UnitType.Medivac]: [
    { key: 'E', label: 'Heal', glyph: 'heal', slot: 10, target: 'heal', auto: Autocast.Heal }, { key: 'B', label: 'Ignite Afterburners', glyph: 'boost', slot: 11, command: CommandType.MedivacBoost },
    { key: 'L', label: 'Load', glyph: 'load', slot: 12, target: 'load' }, { key: 'D', label: 'Unload All', glyph: 'unload', slot: 13, target: 'unload' },
  ],
  [UnitType.OverlordTransport]: [
    ...GENERATE_CREEP,
    { key: 'L', label: 'Load', glyph: 'load', slot: 12, target: 'load', ids: SAC_LOAD }, { key: 'D', label: 'Unload All', glyph: 'unload', slot: 13, target: 'unload', ids: SAC_UNLOAD },
  ],
  [UnitType.Battlecruiser]: [
    { key: 'Y', label: 'Yamato Cannon', glyph: 'yamato', slot: 10, target: 'yamato' }, { key: 'T', label: 'Tactical Jump', glyph: 'jump', slot: 11, target: 'tacticalJump' },
  ],
  [UnitType.Queen]: [
    // Blizzard's places on the Queen's card: Creep Tumor, Spawn Larva, Transfusion
    { key: 'C', label: 'Creep Tumor', glyph: 'tumor', slot: 10, target: 'tumor' }, { key: 'V', label: 'Spawn Larva', glyph: 'larva', slot: 11, target: 'inject' },
    { key: 'T', label: 'Transfusion', glyph: 'transfuse', slot: 12, target: 'transfuse' }, ...BURROW,
  ],
  [UnitType.Drone]: BURROW, [UnitType.Zergling]: BURROW, [UnitType.Baneling]: [
    { key: 'X', label: 'Explode', glyph: 'explode', slot: 10, command: CommandType.Explode },
    { key: 'F', label: 'Enable Structure Attack', glyph: 'acid', slot: 11, command: CommandType.StructureAttack, data: 1 },
    { key: 'G', label: 'Disable Structure Attack', glyph: 'noacid', slot: 12, command: CommandType.StructureAttack, data: 2 }, ...BURROW,
  ], [UnitType.Roach]: BURROW, [UnitType.Hydralisk]: BURROW, [UnitType.Ultralisk]: BURROW,
  [UnitType.WidowMine]: [
    { key: 'C', label: 'Sentinel Missiles', glyph: 'tracking', slot: 10, target: 'mineAttack', auto: Autocast.Sentinel },
    { key: 'E', label: 'Activate Mine', glyph: 'burrow', slot: 11, command: CommandType.Burrow, data: 1 }, { key: 'D', label: 'Deactivate Mine', glyph: 'unburrow', slot: 12, command: CommandType.Burrow, data: 2 },
  ],
  [UnitType.Lurker]: [
    { key: 'D', label: 'Burrow', glyph: 'burrow', slot: 13, command: CommandType.Burrow, data: 1, ids: LURKER_BURROW }, { key: 'R', label: 'Unburrow', glyph: 'unburrow', slot: 14, command: CommandType.Burrow, data: 2, ids: LURKER_UNBURROW },
  ],
  [UnitType.SwarmHost]: [{ key: 'C', label: 'Spawn Locusts', glyph: 'locusts', slot: 10, target: 'locusts' }, ...BURROW],
  [UnitType.Liberator]: [
    { key: 'E', label: 'Defender Mode', glyph: 'zone', slot: 10, target: 'zone' }, { key: 'D', label: 'Fighter Mode', glyph: 'fly', slot: 11, command: CommandType.FighterMode, ids: LIBERATOR_FIGHTER },
  ],
  [UnitType.Raven]: [
    { key: 'T', label: 'Auto-Turret', glyph: 'turret', slot: 10, target: 'autoTurret' }, { key: 'C', label: 'Interference Matrix', glyph: 'matrix', slot: 11, target: 'matrix' },
    { key: 'R', label: 'Anti-Armor Missile', glyph: 'antiarmor', slot: 12, target: 'antiArmor' },
  ],
  [UnitType.Ravager]: [{ key: 'C', label: 'Corrosive Bile', glyph: 'bile', slot: 10, target: 'corrosiveBile' }, ...BURROW],
  [UnitType.Infestor]: [{ key: 'F', label: 'Fungal Growth', glyph: 'fungal', slot: 11, target: 'fungal' }, { key: 'E', label: 'Neural Parasite', glyph: 'parasite', slot: 12, target: 'neuralParasite' }, ...BURROW],
  [UnitType.Corruptor]: [{ key: 'C', label: 'Caustic Spray', glyph: 'causticspray', slot: 10, target: 'causticSpray' }],
  [UnitType.Viper]: [
    { key: 'D', label: 'Abduct', glyph: 'abduct', slot: 11, target: 'abduct' }, { key: 'B', label: 'Blinding Cloud', glyph: 'cloud', slot: 12, target: 'blindingCloud' },
    { key: 'R', label: 'Parasitic Bomb', glyph: 'parasitic', slot: 13, target: 'parasiticBomb' }, { key: 'C', label: 'Consume', glyph: 'consume', slot: 10, target: 'consume' },
  ],
};

const ORBITAL_CALLS: ReadonlyArray<readonly [number, string, string, string, CommandTarget]> = [
  [10, 'E', 'Calldown: MULE', 'mule', 'mule'], [11, 'X', 'Calldown: Extra Supplies', 'supplies', 'extraSupplies'], [12, 'C', 'Scanner Sweep', 'scan', 'scan'],
];

/** Where StarCraft II has the button; the rest is at the third place. */
const MORPH_SLOTS: Partial<Record<number, number>> = {
  [UnitType.Overseer]: 10, [UnitType.Baneling]: 10, [UnitType.Ravager]: 10, [UnitType.Lurker]: 11, [UnitType.BroodLord]: 11,
};
const morphSlot = (type: number): number => MORPH_SLOTS[type] ?? 12;
const MORPH_KEYS: Partial<Record<number, string>> = {
  [UnitType.Baneling]: 'E', [UnitType.Ravager]: 'V', [UnitType.Lurker]: 'E', [UnitType.Overseer]: 'V', [UnitType.OverlordTransport]: 'T', [UnitType.BroodLord]: 'B',
};

function requirement(ctx: CardContext, building: BuildingType | null | undefined): string | undefined {
  if (building === null || building === undefined || hasCompletedBuilding(ctx.world, ctx.owner, building)) return undefined;
  return `Requires ${BUILDING_DEFS[building]?.name ?? 'tech'}`;
}

/** What keeps every structure of a group from its work: an add-on that goes up, or its own next form. */
function occupied(ids: readonly number[]): string | undefined {
  // A hatchery goes on while it turns into a Lair
  if (ids.length === 0 || !ids.every((eid) => addonPending[eid] > 0 || (upgradingTo[eid] > 0 && !isHatchType(buildingType[eid])))) return undefined;
  const [first] = ids;
  return addonPending[first] > 0 ? `Building a ${ADDON_DEFS[addonPending[first] as AddonType.TechLab | AddonType.Reactor].name}` : `Becoming ${withArticle(BUILDING_DEFS[upgradingTo[first]]!.name)}`;
}

const withArticle = (name: string): string => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;

function trainButton(ctx: CardContext, group: Subgroup, type: number, slot: number): CardButton {
  const order = productionOrder(type);
  const def = UNIT_DEFS[type]!;
  let locked = requirement(ctx, UNIT_TECH[type]);
  if (!locked && TECHLAB_UNITS.has(type) && !group.ids.some((eid) => addonType[eid] === AddonType.TechLab)) locked = 'Requires Tech Lab';
  locked ??= occupied(group.ids);
  if (type === UnitType.Queen && group.ids.every((eid) => upgradingTo[eid] > 0)) locked ??= `Becoming ${withArticle(BUILDING_DEFS[upgradingTo[group.ids[0]]]!.name)}`;
  return {
    slot, ids: [TRAIN_IDS[type] ?? ''], key: key(UNIT_KEYS[type]), label: order.units > 1 ? `Morph to ${def.name}s` : def.name, icon: { kind: 'unit', type }, locked, repeat: true,
    minerals: order.minerals, gas: order.gas, supply: order.supply, time: order.time,
    action: { kind: 'command', command: CommandType.Produce, data: BUILDING_DEFS[group.type]!.produces.indexOf(type), actors: group.ids },
  };
}

function researchButton(ctx: CardContext, group: Subgroup, upgrade: UpgradeType, letter: string, slot: number): CardButton | null {
  const level = ctx.resources?.upgrades[upgrade] ?? 0;
  const cost = getUpgradeCost(upgrade, level);
  // Gone from the card while under way, as in SC2
  if (!cost || isResearching(ctx.world, ctx.owner, upgrade)) return null;
  const levelled = isLevelled(upgrade);
  // One building researches; prefer an idle one, then the shortest queue
  const able = group.ids.filter((eid) => canBuildingResearch(eid, upgrade));
  const actor = able.find((eid) => researchWaitingLen[eid] === 0 && canStartResearch(eid, upgrade)) ?? able.reduce((best, eid) => (researchWaitingLen[eid] < researchWaitingLen[best] ? eid : best), able[0] ?? group.ids[0]);
  return {
    slot, ids: UPGRADE_IDS[upgrade], key: key(letter), label: `${UPGRADE_NAMES[upgrade]}${levelled ? ` Level ${level + 1}` : ''}`, icon: glyph(upgradeGlyph(upgrade)),
    locked: requirement(ctx, researchRequirement(upgrade, level)) ?? (group.ids.every((eid) => isHatchType(buildingType[eid]) && upgradingTo[eid] > 0) ? 'Morphing' : undefined),
    minerals: cost.minerals, gas: cost.gas, time: cost.time, action: { kind: 'command', command: CommandType.Research, data: upgrade, actors: [actor] },
  };
}

/** Structures in the air or on their roots: they move like units and look for a place to settle. */
function roamingCard(ctx: CardContext, group: Subgroup): CardButton[] {
  const moving = group.ids.filter(takesMoves);
  const flies = MOBILE_FORMS[group.type]!.air;
  const everyone = ctx.groups.filter((other) => !other.building || other.adrift).flatMap((other) => other.ids);
  const card: CardButton[] = [];
  if (moving.length > 0) {
    card.push(
      { slot: 0, key: key('M'), label: 'Move', icon: glyph('move'), action: { kind: 'target', target: 'move' } },
      { slot: 1, key: key('S'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: everyone } },
      { slot: 2, key: key('H'), label: 'Hold Position', icon: glyph('hold'), action: { kind: 'command', command: CommandType.HoldPosition, actors: everyone } },
      { slot: 3, key: key('P'), label: 'Patrol', icon: glyph('patrol'), action: { kind: 'target', target: 'patrol' } },
    );
    if (!flies) card.push({ slot: 4, key: key('A'), label: 'Attack', text: 'Walk along with an attack. It cannot fight on its roots.', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } });
    card.push({ ...(flies ? { slot: 13, key: key('L'), label: 'Land', icon: glyph('land') } : { slot: 10, key: key('R'), label: 'Root', icon: glyph('root'), ids: ROOT_IDS[group.type] }), action: { kind: 'settle', building: group.type } });
  }
  if (!flies && moving.length < group.ids.length) {
    card.push({ slot: 14, key: 'Escape', label: 'Cancel', text: 'Stop rooting.', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Cancel, actors: group.ids.filter((eid) => !takesMoves(eid)) } });
  }
  return card;
}

function rallyButtons(group: Subgroup): CardButton[] {
  const out: CardButton[] = [];
  if (isHatchType(group.type)) out.push({ slot: 8, key: key('G'), label: 'Set Worker Rally Point', icon: glyph('rallyworkers'), action: { kind: 'target', target: 'rallyWorkers' } });
  if (rallies(group.type)) out.push({ slot: 9, ...(group.type === BuildingType.Bunker ? { ids: BUNKER_RALLY } : {}), key: key('Y'), label: 'Set Rally Point', icon: glyph('rally'), action: { kind: 'target', target: 'rally' } });
  return out;
}

function structureCard(ctx: CardContext, group: Subgroup): CardButton[] {
  const card: CardButton[] = [];
  const cancel: CardButton = { slot: 14, key: 'Escape', label: 'Cancel', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Cancel, actors: group.ids } };
  const finished = group.ids.filter((eid) => buildState[eid] === BuildState.Complete);
  // Where the units will go can be said before there is anyone to send
  if (finished.length === 0) return [...rallyButtons(group), cancel];
  const def = BUILDING_DEFS[group.type]!;
  const ready: Subgroup = { ...group, ids: finished };
  const busy = finished.some((eid) => prodUnitType[eid] > 0 || labResearch[eid] > 0 || addonPending[eid] > 0 || upgradingTo[eid] > 0);

  if (def.damage) {
    card.push({ slot: group.type === BuildingType.PlanetaryFortress ? 3 : 1, ids: FORTRESS_STOP, key: key('T'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: finished } });
    card.push({ slot: 4, key: key('A'), label: 'Attack', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } });
  }

  if (isHatchType(group.type)) {
    if (ctx.allowProduction !== false) {
      const larvae = townHallIds(ctx).reduce((sum, eid) => sum + larvaCount[eid], 0);
      card.push({ slot: 0, key: key('S'), label: `Select Larva (${larvae})`, icon: glyph('larva'), action: { kind: 'page', page: 'larva' } });
      card.push(trainButton(ctx, ready, UnitType.Queen, 1));
    }
  } else if (ctx.allowProduction !== false) {
    def.produces.forEach((type) => card.push(trainButton(ctx, ready, type, slotOf(TRAIN_SLOTS, type))));
  }

  const growth = MUTATE_KEYS[group.type];
  const larger = growth && NEXT_FORMS[group.type]![0];
  const growing = isHatchType(group.type);
  // A Queen in the making holds a hatchery back; eggs do not
  const seed = finished.find((eid) => upgradingTo[eid] === 0 && (growing ? countOf(eid, UnitType.Queen) : prodUnitType[eid]) === 0) ?? finished.find((eid) => upgradingTo[eid] === 0);
  if (growth && larger && seed !== undefined) {
    const to = BUILDING_DEFS[larger]!;
    card.push({
      slot: 10, ids: [BUILDING_IDS[larger]!], key: key(growth), label: `Mutate into ${to.name}`, icon: { kind: 'building', type: larger }, minerals: to.costMinerals, gas: to.costGas, time: to.buildTime,
      locked: requirement(ctx, to.requires) ?? (growing ? (countOf(seed, UnitType.Queen) > 0 ? 'Finish the Queen first' : undefined) : prodUnitType[seed] > 0 ? 'Finish the research first' : undefined),
      action: { kind: 'command', command: CommandType.BuildingUpgrade, data: larger, actors: [seed] },
    });
  }
  if (group.type === BuildingType.CommandCenter) {
    const site = finished.find((eid) => upgradingTo[eid] === 0 && prodUnitType[eid] === 0) ?? finished.find((eid) => upgradingTo[eid] === 0);
    if (site !== undefined) {
      for (const [slot, letter, next] of [[3, 'B', BuildingType.OrbitalCommand], [4, 'P', BuildingType.PlanetaryFortress]] as const) {
        const to = BUILDING_DEFS[next]!;
        card.push({
          slot, ids: [BUILDING_IDS[next]!], key: key(letter), label: `Upgrade to ${to.name}`, icon: { kind: 'building', type: next }, minerals: to.costMinerals, gas: to.costGas, time: to.buildTime,
          locked: requirement(ctx, to.requires) ?? (prodUnitType[site] > 0 ? 'Finish training first' : undefined),
          action: { kind: 'command', command: CommandType.BuildingUpgrade, data: next, actors: [site] },
        });
      }
    }
  }
  if (group.type === BuildingType.OrbitalCommand) {
    for (const [slot, letter, label, name, target] of ORBITAL_CALLS) {
      card.push({ slot, key: key(letter), label, icon: glyph(name), energy: ORBITAL_CALL_COST, ...state(ctx, finished, TARGET_COMMANDS[target]), action: { kind: 'target', target } });
    }
  }

  ((group.type === BuildingType.TechLab ? LAB_RESEARCH[group.host ?? 0] : RESEARCH[group.type]) ?? []).forEach(([upgrade, letter, slot], i) => {
    const button = researchButton(ctx, ready, upgrade, letter, slot ?? i);
    if (button) card.push(button);
  });
  if (group.type === BuildingType.Barracks || group.type === BuildingType.Factory || group.type === BuildingType.Starport) {
    const bare = finished.find((eid) => addonType[eid] === AddonType.None && addonPending[eid] === AddonType.None && prodUnitType[eid] === 0)
      ?? finished.find((eid) => addonType[eid] === AddonType.None && addonPending[eid] === AddonType.None);
    if (bare !== undefined) {
      for (const [addon, letter, slot] of [[AddonType.TechLab, 'X', 10], [AddonType.Reactor, 'C', 11]] as const) {
        const info = ADDON_DEFS[addon];
        card.push({
          slot, ids: [(addon === AddonType.TechLab ? LAB_IDS : REACTOR_IDS)[group.type]!], key: key(letter), label: `Build ${info.name}`, icon: glyph(addon === AddonType.TechLab ? 'techlab' : 'reactor'),
          minerals: info.minerals, gas: info.gas, time: info.time, action: { kind: 'command', command: CommandType.Addon, data: addon, actors: [bare] },
        });
      }
    }
  }
  if (group.type === BuildingType.CreepTumor) {
    const spent = finished.every((eid) => tumorReadyAt[eid] === 0);
    const growing = !spent && ctx.gameTime !== undefined && finished.every((eid) => tumorReadyAt[eid] === 0 || tumorReadyAt[eid] > ctx.gameTime!);
    if (!spent) card.push({ slot: 10, key: key('C'), label: 'Creep Tumor', icon: glyph('tumor'), locked: growing ? 'Still taking root' : undefined, cooldown: state(ctx, finished, CommandType.PlantTumor).cooldown, action: { kind: 'target', target: 'tumor' } });
  }
  if (group.type === BuildingType.Bunker) {
    const garrison: number[] = [];
    for (let eid = 1; eid < ctx.world.nextEid; eid++) if (loadedInto[eid] > 0 && finished.includes(loadedInto[eid])) garrison.push(eid);
    const stimmed = garrison.filter((eid) => unitType[eid] === UnitType.Marine || unitType[eid] === UnitType.Marauder);
    if (stimmed.length > 0) {
      card.push({ slot: 10, key: key('T'), label: 'Use Stimpack', icon: glyph('stim'), locked: abilityLock(ctx, { building: false, type: UnitType.Marine, ids: [] }, UNIT_ABILITIES[UnitType.Marine]![0]), action: { kind: 'command', command: CommandType.Stim, actors: stimmed } });
    }
    card.push({ slot: 11, key: key('L'), label: 'Load', icon: glyph('load'), action: { kind: 'target', target: 'load' } });
    if (garrison.length > 0) card.push(
      { slot: 1, key: key('S'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: garrison } },
      { slot: 4, key: key('A'), label: 'Attack', text: 'Everyone inside who can reach it shoots at one target.', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } },
    );
    if (garrison.length > 0) card.push({ slot: 12, key: key('D'), label: 'Unload All', icon: glyph('unload'), action: { kind: 'command', command: CommandType.UnloadTransport, actors: finished } });
  }
  if (salvageable(group.type)) card.push({ slot: 13, key: key('R'), label: 'Salvage (75% back)', icon: glyph('salvage'), action: { kind: 'command', command: CommandType.Salvage, actors: finished } });
  if (group.type === BuildingType.SupplyDepot) {
    const lowered = depotLowered[finished[0]] === 1;
    card.push({ slot: 10, key: key('R'), label: lowered ? 'Raise' : 'Lower', icon: glyph(lowered ? 'unburrow' : 'burrow'), action: { kind: 'command', command: CommandType.DepotLower, actors: finished } });
  }
  const form = MOBILE_FORMS[group.type];
  if (form) {
    card.push({
      ...(form.air ? { slot: 13, key: key('L'), label: 'Lift Off', icon: glyph('liftoff') } : { slot: 11, key: key('R'), label: 'Uproot', icon: glyph('uproot'), ids: UPROOT_IDS[group.type] }),
      locked: finished.some((eid) => whyItStays(eid) === null) ? undefined : whyItStays(finished[0])!, action: { kind: 'command', command: CommandType.LeaveGround, actors: finished },
    });
  }
  card.push(...rallyButtons(group));
  if (busy) card.push(cancel);
  return card;
}

/** The selected Hatcheries, Lairs and Hives. Larvae are those of all of them, whichever is in front. */
const townHallIds = (ctx: CardContext): number[] => ctx.groups.filter((group) => group.building && !group.adrift && isHatchType(group.type)).flatMap((group) => group.ids);

function larvaCard(ctx: CardContext): CardButton[] {
  const first = ctx.groups.find((group) => group.building && isHatchType(group.type));
  if (!first) return [];
  // All three forms list what they make in the same order, so one button serves them all
  const hatcheries: Subgroup = { ...first, ids: townHallIds(ctx) };
  const units = BUILDING_DEFS[hatcheries.type]!.produces.filter((type) => type !== UnitType.Queen);
  return [
    ...units.map((type) => trainButton(ctx, hatcheries, type, slotOf(TRAIN_SLOTS, type))),
    { slot: 14, key: 'Escape', label: 'Back', icon: glyph('cancel'), action: { kind: 'cancel' } },
  ];
}

function buildCard(ctx: CardContext, page: 'build' | 'advanced'): CardButton[] {
  const card: CardButton[] = (BUILD_PAGES[page][ctx.owner] ?? []).map(([type, letter]) => {
    const def = BUILDING_DEFS[type]!;
    return {
      slot: slotOf(BUILD_SLOTS, type), ids: [BUILDING_IDS[type]!], key: key(letter), label: def.name, icon: { kind: 'building', type }, locked: requirement(ctx, def.requires),
      minerals: def.costMinerals, gas: def.costGas, time: def.buildTime, action: { kind: 'place', building: type },
    };
  });
  card.push({ slot: 14, key: 'Escape', label: 'Back', icon: glyph('cancel'), action: { kind: 'cancel' } });
  return card;
}

/** Units in their cocoons: nothing to do but wait, or to take it back. Those in the air can be sent about. */
function cocoonCard(group: Subgroup): CardButton[] {
  const cancel: CardButton = {
    slot: 14, key: 'Escape', label: 'Cancel', text: isEgg(group.ids[0]) ? 'Stop the egg. The larva and the full price come back.' : 'Stop the morph. The old unit comes back out, with 75% of the price.', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Cancel, actors: group.ids },
  };
  return isAir[group.ids[0]] === 1 ? [...orders(group.ids), cancel] : [cancel];
}

const orders = (everyone: number[]): CardButton[] => [
  { slot: 0, key: key('M'), label: 'Move', icon: glyph('move'), action: { kind: 'target', target: 'move' } },
  { slot: 1, key: key('S'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: everyone } },
  { slot: 2, key: key('H'), label: 'Hold Position', icon: glyph('hold'), action: { kind: 'command', command: CommandType.HoldPosition, actors: everyone } },
  { slot: 3, key: key('P'), label: 'Patrol', icon: glyph('patrol'), action: { kind: 'target', target: 'patrol' } },
  { slot: 4, key: key('A'), label: 'Attack', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } },
];

function unitCard(ctx: CardContext): CardButton[] {
  const units = ctx.groups.filter((group) => !group.building);
  const everyone = [...units, ...ctx.groups.filter((group) => group.adrift)].flatMap((group) => group.ids);
  // Whoever has dug in has no legs, and underground only Lurkers have a weapon (AbilArray of the sieged and burrowed units)
  const walks = everyone.some((eid) => !planted(eid));
  const fights = everyone.some(canFight);
  const card = orders(everyone).filter(({ slot }) => (slot === 4 ? fights : slot === 1 ? walks || fights : walks));
  const slots = new Set(card.map((button) => button.slot));
  const add = (button: CardButton): void => {
    let { slot } = button;
    if (slots.has(slot)) slot = [10, 11, 12, 13, 14, 5, 6, 7, 8, 9].find((free) => !slots.has(free)) ?? -1;
    if (slot < 0) return;
    slots.add(slot);
    card.push({ ...button, slot });
  };
  // As in StarCraft II, only the focused subgroup shows its own commands; Tab goes to the next.
  // Abilities of one AbilSetId (Stimpack, cloaking, burrowing) go to all others that have them
  const group = units[0];
  if (!group) return card;
  if (group.type === UnitType.SCV || group.type === UnitType.Drone || group.type === UnitType.MULE) {
    add({ slot: 5, key: key('G'), label: 'Gather', icon: glyph('gather'), action: { kind: 'target', target: 'gather' } });
    if (group.ids.some((eid) => workerCarrying[eid] > 0)) {
      add({ slot: 6, key: key('C'), label: 'Return Cargo', icon: glyph('return'), action: { kind: 'command', command: CommandType.ReturnCargo, actors: group.ids } });
    }
    if (ctx.allowBuilding !== false && group.type === (ctx.owner === Faction.Zerg ? UnitType.Drone : UnitType.SCV)) {
      add({ slot: 10, key: key('B'), label: 'Build Structure', icon: glyph('build'), action: { kind: 'page', page: 'build' } });
      add({ slot: 11, key: key('V'), label: 'Build Advanced Structure', icon: glyph('advanced'), action: { kind: 'page', page: 'advanced' } });
    }
    if (canRepair(group.ids[0])) add({ slot: 12, key: key('R'), label: 'Repair', icon: glyph('repair'), action: { kind: 'target', target: 'repair' }, autocast: autocastState(group.ids, Autocast.Repair) });
  }
  const channeling = group.ids.filter((eid) => castStage[eid] === CastStage.Channel && castTimes(castAbility[eid]).cancelable);
  if (channeling.length > 0) add({ slot: 14, key: 'Escape', label: 'Cancel', text: 'Let go of the spell.', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Stop, actors: channeling } });
  for (const ability of UNIT_ABILITIES[group.type] ?? []) {
    const actors = units.filter((other) => !other.cocoon && UNIT_ABILITIES[other.type]?.some((a) => a.label === ability.label && a.command === ability.command && a.data === ability.data)).flatMap((other) => other.ids);
    if (ability.command === CommandType.GenerateCreep && (ability.data === 1) === actors.every((eid) => creepGen[eid] === 1)) continue;
    add({
      slot: ability.slot, ids: ability.ids, key: key(ability.key), label: ability.label, icon: glyph(ability.glyph), locked: abilityLock(ctx, group, ability), energy: ability.target && ABILITY_ENERGY[ability.target],
      ...state(ctx, group.ids, ability.target ? TARGET_COMMANDS[ability.target] : ability.command!),
      action: ability.target ? { kind: 'target', target: ability.target } : { kind: 'command', command: ability.command!, data: ability.data, actors },
      ...(ability.auto ? { autocast: autocastState(actors, ability.auto) } : {}),
    });
  }
  for (const morph of mindHome[group.ids[0]] !== 0 ? [] : morphsOf(group.type)) {
    add({
      slot: morphSlot(morph.to), ids: [MORPH_IDS[morph.to] ?? ''], key: key(MORPH_KEYS[morph.to] ?? 'E'), label: `Morph to ${UNIT_DEFS[morph.to]!.name}`, icon: { kind: 'unit', type: morph.to }, locked: requirement(ctx, morph.requires),
      minerals: morph.minerals, gas: morph.gas, time: morph.time, action: { kind: 'command', command: CommandType.Morph, data: morph.to, actors: group.ids.filter((eid) => cargoCount[eid] === 0) },
    });
  }
  return card;
}

/** The switch of an ability that units can use by themselves, or nothing if none of them has one: Drones do not surface on their own. */
function autocastState(ids: readonly number[], ability: Autocast): CardButton['autocast'] {
  const actors = ids.filter((eid) => (autocastsOf(unitType[eid]) & ability) !== 0);
  return actors.length > 0 ? { ability, on: actors.every((eid) => autocasts(eid, ability)), actors } : undefined;
}

/** Whether a group could use an ability now, and how long it takes. Time stands still where there is none, as in the list of hotkeys. */
function state(ctx: CardContext, ids: readonly number[], command: CommandType): Pick<CardButton, 'tired' | 'cooldown'> {
  const { refusal, cooldown } = standing(ctx.world, ids, command, ctx.gameTime ?? Infinity);
  return { ...(refusal ? { tired: refusal } : {}), ...(cooldown !== undefined ? { cooldown } : {}) };
}

const ABILITY_ENERGY: Partial<Record<CommandTarget, number>> = {
  snipe: SNIPE_ENERGY_COST, emp: EMP_ENERGY_COST, inject: INJECT_LARVA_COST, transfuse: TRANSFUSE_ENERGY_COST, tumor: CREEP_TUMOR_COST, autoTurret: AUTO_TURRET.energy,
  matrix: INTERFERENCE.energy, antiArmor: ANTI_ARMOR.energy, fungal: FUNGAL_COST, neuralParasite: NEURAL_PARASITE_COST, abduct: 75, blindingCloud: BLINDING_CLOUD_COST, parasiticBomb: PARASITIC_BOMB_COST,
};

function describe({ action, icon, label }: CardButton): string | undefined {
  if (action.kind === 'command' && action.command === CommandType.Research) return UPGRADE_TEXT[action.data ?? -1];
  if (action.kind === 'command' && action.command === CommandType.Addon) return ADDON_TEXT[action.data ?? -1];
  if (icon.kind !== 'glyph') return (icon.kind === 'unit' ? UNIT_TEXT : BUILDING_TEXT)[icon.type];
  return label.startsWith('Select Larva') ? 'Choose what the larvae turn into.' : label.startsWith('Salvage') ? 'Tear the structure down and get most of its price back.' : ORDER_TEXT[label];
}

/** Aimed abilities that wait for research. */
const LOCKED_SPELLS: Partial<Record<CommandTarget, CommandType>> = { yamato: CommandType.Yamato, matrix: CommandType.InterferenceMatrix, neuralParasite: CommandType.NeuralParasite };

function abilityLock(ctx: CardContext, { type, ids }: Subgroup, ability: AbilityDef): string | undefined {
  if ((ability.target === 'load' || ability.target === 'unload') && ids.length > 0 && ids.every((eid) => mindHome[eid] !== 0)) return 'Not under Neural Parasite';
  if (ability.target === 'mineAttack' && ids.every((eid) => burrowed[eid] === 0)) return 'Activate the mine first';
  const command = ability.command ?? (ability.target && LOCKED_SPELLS[ability.target]);
  const missing = command === undefined ? null : requirement(ctx, abilityStructure(command, type, ability.data));
  if (missing || !ctx.resources) return missing ?? undefined;
  const upgrade = command === undefined ? null : abilityUpgrade(command, type, ability.data);
  return upgrade === null || ctx.resources.upgrades[upgrade] ? undefined : `Requires ${UPGRADE_NAMES[upgrade]} research`;
}

/** Buttons for the current selection. Hotkeys, clicks and the drawn card all come from here. */
export function commandCard(ctx: CardContext): CardButton[] {
  const card = cardButtons(ctx).map((raw) => ({ raw, button: withKeys(ctx, raw) }));
  // Where two buttons want one key, a key the player chose comes before a default. The other button falls back to a free key.
  const settled: CardButton[] = [];
  for (const { raw, button } of [...card].sort((a, b) => Number(b.button.custom) - Number(a.button.custom))) {
    button.text ??= describe(button);
    if (settled.some((other) => clash(other, button))) {
      button.keys = [...new Set([...button.keys!, raw.key])].filter((binding) => !settled.some((other) => other.keys!.includes(binding)));
      button.key = button.keys[0] ?? '';
    }
    settled.push(button);
  }
  return card.map(({ button }) => button);
}

const STANDARD = new Keymap();

/** StarCraft II's names for a button. */
export function sc2Ids(button: CardButton): readonly string[] {
  return button.ids ?? ORDER_IDS[button.label.replace(/ \(.*$/, '')] ?? [];
}

function withKeys(ctx: CardContext, button: CardButton): CardButton {
  const { keys, custom } = (ctx.keymap ?? STANDARD).cardKeys(sc2Ids(button), button.slot, button.key);
  return { ...button, keys, custom, key: keys[0] ?? '' };
}

const clash = (a: CardButton, b: CardButton): boolean => a.keys!.some((binding) => b.keys!.includes(binding)) && !arePair(sc2Ids(a), sc2Ids(b));

/** The button a key press means. Where the two halves of a mode switch share a key, the one with something to do. */
export function buttonFor(card: readonly CardButton[], press: KeyPress): { button: CardButton; exact: boolean } | null {
  for (const wanted of ['exact', 'queued'] as const) {
    const hits = card.filter((button) => (button.keys ?? [button.key]).some((binding) => matches(binding, press) === wanted));
    if (hits.length > 0) return { button: hits.find(hasEffect) ?? hits[0], exact: wanted === 'exact' };
  }
  return null;
}

/** Whether a mode switch would change any of its units. */
function hasEffect({ action }: CardButton): boolean {
  if (action.kind !== 'command' || action.data === undefined) return true;
  const into = action.data === 1;
  switch (action.command) {
    case CommandType.SiegeToggle: return action.actors.some((eid) => {
      const type = unitType[eid];
      const inForm = type === UnitType.Viking ? isAir[eid] === 1 : type === UnitType.Hellion ? hellbatMode[eid] === 1 : type === UnitType.Thor ? thorMode[eid] === 1 : siegeMode[eid] !== SiegeMode.Mobile;
      return inForm !== into;
    });
    case CommandType.Cloak: return action.actors.some((eid) => (cloaked[eid] === 1) !== into);
    case CommandType.GenerateCreep: return action.actors.some((eid) => (creepGen[eid] === 1) !== into);
    case CommandType.Burrow: case CommandType.BanelingBurrow: case CommandType.RoachBurrow: return action.actors.some((eid) => (burrowed[eid] === 1) !== into);
    default: return true;
  }
}

function cardButtons(ctx: CardContext): CardButton[] {
  if (ctx.groups.length === 0) return [];
  if (ctx.page === 'targeting') return [{ slot: 14, key: 'Escape', label: 'Cancel', icon: glyph('cancel'), action: { kind: 'cancel' } }];
  if (ctx.page === 'larva') return larvaCard(ctx);
  if (ctx.page === 'build' || ctx.page === 'advanced') return buildCard(ctx, ctx.page);
  if (ctx.groups[0].cocoon) return cocoonCard(ctx.groups[0]);
  if (ctx.groups[0].adrift) return roamingCard(ctx, ctx.groups[0]);
  return ctx.groups[0].building ? structureCard(ctx, ctx.groups[0]) : unitCard(ctx);
}

export interface HotkeySection { title: string; rows: Array<readonly [string, string]> }

/** Every faction hotkey, read from the same tables the command card uses. */
export function hotkeyReference(owner: Faction, keymap: Keymap = STANDARD): HotkeySection[] {
  const sections: HotkeySection[] = [];
  const add = (title: string, rows: Array<readonly [string, string]>): void => { if (rows.length > 0) sections.push({ title, rows }); };
  const show = (ids: readonly string[] | undefined, slot: number, letter: string): string =>
    keymap.cardKeys(ids ?? [], slot, key(letter)).keys.slice(0, 2).map(chordLabel).join(' or ') || 'No key';
  const order = (label: string, slot: number, letter: string): readonly [string, string] => [show(ORDER_IDS[label], slot, letter), label];
  // The two halves of a switch share a row while they share a key
  const pair = (on: readonly [string, string], off: readonly [string, string]): Array<readonly [string, string]> => on[0] === off[0] ? [[on[0], `${on[1]}, ${off[1]}`]] : [on, off];
  add('Orders', [
    order('Move', 0, 'M'), order('Stop', 1, 'S'), order('Hold Position', 2, 'H'), order('Patrol', 3, 'P'), order('Attack', 4, 'A'), order('Gather', 5, 'G'), order('Return Cargo', 6, 'C'),
    ...(owner === Faction.Terran ? [order('Repair', 12, 'R')] : []), order('Set Rally Point', 9, 'Y'), order('Cancel', 14, 'Escape'), ['Shift', 'Queue orders'],
  ]);
  const [opener, advanced] = [order('Build Structure', 10, 'B')[0], order('Build Advanced Structure', 11, 'V')[0]];
  for (const page of ['build', 'advanced'] as const) {
    add(page === 'build' ? 'Worker: build' : 'Worker: advanced', (BUILD_PAGES[page][owner] ?? []).map(([type, letter]) =>
      [`${page === 'build' ? opener : advanced}, ${show([BUILDING_IDS[type]!], slotOf(BUILD_SLOTS, type), letter)}`, BUILDING_DEFS[type]!.name]));
  }
  for (const def of Object.values(BUILDING_DEFS)) {
    if (!def || def.faction !== owner || def.type === BuildingType.Lair || def.type === BuildingType.Hive || def.type === BuildingType.GreaterSpire) continue;
    const hatchery = isHatchType(def.type);
    add(def.name, [
      ...def.produces.map((type): readonly [string, string] => {
        if (!hatchery || type === UnitType.Queen) return [show([TRAIN_IDS[type]!], slotOf(TRAIN_SLOTS, type), UNIT_KEYS[type]), UNIT_DEFS[type]!.name];
        return [`${order('Select Larva', 0, 'S')[0]}, ${show([TRAIN_IDS[type]!], slotOf(TRAIN_SLOTS, type), UNIT_KEYS[type])}`, UNIT_DEFS[type]!.name];
      }),
      ...(def.type === BuildingType.CommandCenter ? ([[BuildingType.OrbitalCommand, 3, 'B'], [BuildingType.PlanetaryFortress, 4, 'P']] as const).map(([type, slot, letter]): readonly [string, string] =>
        [show([BUILDING_IDS[type]!], slot, letter), `Upgrade to ${BUILDING_DEFS[type]!.name}`]) : []),
      ...[def.type, hatchery ? BuildingType.Lair : 0].flatMap((from) => MUTATE_KEYS[from] ? NEXT_FORMS[from]!.map((to): readonly [string, string] => [show([BUILDING_IDS[to]!], 10, MUTATE_KEYS[from]!), `Mutate into ${BUILDING_DEFS[to]!.name}`]) : []),
      ...(def.type === BuildingType.OrbitalCommand ? ORBITAL_CALLS.map(([slot, letter, label]) => order(label, slot, letter)) : []),
      ...(hatchery ? [order('Set Worker Rally Point', 8, 'G')] : []),
      ...(def.type === BuildingType.CreepTumor ? [order('Creep Tumor', 10, 'C')] : []),
      ...(def.type === BuildingType.Bunker ? [order('Use Stimpack', 10, 'T'), [show(BUNKER_RALLY, 9, 'Y'), 'Set Rally Point'] as const, order('Load', 11, 'L'), order('Unload All', 12, 'D')] : []),
      ...(salvageable(def.type) ? [order('Salvage', 13, 'R')] : []),
      ...(MOBILE_FORMS[def.type]?.air ? pair(order('Lift Off', 13, 'L'), order('Land', 13, 'L')) : []),
      ...(UPROOT_IDS[def.type] ? pair([show(UPROOT_IDS[def.type], 11, 'R'), 'Uproot'], [show(ROOT_IDS[def.type], 10, 'R'), 'Root']) : []),
      ...(LAB_RESEARCH[def.type] ? [[show([LAB_IDS[def.type]!], 10, 'X'), 'Tech Lab'], [show([REACTOR_IDS[def.type]!], 11, 'C'), 'Reactor']] as Array<readonly [string, string]> : []),
      ...(RESEARCH[def.type] ?? []).map(([upgrade, letter, slot], i): readonly [string, string] => [show(UPGRADE_IDS[upgrade], slot ?? i, letter), UPGRADE_NAMES[upgrade]]),
    ]);
    add(`Tech Lab of a ${def.name}`, (LAB_RESEARCH[def.type] ?? []).map(([upgrade, letter], i) => [show(UPGRADE_IDS[upgrade], i, letter), UPGRADE_NAMES[upgrade]]));
  }
  for (const def of Object.values(UNIT_DEFS)) {
    if (!def || def.faction !== owner) continue;
    add(def.name, [
      ...(UNIT_ABILITIES[def.type] ?? []).map((ability): readonly [string, string] => [show(ability.ids ?? ORDER_IDS[ability.label], ability.slot, ability.key), ability.label]),
      ...morphsOf(def.type).map((morph): readonly [string, string] => [show([MORPH_IDS[morph.to] ?? ''], morphSlot(morph.to), MORPH_KEYS[morph.to] ?? 'E'), `Morph to ${UNIT_DEFS[morph.to]!.name}`]),
    ]);
  }
  return sections;
}
