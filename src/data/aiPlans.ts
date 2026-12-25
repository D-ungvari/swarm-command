import { BuildingType, Difficulty, Faction, UnitType, UpgradeType } from '../constants';

/**
 * How the computer plays a match: an opening, and a style that takes over from it. Every match draws one of each
 * at random (see `choosePlan`), whatever was played before.
 */

export interface CompositionTarget {
  units: Array<{ type: UnitType; ratio: number; minCount?: number }>;
  targetArmySize: number;
}

type BuildOrderAction =
  | { kind: 'unit'; type: number; count?: number }
  | { kind: 'worker' }
  | { kind: 'overlord' }
  | { kind: 'queen' }
  | { kind: 'building'; type: number; colOffset: number; rowOffset: number }
  | { kind: 'attack' }
  /** The style takes over now, not only when the time for openings is up. */
  | { kind: 'over' }
  | { kind: 'expand' }
  | { kind: 'set_worker_cap'; count: number }
  | { kind: 'set_composition'; comp: CompositionTarget };

export interface BuildOrderStep {
  trigger: 'supply' | 'time' | 'unit_count' | 'worker_count' | 'building_done' | 'minerals_above' | 'always';
  triggerValue: number;
  triggerBuildingType?: number;
  action: BuildOrderAction;
  done: boolean;
  timeout?: number;
  startedAt?: number;
}

// 12-Pool Zergling Rush — all-in early aggression (~2:00 attack)
const ZERG_12_POOL_RUSH: BuildOrderStep[] = [
  // Opening: Pool-first, minimal eco
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 12, action: { kind: 'building', type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 13, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_worker_cap', count: 14 }, done: false },
  // Pool finishes → 6 Zerglings
  { trigger: 'time', triggerValue: 50, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  // Queen for defense/inject
  { trigger: 'supply', triggerValue: 16, action: { kind: 'queen' }, done: false, timeout: 30 },
  // Set rush composition and attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_composition', comp: {
    units: [{ type: UnitType.Zergling, ratio: 1.0 }],
    targetArmySize: 12,
  }}, done: false },
  { trigger: 'unit_count', triggerValue: 6, action: { kind: 'attack' }, done: false, timeout: 60 },
  // One more round of Zerglings, then catch up on Drones whether it worked or not
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 15 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'over' }, done: false },
];

// Ling-Bane Bust — break walls/bio at ~4:00
const ZERG_LING_BANE_BUST: BuildOrderStep[] = [
  // Standard opening: Hatch first
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 13, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 16, action: { kind: 'expand' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 17, action: { kind: 'building', type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 18, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 4, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 19, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 20, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 21, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_worker_cap', count: 24 }, done: false },
  // Mass Zerglings
  { trigger: 'supply', triggerValue: 24, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 28, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Morph Banelings
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Baneling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Baneling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Baneling, count: 2 }, done: false, timeout: 20 },
  // Set composition and bust
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_composition', comp: {
    units: [
      { type: UnitType.Zergling, ratio: 0.6, minCount: 8 },
      { type: UnitType.Baneling, ratio: 0.4, minCount: 4 },
    ],
    targetArmySize: 20,
  }}, done: false },
  { trigger: 'unit_count', triggerValue: 12, action: { kind: 'attack' }, done: false, timeout: 90 },
  // Continue production after attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false },
];

// Roach-Ravager Timing — bile siege positions at ~5:00-5:30
const ZERG_ROACH_RAVAGER_TIMING: BuildOrderStep[] = [
  // Standard opening
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 13, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 16, action: { kind: 'expand' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 17, action: { kind: 'building', type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 18, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 4, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 19, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 20, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 21, action: { kind: 'queen' }, done: false, timeout: 30 },
  // Roach Warren early
  { trigger: 'supply', triggerValue: 24, action: { kind: 'building', type: BuildingType.RoachWarren, colOffset: 5, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 26, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 7, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 28, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_worker_cap', count: 22 }, done: false },
  // Roach production
  { trigger: 'time', triggerValue: 120, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 25 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 25 },
  { trigger: 'supply', triggerValue: 36, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Ravagers
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Ravager, count: 2 }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Ravager, count: 2 }, done: false, timeout: 30 },
  // Set composition and attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_composition', comp: {
    units: [
      { type: UnitType.Roach, ratio: 0.65, minCount: 6 },
      { type: UnitType.Ravager, ratio: 0.35, minCount: 3 },
    ],
    targetArmySize: 26,
  }}, done: false },
  { trigger: 'unit_count', triggerValue: 8, action: { kind: 'attack' }, done: false, timeout: 90 },
  // Continue production
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false },
];

// Roach-Hydra Push — standard mid-game army (~6:30-7:00 attack)
const ZERG_ROACH_HYDRA_PUSH: BuildOrderStep[] = [
  // Standard opening
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 13, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 16, action: { kind: 'expand' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 17, action: { kind: 'building', type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 18, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 4, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 19, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 20, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 21, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 24, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  // Tech buildings
  { trigger: 'supply', triggerValue: 28, action: { kind: 'building', type: BuildingType.RoachWarren, colOffset: 5, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 30, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 7, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 32, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'time', triggerValue: 180, action: { kind: 'building', type: BuildingType.HydraliskDen, colOffset: 5, rowOffset: 5 }, done: false, timeout: 30 },
  // Worker and army ramp
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_worker_cap', count: 32 }, done: false },
  // Roach production
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 25 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 25 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 25 },
  { trigger: 'supply', triggerValue: 44, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Upgrade
  { trigger: 'time', triggerValue: 240, action: { kind: 'building', type: BuildingType.EvolutionChamber, colOffset: 0, rowOffset: 5 }, done: false, timeout: 30 },
  // Hydra production
  { trigger: 'time', triggerValue: 240, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false, timeout: 25 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false, timeout: 25 },
  { trigger: 'supply', triggerValue: 56, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 64, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Set composition and attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_composition', comp: {
    units: [
      { type: UnitType.Roach, ratio: 0.5, minCount: 6 },
      { type: UnitType.Hydralisk, ratio: 0.4, minCount: 4 },
      { type: UnitType.Zergling, ratio: 0.1, minCount: 2 },
    ],
    targetArmySize: 40,
  }}, done: false },
  { trigger: 'unit_count', triggerValue: 14, action: { kind: 'attack' }, done: false, timeout: 120 },
  // Continue production
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false },
];

// Macro Hatch First — greedy economy, massive late-game army (~8:00+ attack)
const ZERG_MACRO_HATCH_FIRST: BuildOrderStep[] = [
  // Greedy opening: Hatch before Pool
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 13, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 16, action: { kind: 'expand' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 18, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 4, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 17, action: { kind: 'building', type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 19, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 20, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 21, action: { kind: 'queen' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 24, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 28, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // 3rd base
  { trigger: 'supply', triggerValue: 30, action: { kind: 'expand' }, done: false, timeout: 45 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_worker_cap', count: 44 }, done: false },
  // More workers to saturate 3 bases
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'worker' }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 36, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Tech up
  { trigger: 'time', triggerValue: 180, action: { kind: 'building', type: BuildingType.RoachWarren, colOffset: 5, rowOffset: 0 }, done: false, timeout: 30 },
  { trigger: 'time', triggerValue: 200, action: { kind: 'building', type: BuildingType.Extractor, colOffset: 7, rowOffset: -3 }, done: false, timeout: 30 },
  { trigger: 'time', triggerValue: 210, action: { kind: 'building', type: BuildingType.EvolutionChamber, colOffset: 0, rowOffset: 5 }, done: false, timeout: 30 },
  { trigger: 'time', triggerValue: 230, action: { kind: 'building', type: BuildingType.HydraliskDen, colOffset: 5, rowOffset: 5 }, done: false, timeout: 30 },
  // Army production
  { trigger: 'supply', triggerValue: 44, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false, timeout: 20 },
  { trigger: 'supply', triggerValue: 56, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Roach, count: 2 }, done: false, timeout: 20 },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Mutalisk, count: 2 }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 64, action: { kind: 'overlord' }, done: false, timeout: 30 },
  { trigger: 'supply', triggerValue: 72, action: { kind: 'overlord' }, done: false, timeout: 30 },
  // Set late-game composition and attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'set_composition', comp: {
    units: [
      { type: UnitType.Roach, ratio: 0.3, minCount: 6 },
      { type: UnitType.Hydralisk, ratio: 0.3, minCount: 6 },
      { type: UnitType.Mutalisk, ratio: 0.2, minCount: 2 },
      { type: UnitType.Zergling, ratio: 0.2, minCount: 4 },
    ],
    targetArmySize: 60,
  }}, done: false },
  { trigger: 'unit_count', triggerValue: 20, action: { kind: 'attack' }, done: false, timeout: 150 },
  // Continue macro
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Hydralisk, count: 2 }, done: false },
];

// ─────────────────────────────────────────
// Schedules: when each structure is due, in seconds
// ─────────────────────────────────────────
export interface DueBuilding { minTime: number; type: BuildingType; colOffset: number; rowOffset: number }

/** Where a structure is looked for first, from the main hall. */
const PLACES: Partial<Record<BuildingType, readonly [number, number]>> = {
  [BuildingType.SpawningPool]: [-4, 0], [BuildingType.Extractor]: [4, -3], [BuildingType.RoachWarren]: [5, 0], [BuildingType.EvolutionChamber]: [0, 5],
  [BuildingType.HydraliskDen]: [5, 5], [BuildingType.BanelingNest]: [-3, 3], [BuildingType.Spire]: [-5, 5], [BuildingType.InfestationPit]: [-5, -3],
  [BuildingType.UltraliskCavern]: [-6, 4], [BuildingType.LurkerDen]: [7, 3], [BuildingType.SporeCrawler]: [0, -3],
  [BuildingType.Refinery]: [4, -3], [BuildingType.Barracks]: [-5, 0], [BuildingType.Factory]: [5, 3], [BuildingType.Starport]: [-5, 3],
  [BuildingType.Armory]: [5, -5], [BuildingType.EngineeringBay]: [0, -5], [BuildingType.GhostAcademy]: [-5, -5], [BuildingType.FusionCore]: [0, 5],
};
type Times = Partial<Record<BuildingType, readonly number[]>>;

function schedule(...times: Times[]): DueBuilding[] {
  const merged: Times = Object.assign({}, ...times);
  return Object.entries(merged).flatMap(([type, due]) => {
    const [col, row] = PLACES[+type as BuildingType]!;
    // A second one of a kind goes a little further out
    return due!.map((minTime, i) => ({ minTime, type: +type as BuildingType, colOffset: col + Math.sign(col) * i * 3, rowOffset: row + Math.sign(row) * i * 2 }));
  }).sort((a, b) => a.minTime - b.minTime);
}

const ZERG_BASICS: Times = {
  [BuildingType.SpawningPool]: [0], [BuildingType.Extractor]: [30], [BuildingType.EvolutionChamber]: [270, 360], [BuildingType.SporeCrawler]: [420],
  [BuildingType.InfestationPit]: [380], [BuildingType.UltraliskCavern]: [480],
};
const TERRAN_BASICS: Times = {
  [BuildingType.Refinery]: [35, 170], [BuildingType.Barracks]: [20, 300], [BuildingType.Factory]: [110], [BuildingType.Starport]: [180],
  [BuildingType.EngineeringBay]: [280], [BuildingType.Armory]: [330], [BuildingType.GhostAcademy]: [600], [BuildingType.FusionCore]: [700],
};

// ─────────────────────────────────────────
// Styles: the army after the opening
// ─────────────────────────────────────────
export type Share = readonly [UnitType, number];

export interface Style {
  readonly id: string;
  readonly name: string;
  readonly schedule: readonly DueBuilding[];
  /** What the army is made of: shares of its price for Zerg, of its supply for Terran. Units without their tech are left out. */
  readonly army: readonly Share[];
  /** Below 1 the first attacks come earlier and smaller, above 1 later and larger. */
  readonly patience: number;
  /** Who slips past the army into the mineral lines, and how many of them. */
  readonly raiders?: readonly [UnitType, number];
  /** Terran: what money that is left over builds more of. */
  readonly production?: BuildingType;
  /** Research with the time from which it is worth the money. */
  readonly research: ReadonlyArray<readonly [UpgradeType, number]>;
}

/** For everybody with Roaches: they dig in to heal, and crawl away under the ground. */
const ROACHES: Style['research'] = [[UpgradeType.Burrow, 300], [UpgradeType.TunnelingClaws, 420]];
const LINGS: Style['research'] = [
  [UpgradeType.MetabolicBoost, 90], [UpgradeType.ZergMelee, 280], [UpgradeType.ZergCarapace, 390], [UpgradeType.AdrenalGlands, 480],
  [UpgradeType.GroovedSpines, 480], [UpgradeType.MuscularAugments, 520],
  [UpgradeType.CentrifugalHooks, 360], [UpgradeType.GlialReconstitution, 450], ...ROACHES, [UpgradeType.PneumatizedCarapace, 440], [UpgradeType.ChitinousPlating, 540], [UpgradeType.FlyerAttacks, 560], [UpgradeType.AnabolicSynthesis, 640],
];
const HYDRAS: Style['research'] = [
  [UpgradeType.MetabolicBoost, 90], [UpgradeType.GroovedSpines, 270], [UpgradeType.MuscularAugments, 330], [UpgradeType.ZergRanged, 280],
  [UpgradeType.ZergCarapace, 390], [UpgradeType.AdrenalGlands, 480], [UpgradeType.ZergMelee, 480],
  [UpgradeType.GlialReconstitution, 340], ...ROACHES, [UpgradeType.PneumatizedCarapace, 440], [UpgradeType.SeismicSpines, 640], [UpgradeType.AdaptiveTalons, 720], [UpgradeType.ChitinousPlating, 660],
];
const BIO: Style['research'] = [
  [UpgradeType.HiSecTracking, 420],
  [UpgradeType.StimPack, 150], [UpgradeType.CombatShield, 220], [UpgradeType.ConcussiveShells, 330],
  [UpgradeType.InfantryWeapons, 280], [UpgradeType.InfantryArmor, 420], [UpgradeType.VehicleWeapons, 480],
];
const MINES: Style['research'] = [...BIO, [UpgradeType.DrillingClaws, 540], [UpgradeType.PersonalCloaking, 660]];
const MACHINES: Style['research'] = [
  [UpgradeType.VehicleWeapons, 260], [UpgradeType.VehicleArmor, 330], [UpgradeType.CombatShield, 400], [UpgradeType.StimPack, 460], [UpgradeType.InfernalPreIgniter, 360],
  [UpgradeType.MagFieldAccelerator, 380], [UpgradeType.HiSecTracking, 420],
];
/** Banshees and Battlecruisers. Yamato is left out while the computer does not fire it. */
const SHIPS: Style['research'] = [
  [UpgradeType.BansheeCloak, 230], [UpgradeType.HyperflightRotors, 260], [UpgradeType.ShipWeapons, 300], [UpgradeType.VehicleArmor, 360], [UpgradeType.CombatShield, 420], [UpgradeType.StimPack, 480], [UpgradeType.HiSecTracking, 480],
];

/** Research that only pays with these units or structures of one's own, or against flyers seen of so much worth. Other research needs nothing but its time. */
export interface Occasion { readonly units?: readonly [UnitType, number]; readonly structures?: readonly [BuildingType, number]; readonly flyers?: number }
export const RESEARCH_OCCASIONS: Partial<Record<UpgradeType, Occasion>> = {
  [UpgradeType.Burrow]: { units: [UnitType.Roach, 6] }, [UpgradeType.TunnelingClaws]: { units: [UnitType.Roach, 6] },
  [UpgradeType.BansheeCloak]: { units: [UnitType.Banshee, 1] }, [UpgradeType.PersonalCloaking]: { units: [UnitType.Ghost, 2] },
  [UpgradeType.MagFieldAccelerator]: { units: [UnitType.Cyclone, 2] },
  [UpgradeType.HiSecTracking]: { structures: [BuildingType.MissileTurret, 2], flyers: 300 },
};

const ROACH_HYDRA: Style = {
  id: 'roach-hydra', name: 'Roach and Hydralisk', patience: 1, research: HYDRAS,
  schedule: schedule(ZERG_BASICS, { [BuildingType.RoachWarren]: [220], [BuildingType.HydraliskDen]: [240], [BuildingType.BanelingNest]: [300], [BuildingType.Spire]: [600] }),
  army: [[UnitType.Roach, 0.6], [UnitType.Hydralisk, 0.45], [UnitType.Ravager, 0.05], [UnitType.Zergling, 0.1], [UnitType.Ultralisk, 0.4]],
};
const ROACH_RAVAGER: Style = {
  id: 'roach-ravager', name: 'Roach and Ravager', patience: 0.8, research: HYDRAS,
  schedule: schedule(ZERG_BASICS, { [BuildingType.RoachWarren]: [170], [BuildingType.HydraliskDen]: [360], [BuildingType.Spire]: [600] }),
  army: [[UnitType.Roach, 0.65], [UnitType.Ravager, 0.25], [UnitType.Hydralisk, 0.2], [UnitType.Zergling, 0.1], [UnitType.Ultralisk, 0.3], [UnitType.Corruptor, 0.1], [UnitType.BroodLord, 0.25]],
};
const LING_BANE_MUTA: Style = {
  id: 'ling-bane-muta', name: 'Zergling, Baneling and Mutalisk', patience: 1, research: LINGS, raiders: [UnitType.Mutalisk, 6],
  schedule: schedule(ZERG_BASICS, { [BuildingType.BanelingNest]: [200], [BuildingType.Spire]: [245], [BuildingType.RoachWarren]: [330], [BuildingType.HydraliskDen]: [520] }),
  army: [[UnitType.Zergling, 0.35], [UnitType.Baneling, 0.15], [UnitType.Mutalisk, 0.35], [UnitType.Roach, 0.15], [UnitType.Hydralisk, 0.2], [UnitType.Ultralisk, 0.25], [UnitType.Corruptor, 0.1], [UnitType.BroodLord, 0.3]],
};
const HYDRA_LURKER: Style = {
  id: 'hydra-lurker', name: 'Hydralisk and Lurker', patience: 1.15, research: HYDRAS,
  schedule: schedule(ZERG_BASICS, { [BuildingType.RoachWarren]: [250], [BuildingType.HydraliskDen]: [240], [BuildingType.LurkerDen]: [320], [BuildingType.Spire]: [660] }),
  army: [[UnitType.Hydralisk, 0.45], [UnitType.Lurker, 0.3], [UnitType.Roach, 0.35], [UnitType.Zergling, 0.15], [UnitType.Ultralisk, 0.2], [UnitType.Corruptor, 0.1], [UnitType.BroodLord, 0.3]],
};
const LING_ULTRA: Style = {
  id: 'ling-ultra', name: 'Zergling, Roach and fast Ultralisks', patience: 1.25, research: LINGS,
  schedule: schedule(ZERG_BASICS, { [BuildingType.RoachWarren]: [220], [BuildingType.BanelingNest]: [330], [BuildingType.InfestationPit]: [270], [BuildingType.UltraliskCavern]: [400], [BuildingType.HydraliskDen]: [420] }),
  army: [[UnitType.Ultralisk, 0.6], [UnitType.Roach, 0.5], [UnitType.Zergling, 0.3], [UnitType.Baneling, 0.08], [UnitType.Hydralisk, 0.25]],
};

const BIO_TANK: Style = {
  id: 'bio-tank', name: 'Marines, Medivacs and Siege Tanks', patience: 1, research: BIO, production: BuildingType.Barracks,
  schedule: schedule(TERRAN_BASICS),
  army: [[UnitType.SiegeTank, 0.3], [UnitType.Medivac, 0.13], [UnitType.Marauder, 0.28], [UnitType.Liberator, 0.1], [UnitType.Raven, 0.03]],
};
const BIO_MINE: Style = {
  id: 'bio-mine', name: 'Marines, Medivacs and Widow Mines', patience: 0.9, research: MINES, production: BuildingType.Barracks, raiders: [UnitType.Hellion, 4],
  schedule: schedule(TERRAN_BASICS, { [BuildingType.Barracks]: [20, 240], [BuildingType.EngineeringBay]: [240] }),
  army: [[UnitType.WidowMine, 0.18], [UnitType.Hellion, 0.08], [UnitType.Medivac, 0.18], [UnitType.Marauder, 0.18], [UnitType.Ghost, 0.06]],
};
const MECH: Style = {
  id: 'mech', name: 'Tanks, Hellions and Thors', patience: 1.7, research: MACHINES, production: BuildingType.Factory, raiders: [UnitType.Hellion, 4],
  schedule: schedule(TERRAN_BASICS, { [BuildingType.Refinery]: [35, 90], [BuildingType.Barracks]: [20], [BuildingType.Factory]: [80, 170, 280], [BuildingType.Armory]: [270, 480], [BuildingType.Starport]: [230], [BuildingType.EngineeringBay]: [360] }),
  army: [[UnitType.SiegeTank, 0.42], [UnitType.Thor, 0.2], [UnitType.Cyclone, 0.15], [UnitType.Hellion, 0.12], [UnitType.Viking, 0.06], [UnitType.Raven, 0.04]],
};
const SKY: Style = {
  id: 'sky', name: 'Banshees, Liberators and Battlecruisers', patience: 1.2, research: SHIPS, production: BuildingType.Starport, raiders: [UnitType.Banshee, 2],
  schedule: schedule(TERRAN_BASICS, { [BuildingType.Refinery]: [35, 90], [BuildingType.Starport]: [150, 270], [BuildingType.FusionCore]: [390], [BuildingType.Armory]: [300] }),
  army: [[UnitType.Banshee, 0.2], [UnitType.Liberator, 0.22], [UnitType.Viking, 0.08], [UnitType.Battlecruiser, 0.3], [UnitType.SiegeTank, 0.14], [UnitType.Raven, 0.04]],
};

// ─────────────────────────────────────────
// Openings
// ─────────────────────────────────────────
export interface Opening {
  readonly id: string;
  readonly name: string;
  /** One line for the start screen. */
  readonly note: string;
  readonly owner: Faction;
  /** The easiest level that plays it; Easy leaves the rushes out. */
  readonly from: Difficulty;
  readonly steps: readonly BuildOrderStep[];
  readonly styles: readonly Style[];
  /** Times of further bases, in seconds, where they differ from the usual. */
  readonly bases?: readonly number[];
  /** Structures due earlier than the style has them. */
  readonly extra?: readonly DueBuilding[];
  /** How large the first attack is, compared with the style's own. */
  readonly haste?: number;
  /** Price of the army that is enough for the planned attack of the opening. */
  readonly strike?: number;
}

const train = (type: UnitType, supply: number): BuildOrderStep => ({ trigger: 'supply', triggerValue: supply, action: { kind: 'unit', type }, done: false, timeout: 40 });

/** A second Hatchery before the Spawning Pool. */
const HATCH_FIRST = schedule({ [BuildingType.SpawningPool]: [48], [BuildingType.Extractor]: [58] });

export const OPENINGS: readonly Opening[] = [
  { id: '12-pool', name: '12 Pool', note: 'Zerglings at your door before three minutes', owner: Faction.Zerg, from: Difficulty.Normal, steps: ZERG_12_POOL_RUSH, styles: [ROACH_HYDRA, ROACH_RAVAGER, LING_BANE_MUTA], bases: [75, 200, 340], strike: 140 },
  { id: 'baneling-bust', name: 'Baneling Bust', note: 'Banelings roll into the front line around four minutes', owner: Faction.Zerg, from: Difficulty.Normal, steps: ZERG_LING_BANE_BUST, styles: [LING_BANE_MUTA, LING_ULTRA, ROACH_HYDRA], extra: HATCH_FIRST },
  { id: 'ravager-timing', name: 'Ravager Timing', note: 'Roaches and Ravagers push off one tight timing', owner: Faction.Zerg, from: Difficulty.Easy, steps: ZERG_ROACH_RAVAGER_TIMING, styles: [ROACH_RAVAGER, ROACH_HYDRA, HYDRA_LURKER], extra: HATCH_FIRST },
  { id: 'two-base', name: 'Two-Base Roach', note: 'A solid Roach army from two bases', owner: Faction.Zerg, from: Difficulty.Easy, steps: ZERG_ROACH_HYDRA_PUSH, styles: [ROACH_HYDRA, HYDRA_LURKER, ROACH_RAVAGER], extra: HATCH_FIRST },
  { id: 'three-hatch', name: 'Three Hatcheries', note: 'Quick bases and Drones, a big army later', owner: Faction.Zerg, from: Difficulty.Easy, steps: ZERG_MACRO_HATCH_FIRST, styles: [LING_ULTRA, LING_BANE_MUTA, HYDRA_LURKER, ROACH_HYDRA], bases: [30, 140, 330], extra: HATCH_FIRST },
  { id: 'reaper-expand', name: 'Reaper Expand', note: 'One Reaper, a base, then a steady build-up', owner: Faction.Terran, from: Difficulty.Easy, steps: [train(UnitType.Reaper, 14), train(UnitType.Marine, 16), train(UnitType.Marine, 18)], styles: [BIO_TANK, BIO_MINE, MECH, SKY] },
  { id: 'three-rax', name: 'Three Barracks', note: 'Early pressure from three Barracks', owner: Faction.Terran, from: Difficulty.Normal, steps: [train(UnitType.Marine, 14), train(UnitType.Marine, 15), train(UnitType.Marauder, 18), { trigger: 'supply', triggerValue: 30, action: { kind: 'attack' }, done: false }], strike: 600, styles: [BIO_TANK, BIO_MINE], bases: [130, 300, 460], extra: schedule({ [BuildingType.Barracks]: [20, 55, 95] }), haste: 0.75 },
  { id: 'hellion-expand', name: 'Hellion Expand', note: 'Hellions hold the map and hunt workers', owner: Faction.Terran, from: Difficulty.Easy, steps: [train(UnitType.Marine, 15), train(UnitType.Hellion, 18), train(UnitType.Hellion, 20), train(UnitType.Hellion, 22)], styles: [MECH, BIO_MINE], extra: schedule({ [BuildingType.Factory]: [75] }) },
  { id: 'banshee', name: 'One-Base Banshee', note: 'Flyers in the mineral line from one base', owner: Faction.Terran, from: Difficulty.Normal, steps: [train(UnitType.Marine, 15), train(UnitType.Marine, 17), train(UnitType.Banshee, 20), train(UnitType.Banshee, 24)], styles: [SKY, BIO_TANK], bases: [95, 270, 440], extra: schedule({ [BuildingType.Refinery]: [30, 60], [BuildingType.Factory]: [75], [BuildingType.Starport]: [125] }) },
  { id: 'command-first', name: 'CC First', note: 'Greedy economy, thin early on', owner: Faction.Terran, from: Difficulty.Easy, steps: [train(UnitType.Marine, 18), train(UnitType.Marine, 20)], styles: [BIO_TANK, MECH, SKY], bases: [15, 200, 380], haste: 1.15 },
];

export interface Plan { readonly opening: Opening; readonly style: Style; readonly schedule: readonly DueBuilding[] }

export const planId = ({ opening, style }: Plan): string => `${opening.id}/${style.id}`;
export const planName = ({ opening, style }: Plan): string => `${opening.name} into ${style.name}`;

function plan(opening: Opening, style: Style): Plan {
  if (!opening.extra) return { opening, style, schedule: style.schedule };
  // What the opening brings forward takes the place of the style's first ones of the same kind
  const early = new Map<BuildingType, number>();
  for (const { type } of opening.extra) early.set(type, (early.get(type) ?? 0) + 1);
  const rest = style.schedule.filter(({ type }) => { const left = early.get(type) ?? 0; if (left > 0) early.set(type, left - 1); return left === 0; });
  return { opening, style, schedule: [...opening.extra, ...rest].sort((a, b) => a.minTime - b.minTime) };
}

/** The styles a player can pick: those of one opening, or all of the race. */
export function stylesOf(owner: Faction, opening = ''): Style[] {
  return [...new Set(OPENINGS.filter((one) => one.owner === owner && (opening === '' || one.id === opening)).flatMap((one) => one.styles))];
}

/**
 * Draw a plan with two numbers from 0 up to 1. Every opening is as likely as the others, and so is every style that
 * suits it. `wish` is what was picked by hand, as opening/style; either may be empty and is then left to chance.
 */
export function choosePlan(owner: Faction, difficulty: Difficulty, a: number, b: number, wish = ''): Plan {
  const [first, then = ''] = wish.split('/');
  const known = OPENINGS.filter((one) => one.owner === owner);
  const leadsThere = known.filter((one) => then === '' || one.styles.some((style) => style.id === then));
  const usual = (leadsThere.length > 0 ? leadsThere : known).filter((one) => one.from <= difficulty);
  const opening = known.find((one) => one.id === first) ?? usual[Math.floor(a * usual.length)];
  return plan(opening, opening.styles.find((one) => one.id === then) ?? opening.styles[Math.floor(b * opening.styles.length)]);
}
