import { applyStim, toggleSiegeMode } from './CommandSystem';
import { canStartResearch, getUpgradeCost, startResearch } from './UpgradeSystem';
import { buildProgress, siegeMode, stimEndTime } from '../ecs/components';
import { SiegeMode } from '../constants';
import { deployZone, dropAutoTurret, leaveZone, setBurrow, spawnLocusts } from './SpecialistSystem';
import { burrowed, isAir, zoneState } from '../ecs/components';
import { board, isBunker } from './CargoSystem';
import { isTumor, plantTumor, tumorReady, tumorSpot } from './CreepTumorSystem';
import { cargoCapacity, cargoCount, loadedInto, prodUnitType } from '../ecs/components';
import { CREEP_TUMOR_COST } from '../constants';
import { calldownMule, isMule } from './OrbitalSystem';
import { type World, entityExists, hasComponents } from '../ecs/world';
import { registerEntityLifecycleCleanup } from '../ecs/EntityLifecycle';
import {
  POSITION, BUILDING, HEALTH, UNIT_TYPE, ATTACK, WORKER,
  posX, posY, faction, hpCurrent, hpMax, commandMode, unitType,
  buildingType, buildState, targetEntity,
  setPath, movePathIndex,
  energy, injectTimer, atkDamage, atkRange, atkCooldown, atkLastTime,
  addonPending, vanished, upgradingTo, upgradeProgress, upgradeTimeTotal,
  larvaCount, 
  workerState, workerTargetEid, workerBaseX, workerBaseY,
  resourceRemaining,
  addonType,
  morphTarget, morphProgress, morphTimeTotal,
  velX, velY,
} from '../ecs/components';
import { findNearbyMinerals, findNearestMineral, hasCompletedBuilding } from '../ecs/queries';
import {
  Faction, UnitType, CommandMode, MAX_ENTITIES, TILE_SIZE, 
  BuildingType, BuildState,
  MAP_COLS, MAP_ROWS, UpgradeType,
  Difficulty, DIFFICULTY_CONFIGS,
  INJECT_LARVA_COST, INJECT_LARVA_TIME,
  WorkerState, AddonType, isHatchType, MORPH_DEFS, TECHLAB_UNITS, isCommandCenter, isTownHall, ORBITAL_CALL_COST,
} from '../constants';
import { findPath } from '../map/Pathfinder';
import { spatialHash } from '../ecs/SpatialHash';
import {
  worldToTile, tileToWorld, findNearestWalkableTile, isBuildable, isNearResource, snapToGeyser,
  playerStart, enemyStart, expansionSites, type MapData,
} from '../map/MapData';
import type { TilePos } from '../map/layouts';
import type { PlayerResources } from '../types';
import { productionOrder, UNIT_TECH } from '../data/techTree';
import { addUnitsInProduction, enqueueProduction, hasLarvaFor, hasQueueRoom, hasSupplyFor, queuedCount, SUPPLY_CAP, supplyInProduction } from './ProductionQueue';
import { assignBuilder, startAddon } from './Construction';
import { cancelWorkerActivity, resolveOrderRelationship } from '../simulation/OrderTransitions';
import { UNIT_DEFS } from '../data/units';
import { BUILDING_DEFS } from '../data/buildings';
import { rng } from '../utils/SeededRng';

// ─────────────────────────────────────────
// Build Order types
// ─────────────────────────────────────────
interface CompositionTarget {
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
  | { kind: 'expand' }
  | { kind: 'set_worker_cap'; count: number }
  | { kind: 'set_composition'; comp: CompositionTarget };

interface BuildOrderStep {
  trigger: 'supply' | 'time' | 'unit_count' | 'worker_count' | 'building_done' | 'minerals_above' | 'always';
  triggerValue: number;
  triggerBuildingType?: number;
  action: BuildOrderAction;
  done: boolean;
  timeout?: number;
  startedAt?: number;
}

// ─────────────────────────────────────────
// Predefined Zerg Build Orders (5 SC2-style profiles)
// ─────────────────────────────────────────

// Profile 1: 12-Pool Zergling Rush — all-in early aggression (~2:00 attack)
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
  // Continue ling production after initial attack
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Zergling, count: 2 }, done: false },
];

// Profile 2: Ling-Bane Bust — break walls/bio at ~4:00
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

// Profile 3: Roach-Ravager Timing — bile siege positions at ~5:00-5:30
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

// Profile 4: Roach-Hydra Push — standard mid-game army (~6:30-7:00 attack)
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

// Profile 5: Macro Hatch First — greedy economy, massive late-game army (~8:00+ attack)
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
// Predefined Terran Build Orders
// ─────────────────────────────────────────
const TERRAN_BIO: BuildOrderStep[] = [
  { trigger: 'supply', triggerValue: 10, action: { kind: 'unit', type: UnitType.Marine }, done: false },
  { trigger: 'supply', triggerValue: 14, action: { kind: 'unit', type: UnitType.Marine }, done: false },
  { trigger: 'supply', triggerValue: 18, action: { kind: 'unit', type: UnitType.Marauder }, done: false },
  { trigger: 'time', triggerValue: 240, action: { kind: 'attack' }, done: false },
  { trigger: 'always', triggerValue: 0, action: { kind: 'unit', type: UnitType.Marine }, done: false },
];

// ─────────────────────────────────────────
// Build Order State
// ─────────────────────────────────────────

type SpawnFn = (type: number, fac: number, x: number, y: number) => number;
type SpawnBuildingFn = (type: number, fac: number, col: number, row: number) => number;

// ─────────────────────────────────────────
// Fair-play production: queue units through buildings
// ─────────────────────────────────────────
function aiQueueUnit(
  world: World,
  uType: number,
  resources: Record<number, PlayerResources>,
): boolean {
  const res = resources[brain.currentAIFaction];
  if (!res) return false;

  const uDef = UNIT_DEFS[uType];
  if (!uDef) return false;
  const tech = UNIT_TECH[uType];
  if (tech !== undefined && !hasCompletedBuilding(world, brain.currentAIFaction, tech)) return false;

  // Check resources
  const order = productionOrder(uType);
  if (res.minerals < order.minerals || res.gas < order.gas) return false;
  if (!hasSupplyFor(world, brain.currentAIFaction, res, uType)) return false;

  // Morph units (Baneling, Ravager, Lurker): find a source unit and morph it
  const morphDef = MORPH_DEFS.find(d => d.to === uType);
  if (morphDef) {
    // Check morph cost (morph cost replaces unit cost)
    if (res.minerals < morphDef.minerals || res.gas < morphDef.gas) return false;
    // Find a source unit that isn't already morphing
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (unitType[eid] !== morphDef.from) continue;
      if (hpCurrent[eid] <= 0) continue;
      if (morphTarget[eid] !== 0) continue;
      // Begin morph
      res.minerals -= morphDef.minerals;
      res.gas -= morphDef.gas;
      morphTarget[eid] = morphDef.to;
      morphProgress[eid] = morphDef.time;
      morphTimeTotal[eid] = morphDef.time;
      commandMode[eid] = CommandMode.Idle;
      movePathIndex[eid] = -1;
      velX[eid] = 0;
      velY[eid] = 0;
      return true;
    }
    return false; // no source unit available
  }

  // Find a completed production building that can produce this unit
  // Zerg: pick the Hatchery with the most larva (distribute production)
  let prodBuilding = 0;
  let bestLarva = -1;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;

    const bDef = BUILDING_DEFS[buildingType[eid]];
    if (!bDef || !bDef.produces.includes(uType)) continue;

    if (TECHLAB_UNITS.has(uType) && addonType[eid] !== AddonType.TechLab) continue;
    // One in training at a time, two with a Reactor: money goes to other buildings first
    if (!isHatchType(buildingType[eid]) && queuedCount(eid) >= (addonType[eid] === AddonType.Reactor ? 2 : 1)) continue;

    // Check queue not full
    if (addonPending[eid] > 0 || (upgradingTo[eid] > 0 && !isHatchType(buildingType[eid])) || !hasQueueRoom(eid, uType) || !hasLarvaFor(eid, uType)) continue;

    // Zerg: check larva — pick building with most larva
    if (isHatchType(buildingType[eid])) {
      if (larvaCount[eid] > bestLarva) {
        bestLarva = larvaCount[eid];
        prodBuilding = eid;
      }
    } else {
      // Non-Zerg buildings (Barracks etc.): first found
      prodBuilding = eid;
      break;
    }
  }

  if (prodBuilding === 0) return false;

  // Deduct resources
  res.minerals -= order.minerals;
  res.gas -= order.gas;
  enqueueProduction(prodBuilding, uType);
  return true;
}

// ─────────────────────────────────────────
// Claim newly produced AI units into army sets
// ─────────────────────────────────────────
function claimNewUnits(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
    if (hasComponents(world, eid, BUILDING)) continue;
    if (hasComponents(world, eid, WORKER)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (unitType[eid] === UnitType.Overlord || SUMMONED.has(unitType[eid])) continue;

    // Queens go to dedicated roster (stay home for inject)
    if (unitType[eid] === UnitType.Queen) {
      if (!brain.queenEids.has(eid)) brain.queenEids.add(eid);
      continue;
    }

    const armySet = brain.currentAIFaction === Faction.Terran ? brain.terranArmyEids : brain.armyEids;
    // Check if already in any roster
    let inExpansionDefense = false;
    for (const [, defenders] of brain.expansionDefenseEids) {
      if (defenders.has(eid)) { inExpansionDefense = true; break; }
    }
    if (armySet.has(eid) || brain.harassEids.has(eid) || brain.scoutEids.has(eid)
        || brain.defenseEids.has(eid) || brain.harassSquad1.has(eid) || brain.harassSquad2.has(eid)
        || brain.garrisonEids.has(eid) || brain.vanguardEids.has(eid) || brain.terranArmyEids.has(eid) || inExpansionDefense) continue;

    armySet.add(eid);
  }
}

// ─────────────────────────────────────────
// Macro management helpers
// ─────────────────────────────────────────
const BASE_MINERAL_RANGE = 12 * TILE_SIZE;

/** Finished bases that still have minerals, with how many workers mine at each. */
function findMiningBases(world: World): Array<{ eid: number; patches: number; load: number }> {
  const bases: Array<{ eid: number; patches: number; load: number }> = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (buildState[eid] !== BuildState.Complete || (!isTownHall(buildingType[eid]))) continue;
    const patches = findNearbyMinerals(world, posX[eid], posY[eid], BASE_MINERAL_RANGE).length;
    if (patches > 0) bases.push({ eid, patches, load: 0 });
  }
  for (let w = 1; w < world.nextEid; w++) {
    if (!hasComponents(world, w, WORKER) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
    if (workerState[w] === WorkerState.Idle || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
    const home = bases.find((base) => Math.hypot(workerBaseX[w] - posX[base.eid], workerBaseY[w] - posY[base.eid]) <= TILE_SIZE);
    if (home) home.load++;
  }
  return bases;
}

function assignIdleWorkers(world: World, map: MapData): void {
  // Pre-scan: count workers currently targeting each Refinery
  const gasWorkerCounts = new Map<number, number>();
  for (let w = 1; w < world.nextEid; w++) {
    if (!hasComponents(world, w, WORKER | POSITION)) continue;
    if (faction[w] !== brain.currentAIFaction) continue;
    if (hpCurrent[w] <= 0) continue;
    if (workerState[w] === WorkerState.Idle) continue;
    const tgt = workerTargetEid[w];
    if (tgt > 0 && hasComponents(world, tgt, BUILDING) && (buildingType[tgt] === BuildingType.Refinery || buildingType[tgt] === BuildingType.Extractor)) {
      gasWorkerCounts.set(tgt, (gasWorkerCounts.get(tgt) || 0) + 1);
    }
  }

  // Find completed Refineries that need workers (fewer than 3)
  const unsaturatedRefineries: number[] = [];
  for (let b = 1; b < world.nextEid; b++) {
    if (!hasComponents(world, b, BUILDING | POSITION)) continue;
    if (faction[b] !== brain.currentAIFaction) continue;
    if (buildingType[b] !== BuildingType.Refinery && buildingType[b] !== BuildingType.Extractor) continue;
    if (buildState[b] !== BuildState.Complete) continue;
    if (hpCurrent[b] <= 0) continue;
    if (resourceRemaining[b] <= 0) continue;
    const count = gasWorkerCounts.get(b) || 0;
    if (count < 3) unsaturatedRefineries.push(b);
  }

  // Spread out: one worker per decision leaves a full base for an emptier one
  const bases = findMiningBases(world);
  if (bases.length > 1) {
    const full = bases.reduce((a, b) => (b.load / b.patches > a.load / a.patches ? b : a));
    const roomy = bases.reduce((a, b) => (b.load / b.patches < a.load / a.patches ? b : a));
    if (full.load / full.patches - roomy.load / roomy.patches > 0.6 && full.load > full.patches) {
      for (let w = 1; w < world.nextEid; w++) {
        if (!hasComponents(world, w, WORKER | POSITION) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
        if (workerState[w] !== WorkerState.MovingToResource || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
        if (Math.hypot(workerBaseX[w] - posX[full.eid], workerBaseY[w] - posY[full.eid]) > TILE_SIZE) continue;
        cancelWorkerActivity(world, w);
        commandMode[w] = CommandMode.Idle;
        full.load--;
        break;
      }
    }
  }

  // Nobody idle: move a worker from minerals to gas, one per decision
  if (unsaturatedRefineries.length > 0) {
    const refinery = unsaturatedRefineries[0];
    let nearest = 0;
    let nearestDist = Infinity;
    for (let w = 1; w < world.nextEid; w++) {
      if (!hasComponents(world, w, WORKER | POSITION) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
      if (workerState[w] !== WorkerState.MovingToResource || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
      const distance = Math.hypot(posX[w] - posX[refinery], posY[w] - posY[refinery]);
      if (distance < nearestDist) { nearest = w; nearestDist = distance; }
    }
    if (nearest > 0) {
      cancelWorkerActivity(world, nearest);
      commandMode[nearest] = CommandMode.Idle;
    }
  }

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (workerState[eid] !== WorkerState.Idle || commandMode[eid] === CommandMode.Build) continue;

    // Find nearest base for return trips
    let baseEid = 0;
    let baseDist = Infinity;
    for (let b = 1; b < world.nextEid; b++) {
      if (!hasComponents(world, b, BUILDING | POSITION)) continue;
      if (faction[b] !== brain.currentAIFaction) continue;
      const isBase = brain.currentAIFaction === Faction.Zerg
        ? isHatchType(buildingType[b])
        : isCommandCenter(buildingType[b]);
      if (!isBase) continue;
      if (buildState[b] !== BuildState.Complete) continue;
      if (hpCurrent[b] <= 0) continue;
      const dx = posX[b] - posX[eid];
      const dy = posY[b] - posY[eid];
      const d = dx * dx + dy * dy;
      if (d < baseDist) { baseDist = d; baseEid = b; }
    }
    if (baseEid === 0) continue;

    // Priority: assign to gas if a Refinery needs workers
    let assignedToGas = false;
    for (let ri = 0; ri < unsaturatedRefineries.length; ri++) {
      const refEid = unsaturatedRefineries[ri];
      const count = gasWorkerCounts.get(refEid) || 0;
      if (count < 3) {
        workerState[eid] = WorkerState.MovingToResource;
        workerTargetEid[eid] = refEid;
        workerBaseX[eid] = posX[baseEid];
        workerBaseY[eid] = posY[baseEid];
        commandMode[eid] = CommandMode.Move;
        pathTo(eid, posX[refEid], posY[refEid], map);
        gasWorkerCounts.set(refEid, count + 1);
        assignedToGas = true;
        // Remove from list if now saturated
        if (count + 1 >= 3) unsaturatedRefineries.splice(ri, 1);
        break;
      }
    }
    if (assignedToGas) continue;

    // Otherwise mine at the base with the most room, on its least crowded patch
    const base = bases.length > 0 ? bases.reduce((a, b) => (b.load / b.patches < a.load / a.patches ? b : a)) : null;
    const mineralEid = base ? findNearbyMinerals(world, posX[base.eid], posY[base.eid], BASE_MINERAL_RANGE)[0] ?? 0 : findNearestMineral(world, posX[eid], posY[eid]);
    if (mineralEid === 0) continue;
    if (base) { base.load++; baseEid = base.eid; }

    workerState[eid] = WorkerState.MovingToResource;
    workerTargetEid[eid] = mineralEid;
    workerBaseX[eid] = posX[baseEid];
    workerBaseY[eid] = posY[baseEid];
    commandMode[eid] = CommandMode.Move;
    pathTo(eid, posX[mineralEid], posY[mineralEid], map);
  }
}

function countAIWorkers(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    count++;
  }
  return count;
}

function countAIBases(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    const isBase = brain.currentAIFaction === Faction.Zerg
      ? isHatchType(buildingType[eid])
      : isCommandCenter(buildingType[eid]);
    if (!isBase) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    count++;
  }
  return count;
}

function findTerranCC(world: World): number {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== Faction.Terran) continue;
    if (!isCommandCenter(buildingType[eid])) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    return eid;
  }
  return 0;
}

const BUILD_SEARCH_RADIUS = 14;
const MINERAL_LINE_CLEARANCE = 4;

/** Nearest open footprint to the wanted tile that still leaves a walking lane around the building. */
function findOpenSite(map: MapData, col: number, row: number, width: number, height: number): TilePos | null {
  for (let radius = 0; radius <= BUILD_SEARCH_RADIUS; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
        if (isNearResource(map, col + dc, row + dr, MINERAL_LINE_CLEARANCE)) continue;
        if (isBuildable(map, col + dc, row + dr, width + 2, height + 2)) return { col: col + dc, row: row + dr };
      }
    }
  }
  return null;
}

function hasGasBuildingAt(world: World, col: number, row: number): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (buildingType[eid] !== BuildingType.Refinery && buildingType[eid] !== BuildingType.Extractor) continue;
    const tile = worldToTile(posX[eid], posY[eid]);
    if (Math.abs(tile.col - col) < 2 && Math.abs(tile.row - row) < 2) return true;
  }
  return false;
}

function aiBuildBuilding(
  world: World,
  bType: number,
  col: number,
  row: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
): boolean {
  const res = resources[brain.currentAIFaction];
  if (!res) return false;
  const bDef = BUILDING_DEFS[bType];
  if (!bDef) return false;
  if (res.minerals < bDef.costMinerals || res.gas < bDef.costGas) return false;
  if (bDef.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, bDef.requires)) return false;

  // Gas building: snap to nearest gas tile instead of using fixed offset
  let placeCol = col;
  let placeRow = row;
  if (bType === BuildingType.Refinery || bType === BuildingType.Extractor) {
    const spot = snapToGeyser(map, col, row, 12, (c, r) => hasGasBuildingAt(world, c, r));
    if (!spot) return false;
    placeCol = spot.col;
    placeRow = spot.row;
  } else {
    const spot = findOpenSite(map, col, row, bDef.tileWidth, bDef.tileHeight);
    if (!spot) return false;
    placeCol = spot.col;
    placeRow = spot.row;
  }

  const site = tileToWorld(placeCol, placeRow);
  const worker = findAIBuilder(world, site.x, site.y);
  if (worker === 0) return false;
  res.minerals -= bDef.costMinerals;
  res.gas -= bDef.costGas;
  const building = spawnBuildingFn(bType, brain.currentAIFaction, placeCol, placeRow);
  putToWork(world, worker, building, map);
  return true;
}

/** Closest worker free to build something, or 0. */
function findAIBuilder(world: World, x: number, y: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (commandMode[eid] === CommandMode.Build || brain.scoutEids.has(eid)) continue;
    const distance = Math.hypot(posX[eid] - x, posY[eid] - y);
    if (distance < bestDist) { best = eid; bestDist = distance; }
  }
  return best;
}

/** An SCV walks over and builds; a Drone is used up by the structure. */
function putToWork(world: World, worker: number, building: number, map: MapData): void {
  if (building <= 0) return;
  if (brain.currentAIFaction === Faction.Zerg) {
    vanished[worker] = 1;
    hpCurrent[worker] = 0;
  } else {
    assignBuilder(world, worker, building, map);
  }
}

/** Send a new SCV to any structure whose builder was lost. */
function resumeConstruction(world: World, map: MapData): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (buildState[eid] !== BuildState.UnderConstruction || resolveOrderRelationship(world, 'builder', eid) !== null) continue;
    const worker = findAIBuilder(world, posX[eid], posY[eid]);
    if (worker > 0) assignBuilder(world, worker, eid, map);
  }
}

/** When each extra base is due, in seconds. Zerg expand first because their larva depend on it. */
const EXPANSION_TIMES = {
  [Faction.Zerg]: [45, 200, 420],
  [Faction.Terran]: [80, 300, 540],
};

function basesDue(gameTime: number): number {
  const times = brain.currentAIFaction === Faction.Zerg ? EXPANSION_TIMES[Faction.Zerg] : EXPANSION_TIMES[Faction.Terran];
  const delay = brain.currentDifficulty === Difficulty.Easy ? 2.5 : 1;
  return 1 + times.filter((time) => gameTime >= time * delay).length;
}

/** Bases standing or under construction. */
function basesStarted(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (isTownHall(buildingType[eid])) count++;
  }
  return count;
}

/** Zerg tech: Lair after the third minute, Hive after the seventh. */
function advanceHatchery(world: World, res: PlayerResources, gameTime: number): void {
  const next = !hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.Lair) ? BuildingType.Lair : BuildingType.Hive;
  if (gameTime < (next === BuildingType.Lair ? 180 : 420)) return;
  const def = BUILDING_DEFS[next]!;
  if (res.minerals < def.costMinerals || res.gas < def.costGas) return;
  if (def.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, def.requires)) return;
  const from = next === BuildingType.Lair ? BuildingType.Hatchery : BuildingType.Lair;
  let hall = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (upgradingTo[eid] !== 0 || buildingType[eid] === BuildingType.Hive) return;
    if (hall === 0 && buildingType[eid] === from && buildState[eid] === BuildState.Complete) hall = eid;
  }
  if (hall === 0) return;
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[hall] = next;
  upgradeProgress[hall] = upgradeTimeTotal[hall] = def.buildTime;
}

/** Upgrade Command Centers and spend their energy. True while the next upgrade is being saved for. */
function runOrbitals(world: World, res: PlayerResources, gameTime: number): boolean {
  let site = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete) continue;
    if (buildingType[eid] === BuildingType.OrbitalCommand && energy[eid] >= ORBITAL_CALL_COST) {
      const patch = findNearbyMinerals(world, posX[eid], posY[eid], BASE_MINERAL_RANGE)
        .reduce((best, other) => (best === 0 || resourceRemaining[other] > resourceRemaining[best] ? other : best), 0);
      if (patch > 0) {
        energy[eid] -= ORBITAL_CALL_COST;
        calldownMule(world, brain.currentAIFaction, posX[patch], posY[patch], patch, gameTime);
      }
    } else if (buildingType[eid] === BuildingType.CommandCenter && upgradingTo[eid] === 0 && queuedCount(eid) === 0) {
      site = eid;
    }
  }
  if (site === 0 || brain.currentDifficulty === Difficulty.Easy) return false;
  // Two Orbitals pay for themselves; later bases are far from home and get guns
  const next = countBuildings(world, BuildingType.OrbitalCommand) >= 2 ? BuildingType.PlanetaryFortress : BuildingType.OrbitalCommand;
  const def = BUILDING_DEFS[next]!;
  if (def.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, def.requires)) return false;
  if (res.gas < def.costGas) return false;
  if (res.minerals < def.costMinerals) return true;
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[site] = next;
  upgradeProgress[site] = upgradeTimeTotal[site] = def.buildTime;
  return false;
}

function countBuildings(world: World, type: BuildingType): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && buildingType[eid] === type) count++;
  }
  return count;
}

function countGasBuildings(world: World): number {
  return countBuildings(world, BuildingType.Refinery) + countBuildings(world, BuildingType.Extractor);
}

function isBuildingNow(world: World, type: BuildingType): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && buildingType[eid] === type &&
      buildState[eid] === BuildState.UnderConstruction && hpCurrent[eid] > 0) return true;
  }
  return false;
}

function queensDue(world: World): boolean {
  if (!hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.SpawningPool)) return false;
  let queens = brain.queenEids.size;
  let idleHall = false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !isHatchType(buildingType[eid]) || buildState[eid] !== BuildState.Complete) continue;
    if (prodUnitType[eid] === UnitType.Queen) queens++; else idleHall = true;
  }
  return idleHall && queens < Math.min(4, countAIBases(world) + 1);
}


/** Supply from depots going up and Overlords in eggs. */
function supplyComing(world: World): number {
  if (brain.currentAIFaction === Faction.Zerg) {
    unitsComing.fill(0);
    addUnitsInProduction(world, Faction.Zerg, unitsComing);
    return unitsComing[UnitType.Overlord] * 8;
  }
  let coming = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.UnderConstruction) continue;
    if (buildingType[eid] === BuildingType.SupplyDepot) coming += 8;
    else if (buildingType[eid] === BuildingType.CommandCenter && buildProgress[eid] > 0.75) coming += 15;
  }
  return coming;
}
const unitsComing = new Uint16Array(256);

/** Supply the finished production buildings can fill in about the 21 seconds a depot takes. */
function supplyMargin(world: World): number {
  let margin = 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
    const type = buildingType[eid];
    if (isHatchType(type)) margin += 3;
    else if (isTownHall(type)) margin += 2;
    else if (type === BuildingType.Barracks || type === BuildingType.Factory || type === BuildingType.Starport) margin += addonType[eid] === AddonType.Reactor ? 3 : 2;
  }
  return Math.min(24, margin);
}

function runMacroManagement(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  gameTime: number,
  spawnBuildingFn: SpawnBuildingFn,
): void {
  const res = resources[brain.currentAIFaction];
  if (!res) return;

  brain.savingForTech = false;

  // 1. Assign idle workers to mine
  assignIdleWorkers(world, map);
  if (brain.currentAIFaction === Faction.Terran) resumeConstruction(world, map);

  // 2. Supply ahead of what the production can use up while the next batch is made
  const gap = res.supplyProvided + supplyComing(world) - res.supplyUsed - supplyInProduction(world, brain.currentAIFaction);
  if (res.supplyProvided < SUPPLY_CAP && gap < supplyMargin(world)) {
    if (brain.currentAIFaction === Faction.Zerg) {
      aiQueueUnit(world, UnitType.Overlord, resources);
    } else {
      const cc = findTerranCC(world);
      if (cc > 0 && res.minerals >= 100) {
        const ccTile = worldToTile(posX[cc], posY[cc]);
        aiBuildBuilding(world, BuildingType.SupplyDepot, ccTile.col + 4 + rng.nextInt(3), ccTile.row + rng.nextInt(3) - 1, map, resources, spawnBuildingFn);
      }
    }
  }

  if (gameTime >= brain.nextResearchCheck) {
    brain.nextResearchCheck = gameTime + 1;
    runResearch(world, res, gameTime);
  }

  if (brain.currentAIFaction === Faction.Terran && runOrbitals(world, res, gameTime)) return;

  // Without a Spawning Pool there are no Queens and no army: once the natural is down, save for it
  if (brain.currentAIFaction === Faction.Zerg && gameTime > 45 && res.minerals < 200 && basesStarted(world) > 1 && countBuildings(world, BuildingType.SpawningPool) === 0) {
    brain.savingForTech = true;
    return;
  }

  // A Queen for every base and one more for creep come before anything else that costs minerals
  if (brain.currentAIFaction === Faction.Zerg && (brain.defenseEids.size === 0 || brain.armyEids.size + brain.defenseEids.size >= 6) && queensDue(world)) {
    if (!aiQueueUnit(world, UnitType.Queen, resources) && res.minerals < UNIT_DEFS[UnitType.Queen]!.costMinerals) {
      brain.savingForTech = true;
      return;
    }
  }

  // Bases go down on a clock, and everything else waits until this one is paid for
  brain.savingForBase = brain.defenseEids.size === 0 && basesStarted(world) < basesDue(gameTime) && brain.expansionCount < brain.expansionLocations.length;
  if (brain.savingForBase) {
    attemptExpansion(world, resources, spawnBuildingFn);
    return;
  }

  // 3. Keep making workers until saturated (max ~16 per base)
  const workerCount = countAIWorkers(world);
  const baseCount = countAIBases(world);
  // Every extra base and gas building needs its own workers
  const wanted = Math.min(50, brain.workerCap + (baseCount - 1) * 14 + countGasBuildings(world) * 3);
  // Past the opening, workers and troops grow together
  // Zerg leans on Queens and larvae for safety, so its Drones run further ahead of the army
  const zerg = brain.currentAIFaction === Faction.Zerg;
  const armyLags = gameTime > 120 && workerCount > 18 + baseCount * (zerg ? 7 : 3) && brain.armyEids.size + brain.terranArmyEids.size < workerCount * (zerg ? 0.4 : 0.6);
  if (workerCount < wanted && res.minerals >= 50 && (!armyLags || res.minerals >= 400)) {
    if (brain.currentAIFaction === Faction.Zerg) {
      aiQueueUnit(world, UnitType.Drone, resources);
    } else {
      aiQueueUnit(world, UnitType.SCV, resources);
    }
  }

  if (brain.currentAIFaction === Faction.Zerg) advanceHatchery(world, res, gameTime);

  // Terran: more Barracks once the existing ones cannot spend the income
  if (brain.currentAIFaction === Faction.Terran && gameTime > 150 && res.minerals >= 350 && (res.minerals >= 700 || !isBuildingNow(world, BuildingType.Barracks))) {
    const cc = findTerranCC(world);
    if (cc > 0 && countBuildings(world, BuildingType.Barracks) < 1 + baseCount * 2) {
      const at = worldToTile(posX[cc], posY[cc]);
      aiBuildBuilding(world, BuildingType.Barracks, at.col - 6 - rng.nextInt(6), at.row - 7 + rng.nextInt(8), map, resources, spawnBuildingFn);
    }
  }

  // Gas for the better units and upgrades keeps pace with the bases
  const gasBuilding = zerg ? BuildingType.Extractor : BuildingType.Refinery;
  const gasWanted = Math.min(zerg ? Math.ceil(baseCount * 1.5) : baseCount + 1, Math.floor(workerCount / 8));
  if (gameTime > 200 && res.gas < 150 && res.minerals >= 75 && countGasBuildings(world) < gasWanted && !isBuildingNow(world, gasBuilding)) {
    for (const base of findMiningBases(world)) {
      const at = worldToTile(posX[base.eid], posY[base.eid]);
      if (aiBuildBuilding(world, gasBuilding, at.col, at.row, map, resources, spawnBuildingFn)) break;
    }
  }

  // 4. Terran AI: build addons on completed production buildings
  if (brain.currentAIFaction === Faction.Terran && res.minerals >= 50 && res.gas >= 25) {
    let firstBarracks = true;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (buildState[eid] !== BuildState.Complete) continue;
      if (hpCurrent[eid] <= 0) continue;
      const bt = buildingType[eid];
      if (bt !== BuildingType.Barracks && bt !== BuildingType.Factory && bt !== BuildingType.Starport) continue;
      if (addonType[eid] !== AddonType.None || addonPending[eid] !== AddonType.None) {
        if (bt === BuildingType.Barracks) firstBarracks = false;
        continue;
      }
      // Tech Labs for Marauders and Siege Tanks, Reactors elsewhere
      const addon = bt === BuildingType.Factory || (bt === BuildingType.Barracks && firstBarracks) ? AddonType.TechLab : AddonType.Reactor;
      // Wait for a gap in training, as a player would
      if (queuedCount(eid) === 0) startAddon(eid, addon, res);
      if (bt === BuildingType.Barracks) firstBarracks = false;
    }
  }

  // 5. Build tech buildings on schedule
  if (brain.currentAIFaction === Faction.Terran) {
    checkTerranBuildingSchedule(world, map, resources, spawnBuildingFn, gameTime);
  } else {
    checkAIBuildingSchedule(world, map, resources, spawnBuildingFn, gameTime);
  }
}

// ─────────────────────────────────────────
// B.1 — Defense tuning constants
// ─────────────────────────────────────────
const DEFENSE_DETECTION_RANGE = 12;
const DEFENSE_CLEAR_RANGE = 15;
const DEFENSE_CLEAR_DURATION = 10;
const DEFENSE_PEEL_MAX = 8;
const DEFENSE_PEEL_MIN = 3;
const DEFENSE_PEEL_RATIO = 0.4;
const EMERGENCY_SPAWN_THRESHOLD = 3;
const EMERGENCY_SPAWN_COUNT = 2;

// ─────────────────────────────────────────
// Iteration 1: APM-based difficulty system
// ─────────────────────────────────────────
// Actions Per Minute budget — the core difficulty lever.
// Every AI action (spawn, move command, micro, ability) costs action points.
// The budget refills per decision tick based on difficulty.
// This makes Easy feel slow/deliberate, Brutal feel overwhelming.
const APM_BUDGETS: Record<Difficulty, number> = {
  [Difficulty.Easy]:   20,    // ~20 APM — slow macro, minimal micro
  [Difficulty.Normal]: 60,    // ~60 APM — decent macro, some micro
  [Difficulty.Hard]:   150,   // ~150 APM — good macro + active micro
  [Difficulty.Brutal]: 350,   // ~350 APM — full macro + aggressive micro
};

// Action costs (in APM points per action)
const APM_COST_SPAWN = 2;        // spawning a unit (legacy — used by Terran AI)
const APM_COST_MACRO = 1;        // macro actions: production, supply, workers (muscle memory)
const APM_COST_MOVE_CMD = 1;     // issuing a move/attack-move command
const APM_COST_MICRO = 3;        // kiting, splitting, pulling back wounded
const APM_COST_ABILITY = 2;      // using an ability (inject, etc.)
const APM_COST_SCOUT = 1;        // sending a scout
const APM_COST_ATTACK_DECISION = 5; // committing to an attack wave


function refillAPM(elapsed: number): void {
  const maxApm = APM_BUDGETS[brain.currentDifficulty];
  // Convert APM (per minute) to points per elapsed seconds
  const pointsPerSecond = maxApm / 60;
  brain.apmBudget = Math.min(maxApm / 2, brain.apmBudget + pointsPerSecond * elapsed);
}

function spendAPM(cost: number): boolean {
  if (brain.apmBudget >= cost) {
    brain.apmBudget -= cost;
    brain.apmSpentTotal += cost;
    return true;
  }
  return false;
}

// ─────────────────────────────────────────
// Tuning constants
// ─────────────────────────────────────────
const INITIAL_DELAYS: Record<Difficulty, number> = {
  [Difficulty.Easy]: 30,     // Give beginners more time
  [Difficulty.Normal]: 10,   // Standard
  [Difficulty.Hard]: 3,      // Aggressive start
  [Difficulty.Brutal]: 0,    // Immediate
};
const DECISION_INTERVAL = 15;
const MAX_SPAWNS_PER_DECISION = 6;

const FIRST_WAVE_SIZES: Record<Difficulty, number> = {
  [Difficulty.Easy]: 6,
  [Difficulty.Normal]: 8,
  [Difficulty.Hard]: 8,
  [Difficulty.Brutal]: 3,
};
const WAVE_SIZE_GROWTH = 4;
const MAX_WAVE_SIZE = 30;
const WAVE_COOLDOWN = 8;
const HARASSMENT_INTERVALS: Record<Difficulty, number> = {
  [Difficulty.Easy]: 45,
  [Difficulty.Normal]: 45,
  [Difficulty.Hard]: 20,
  [Difficulty.Brutal]: 10,
};
const SCOUT_INTERVAL = 25;        // seconds between scout sends
const RETREAT_HP_RATIO = 0.35;    // retreat if army HP drops below 35% of max
const RETREAT_MIN_REGROUP_TIME = 15; // seconds before re-attacking after retreat
const RETREAT_REBUILT_RATIO = 0.5;   // army must be >= 50% rebuilt to re-attack

// ─────────────────────────────────────────
// Iteration 2: Micro behavior constants
// ─────────────────────────────────────────
const KITE_RANGE_BUFFER = 1.5;     // tiles beyond attack range to kite back to
const STUTTER_STEP_WINDOW = 0.3;   // seconds — fraction of attack cooldown to move during
const BANELING_CLUMP_THRESHOLD = 3; // enemies within splash range to detonate on
const SURROUND_SPREAD_ANGLE = 0.4;  // radians — spread angle for zergling surround
const WOUNDED_PULL_RATIO = 0.25;   // pull unit back when HP drops below 25%
const ROACH_REGEN_PULL_RATIO = 0.3; // pull Roaches back at 30% to regen

// ─────────────────────────────────────────
// Iteration 3: Engagement constants
// ─────────────────────────────────────────
const CONCAVE_SPREAD = 0.12;       // radians per unit in concave formation
const ENGAGEMENT_ADVANTAGE_THRESHOLD = 0.8;  // attack if our value >= 80% of enemy
const DISENGAGE_THRESHOLD = 0.4;   // disengage if our value drops below 40%
const FLANK_SPLIT_RATIO = 0.3;     // 30% of fast units flank

// ─────────────────────────────────────────
// Iteration 4: Adaptive strategy constants
// ─────────────────────────────────────────
const TIMING_ATTACK_WINDOW = 30;   // seconds after scouting enemy expand to punish
const TECH_SWITCH_COOLDOWN = 60;   // seconds between tech switches

// ─────────────────────────────────────────
// Iteration 5: Combat awareness constants
// ─────────────────────────────────────────
const SPLASH_SPREAD_DIST = 2.5;    // tiles to spread apart vs splash
const THREAT_ZONE_RANGE = 14;      // tiles — avoid walking into siege tank range
const SNIPE_HP_THRESHOLD = 0.2;    // focus units below 20% HP for kills
const COORDINATED_ENGAGE_RANGE = 8; // tiles — all units must be within this to engage

/** Hard/Brutal harass squad heads for the player's natural instead of the main. */
function getHarassTarget(): TilePos {
  return brain.scoutWaypoints[2] ?? brain.playerBaseTile;
}

// ─────────────────────────────────────────
// Per-game personality (randomized at init)
// ─────────────────────────────────────────
interface AIPersonality {
  aggressionMult: number;   // 0.7 (passive) to 1.3 (aggressive)
  timingOffset: number;     // -5 to +5 seconds on wave timing
  preferredStyle: 'rush' | 'balanced' | 'heavy';
}


function randomPersonality(): AIPersonality {
  const roll = rng.next();
  return {
    aggressionMult: 0.7 + rng.next() * 0.6,  // 0.7 to 1.3
    timingOffset: (rng.next() - 0.5) * 10,     // -5 to +5
    preferredStyle: roll < 0.33 ? 'rush' : roll < 0.66 ? 'balanced' : 'heavy',
  };
}

// ─────────────────────────────────────────
// Intel tracking (what the AI has scouted)
// ─────────────────────────────────────────
interface ScoutIntel {
  lastScoutTime: number;
  marineSeen: number;
  marauderSeen: number;
  tankSeen: number;
  medivacSeen: number;
  buildingsSeen: number;
  lastKnownEnemyX: number;
  lastKnownEnemyY: number;
  hasScoutedBase: boolean;
}


function resetIntel(): ScoutIntel {
  return {
    lastScoutTime: 0,
    marineSeen: 0, marauderSeen: 0, tankSeen: 0, medivacSeen: 0,
    buildingsSeen: 0,
    lastKnownEnemyX: -1, lastKnownEnemyY: -1,
    hasScoutedBase: false,
  };
}

// ─────────────────────────────────────────
// Scout waypoints (locations to check)
// ─────────────────────────────────────────
const MAP_CENTER = { col: 64, row: 64 };

// ─────────────────────────────────────────
// AI State
// ─────────────────────────────────────────

// ─────────────────────────────────────────
// B.4 — Expanded AI Base (Living Base)
// ─────────────────────────────────────────
const AI_BUILDING_SCHEDULE: Array<{ minTime: number; type: number; colOffset: number; rowOffset: number }> = [
  { minTime: 0,   type: BuildingType.SpawningPool,     colOffset: -4, rowOffset: 0 },
  { minTime: 30,  type: BuildingType.Extractor,         colOffset: 4,  rowOffset: -3 },
  { minTime: 110,  type: BuildingType.RoachWarren,       colOffset: 5,  rowOffset: 0 },
  { minTime: 270, type: BuildingType.EvolutionChamber,  colOffset: 0,  rowOffset: 5 },
  { minTime: 250, type: BuildingType.HydraliskDen,      colOffset: 5,  rowOffset: 5 },
  { minTime: 240, type: BuildingType.Extractor,         colOffset: 7,  rowOffset: -3 },
  { minTime: 220, type: BuildingType.BanelingNest,       colOffset: -3, rowOffset: 3 },
  { minTime: 400, type: BuildingType.Spire,             colOffset: -5, rowOffset: 5 },
  { minTime: 440, type: BuildingType.InfestationPit,    colOffset: -5, rowOffset: -3 },
  { minTime: 480, type: BuildingType.LurkerDen,         colOffset: 6,  rowOffset: 3 },
  { minTime: 560, type: BuildingType.UltraliskCavern,   colOffset: -6, rowOffset: 4 },
  // Defensive structures
  { minTime: 170, type: BuildingType.SpineCrawler,     colOffset: -2, rowOffset: -4 },
  { minTime: 260, type: BuildingType.SpineCrawler,     colOffset: 2,  rowOffset: -4 },
  { minTime: 300, type: BuildingType.SporeCrawler,     colOffset: 0,  rowOffset: -3 },
];

// ─────────────────────────────────────────
// B.4b — Terran AI Building Schedule (time-gated)
// ─────────────────────────────────────────
const TERRAN_BUILDING_SCHEDULE: Array<{ minTime: number; type: number; colOffset: number; rowOffset: number }> = [
  { minTime: 35,  type: BuildingType.Refinery,        colOffset: 4, rowOffset: -3 },
  { minTime: 20,  type: BuildingType.Barracks,         colOffset: -5, rowOffset: 0 },
  { minTime: 170, type: BuildingType.Refinery,        colOffset: 6, rowOffset: -3 },
  { minTime: 110, type: BuildingType.Factory,          colOffset: 5, rowOffset: 3 },
  { minTime: 330, type: BuildingType.Armory,            colOffset: 5, rowOffset: -5 },
  { minTime: 180, type: BuildingType.Starport,         colOffset: -5, rowOffset: 3 },
  { minTime: 600, type: BuildingType.GhostAcademy,     colOffset: -5, rowOffset: -5 },
  { minTime: 280, type: BuildingType.EngineeringBay,   colOffset: 0, rowOffset: -5 },
  { minTime: 700, type: BuildingType.FusionCore,       colOffset: 0, rowOffset: 5 },
  { minTime: 300, type: BuildingType.Barracks,         colOffset: 5, rowOffset: -3 },
];

// ─────────────────────────────────────────
// B.6 — Persistent Harassment Squads
// ─────────────────────────────────────────
const HARASS_SQUAD_SIZE = 4;
const HARASS_PATROL_OFFSET = 10; // tiles to patrol between target and secondary point

// ─────────────────────────────────────────
// B.2 — Vanguard Map Presence
// ─────────────────────────────────────────
const VANGUARD_SIZE = 4;
const VANGUARD_TILE = MAP_CENTER;


// ─────────────────────────────────────────
// Build Order driven state
// ─────────────────────────────────────────

/** Everything one computer player knows and plans. Two of them can play each other. */
class Brain {
  activeBuildOrder: BuildOrderStep[] | null = null;
  buildOrderIndex = 0;
  savingForBase = false;
  /** Set while a Queen or a late tech building waits for minerals, so that Zerglings do not eat every coin. */
  savingForTech = false;
  techSavingFrom = 0;
  nextResearchCheck = 0;
  apmBudget = 0; // current action points available this tick
  apmSpentTotal = 0; // lifetime APM spent (for stats)
  lastTechSwitchTime = 0;
  currentStrategy: 'standard' | 'anti-bio' | 'anti-mech' | 'timing-attack' | 'economy-punish' = 'standard';
  strategySetTime = 0;
  personality = randomPersonality();
  intel = resetIntel();
  /** Rebuilt per map in initAI: player base, map centre, then the player's likely expansions. */
  scoutWaypoints: TilePos[] = [{ col: 15, row: 15 }, MAP_CENTER];
  currentDifficulty: Difficulty = Difficulty.Normal;
  currentAIFaction: Faction = Faction.Zerg;
  playerBaseTile: TilePos = { col: 15, row: 15 }; // where the player base is
  aiBaseTile: TilePos = { col: 112, row: 112 };
  enemyFaction: Faction = Faction.Terran; // who the AI is fighting
  waveCount = 0;
  tickCounter = 0;
  lastDecisionTime = 0;
  isAttacking = false;
  attackEndTime = 0;
  lastHarassTime = 0;
  lastScoutSendTime = 0;
  retreating = false;
  lastRetreatTime = 0;
  regroupX = 0;
  regroupY = 0;
  readonly armyEids = new Set<number>();
  readonly harassEids = new Set<number>();
  readonly scoutEids = new Set<number>();
  defenseEids: Set<number> = new Set();
  queenEids: Set<number> = new Set();
  lastDefenseTime = 0;
  defenseAreaClearSince = 0;
  isStaging = false;
  stagingX = 0;
  stagingY = 0;
  stagingStartTime = 0;
  expansionDefenseEids: Map<number, Set<number>> = new Map();
  aiBuildingsPlaced: Set<number> = new Set();
  terranBuildingsPlaced: Set<number> = new Set();
  harassSquad1: Set<number> = new Set();
  harassSquad2: Set<number> = new Set();
  vanguardEids: Set<number> = new Set();
  hasExpanded = false;
  expansionCount = 0;
  currentMap: MapData | null = null;
  cachedResources: Record<number, PlayerResources> | null = null;
  cachedGameTime = 0;
  workerCap = 16;
  activeComposition: CompositionTarget | null = null;
  shouldAttackWhenReady = false;
  activeProfileName = '';
  /** One bunker in front of each outer base, kept full of Marines. */
  readonly bunkerSites = new Set<number>();
  readonly garrisonEids = new Set<number>();
  /** Units that must dig in, deploy or call help to be worth anything. */
  nextSpecialists = 0;
  readonly regroup = new Map<number, number>();
  terranArmyEids: Set<number> = new Set();
  terranLastWaveTime = 0;
  expansionLocations: TilePos[] = [];
}
const brains = new Map<Faction, Brain>();
/** The one that is thinking right now. */
let brain = new Brain();

export type StartSide = 'player' | 'enemy';

/** Start with a single computer player. It sits on the far side unless told otherwise. */
export function initAI(difficulty: Difficulty = Difficulty.Normal, aiFaction: Faction = Faction.Zerg, map?: MapData, side: StartSide = 'enemy'): void {
  brains.clear();
  addAI(difficulty, aiFaction, map, side);
}

/** Add a computer player for another faction. */
export function addAI(difficulty: Difficulty, aiFaction: Faction, map?: MapData, side: StartSide = 'enemy'): void {
  brain = new Brain();
  brains.set(aiFaction, brain);
  brain.currentDifficulty = difficulty;
  brain.currentAIFaction = aiFaction;
  brain.enemyFaction = aiFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg;
  if (map) {
    const own = side === 'enemy' ? enemyStart(map) : playerStart(map);
    const other = side === 'enemy' ? playerStart(map) : enemyStart(map);
    brain.playerBaseTile = other;
    brain.aiBaseTile = own;
    brain.expansionLocations = expansionSites(map, side);
    brain.scoutWaypoints = [other, MAP_CENTER, ...expansionSites(map, side === 'enemy' ? 'player' : 'enemy')];
  }

  // Select build order
  if (brain.currentAIFaction === Faction.Zerg) {
    const roll = rng.next();
    if (brain.currentDifficulty === Difficulty.Easy) {
      // Easy: slow, macro builds — give player time
      brain.activeBuildOrder = roll < 0.6
        ? [...ZERG_MACRO_HATCH_FIRST]
        : roll < 0.8 ? [...ZERG_ROACH_HYDRA_PUSH]
        : [...ZERG_ROACH_RAVAGER_TIMING];
      brain.activeProfileName = roll < 0.6 ? 'macro' : roll < 0.8 ? 'roach-hydra' : 'roach-ravager';
    } else if (brain.currentDifficulty === Difficulty.Hard || brain.currentDifficulty === Difficulty.Brutal) {
      // Hard/Brutal: aggressive profiles
      brain.activeBuildOrder = roll < 0.25
        ? [...ZERG_12_POOL_RUSH]
        : roll < 0.55 ? [...ZERG_LING_BANE_BUST]
        : roll < 0.80 ? [...ZERG_ROACH_RAVAGER_TIMING]
        : [...ZERG_ROACH_HYDRA_PUSH];
      brain.activeProfileName = roll < 0.25 ? 'rush' : roll < 0.55 ? 'ling-bane' : roll < 0.80 ? 'roach-ravager' : 'roach-hydra';
    } else {
      // Normal: balanced mix
      brain.activeBuildOrder = roll < 0.10
        ? [...ZERG_12_POOL_RUSH]
        : roll < 0.30 ? [...ZERG_LING_BANE_BUST]
        : roll < 0.50 ? [...ZERG_ROACH_RAVAGER_TIMING]
        : roll < 0.75 ? [...ZERG_ROACH_HYDRA_PUSH]
        : [...ZERG_MACRO_HATCH_FIRST];
      brain.activeProfileName = roll < 0.10 ? 'rush' : roll < 0.30 ? 'ling-bane' : roll < 0.50 ? 'roach-ravager' : roll < 0.75 ? 'roach-hydra' : 'macro';
    }
    brain.activeBuildOrder = brain.activeBuildOrder.map(s => ({ ...s, done: false, startedAt: undefined }));
    brain.buildOrderIndex = 0;
  }
  if (brain.currentAIFaction === Faction.Terran) {
    brain.activeBuildOrder = [...TERRAN_BIO].map(s => ({ ...s, done: false, startedAt: undefined }));
    brain.buildOrderIndex = 0;
    brain.activeProfileName = 'terran-bio';
  }
}

export function getAIState(owner?: Faction) {
  if (owner !== undefined) brain = brains.get(owner) ?? brain;
  const res = brain.cachedResources?.[brain.currentAIFaction];
  return { aiMinerals: res?.minerals ?? 0, aiGas: res?.gas ?? 0, waveCount: brain.waveCount, isAttacking: brain.isAttacking, armySize: brain.armyEids.size, defenseSize: brain.defenseEids.size, apmBudget: Math.round(brain.apmBudget), strategy: brain.currentStrategy, profile: brain.activeProfileName };
}

export function setAIMinerals(m: number, g: number = 0): void {
  const res = brain.cachedResources?.[brain.currentAIFaction];
  if (res) {
    res.minerals = m;
    res.gas = g;
  }
}

// ─────────────────────────────────────────
// Build Order Execution
// ─────────────────────────────────────────
/** After this, unit choice follows tech and what was scouted. */
const OPENING_ENDS = 390;

function executeBuildOrder(
  world: World,
  resources: Record<number, PlayerResources>,
  gameTime: number,
  spawnBuildingFn: SpawnBuildingFn,
  map: MapData,
): void {
  if (brain.savingForBase || brain.savingForTech) return;
  // The opening is over: its last step would otherwise repeat for the rest of the match
  if (brain.currentAIFaction === Faction.Zerg && gameTime > OPENING_ENDS) {
    brain.activeBuildOrder = null;
    brain.activeComposition = null;
    brain.workerCap = Math.max(brain.workerCap, brain.currentDifficulty === Difficulty.Easy ? 24 : 38);
  }
  if (!brain.activeBuildOrder || brain.buildOrderIndex >= brain.activeBuildOrder.length) return;
  if (world.nextEid >= MAX_ENTITIES - 50) return; // entity cap safety

  const res = resources[brain.currentAIFaction];
  if (!res) return;

  // Process multiple steps per tick (instant actions like set_worker_cap shouldn't stall)
  let stepsThisTick = 0;
  const MAX_STEPS_PER_TICK = 4;

  while (brain.buildOrderIndex < brain.activeBuildOrder.length && stepsThisTick < MAX_STEPS_PER_TICK) {
    const step = brain.activeBuildOrder[brain.buildOrderIndex];
    if (!step) break;
    if (step.done) { brain.buildOrderIndex++; continue; }

    // Check trigger
    let triggered = false;
    switch (step.trigger) {
      case 'supply':
        triggered = res.supplyUsed >= step.triggerValue;
        break;
      case 'time':
        triggered = gameTime >= step.triggerValue;
        break;
      case 'unit_count':
        triggered = brain.armyEids.size >= step.triggerValue;
        break;
      case 'worker_count':
        triggered = countAIWorkers(world) >= step.triggerValue;
        break;
      case 'building_done': {
        // Check if a building of the specified type is complete
        let found = false;
        if (step.triggerBuildingType !== undefined) {
          for (let eid = 1; eid < world.nextEid; eid++) {
            if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
            if (faction[eid] !== brain.currentAIFaction) continue;
            if (buildingType[eid] !== step.triggerBuildingType) continue;
            if (buildState[eid] !== BuildState.Complete) continue;
            if (hpCurrent[eid] <= 0) continue;
            found = true;
            break;
          }
        }
        triggered = found;
        break;
      }
      case 'minerals_above':
        triggered = res.minerals >= step.triggerValue;
        break;
      case 'always':
        triggered = true;
        break;
    }

    if (!triggered) break; // Wait for trigger

    // Timeout: skip stuck steps
    if (step.timeout) {
      if (!step.startedAt) {
        step.startedAt = gameTime;
      } else if (gameTime - step.startedAt > step.timeout) {
        step.done = true;
        brain.buildOrderIndex++;
        stepsThisTick++;
        continue;
      }
    }

    // Execute action
    let completed = false;
    switch (step.action.kind) {
      case 'unit': {
        const def = UNIT_DEFS[step.action.type];
        if (!def) { completed = true; break; }
        const count = step.action.count ?? 1;
        // Queue as many as possible (up to count)
        let queued = 0;
        for (let i = 0; i < count; i++) {
          if (aiQueueUnit(world, step.action.type, resources)) queued++;
          else break;
        }
        // Complete if we queued at least one (don't stall on multi-queue)
        if (queued > 0) completed = true;
        break;
      }
      case 'worker': {
        const workerType = brain.currentAIFaction === Faction.Zerg ? UnitType.Drone : UnitType.SCV;
        if (countAIWorkers(world) >= brain.workerCap) {
          completed = true; // Already at cap, skip
        } else {
          completed = aiQueueUnit(world, workerType, resources);
        }
        break;
      }
      case 'overlord': {
        completed = aiQueueUnit(world, UnitType.Overlord, resources);
        break;
      }
      case 'queen': {
        completed = aiQueueUnit(world, UnitType.Queen, resources);
        break;
      }
      case 'building': {
        const hatch = brain.currentAIFaction === Faction.Zerg ? findZergHatchery(world) : findTerranCC(world);
        if (hatch > 0) {
          const hatchTile = worldToTile(posX[hatch], posY[hatch]);
          const col = hatchTile.col + step.action.colOffset;
          const row = hatchTile.row + step.action.rowOffset;
          completed = aiBuildBuilding(world, step.action.type, col, row, map, resources, spawnBuildingFn);
          if (completed) {
            // Mark in aiBuildingsPlaced to avoid duplicate from schedule
            for (let i = 0; i < AI_BUILDING_SCHEDULE.length; i++) {
              if (AI_BUILDING_SCHEDULE[i].type === step.action.type && !brain.aiBuildingsPlaced.has(i)) {
                brain.aiBuildingsPlaced.add(i);
                break;
              }
            }
          }
        }
        break;
      }
      case 'attack':
        brain.shouldAttackWhenReady = true;
        if (brain.currentMap) {
          const diffConfig = DIFFICULTY_CONFIGS[brain.currentDifficulty];
          decideAttack(world, brain.currentMap, gameTime, diffConfig);
        }
        completed = true;
        break;
      case 'expand':
        if (attemptExpansion(world, resources, spawnBuildingFn)) {
          completed = true;
        }
        break;
      case 'set_worker_cap':
        brain.workerCap = step.action.count;
        completed = true;
        break;
      case 'set_composition':
        brain.activeComposition = step.action.comp;
        completed = true;
        break;
    }

    if (completed) {
      step.done = true;
      // 'always' trigger on terminal step = infinite loop (continuous production)
      if (step.trigger === 'always' && brain.buildOrderIndex === brain.activeBuildOrder.length - 1) {
        // Reset the last step so it repeats
        step.done = false;
        step.startedAt = undefined;
      } else {
        brain.buildOrderIndex++;
      }
      stepsThisTick++;
    } else {
      break; // Can't complete this step yet, wait
    }
  }
}

// ─────────────────────────────────────────
// Base Defense (B.1)
// ─────────────────────────────────────────
/** An enemy that can fight within `tiles` of a structure worth defending, or 0. Enemy structures and our outlying tumors do not count. */
function threatNearBase(world: World, tiles: number): number {
  const reach = (tiles * TILE_SIZE) ** 2;
  threats.length = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || atkDamage[eid] <= 0) continue;
    if (hasComponents(world, eid, UNIT_TYPE | POSITION) && !hasComponents(world, eid, BUILDING)) threats.push(eid);
  }
  if (threats.length === 0) return 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || isTumor(eid)) continue;
    for (const other of threats) if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 < reach) return other;
  }
  return 0;
}
const threats: number[] = [];

function checkBaseUnderAttack(world: World, gameTime: number, map: MapData, resources: Record<number, PlayerResources>): void {
  if (gameTime - brain.lastDefenseTime < 15) return; // 15s cooldown between defense activations

  const threat = threatNearBase(world, DEFENSE_DETECTION_RANGE);
  if (threat === 0) return;
  const threatX = posX[threat];
  const threatY = posY[threat];
  brain.lastDefenseTime = gameTime;

  // Determine which army set to peel from
  const armySet = brain.currentAIFaction === Faction.Terran ? brain.terranArmyEids : brain.armyEids;

  // Emergency spawn if army too small — queue through production (fair-play)
  if (armySet.size < EMERGENCY_SPAWN_THRESHOLD && world.nextEid < MAX_ENTITIES - 50) {
    const spawnType = brain.currentAIFaction === Faction.Zerg ? UnitType.Zergling : UnitType.Marine;
    for (let i = 0; i < EMERGENCY_SPAWN_COUNT; i++) {
      aiQueueUnit(world, spawnType, resources);
    }
  }

  // Peel off 40% of army to defend (minimum DEFENSE_PEEL_MIN, max DEFENSE_PEEL_MAX)
  const peelCount = Math.min(DEFENSE_PEEL_MAX, Math.max(DEFENSE_PEEL_MIN, Math.floor(armySet.size * DEFENSE_PEEL_RATIO)));
  let peeled = 0;
  for (const eid of armySet) {
    if (peeled >= peelCount) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    commandMode[eid] = CommandMode.AttackMove;
    const startTile = worldToTile(posX[eid], posY[eid]);
    const endTile = worldToTile(threatX, threatY);
    const tilePath = findPath(map, startTile.col, startTile.row, endTile.col, endTile.row);
    if (tilePath.length > 0) {
      setPath(eid, tilePath.map(([c, r]) => {
        const wp = tileToWorld(c, r);
        return [wp.x, wp.y] as [number, number];
      }));
    }
    brain.defenseEids.add(eid);
    armySet.delete(eid);
    peeled++;
  }
}

function updateDefenseGroup(world: World, gameTime: number): void {
  if (brain.defenseEids.size === 0) {
    brain.defenseAreaClearSince = 0;
    return;
  }

  const enemyNearBase = threatNearBase(world, DEFENSE_CLEAR_RANGE) > 0;

  if (enemyNearBase) {
    brain.defenseAreaClearSince = 0;
    return;
  }

  // Area is clear — start or continue timer
  if (brain.defenseAreaClearSince === 0) {
    brain.defenseAreaClearSince = gameTime;
    return;
  }

  // If clear for DEFENSE_CLEAR_DURATION seconds, rejoin army
  if (gameTime - brain.defenseAreaClearSince >= DEFENSE_CLEAR_DURATION) {
    const armySet = brain.currentAIFaction === Faction.Terran ? brain.terranArmyEids : brain.armyEids;
    for (const eid of brain.defenseEids) {
      if (entityExists(world, eid) && hpCurrent[eid] > 0) {
        armySet.add(eid);
      }
    }
    brain.defenseEids.clear();
    brain.defenseAreaClearSince = 0;
  }
}

// ─────────────────────────────────────────
// B.4 — Auto-build buildings as waves progress
// ─────────────────────────────────────────
function checkAIBuildingSchedule(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
  gameTime: number,
): void {
  if (world.nextEid >= MAX_ENTITIES - 50) return;

  // Find the AI Hatchery to offset from
  const hatch = findZergHatchery(world);
  if (hatch === 0) return;
  const hatchTile = worldToTile(posX[hatch], posY[hatch]);

  for (let i = 0; i < AI_BUILDING_SCHEDULE.length; i++) {
    if (brain.aiBuildingsPlaced.has(i)) continue;
    const entry = AI_BUILDING_SCHEDULE[i];
    if (gameTime >= entry.minTime) {
      const col = hatchTile.col + entry.colOffset;
      const row = hatchTile.row + entry.rowOffset;
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, spawnBuildingFn)) {
        brain.aiBuildingsPlaced.add(i);
        brain.techSavingFrom = gameTime + TECH_SAVING_GAP;
      } else if ((brain.defenseEids.size === 0 || brain.armyEids.size >= 6) && gameTime > brain.techSavingFrom && gameTime > entry.minTime + 10) {
        const def = BUILDING_DEFS[entry.type]!;
        const possible = def.requires === null || hasCompletedBuilding(world, brain.currentAIFaction, def.requires);
        const bank = resources[brain.currentAIFaction];
        if (possible && bank.gas >= def.costGas && bank.minerals < def.costMinerals) brain.savingForTech = true;
      }
    }
  }
}
/** Seconds of normal spending between two tech buildings that had to be saved for. */
const TECH_SAVING_GAP = 20;

/** Rebuild critical buildings if destroyed (prevents permanent tech death) */
function checkCriticalBuildings(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
): void {
  if (world.nextEid >= MAX_ENTITIES - 50) return;
  const res = resources[brain.currentAIFaction];
  if (!res || res.minerals < 200) return;

  const hatch = findZergHatchery(world);
  if (hatch === 0) return;
  const hatchTile = worldToTile(posX[hatch], posY[hatch]);

  const criticals: Array<{ type: number; colOffset: number; rowOffset: number }> = [
    { type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 },
    { type: BuildingType.RoachWarren, colOffset: 5, rowOffset: 0 },
    { type: BuildingType.HydraliskDen, colOffset: 5, rowOffset: 5 },
  ];

  for (const crit of criticals) {
    // Check if we ever built one via schedule
    let wasBuilt = false;
    for (let i = 0; i < AI_BUILDING_SCHEDULE.length; i++) {
      if (AI_BUILDING_SCHEDULE[i].type === crit.type && brain.aiBuildingsPlaced.has(i)) {
        wasBuilt = true;
        break;
      }
    }
    if (!wasBuilt) continue;

    // Check if a living instance exists
    let exists = false;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (buildingType[eid] !== crit.type) continue;
      if (hpCurrent[eid] <= 0) continue;
      exists = true;
      break;
    }
    if (exists) continue;

    aiBuildBuilding(world, crit.type, hatchTile.col + crit.colOffset, hatchTile.row + crit.rowOffset, map, resources, spawnBuildingFn);
  }
}

/** Station 3-4 defenders at each expansion Hatchery */
function defendExpansions(world: World, map: MapData): void {
  if (brain.armyEids.size < 10) return; // don't weaken main army

  for (let i = 0; i < brain.expansionCount && i < brain.expansionLocations.length; i++) {
    const loc = brain.expansionLocations[i];
    // Check if expansion Hatchery still alive
    let hatchAlive = false;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (!isHatchType(buildingType[eid])) continue;
      if (hpCurrent[eid] <= 0) continue;
      const dx = posX[eid] / TILE_SIZE - loc.col;
      const dy = posY[eid] / TILE_SIZE - loc.row;
      if (dx * dx + dy * dy < 16) { hatchAlive = true; break; }
    }

    if (!hatchAlive) {
      // Expansion dead: return defenders to army
      const defenders = brain.expansionDefenseEids.get(i);
      if (defenders) {
        for (const eid of defenders) {
          if (entityExists(world, eid) && hpCurrent[eid] > 0) brain.armyEids.add(eid);
        }
        brain.expansionDefenseEids.delete(i);
      }
      continue;
    }

    // Ensure 3-4 defenders stationed
    if (!brain.expansionDefenseEids.has(i)) brain.expansionDefenseEids.set(i, new Set());
    const defenders = brain.expansionDefenseEids.get(i)!;
    const targetDefenders = 3;
    if (defenders.size >= targetDefenders) continue;

    const needed = targetDefenders - defenders.size;
    let assigned = 0;
    for (const eid of brain.armyEids) {
      if (assigned >= needed) break;
      if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
      defenders.add(eid);
      brain.armyEids.delete(eid);
      // Send to expansion
      commandMode[eid] = CommandMode.AttackMove;
      const startTile = worldToTile(posX[eid], posY[eid]);
      const tilePath = findPath(map, startTile.col, startTile.row, loc.col, loc.row);
      if (tilePath.length > 0) {
        const wp: Array<[number, number]> = tilePath.map(([c, r]) => {
          const p = tileToWorld(c, r);
          return [p.x, p.y] as [number, number];
        });
        setPath(eid, wp);
      }
      assigned++;
    }
  }
}

// ─────────────────────────────────────────
// B.4b — Auto-build Terran buildings on time schedule
// ─────────────────────────────────────────
function checkTerranBuildingSchedule(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
  gameTime: number,
): void {
  const cc = findTerranCC(world);
  if (cc === 0) return;
  const ccTile = worldToTile(posX[cc], posY[cc]);

  for (let i = 0; i < TERRAN_BUILDING_SCHEDULE.length; i++) {
    if (brain.terranBuildingsPlaced.has(i)) continue;
    const entry = TERRAN_BUILDING_SCHEDULE[i];
    if (gameTime >= entry.minTime) {
      const col = ccTile.col + entry.colOffset;
      const row = ccTile.row + entry.rowOffset;
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, spawnBuildingFn)) {
        brain.terranBuildingsPlaced.add(i);
      }
    }
  }
}

// ─────────────────────────────────────────
// B.6 — Persistent Harassment Squad Logic
// ─────────────────────────────────────────
/** Find actual enemy worker clusters for harassment targeting */
function findHarassTarget(world: World, secondary: boolean): { col: number; row: number } {
  // Scan for enemy workers
  let bestEid = 0;
  let bestDist = secondary ? -Infinity : Infinity;
  const baseTile = brain.playerBaseTile;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH | WORKER)) continue;
    if (faction[eid] === brain.currentAIFaction || faction[eid] === 0) continue;
    if (hpCurrent[eid] <= 0) continue;
    const dx = posX[eid] / TILE_SIZE - baseTile.col;
    const dy = posY[eid] / TILE_SIZE - baseTile.row;
    const distSq = dx * dx + dy * dy;
    // Primary: closest worker cluster to player base. Secondary: furthest (expansion workers).
    if (secondary ? distSq > bestDist : distSq < bestDist) {
      bestDist = distSq;
      bestEid = eid;
    }
  }
  if (bestEid > 0) {
    return worldToTile(posX[bestEid], posY[bestEid]);
  }
  // Fallback: use intel or player base
  if (brain.intel.lastKnownEnemyX > 0) {
    return worldToTile(brain.intel.lastKnownEnemyX, brain.intel.lastKnownEnemyY);
  }
  return secondary ? brain.scoutWaypoints[brain.scoutWaypoints.length - 1] : brain.playerBaseTile;
}

function runHarassSquads(world: World, map: MapData): void {
  // Dead units already pruned in pruneDeadUnits()

  // Fill squads from newly spawned units in armyEids
  fillHarassSquad(brain.harassSquad1, HARASS_SQUAD_SIZE);
  fillHarassSquad(brain.harassSquad2, HARASS_SQUAD_SIZE);

  // Dynamic harassment targets: find actual enemy worker clusters
  const target1 = findHarassTarget(world, false);
  const target2 = findHarassTarget(world, true);
  moveHarassSquadToTarget(world, map, brain.harassSquad1, target1);
  moveHarassSquadToTarget(world, map, brain.harassSquad2, target2);
}

function fillHarassSquad(squad: Set<number>, maxSize: number): void {
  if (squad.size >= maxSize) return;
  const needed = maxSize - squad.size;
  let assigned = 0;
  for (const eid of brain.armyEids) {
    if (assigned >= needed) break;
    if (unitType[eid] === UnitType.Zergling) {
      squad.add(eid);
      brain.armyEids.delete(eid);
      assigned++;
    }
  }
}

function moveHarassSquadToTarget(
  world: World,
  map: MapData,
  squad: Set<number>,
  target: { col: number; row: number },
): void {
  if (squad.size === 0) return;

  const targetWorld = tileToWorld(target.col, target.row);

  // Check if any enemy workers are at the target area
  let hasEnemyNearTarget = false;
  const scanRange = 8 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (faction[eid] === brain.currentAIFaction || faction[eid] === 0) continue;
    if (hpCurrent[eid] <= 0) continue;
    const dx = posX[eid] - targetWorld.x;
    const dy = posY[eid] - targetWorld.y;
    if (dx * dx + dy * dy < scanRangeSq) {
      hasEnemyNearTarget = true;
      break;
    }
  }

  for (const eid of squad) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    // Only re-path units that have finished their path
    if (movePathIndex[eid] >= 0) continue;

    commandMode[eid] = CommandMode.AttackMove;
    if (hasEnemyNearTarget) {
      pathTo(eid, targetWorld.x, targetWorld.y, map);
    } else {
      // Patrol between target and a secondary point
      const patrolTarget = tileToWorld(
        target.col + HARASS_PATROL_OFFSET,
        target.row + HARASS_PATROL_OFFSET,
      );
      pathTo(eid, patrolTarget.x, patrolTarget.y, map);
    }
  }
}

// ─────────────────────────────────────────
// B.2 — Vanguard Map Presence
// ─────────────────────────────────────────
function updateVanguard(world: World, map: MapData): void {
  // Dead units already pruned in pruneDeadUnits()

  const armySizeCap = Math.floor(MAX_WAVE_SIZE * DIFFICULTY_CONFIGS[brain.currentDifficulty].armySizeCapMultiplier);
  const threshold = Math.min(
    Math.floor((FIRST_WAVE_SIZES[brain.currentDifficulty] + brain.waveCount * WAVE_SIZE_GROWTH) * brain.personality.aggressionMult),
    armySizeCap,
  );

  // At 50% wave threshold, split off units to vanguard
  if (!brain.isAttacking && brain.armyEids.size >= threshold * 0.5 && brain.vanguardEids.size < VANGUARD_SIZE) {
    const needed = VANGUARD_SIZE - brain.vanguardEids.size;
    let moved = 0;
    for (const eid of brain.armyEids) {
      if (moved >= needed) break;
      if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
      brain.vanguardEids.add(eid);
      brain.armyEids.delete(eid);
      // Send to map center
      commandMode[eid] = CommandMode.AttackMove;
      const dest = tileToWorld(VANGUARD_TILE.col, VANGUARD_TILE.row);
      pathTo(eid, dest.x, dest.y, map);
      moved++;
    }
  }
}

function mergeVanguardIntoArmy(): void {
  for (const eid of brain.vanguardEids) {
    brain.armyEids.add(eid);
  }
  brain.vanguardEids.clear();
}

// ─────────────────────────────────────────
// B.5 — Reactive Intel-Driven Threat Response
// ─────────────────────────────────────────
function estimateThreatLevel(world: World): number {
  let playerValue = 0, aiValue = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (hpCurrent[eid] <= 0) continue;
    const val = hpCurrent[eid] * Math.max(1, atkDamage[eid]);
    if (faction[eid] === brain.enemyFaction) playerValue += val;
    else if (faction[eid] === brain.currentAIFaction) aiValue += val;
  }
  return aiValue > 0 ? playerValue / aiValue : 99;
}

// ─────────────────────────────────────────
// B.7 — AI Ability Usage
// ─────────────────────────────────────────
function manageQueens(world: World, gameTime: number, map: MapData, spawnBuildingFn: SpawnBuildingFn): void {
  if (brain.currentAIFaction !== Faction.Zerg) return;
  if (world.nextEid >= MAX_ENTITIES - 50) return;

  // Every Queen has a hatchery of her own; spare ones double up from the main on
  const halls: number[] = [];
  for (let h = 1; h < world.nextEid; h++) {
    if (hasComponents(world, h, BUILDING) && faction[h] === brain.currentAIFaction && isHatchType(buildingType[h]) && buildState[h] === BuildState.Complete && hpCurrent[h] > 0) halls.push(h);
  }
  if (halls.length === 0) return;
  let rank = -1;
  for (const eid of brain.queenEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    rank++;
    const home = halls[rank % halls.length];
    const distance = Math.hypot(posX[home] - posX[eid], posY[home] - posY[eid]);

    // Inject if energy available and Hatchery not already injected
    const layer = creepLayer(world, eid);
    if (energy[eid] >= INJECT_LARVA_COST && injectTimer[home] <= 0 && !layer && distance <= QUEEN_LEASH) {
      if (spendAPM(APM_COST_MACRO)) {
        energy[eid] -= INJECT_LARVA_COST;
        injectTimer[home] = gameTime + INJECT_LARVA_TIME;
      }
    } else if (energy[eid] >= CREEP_TUMOR_COST && (layer || energy[eid] >= 2 * INJECT_LARVA_COST) && countTumors(world) < MAX_STARTER_TUMORS && spendAPM(APM_COST_MACRO)) {
      // Injects first; spare energy goes into creep
      const spot = tumorSpot(map, posX[eid], posY[eid], ...towardsEnemy(), 3);
      if (spot) plantTumor(world, eid, spot.x, spot.y, map, gameTime, spawnBuildingFn);
    }

    if (distance > QUEEN_LEASH && movePathIndex[eid] < 0) {
      commandMode[eid] = CommandMode.Move;
      pathTo(eid, posX[home], posY[home], map);
    }
  }
}

const QUEEN_LEASH = 8 * TILE_SIZE;

/** Queens lay tumors until this many stand; from there each one spreads by itself. */
const MAX_STARTER_TUMORS = 6;

/** The Queens beyond one per base look after creep, unless enough of it stands already. */
function creepLayer(world: World, queen: number): boolean {
  let rank = 0;
  for (const eid of brain.queenEids) { if (eid === queen) break; rank++; }
  return (rank === 1 || rank >= countAIBases(world)) && brain.queenEids.size > 1 && countTumors(world) < MAX_STARTER_TUMORS;
}

function countTumors(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (isTumor(eid) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && hasComponents(world, eid, BUILDING)) count++;
  return count;
}

function towardsEnemy(): [number, number] {
  const at = tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
  return [at.x, at.y];
}

/** Chain creep towards the enemy, stopping short of their base. */
function spreadCreep(world: World, map: MapData, gameTime: number, spawnBuildingFn: SpawnBuildingFn): void {
  const [goalX, goalY] = towardsEnemy();
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!tumorReady(eid, gameTime) || faction[eid] !== brain.currentAIFaction || !hasComponents(world, eid, BUILDING)) continue;
    if (Math.hypot(posX[eid] - goalX, posY[eid] - goalY) < 30 * TILE_SIZE || !spendAPM(APM_COST_MACRO)) continue;
    // A little sideways variety keeps the chains from running into one line
    const spread = ((eid % 3) - 1) * 12 * TILE_SIZE;
    const spot = tumorSpot(map, posX[eid], posY[eid], goalX + spread, goalY - spread);
    if (spot) plantTumor(world, eid, spot.x, spot.y, map, gameTime, spawnBuildingFn);
  }
}


function runBunkers(world: World, map: MapData, resources: Record<number, PlayerResources>, gameTime: number, spawnBuildingFn: SpawnBuildingFn): void {
  if (gameTime < 150) return;
  const [goalX, goalY] = towardsEnemy();
  for (let i = 0; i < Math.min(2, brain.expansionCount); i++) {
    if (brain.bunkerSites.has(i) || brain.terranArmyEids.size < 4) continue;
    const loc = brain.expansionLocations[i];
    const at = tileToWorld(loc.col, loc.row);
    const angle = Math.atan2(goalY - at.y, goalX - at.x);
    if (aiBuildBuilding(world, BuildingType.Bunker, Math.round(loc.col + Math.cos(angle) * 7), Math.round(loc.row + Math.sin(angle) * 7), map, resources, spawnBuildingFn)) brain.bunkerSites.add(i);
  }
  for (const eid of brain.garrisonEids) if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.garrisonEids.delete(eid);
  let free = [...brain.garrisonEids].filter((eid) => loadedInto[eid] === 0);
  for (let bunker = 1; bunker < world.nextEid; bunker++) {
    if (!hasComponents(world, bunker, BUILDING) || !isBunker(bunker) || faction[bunker] !== brain.currentAIFaction || hpCurrent[bunker] <= 0 || buildState[bunker] !== BuildState.Complete) continue;
    const near = (a: number, b: number): number => Math.hypot(posX[a] - posX[bunker], posY[a] - posY[bunker]) - Math.hypot(posX[b] - posX[bunker], posY[b] - posY[bunker]);
    const wanted = cargoCapacity[bunker] - cargoCount[bunker];
    const coming = free.sort(near).slice(0, wanted);
    if (coming.length < wanted && brain.terranArmyEids.size > 4) {
      const recruit = [...brain.terranArmyEids].filter((eid) => unitType[eid] === UnitType.Marine && hpCurrent[eid] > 0).sort(near)[0];
      if (recruit !== undefined) { brain.terranArmyEids.delete(recruit); brain.garrisonEids.add(recruit); coming.push(recruit); }
    }
    free = free.filter((eid) => !coming.includes(eid));
    for (const eid of coming) {
      if (Math.hypot(posX[eid] - posX[bunker], posY[eid] - posY[bunker]) <= 3 * TILE_SIZE) board(world, bunker, eid);
      else if (movePathIndex[eid] < 0) { commandMode[eid] = CommandMode.Move; targetEntity[eid] = -1; pathTo(eid, posX[bunker], posY[bunker], map); }
    }
  }
  // Nobody to guard any more: back to the army
  for (const eid of free) brain.garrisonEids.delete(eid);
}

/** Short-lived units fight by themselves and never join an army. */
const SUMMONED: ReadonlySet<number> = new Set([UnitType.Locust, UnitType.Broodling, UnitType.AutoTurret]);

function nearestEnemy(world: World, eid: number, tiles: number, wants: (other: number) => boolean): number {
  let best = 0;
  let bestDistance = (tiles * TILE_SIZE) ** 2;
  for (let other = 1; other < world.nextEid; other++) {
    if (faction[other] !== brain.enemyFaction || hpCurrent[other] <= 0 || loadedInto[other] > 0 || !hasComponents(world, other, POSITION | HEALTH) || !wants(other)) continue;
    const distance = (posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = other; }
  }
  return best;
}

/** Whether at least `count` enemy units are close. */
function enemiesWithin(world: World, eid: number, tiles: number, count: number): boolean {
  const reach = (tiles * TILE_SIZE) ** 2;
  for (let other = 1; other < world.nextEid; other++) {
    if (faction[other] !== brain.enemyFaction || hpCurrent[other] <= 0 || !hasComponents(world, other, UNIT_TYPE) || hasComponents(world, other, BUILDING)) continue;
    if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 <= reach && --count === 0) return true;
  }
  return false;
}

function runSpecialists(world: World, map: MapData, gameTime: number): void {
  if (gameTime < brain.nextSpecialists) return;
  brain.nextSpecialists = gameTime + 0.25;
  const grounded = (other: number): boolean => isAir[other] === 0;
  const groundUnit = (other: number): boolean => isAir[other] === 0 && !hasComponents(world, other, BUILDING);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING)) continue;
    let resume = false;
    switch (unitType[eid]) {
      case UnitType.Lurker:
      case UnitType.WidowMine: {
        const reach = unitType[eid] === UnitType.Lurker ? 8 : 5;
        const seek = unitType[eid] === UnitType.Lurker ? grounded : (other: number): boolean => !hasComponents(world, other, BUILDING);
        if (burrowed[eid] === 0) { if (nearestEnemy(world, eid, reach, seek) > 0) setBurrow(world, eid, true, gameTime); }
        else if (nearestEnemy(world, eid, reach + 3, seek) === 0) resume = setBurrow(world, eid, false, gameTime);
        break;
      }
      case UnitType.SiegeTank: {
        if (siegeMode[eid] === SiegeMode.Mobile) { if (nearestEnemy(world, eid, 12, grounded) > 0) toggleSiegeMode(world, [eid], gameTime); }
        else if (siegeMode[eid] === SiegeMode.Sieged && nearestEnemy(world, eid, 15, grounded) === 0) { toggleSiegeMode(world, [eid], gameTime); resume = true; }
        break;
      }
      case UnitType.Marine:
      case UnitType.Marauder: {
        // Stim for a fight, not for a lone scout, and never on a wounded soldier
        if (brain.currentDifficulty === Difficulty.Easy || !brain.cachedResources?.[brain.currentAIFaction]?.upgrades[UpgradeType.StimPack]) break;
        if (stimEndTime[eid] > gameTime || hpCurrent[eid] < hpMax[eid] * 0.6 || targetEntity[eid] <= 0) break;
        if (enemiesWithin(world, eid, 8, 4)) applyStim(world, [eid], gameTime);
        break;
      }
      case UnitType.SwarmHost: {
        const target = nearestEnemy(world, eid, 16, grounded);
        if (target > 0) spawnLocusts(world, eid, posX[target], posY[target], gameTime);
        break;
      }
      case UnitType.Liberator: {
        if (zoneState[eid] === 0) {
          const target = nearestEnemy(world, eid, 10, groundUnit);
          if (target > 0 && nearestEnemy(world, eid, 7, (other) => isAir[other] === 1) === 0) deployZone(world, eid, posX[target], posY[target], gameTime);
        } else if (nearestEnemy(world, eid, 16, groundUnit) === 0) resume = leaveZone(eid, gameTime);
        break;
      }
      case UnitType.Raven: {
        if (energy[eid] < 50) break;
        const target = nearestEnemy(world, eid, 7, grounded);
        if (target > 0) dropAutoTurret(world, eid, (posX[eid] + posX[target]) / 2, (posY[eid] + posY[target]) / 2, map, gameTime);
        break;
      }
      default: break;
    }
    if (resume) brain.regroup.set(eid, gameTime + 2.5);
  }
  // Back to the attack once they can move again
  for (const [eid, at] of brain.regroup) {
    if (gameTime < at) continue;
    brain.regroup.delete(eid);
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0 || !brain.isAttacking) continue;
    const target = findAttackTarget(world);
    commandMode[eid] = CommandMode.AttackMove;
    pathTo(eid, target.x, target.y, map);
  }
}

function runAIAbilities(world: World, _gameTime: number): void {
  // Queen inject is now handled by manageQueens()
  // This function remains for future non-Queen army abilities
  void world;
}

// ─────────────────────────────────────────
// Terran AI Module
// ─────────────────────────────────────────

registerEntityLifecycleCleanup((_world, eid) => {
  for (const mind of brains.values()) {
    for (const roster of [mind.armyEids, mind.harassEids, mind.scoutEids, mind.defenseEids, mind.queenEids, mind.harassSquad1, mind.harassSquad2, mind.vanguardEids, mind.terranArmyEids, mind.garrisonEids]) roster.delete(eid);
    mind.regroup.delete(eid);
    for (const defenders of mind.expansionDefenseEids.values()) defenders.delete(eid);
  }
});

function runTerranAI(
  world: World,
  _dt: number,
  gameTime: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
): void {
  brain.currentMap = map;
  const diffConfig = DIFFICULTY_CONFIGS[brain.currentDifficulty];

  // ── APM refill for Terran AI ──
  const terranElapsed = gameTime - brain.lastDecisionTime;
  if (terranElapsed > 0) refillAPM(terranElapsed);

  // Build order execution (runs first, takes priority)
  executeBuildOrder(world, resources, gameTime, spawnBuildingFn, map);

  // Base defense check (B.1)
  checkBaseUnderAttack(world, gameTime, map, resources);
  updateDefenseGroup(world, gameTime);

  // Macro management (worker production, supply, idle workers)
  runMacroManagement(world, map, resources, gameTime, spawnBuildingFn);

  runBunkers(world, map, resources, gameTime, spawnBuildingFn);

  runSpecialists(world, map, gameTime);

  // Clean up dead army units
  for (const eid of [...brain.terranArmyEids]) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.terranArmyEids.delete(eid);
  }

  // Claim newly produced units into army
  claimNewUnits(world);

  // Keep every production building busy (APM-gated)
  const res = resources[brain.currentAIFaction];
  if (res && !brain.savingForBase && world.nextEid < MAX_ENTITIES - 50) {
    for (let i = 0; i < 4 && res.minerals >= 50 && brain.apmBudget >= APM_COST_SPAWN; i++) {
      if (!trainTerranUnit(world, resources)) break;
      spendAPM(APM_COST_SPAWN);
    }
  }

  // Move out once the next wave is big enough
  const targetSize = Math.min(TERRAN_FIRST_WAVE[brain.currentDifficulty] + brain.waveCount * 6, Math.floor(40 * diffConfig.armySizeCapMultiplier));
  if (brain.terranArmyEids.size >= targetSize && gameTime - brain.terranLastWaveTime > TERRAN_WAVE_GAP) {
    const target = findAttackTarget(world);
    sendUnitsToAttack(world, map, brain.terranArmyEids, target.x, target.y, pickAttackAngle(target.x, target.y, map));
    brain.terranLastWaveTime = gameTime;
    brain.waveCount++;
    brain.isAttacking = true;
  } else if (brain.terranArmyEids.size < 3) {
    brain.isAttacking = false;
  }
}

const TERRAN_FIRST_WAVE: Record<Difficulty, number> = {
  [Difficulty.Easy]: 6, [Difficulty.Normal]: 10, [Difficulty.Hard]: 12, [Difficulty.Brutal]: 14,
};
/** Seconds between waves, so reinforcements gather instead of trickling in. */
const TERRAN_WAVE_GAP = 60;

/** Queue the most useful unit that can be made now: tanks and Medivacs first, bio with everything else. */
function trainTerranUnit(world: World, resources: Record<number, PlayerResources>): boolean {
  const army = brain.terranArmyEids.size;
  const have = countArmy(world, brain.terranArmyEids);
  const wish: UnitType[] = [];
  if ((have.get(UnitType.SiegeTank) ?? 0) < Math.max(1, army / 6)) wish.push(UnitType.SiegeTank);
  if ((have.get(UnitType.Medivac) ?? 0) < army / 9) wish.push(UnitType.Medivac);
  if (brain.cachedGameTime > 360 && (have.get(UnitType.Liberator) ?? 0) < army / 18) wish.push(UnitType.Liberator);
  if (brain.cachedGameTime > 420 && (have.get(UnitType.Raven) ?? 0) < 1) wish.push(UnitType.Raven);
  if ((have.get(UnitType.Marauder) ?? 0) < army / 4) wish.push(UnitType.Marauder);
  wish.push(UnitType.Marine);
  // An idle building that could make something better than a Marine gets the minerals first, as long as the gas is there
  const res = resources[brain.currentAIFaction];
  for (const type of wish) {
    if (aiQueueUnit(world, type, resources)) return true;
    if (type !== UnitType.Marine && res.minerals < 400 && res.gas >= UNIT_DEFS[type]!.costGas && res.minerals < UNIT_DEFS[type]!.costMinerals && hasIdleProducer(world, type)) return false;
  }
  return false;
}

function hasIdleProducer(world: World, type: UnitType): boolean {
  const tech = UNIT_TECH[type];
  if (tech !== undefined && !hasCompletedBuilding(world, brain.currentAIFaction, tech)) return false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
    if (addonPending[eid] > 0 || !BUILDING_DEFS[buildingType[eid]]!.produces.includes(type) || (TECHLAB_UNITS.has(type) && addonType[eid] !== AddonType.TechLab)) continue;
    if (queuedCount(eid) < (addonType[eid] === AddonType.Reactor ? 2 : 1)) return true;
  }
  return false;
}

function countArmy(world: World, army: Set<number>): Map<UnitType, number> {
  const count = new Map<UnitType, number>();
  for (const eid of army) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    const type = unitType[eid] as UnitType;
    count.set(type, (count.get(type) ?? 0) + 1);
  }
  return count;
}

// ─────────────────────────────────────────
// Main system entry
// ─────────────────────────────────────────
export function aiSystem(
  world: World,
  dt: number,
  gameTime: number,
  map: MapData,
  spawnFn: SpawnFn,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
): void {
  for (const mind of brains.values()) {
    brain = mind;
    think(world, dt, gameTime, map, spawnFn, resources, spawnBuildingFn);
  }
}

function think(
  world: World,
  _dt: number,
  gameTime: number,
  map: MapData,
  _spawnFn: SpawnFn,
  resources: Record<number, PlayerResources>,
  spawnBuildingFn: SpawnBuildingFn,
): void {
  brain.currentMap = map;
  brain.cachedResources = resources;
  brain.cachedGameTime = gameTime;

  if (brain.currentAIFaction === Faction.Terran) {
    runTerranAI(world, _dt, gameTime, map, resources, spawnBuildingFn);
    return;
  }

  if (gameTime < INITIAL_DELAYS[brain.currentDifficulty] + brain.personality.timingOffset) return;

  // B.1 — Defense group runs every tick for accurate timing
  updateDefenseGroup(world, gameTime);

  brain.tickCounter++;
  if (brain.tickCounter < DECISION_INTERVAL) return;
  brain.tickCounter = 0;

  const elapsed = gameTime - brain.lastDecisionTime;
  brain.lastDecisionTime = gameTime;
  if (elapsed <= 0) return;

  // ── Iteration 1: Refill APM budget ──
  refillAPM(elapsed);

  pruneDeadUnits(world);
  claimNewUnits(world);
  gatherIntelFromUnits(world);

  // Base defense check (B.1) — free, always runs (survival instinct)
  checkBaseUnderAttack(world, gameTime, map, resources);

  const diffConfig = DIFFICULTY_CONFIGS[brain.currentDifficulty];

  // Macro management (idle workers, supply, worker production, tech buildings)
  runMacroManagement(world, map, resources, gameTime, spawnBuildingFn);

  // Injects and creep before the army gets to spend the action budget
  if (brain.currentAIFaction === Faction.Zerg) {
    manageQueens(world, gameTime, map, spawnBuildingFn);
    spreadCreep(world, map, gameTime, spawnBuildingFn);
    runSpecialists(world, map, gameTime);
  }

  // Rebuild critical buildings if destroyed
  checkCriticalBuildings(world, map, resources, spawnBuildingFn);

  // Attempt expansion after wave 5
  if (brain.waveCount >= 5 && !brain.hasExpanded) {
    attemptExpansion(world, resources, spawnBuildingFn);
  }

  // Build order execution (runs first, takes priority)
  executeBuildOrder(world, resources, gameTime, spawnBuildingFn, map);

  // Spawn units (APM-gated, macro cost)
  const spawnsThisTick = Math.min(MAX_SPAWNS_PER_DECISION, 2 + Math.floor(brain.waveCount / 2));
  for (let i = 0; i < spawnsThisTick; i++) {
    if (!spendAPM(APM_COST_MACRO)) break;
    trySpawnUnit(world, resources);
  }

  // Scouting (APM-gated)
  if (gameTime - brain.lastScoutSendTime > SCOUT_INTERVAL && brain.scoutEids.size < 2) {
    if (spendAPM(APM_COST_SCOUT)) {
      sendScout(world, map, gameTime);
    }
  }

  // ── Iteration 4: Adaptive strategy ──
  updateStrategy(world, gameTime);

  // Retreat check (before attack decision)
  if (brain.isAttacking && !brain.retreating) {
    checkRetreat(world, map, gameTime);
  }
  if (brain.retreating) {
    checkRegroupComplete(world, gameTime, diffConfig.waveIntervalBase);
  }

  // B.2 — Vanguard map presence
  updateVanguard(world, map);

  // B.6 — Persistent harassment squads
  runHarassSquads(world, map);

  // Staging check: army gathers before attack launch
  checkStagingComplete(world, map, gameTime);

  // Attack or harass
  const prevWave = brain.waveCount;
  if (!brain.retreating && !brain.isStaging) {
    decideAttack(world, map, gameTime, diffConfig);
    if (gameTime - brain.lastHarassTime > HARASSMENT_INTERVALS[brain.currentDifficulty] * brain.personality.aggressionMult && !brain.isAttacking && brain.armyEids.size >= 3) {
      sendHarassment(world, map, gameTime);
    }
  }

  // B.8 — After wave 12: bonus Ultralisk per wave (queued through production)
  if (brain.waveCount > prevWave && brain.waveCount >= 12 && world.nextEid < MAX_ENTITIES - 50) {
    aiQueueUnit(world, UnitType.Ultralisk, resources);
  }

  // ── Iteration 2: Tactical micro (APM-gated) ──
  if (brain.isAttacking || brain.defenseEids.size > 0) {
    runTacticalMicro(world, map, gameTime);
  }

  // ── Iteration 3: Engagement positioning ──
  if (brain.isAttacking) {
    runEngagementPositioning(world, map, gameTime);
  }

  // ── Iteration 5: Combat awareness ──
  if (brain.isAttacking || brain.defenseEids.size > 0) {
    runCombatAwareness(world, map, gameTime);
  }


  // B.7 — AI ability usage (APM-gated)
  runAIAbilities(world, gameTime);

  // Defend expansions with stationed guards
  defendExpansions(world, map);
}

// ─────────────────────────────────────────
// Intel gathering (from what AI units can see)
// ─────────────────────────────────────────
function gatherIntelFromUnits(world: World): void {
  // Check what each Zerg unit can see
  brain.intel.marineSeen = 0;
  brain.intel.marauderSeen = 0;
  brain.intel.tankSeen = 0;
  brain.intel.medivacSeen = 0;
  brain.intel.buildingsSeen = 0;

  // Collect all AI unit positions for sight checks
  const zergPositions: Array<{ x: number; y: number }> = [];
  for (const eid of brain.armyEids) {
    if (entityExists(world, eid) && hpCurrent[eid] > 0) {
      zergPositions.push({ x: posX[eid], y: posY[eid] });
    }
  }
  for (const eid of brain.scoutEids) {
    if (entityExists(world, eid) && hpCurrent[eid] > 0) {
      zergPositions.push({ x: posX[eid], y: posY[eid] });
    }
  }

  if (zergPositions.length === 0) return;

  const sightRange = 8 * TILE_SIZE; // 8 tiles sight
  const sightRangeSq = sightRange * sightRange;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (faction[eid] !== brain.enemyFaction) continue;
    if (hpCurrent[eid] <= 0) continue;

    const ex = posX[eid];
    const ey = posY[eid];

    // Check if any Zerg unit can see this entity
    let canSee = false;
    for (const zp of zergPositions) {
      const dx = ex - zp.x;
      const dy = ey - zp.y;
      if (dx * dx + dy * dy <= sightRangeSq) {
        canSee = true;
        break;
      }
    }
    if (!canSee) continue;

    // Record intel
    if (hasComponents(world, eid, BUILDING)) {
      brain.intel.buildingsSeen++;
      brain.intel.lastKnownEnemyX = ex;
      brain.intel.lastKnownEnemyY = ey;
      brain.intel.hasScoutedBase = true;
    } else if (hasComponents(world, eid, UNIT_TYPE)) {
      const ut = unitType[eid] as UnitType;
      switch (ut) {
        case UnitType.Marine: brain.intel.marineSeen++; break;
        case UnitType.Marauder: brain.intel.marauderSeen++; break;
        case UnitType.SiegeTank: brain.intel.tankSeen++; break;
        case UnitType.Medivac: brain.intel.medivacSeen++; break;
      }
      brain.intel.lastKnownEnemyX = ex;
      brain.intel.lastKnownEnemyY = ey;
    }
  }
}

// ─────────────────────────────────────────
// Reactive composition (counter what we've scouted)
// ─────────────────────────────────────────
function getReactiveWeights(): Array<{ type: UnitType; costM: number; costG: number; weight: number }> {
  const base = getPhaseWeights();

  // No intel yet — use base weights
  const totalSeen = brain.intel.marineSeen + brain.intel.marauderSeen + brain.intel.tankSeen + brain.intel.medivacSeen;
  if (totalSeen === 0) return base;

  // Adjust weights based on what we've seen
  const weights = base.map(u => ({ ...u }));

  for (const w of weights) {
    switch (w.type) {
      case UnitType.Baneling:
        // Banelings counter Marines (high DPS splash vs bio)
        if (brain.intel.marineSeen > 3) w.weight += 25;
        break;
      case UnitType.Roach:
        // Roaches counter Marauders (tanky, absorb concussive)
        if (brain.intel.marauderSeen > 2) w.weight += 15;
        break;
      case UnitType.Hydralisk:
        // Hydralisks counter Medivacs (ranged AA) and Tanks (outrange in unsieged)
        if (brain.intel.medivacSeen > 0 || brain.intel.tankSeen > 0) w.weight += 20;
        break;
      case UnitType.Zergling:
        // Zerglings are good for surrounding tanks, less good vs bio ball
        if (brain.intel.tankSeen > 1 && brain.intel.marineSeen < 3) w.weight += 10;
        if (brain.intel.marineSeen > 5) w.weight = Math.max(5, w.weight - 15);
        break;
    }
  }

  return weights;
}

function getPhaseWeights() {
  const phase = getPhase();
  switch (phase) {
    case AIPhase.EarlyGame: return [...EARLY_GAME_UNITS];
    case AIPhase.MidGame: return [...MID_GAME_UNITS];
    case AIPhase.LateGame:
      // Ultralisk only available after wave 8
      return brain.waveCount >= 8
        ? [...LATE_GAME_UNITS]
        : LATE_GAME_UNITS.filter(u => u.type !== UnitType.Ultralisk);
  }
}

// ─────────────────────────────────────────
// Scouting
// ─────────────────────────────────────────
function sendScout(world: World, map: MapData, gameTime: number): void {
  brain.lastScoutSendTime = gameTime;

  // Pick a Zergling from the army to send scouting
  let scoutEid = 0;
  for (const eid of brain.armyEids) {
    if (unitType[eid] === UnitType.Zergling && entityExists(world, eid) && hpCurrent[eid] > 0) {
      scoutEid = eid;
      break;
    }
  }
  if (scoutEid === 0) return;

  brain.armyEids.delete(scoutEid);
  brain.scoutEids.add(scoutEid);

  // Pick a random scout waypoint
  const wp = brain.scoutWaypoints[rng.nextInt(brain.scoutWaypoints.length)];
  const dest = tileToWorld(wp.col, wp.row);

  commandMode[scoutEid] = CommandMode.AttackMove;
  pathTo(scoutEid, dest.x, dest.y, map);
}

// ─────────────────────────────────────────
// Retreat logic
// ─────────────────────────────────────────
function checkRetreat(world: World, map: MapData, gameTime: number): void {
  let totalHp = 0;
  let totalMaxHp = 0;
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    totalHp += hpCurrent[eid];
    totalMaxHp += hpMax[eid];
  }
  if (totalMaxHp === 0) return;

  const ratio = totalHp / totalMaxHp;
  if (ratio < RETREAT_HP_RATIO && brain.armyEids.size > 2) {
    brain.retreating = true;
    brain.isAttacking = false;
    brain.lastRetreatTime = gameTime;

    // Regroup near Hatchery
    const hatch = findZergHatchery(world);
    if (hatch > 0) {
      brain.regroupX = posX[hatch];
      brain.regroupY = posY[hatch];
    } else {
      const base = tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
      brain.regroupX = base.x;
      brain.regroupY = base.y;
    }

    // Send all army units back
    for (const eid of brain.armyEids) {
      if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
      commandMode[eid] = CommandMode.Move;
      pathTo(eid, brain.regroupX, brain.regroupY, map);
    }
  }
}

function checkRegroupComplete(world: World, gameTime: number, waveIntervalBase: number): void {
  // Enforce minimum regroup time after a retreat
  if (gameTime < brain.lastRetreatTime + RETREAT_MIN_REGROUP_TIME) return;

  // Check if most units have returned near base
  let nearBase = 0;
  let total = 0;
  const rangeSq = (10 * TILE_SIZE) * (10 * TILE_SIZE);

  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    total++;
    const dx = posX[eid] - brain.regroupX;
    const dy = posY[eid] - brain.regroupY;
    if (dx * dx + dy * dy < rangeSq) nearBase++;
  }

  if (total === 0) {
    brain.retreating = false;
    brain.attackEndTime = brain.lastDecisionTime;
    return;
  }

  // Also require army is at least 50% rebuilt (measured by count vs wave size target)
  const targetSize = Math.min(
    Math.floor((FIRST_WAVE_SIZES[brain.currentDifficulty] + brain.waveCount * WAVE_SIZE_GROWTH) * brain.personality.aggressionMult),
    MAX_WAVE_SIZE,
  );
  const rebuiltRatio = total > 0 ? brain.armyEids.size / Math.max(1, targetSize) : 0;

  if (nearBase >= total * 0.6 && rebuiltRatio >= RETREAT_REBUILT_RATIO) {
    brain.retreating = false;
    brain.attackEndTime = brain.lastDecisionTime; // Reset wave cooldown timer
  }
}

// ─────────────────────────────────────────
// Focus fire (coordinate damage on priority targets)
// ─────────────────────────────────────────
function assignFocusTargets(world: World): void {
  // Find priority targets near our army: Medivacs > Siege Tanks > Marauders > Marines
  const enemyTargets: Array<{ eid: number; priority: number }> = [];
  const armyCenter = getArmyCenter(world);
  if (!armyCenter) return;

  const scanRange = 12 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
    if (faction[eid] !== brain.enemyFaction) continue;
    if (hpCurrent[eid] <= 0) continue;

    const dx = posX[eid] - armyCenter.x;
    const dy = posY[eid] - armyCenter.y;
    if (dx * dx + dy * dy > scanRangeSq) continue;

    const ut = unitType[eid] as UnitType;
    let priority = 1;
    switch (ut) {
      case UnitType.Medivac: priority = 5; break;   // Kill healers first
      case UnitType.SiegeTank: priority = 4; break;  // Then big damage
      case UnitType.Marine: priority = 3; break;      // Then DPS
      case UnitType.Marauder: priority = 2; break;    // Then tanky
      default: priority = 1;
    }
    enemyTargets.push({ eid, priority });
  }

  if (enemyTargets.length === 0) return;

  // Sort by priority descending
  enemyTargets.sort((a, b) => b.priority - a.priority);

  // Assign units across top 3 priority targets to avoid overkill
  const topTargets = enemyTargets.slice(0, Math.min(3, enemyTargets.length));
  let targetIdx = 0;
  // Track committed damage per target to distribute evenly
  const committed = new Map<number, number>();
  for (const t of topTargets) committed.set(t.eid, 0);

  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    // Only override if unit doesn't already have a valid target
    if (targetEntity[eid] >= 1 && entityExists(world, targetEntity[eid]) && hpCurrent[targetEntity[eid]] > 0) {
      continue;
    }
    // Pick the target with least committed damage relative to HP
    let bestTgt = topTargets[0].eid;
    let bestRatio = Infinity;
    for (const t of topTargets) {
      const ratio = (committed.get(t.eid) ?? 0) / Math.max(1, hpCurrent[t.eid]);
      if (ratio < bestRatio) {
        bestRatio = ratio;
        bestTgt = t.eid;
      }
    }
    targetEntity[eid] = bestTgt;
    committed.set(bestTgt, (committed.get(bestTgt) ?? 0) + atkDamage[eid]);
    targetIdx++;
  }
}

function getArmyCenter(world: World): { x: number; y: number } | null {
  let sumX = 0, sumY = 0, count = 0;
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    sumX += posX[eid];
    sumY += posY[eid];
    count++;
  }
  if (count === 0) return null;
  return { x: sumX / count, y: sumY / count };
}

// ─────────────────────────────────────────
// Attack target selection (fog-aware, uses intel)
// ─────────────────────────────────────────
function findAttackTarget(world: World): { x: number; y: number } {
  // Priority 1: Use last known enemy position from scouting
  if (brain.intel.lastKnownEnemyX >= 0 && brain.intel.hasScoutedBase) {
    return { x: brain.intel.lastKnownEnemyX, y: brain.intel.lastKnownEnemyY };
  }

  // Priority 2: Check if any AI unit can currently SEE an enemy building
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    // Look for visible enemy buildings near this unit
    for (let other = 1; other < world.nextEid; other++) {
      if (!hasComponents(world, other, POSITION | BUILDING)) continue;
      if (faction[other] !== brain.enemyFaction || isTumor(other)) continue;
      if (hpCurrent[other] <= 0) continue;
      const dx = posX[other] - posX[eid];
      const dy = posY[other] - posY[eid];
      if (dx * dx + dy * dy < (10 * TILE_SIZE) * (10 * TILE_SIZE)) {
        return { x: posX[other], y: posY[other] };
      }
    }
    break; // Only check from one unit to avoid O(n^2)
  }

  // Priority 3: Attack the most likely player base location (starting area)
  const fallback = tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
  return { x: fallback.x, y: fallback.y };
}

// ─────────────────────────────────────────
// Varied attack angles
// ─────────────────────────────────────────
function pickAttackAngle(targetX: number, targetY: number, map: MapData): { x: number; y: number } {
  // Randomly offset the approach angle to vary attack paths
  const angle = rng.next() * Math.PI * 2;
  const offsetDist = 4 * TILE_SIZE; // 4 tiles offset from direct path
  const offsetX = Math.cos(angle) * offsetDist;
  const offsetY = Math.sin(angle) * offsetDist;

  // Create a waypoint offset from the target
  let waypointX = targetX + offsetX;
  let waypointY = targetY + offsetY;

  // Clamp to map bounds
  waypointX = Math.max(TILE_SIZE * 2, Math.min((MAP_COLS - 2) * TILE_SIZE, waypointX));
  waypointY = Math.max(TILE_SIZE * 2, Math.min((MAP_ROWS - 2) * TILE_SIZE, waypointY));

  return { x: waypointX, y: waypointY };
}

// ─────────────────────────────────────────
// Core functions
// ─────────────────────────────────────────
function pruneDeadUnits(world: World): void {
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.armyEids.delete(eid);
  }
  for (const eid of brain.harassEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.harassEids.delete(eid);
  }
  for (const eid of brain.scoutEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.scoutEids.delete(eid);
  }
  // B.6 — Prune persistent harass squads
  for (const eid of brain.harassSquad1) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.harassSquad1.delete(eid);
  }
  for (const eid of brain.harassSquad2) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.harassSquad2.delete(eid);
  }
  // B.1 — Prune defense group
  for (const eid of brain.defenseEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.defenseEids.delete(eid);
  }
  // B.2 — Prune vanguard
  for (const eid of brain.vanguardEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.vanguardEids.delete(eid);
  }
  // Prune queens
  for (const eid of brain.queenEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.queenEids.delete(eid);
  }
  // Prune expansion defenders
  for (const [, defenders] of brain.expansionDefenseEids) {
    for (const eid of defenders) {
      if (!entityExists(world, eid) || hpCurrent[eid] <= 0) defenders.delete(eid);
    }
  }
  if (brain.isAttacking && brain.armyEids.size === 0) {
    brain.isAttacking = false;
    brain.attackEndTime = brain.lastDecisionTime;
  }
}

// ─────────────────────────────────────────
// AI auto-upgrade (Zerg, after wave 3)
// ─────────────────────────────────────────
// ─────────────────────────────────────────
// Expansion logic
// ─────────────────────────────────────────

function attemptExpansion(
  world: World,
  resources: Record<number, PlayerResources>,
  spawnBuilding: SpawnBuildingFn,
): boolean {
  if (brain.expansionCount >= brain.expansionLocations.length) return false;

  const res = resources[brain.currentAIFaction];
  const base = brain.currentAIFaction === Faction.Zerg ? BuildingType.Hatchery : BuildingType.CommandCenter;
  const cost = BUILDING_DEFS[base]!.costMinerals;
  if (!res || res.minerals < cost) return false;

  const loc = brain.expansionLocations[brain.expansionCount];
  if (!brain.currentMap) return false;
  if (!isBuildable(brain.currentMap, loc.col, loc.row, 5, 5)) { brain.expansionCount++; return false; }
  const site = tileToWorld(loc.col, loc.row);
  const worker = findAIBuilder(world, site.x, site.y);
  if (worker === 0) return false;
  res.minerals -= cost;
  putToWork(world, worker, spawnBuilding(base, brain.currentAIFaction, loc.col, loc.row), brain.currentMap);
  brain.expansionCount++;
  brain.hasExpanded = true;
  return true;
}

/** Research in the order a player would want it, with the time from which it is worth the money. */
const RESEARCH_PLAN: Record<Faction.Terran | Faction.Zerg, ReadonlyArray<readonly [UpgradeType, number]>> = {
  [Faction.Terran]: [
    [UpgradeType.StimPack, 150], [UpgradeType.CombatShield, 220], [UpgradeType.ConcussiveShells, 330],
    [UpgradeType.InfantryWeapons, 280], [UpgradeType.InfantryArmor, 420], [UpgradeType.VehicleWeapons, 480],
  ],
  [Faction.Zerg]: [
    [UpgradeType.MetabolicBoost, 90], [UpgradeType.GroovedSpines, 270], [UpgradeType.MuscularAugments, 330], [UpgradeType.AdrenalGlands, 480],
    [UpgradeType.ZergRanged, 280], [UpgradeType.ZergCarapace, 390], [UpgradeType.ZergMelee, 480],
  ],
};

/** Same buildings, prices and times as the player. Easy never gets past the single-step upgrades. */
function runResearch(world: World, res: PlayerResources, gameTime: number): void {
  for (const [type, from] of RESEARCH_PLAN[brain.currentAIFaction as Faction.Terran | Faction.Zerg]) {
    if (gameTime < from || (brain.currentDifficulty === Difficulty.Easy && type < UpgradeType.StimPack)) continue;
    if (getUpgradeCost(type, res.upgrades[type]) === null) continue;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
      if (canStartResearch(eid, type) && startResearch(world, eid, type, res) === 'started') return;
    }
  }
}

const enum AIPhase {
  EarlyGame = 0,
  MidGame = 1,
  LateGame = 2,
}

function getPhase(): AIPhase {
  const gt = brain.cachedGameTime;
  if (gt < 180) return AIPhase.EarlyGame;      // First 3 minutes
  if (gt < 420) return AIPhase.MidGame;         // 3-7 minutes
  return AIPhase.LateGame;                       // 7+ minutes
}

const EARLY_GAME_UNITS = [
  { type: UnitType.Zergling, costM: 25, costG: 0, weight: 70 },
  { type: UnitType.Roach, costM: 75, costG: 25, weight: 30 },
];
const MID_GAME_UNITS = [
  { type: UnitType.Zergling, costM: 25, costG: 0, weight: 30 },
  { type: UnitType.Hydralisk, costM: 100, costG: 50, weight: 25 },
  { type: UnitType.Roach, costM: 75, costG: 25, weight: 25 },
  { type: UnitType.Baneling, costM: 25, costG: 25, weight: 15 },
  { type: UnitType.Ravager, costM: 25, costG: 75, weight: 8 },
  { type: UnitType.Mutalisk, costM: 100, costG: 100, weight: 5 },
];
const LATE_GAME_UNITS = [
  { type: UnitType.Hydralisk, costM: 100, costG: 50, weight: 30 },
  { type: UnitType.Roach, costM: 75, costG: 25, weight: 25 },
  { type: UnitType.Baneling, costM: 25, costG: 25, weight: 20 },
  { type: UnitType.Zergling, costM: 25, costG: 0, weight: 15 },
  { type: UnitType.Mutalisk, costM: 100, costG: 100, weight: 10 },
  { type: UnitType.Ravager, costM: 25, costG: 75, weight: 8 },
  { type: UnitType.Corruptor, costM: 150, costG: 100, weight: 6 },
  { type: UnitType.Ultralisk, costM: 300, costG: 200, weight: 5 },
  { type: UnitType.Infestor, costM: 100, costG: 150, weight: 3 },
  { type: UnitType.Viper, costM: 100, costG: 200, weight: 3 },
];

function findZergHatchery(world: World): number {
  const bits = POSITION | BUILDING;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (faction[eid] !== Faction.Zerg) continue;
    if (!isHatchType(buildingType[eid])) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    return eid;
  }
  return 0;
}

function countArmyComposition(world: World): Map<UnitType, number> {
  const counts = new Map<UnitType, number>();
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    const ut = unitType[eid] as UnitType;
    counts.set(ut, (counts.get(ut) || 0) + 1);
  }
  return counts;
}

function findMostNeededUnit(
  target: CompositionTarget,
  current: Map<UnitType, number>,
  resources: Record<number, PlayerResources>,
): UnitType | null {
  let bestType: UnitType | null = null;
  let bestDeficit = -Infinity;
  const res = resources[brain.currentAIFaction];
  if (!res) return null;

  for (const entry of target.units) {
    const have = current.get(entry.type) || 0;
    const want = Math.max(entry.minCount || 0, Math.round(target.targetArmySize * entry.ratio));
    const deficit = want - have;
    if (deficit <= bestDeficit) continue;

    // Check affordability
    const def = UNIT_DEFS[entry.type];
    if (!def) continue;
    if (res.minerals >= def.costMinerals && res.gas >= def.costGas) {
      bestDeficit = deficit;
      bestType = entry.type;
    }
  }
  return bestType;
}

function isArmyReady(world: World, threshold: number = 0.7): boolean {
  if (!brain.activeComposition) return brain.armyEids.size >= 4; // fallback
  const current = countArmyComposition(world);
  let totalHave = 0;
  let totalWant = 0;
  for (const entry of brain.activeComposition.units) {
    const have = current.get(entry.type) || 0;
    const want = Math.max(entry.minCount || 0, Math.round(brain.activeComposition.targetArmySize * entry.ratio));
    totalHave += Math.min(have, want);
    totalWant += want;
  }
  return totalWant > 0 && (totalHave / totalWant) >= threshold;
}

function trySpawnUnit(world: World, resources: Record<number, PlayerResources>): void {
  if (brain.savingForBase || brain.savingForTech) return;
  if (world.nextEid >= MAX_ENTITIES - 50) return;

  // Composition targeting: build toward the active composition target
  if (brain.activeComposition) {
    const current = countArmyComposition(world);
    const needed = findMostNeededUnit(brain.activeComposition, current, resources);
    if (needed) {
      if (aiQueueUnit(world, needed, resources)) return;
      // Short of gas or tech: turn spare minerals into basic troops instead of waiting
      if ((resources[brain.currentAIFaction]?.minerals ?? 0) >= 250) aiQueueUnit(world, brain.currentAIFaction === Faction.Zerg ? UnitType.Zergling : UnitType.Marine, resources);
      return;
    }
  }

  // Fallback: Strategy-driven composition, then reactive, then phase weights
  const stratWeights = getStrategyWeights();
  const gasRich = (resources[brain.currentAIFaction]?.gas ?? 0) > 300;
  const options = (stratWeights ?? getReactiveWeights())
    .filter(({ type }) => UNIT_TECH[type] === undefined || hasCompletedBuilding(world, brain.currentAIFaction, UNIT_TECH[type]!))
    .map((option) => (gasRich ? { ...option, weight: option.weight * (0.3 + option.costG / 50) } : option));
  if (options.length === 0) return;
  const totalWeight = options.reduce((s, o) => s + o.weight, 0);
  let roll = rng.next() * totalWeight;
  let chosen = options[0];

  for (const opt of options) {
    roll -= opt.weight;
    if (roll <= 0) { chosen = opt; break; }
  }

  // aiQueueUnit handles resource check, deduction, larva, and production queue
  if (!aiQueueUnit(world, chosen.type, resources) && brain.currentAIFaction === Faction.Zerg && (resources[brain.currentAIFaction]?.minerals ?? 0) >= 250) {
    aiQueueUnit(world, UnitType.Zergling, resources);
  }
}

function decideAttack(world: World, map: MapData, gameTime: number, diffConfig: { waveIntervalBase: number; armySizeCapMultiplier: number }): void {
  if (brain.isAttacking) {
    // During active attack, apply focus fire
    assignFocusTargets(world);
    return;
  }

  if (brain.attackEndTime > 0 && gameTime - brain.attackEndTime < diffConfig.waveIntervalBase) return;

  // B.5 — Reactive Intel-Driven Response
  const threat = estimateThreatLevel(world);
  if (threat > 1.5) {
    // Defensive: don't attack, hold army near base
    brain.shouldAttackWhenReady = false;
    return;
  }

  // Composition-based readiness check (primary attack decision)
  if (brain.shouldAttackWhenReady && isArmyReady(world, 0.7)) {
    // Build order triggered attack and army is 70%+ ready — go!
    brain.shouldAttackWhenReady = false;
  } else if (brain.shouldAttackWhenReady) {
    // Build order wants attack but army not ready yet — wait
    return;
  } else {
    // Autonomous attack logic (after build order exhausted)
    const effectiveMaxWaveSize = brain.waveCount >= 8 ? Math.floor(MAX_WAVE_SIZE * 1.5) : MAX_WAVE_SIZE;
    const armySizeCap = Math.floor(effectiveMaxWaveSize * diffConfig.armySizeCapMultiplier);
    const threshold = Math.min(
      Math.floor((FIRST_WAVE_SIZES[brain.currentDifficulty] + brain.waveCount * WAVE_SIZE_GROWTH) * brain.personality.aggressionMult),
      armySizeCap,
    );

    const timingBonus = brain.currentStrategy === 'timing-attack' ? 0.6 : 1.0;
    const economyPunishBonus = brain.currentStrategy === 'economy-punish' ? 0.7 : 1.0;
    const adjustedThreshold = Math.floor(threshold * timingBonus * economyPunishBonus);

    // Check composition readiness OR raw army size
    const compositionReady = isArmyReady(world, 0.7);
    const sizeReady = brain.armyEids.size >= adjustedThreshold;
    const opportunistic = threat < 0.7 && brain.armyEids.size >= Math.floor(adjustedThreshold * 0.5);
    if (!compositionReady && !sizeReady && !opportunistic) return;
  }

  // APM-gated: committing to an attack wave costs action points
  if (!spendAPM(APM_COST_ATTACK_DECISION)) return;

  // B.2 — Merge vanguard back into attack force
  mergeVanguardIntoArmy();

  // Launch wave!
  brain.retreating = false;
  brain.waveCount++;

  // Grow composition target for escalating waves
  if (brain.activeComposition) {
    brain.activeComposition.targetArmySize = Math.min(brain.activeComposition.targetArmySize + 8, 60);
  }

  const target = findAttackTarget(world);

  // Small armies (< 6) skip staging for responsiveness
  if (brain.armyEids.size < 6) {
    brain.isAttacking = true;
    const angle = pickAttackAngle(target.x, target.y, map);
    sendUnitsToAttack(world, map, brain.armyEids, target.x, target.y, angle);
    return;
  }

  // Enter staging phase: gather army at staging point before attack
  brain.isStaging = true;
  brain.stagingStartTime = gameTime;
  // Staging point: halfway between AI base and target
  const hatch = findZergHatchery(world);
  const baseX = hatch > 0 ? posX[hatch] : brain.aiBaseTile.col * TILE_SIZE;
  const baseY = hatch > 0 ? posY[hatch] : brain.aiBaseTile.row * TILE_SIZE;
  brain.stagingX = (baseX + target.x) / 2;
  brain.stagingY = (baseY + target.y) / 2;
  // Send army to staging point with attack-move
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    commandMode[eid] = CommandMode.AttackMove;
    const startTile = worldToTile(posX[eid], posY[eid]);
    const endTile = worldToTile(brain.stagingX, brain.stagingY);
    const tilePath = findPath(brain.currentMap!, startTile.col, startTile.row, endTile.col, endTile.row);
    if (tilePath.length > 0) {
      const wp: Array<[number, number]> = tilePath.map(([c, r]) => {
        const p = tileToWorld(c, r);
        return [p.x, p.y] as [number, number];
      });
      setPath(eid, wp);
    }
  }
}

/** Check staging completion and launch the actual attack */
function checkStagingComplete(world: World, map: MapData, gameTime: number): void {
  if (!brain.isStaging) return;

  // Count how many army units are near staging point
  let nearCount = 0;
  let totalAlive = 0;
  const stagingRangeSq = (6 * TILE_SIZE) * (6 * TILE_SIZE);
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    totalAlive++;
    const dx = posX[eid] - brain.stagingX;
    const dy = posY[eid] - brain.stagingY;
    if (dx * dx + dy * dy <= stagingRangeSq) nearCount++;
  }

  const percentStaged = totalAlive > 0 ? nearCount / totalAlive : 0;
  const timeout = gameTime - brain.stagingStartTime > 5;

  if (percentStaged >= 0.7 || timeout) {
    // Launch attack from staging point
    brain.isStaging = false;
    brain.isAttacking = true;
    const target = findAttackTarget(world);
    if (brain.currentDifficulty >= Difficulty.Hard) {
      sendDifficultyMultiProngAttack(world, map, target.x, target.y);
    } else if (brain.armyEids.size >= 10 && rng.next() < 0.3) {
      sendMultiProngAttack(world, map, target.x, target.y);
    } else {
      const angle = pickAttackAngle(target.x, target.y, map);
      sendUnitsToAttack(world, map, brain.armyEids, target.x, target.y, angle);
    }
  }
}

function sendMultiProngAttack(world: World, map: MapData, targetX: number, targetY: number): void {
  const group1: number[] = [];
  const group2: number[] = [];
  let i = 0;

  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    if (i % 2 === 0) group1.push(eid);
    else group2.push(eid);
    i++;
  }

  const angle1 = pickAttackAngle(targetX, targetY, map);
  const angle2 = pickAttackAngle(targetX, targetY, map);

  const set1 = new Set(group1);
  const set2 = new Set(group2);
  sendUnitsToAttack(world, map, set1, targetX, targetY, angle1);
  sendUnitsToAttack(world, map, set2, targetX, targetY, angle2);
}

// Hard/Brutal multi-prong: 70% main force on primary target, 30% harass squad on alternate entry
function sendDifficultyMultiProngAttack(world: World, map: MapData, targetX: number, targetY: number): void {
  const all: number[] = [];
  for (const eid of brain.armyEids) {
    if (entityExists(world, eid) && hpCurrent[eid] > 0) all.push(eid);
  }

  const harassCount = Math.max(3, Math.floor(all.length * 0.3));
  const mainCount = all.length - harassCount;

  // Shuffle to avoid always picking the same units for harass
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }

  const mainForce = new Set(all.slice(0, mainCount));
  const harassSquad = new Set(all.slice(mainCount));

  const mainAngle = pickAttackAngle(targetX, targetY, map);
  sendUnitsToAttack(world, map, mainForce, targetX, targetY, mainAngle);

  // Harass squad attacks the alternate entry point (far side of map)
  const harassTile = getHarassTarget();
  const harassWorld = tileToWorld(harassTile.col, harassTile.row);
  sendUnitsToAttack(world, map, harassSquad, harassWorld.x, harassWorld.y);
}

function sendHarassment(world: World, map: MapData, gameTime: number): void {
  brain.lastHarassTime = gameTime;

  const harassCount = Math.min(4, brain.armyEids.size);
  let picked = 0;
  const toSend: number[] = [];

  for (const eid of brain.armyEids) {
    if (picked >= harassCount) break;
    if (unitType[eid] === UnitType.Zergling && entityExists(world, eid) && hpCurrent[eid] > 0) {
      toSend.push(eid);
      picked++;
    }
  }

  if (toSend.length < 2) return;

  for (const eid of toSend) {
    brain.armyEids.delete(eid);
    brain.harassEids.add(eid);
  }

  const target = findAttackTarget(world);
  const harassSet = new Set(toSend);
  sendUnitsToAttack(world, map, harassSet, target.x, target.y);
}

function sendUnitsToAttack(
  world: World,
  map: MapData,
  units: Set<number>,
  targetX: number,
  targetY: number,
  waypoint?: { x: number; y: number },
): void {
  const cols = Math.ceil(Math.sqrt(units.size));
  const spacing = TILE_SIZE * 0.8;
  let i = 0;

  for (const eid of units) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    const row = Math.floor(i / cols);
    const col = i % cols;
    const offsetX = (col - (cols - 1) / 2) * spacing;
    const offsetY = (row - Math.floor(units.size / cols - 1) / 2) * spacing;
    i++;

    commandMode[eid] = CommandMode.AttackMove;

    if (waypoint) {
      // Route through waypoint then to target
      pathTo(eid, waypoint.x + offsetX, waypoint.y + offsetY, map);
    } else {
      pathTo(eid, targetX + offsetX, targetY + offsetY, map);
    }
  }
}

// ═══════════════════════════════════════════
// ITERATION 2: Tactical Micro Behaviors
// ═══════════════════════════════════════════
function runTacticalMicro(world: World, map: MapData, gameTime: number): void {
  // Only run micro for difficulties that have APM budget for it
  if (brain.currentDifficulty === Difficulty.Easy) return;

  const activeUnits = brain.isAttacking ? brain.armyEids : brain.defenseEids;
  let microActions = 0;
  const maxMicroPerTick = brain.currentDifficulty === Difficulty.Brutal ? 8 : brain.currentDifficulty === Difficulty.Hard ? 4 : 2;

  for (const eid of activeUnits) {
    if (microActions >= maxMicroPerTick) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    const ut = unitType[eid] as UnitType;

    // ── Ranged kiting (Hydralisks, Roaches) ──
    if ((ut === UnitType.Hydralisk || ut === UnitType.Roach) && atkRange[eid] > 0) {
      if (tryKiteBack(world, eid, map, gameTime)) {
        microActions++;
        continue;
      }
    }

    // ── Baneling target optimization ──
    if (ut === UnitType.Baneling) {
      if (tryBanelingClumpTarget(world, eid, map)) {
        microActions++;
        continue;
      }
    }

    // ── Zergling surround ──
    if (ut === UnitType.Zergling) {
      if (trySurroundTarget(world, eid, map)) {
        microActions++;
        continue;
      }
    }

    // ── Pull wounded units back (not Zerglings — expendable) ──
    if (ut !== UnitType.Zergling && ut !== UnitType.Baneling) {
      const hpRatio = hpCurrent[eid] / Math.max(1, hpMax[eid]);
      const pullThreshold = ut === UnitType.Roach ? ROACH_REGEN_PULL_RATIO : WOUNDED_PULL_RATIO;
      if (hpRatio < pullThreshold && hpRatio > 0) {
        if (tryPullBack(world, eid, map)) {
          microActions++;
          continue;
        }
      }
    }
  }
}

/** Ranged units stutter-step: attack then back off during cooldown */
function tryKiteBack(world: World, eid: number, map: MapData, gameTime: number): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  // Only kite if we recently attacked (within cooldown window)
  const cooldown = atkCooldown[eid] / 1000; // ms to seconds
  const timeSinceAttack = gameTime - atkLastTime[eid];
  if (timeSinceAttack < 0.05 || timeSinceAttack > cooldown * STUTTER_STEP_WINDOW) return false;

  if (!spendAPM(APM_COST_MICRO)) return false;

  // Move away from target
  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 0.01) return false;

  const kiteDistPx = atkRange[eid] + KITE_RANGE_BUFFER * TILE_SIZE;
  if (dist >= kiteDistPx) return false; // already at max range

  const nx = dx / dist;
  const ny = dy / dist;
  const retreatX = posX[eid] + nx * TILE_SIZE * 2;
  const retreatY = posY[eid] + ny * TILE_SIZE * 2;

  commandMode[eid] = CommandMode.AttackMove; // will re-engage after moving
  pathTo(eid, retreatX, retreatY, map);
  return true;
}

/** Banelings seek the densest enemy clump to maximize splash */
function tryBanelingClumpTarget(world: World, eid: number, map: MapData): boolean {
  let bestClump = 0;
  let bestX = 0, bestY = 0;
  const scanRange = 10 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;
  const splashRange = 2 * TILE_SIZE;
  const splashRangeSq = splashRange * splashRange;

  // Find enemy with most nearby allies
  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    if (dx * dx + dy * dy > scanRangeSq) continue;

    // Count enemies near this one using spatial hash
    let clumpCount = 1;
    const nearby = spatialHash.queryRadius(posX[other], posY[other], splashRange);
    for (const n of nearby) {
      if (n === other) continue;
      if (faction[n] === brain.currentAIFaction || faction[n] === 0) continue;
      if (hpCurrent[n] <= 0) continue;
      clumpCount++;
    }

    if (clumpCount > bestClump) {
      bestClump = clumpCount;
      bestX = posX[other];
      bestY = posY[other];
    }
  }

  if (bestClump >= BANELING_CLUMP_THRESHOLD) {
    if (!spendAPM(APM_COST_MICRO)) return false;
    commandMode[eid] = CommandMode.AttackMove;
    pathTo(eid, bestX, bestY, map);
    return true;
  }
  return false;
}

/** Zerglings try to surround the target instead of a-moving head-on */
function trySurroundTarget(world: World, eid: number, map: MapData): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Only surround when approaching (3-6 tiles out)
  if (dist < 2 * TILE_SIZE || dist > 6 * TILE_SIZE) return false;

  if (!spendAPM(APM_COST_MICRO)) return false;

  // Calculate angle to target and offset perpendicular
  const baseAngle = Math.atan2(dy, dx);
  const offset = (rng.next() > 0.5 ? 1 : -1) * (Math.PI * 0.5 + rng.next() * SURROUND_SPREAD_ANGLE);
  const surroundAngle = baseAngle + offset;

  // Move to a flanking position near the target
  const surroundDist = 1.5 * TILE_SIZE;
  const sx = posX[tgtEid] + Math.cos(surroundAngle) * surroundDist;
  const sy = posY[tgtEid] + Math.sin(surroundAngle) * surroundDist;

  commandMode[eid] = CommandMode.AttackMove;
  pathTo(eid, sx, sy, map);
  return true;
}

/** Pull a wounded unit back toward the nearest hatchery for regen */
function tryPullBack(world: World, eid: number, map: MapData): boolean {
  if (!spendAPM(APM_COST_MICRO)) return false;

  // Find safe point (hatchery or army center)
  const hatch = findZergHatchery(world);
  let safeX: number, safeY: number;
  if (hatch > 0) {
    safeX = posX[hatch];
    safeY = posY[hatch];
  } else {
    const center = getArmyCenter(world);
    if (!center) return false;
    safeX = center.x;
    safeY = center.y;
  }

  // Move toward safe point but not all the way — just behind the front line
  const dx = safeX - posX[eid];
  const dy = safeY - posY[eid];
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 3 * TILE_SIZE) return false; // already near safe zone

  const pullDist = Math.min(4 * TILE_SIZE, dist * 0.5);
  const nx = dx / dist;
  const ny = dy / dist;

  commandMode[eid] = CommandMode.Move;
  pathTo(eid, posX[eid] + nx * pullDist, posY[eid] + ny * pullDist, map);
  return true;
}

// ═══════════════════════════════════════════
// ITERATION 3: Smart Engagement Decisions
// ═══════════════════════════════════════════
function runEngagementPositioning(world: World, map: MapData, _gameTime: number): void {
  if (brain.currentDifficulty < Difficulty.Normal) return;

  const center = getArmyCenter(world);
  if (!center) return;

  // ── Pre-engagement: form concave before contact ──
  if (!hasEnemyContact(world)) {
    formConcave(world, map, center);
    return;
  }

  // ── During engagement: flank with fast units ──
  if (brain.currentDifficulty >= Difficulty.Hard) {
    sendFlankingUnits(world, map);
  }

  // ── Disengage check: if we're losing badly, pull out ──
  const armyValue = calculateArmyValue(world, brain.currentAIFaction);
  const enemyValue = calculateArmyValue(world, brain.enemyFaction);
  if (enemyValue > 0 && armyValue / enemyValue < DISENGAGE_THRESHOLD && brain.armyEids.size > 3) {
    if (brain.currentMap) {
      // Force retreat
      checkRetreat(world, brain.currentMap, _gameTime);
    }
  }
}

/** Check if any army unit is within engagement range of an enemy */
function hasEnemyContact(world: World): boolean {
  const contactRange = COORDINATED_ENGAGE_RANGE * TILE_SIZE;
  const contactRangeSq = contactRange * contactRange;

  let checked = 0;
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    for (let other = 1; other < world.nextEid; other++) {
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
      if (hpCurrent[other] <= 0) continue;
      const dx = posX[other] - posX[eid];
      const dy = posY[other] - posY[eid];
      if (dx * dx + dy * dy < contactRangeSq) return true;
    }
    if (++checked >= 3) break; // sample up to 3 units for accuracy
  }
  return false;
}

/** Form a concave arc facing the enemy before engaging */
function formConcave(world: World, map: MapData, center: { x: number; y: number }): void {
  // Find direction toward the nearest known enemy
  let enemyX = 0, enemyY = 0;
  let found = false;

  if (brain.intel.lastKnownEnemyX >= 0) {
    enemyX = brain.intel.lastKnownEnemyX;
    enemyY = brain.intel.lastKnownEnemyY;
    found = true;
  }
  if (!found) {
    const target = tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
    enemyX = target.x;
    enemyY = target.y;
  }

  const dx = enemyX - center.x;
  const dy = enemyY - center.y;
  const baseAngle = Math.atan2(dy, dx);
  const unitCount = brain.armyEids.size;
  if (unitCount < 3) return;

  let i = 0;
  let actionsSpent = 0;
  const maxActions = brain.currentDifficulty >= Difficulty.Hard ? 6 : 3;

  for (const eid of brain.armyEids) {
    if (actionsSpent >= maxActions) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    // Skip units already pathing
    if (movePathIndex[eid] >= 0) { i++; continue; }

    if (!spendAPM(APM_COST_MOVE_CMD)) break;

    // Arc from -60° to +60° relative to enemy direction
    const arcOffset = ((i / (unitCount - 1)) - 0.5) * Math.PI * CONCAVE_SPREAD * unitCount;
    const angle = baseAngle + arcOffset;
    const radius = 3 * TILE_SIZE; // formation radius from center
    const fx = center.x + Math.cos(angle + Math.PI) * radius; // behind center, facing enemy
    const fy = center.y + Math.sin(angle + Math.PI) * radius;

    commandMode[eid] = CommandMode.AttackMove;
    pathTo(eid, fx, fy, map);
    i++;
    actionsSpent++;
  }
}

/** Send fast units (Zerglings) to flank while main army engages head-on */
function sendFlankingUnits(world: World, map: MapData): void {
  if (brain.armyEids.size < 8) return;

  const flankCount = Math.floor(brain.armyEids.size * FLANK_SPLIT_RATIO);
  let flanked = 0;

  // Find enemy center
  let enemyX = 0, enemyY = 0, enemyCount = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0) continue;
    enemyX += posX[eid];
    enemyY += posY[eid];
    enemyCount++;
    if (enemyCount > 10) break; // sample
  }
  if (enemyCount === 0) return;
  enemyX /= enemyCount;
  enemyY /= enemyCount;

  for (const eid of brain.armyEids) {
    if (flanked >= flankCount) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    const ut = unitType[eid] as UnitType;
    if (ut !== UnitType.Zergling) continue; // only fast units flank
    if (movePathIndex[eid] >= 0) continue; // already pathing

    if (!spendAPM(APM_COST_MOVE_CMD)) break;

    // Flank: approach from 90° offset
    const center = getArmyCenter(world);
    if (!center) break;
    const dx = enemyX - center.x;
    const dy = enemyY - center.y;
    const baseAngle = Math.atan2(dy, dx);
    const flankSide = flanked % 2 === 0 ? 1 : -1;
    const flankAngle = baseAngle + flankSide * (Math.PI * 0.5);

    const flankX = enemyX + Math.cos(flankAngle) * 4 * TILE_SIZE;
    const flankY = enemyY + Math.sin(flankAngle) * 4 * TILE_SIZE;

    commandMode[eid] = CommandMode.AttackMove;
    pathTo(eid, flankX, flankY, map);
    flanked++;
  }
}

/** Calculate combined army value (HP * damage) for a faction */
function calculateArmyValue(world: World, fac: number): number {
  let value = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (faction[eid] !== fac || hpCurrent[eid] <= 0) continue;
    if (hasComponents(world, eid, BUILDING)) continue; // skip buildings
    value += hpCurrent[eid] * Math.max(1, atkDamage[eid]);
  }
  return value;
}

// ═══════════════════════════════════════════
// ITERATION 4: Adaptive Strategy & Tech Switching
// ═══════════════════════════════════════════
function updateStrategy(world: World, gameTime: number): void {
  if (brain.currentDifficulty < Difficulty.Normal) return;
  if (gameTime - brain.lastTechSwitchTime < TECH_SWITCH_COOLDOWN) return;

  const totalSeen = brain.intel.marineSeen + brain.intel.marauderSeen + brain.intel.tankSeen + brain.intel.medivacSeen;
  if (totalSeen === 0) return;

  const oldStrategy = brain.currentStrategy;
  const bioRatio = (brain.intel.marineSeen + brain.intel.medivacSeen) / Math.max(1, totalSeen);
  const mechRatio = (brain.intel.tankSeen) / Math.max(1, totalSeen);

  // ── Detect player expanding (buildings scouted in non-base location) ──
  if (brain.intel.buildingsSeen > 2 && brain.waveCount <= 3 && brain.currentStrategy !== 'timing-attack') {
    brain.currentStrategy = 'timing-attack';
  }
  // ── Heavy bio → Banelings + splash ──
  else if (bioRatio > 0.6 && brain.intel.marineSeen >= 5) {
    brain.currentStrategy = 'anti-bio';
  }
  // ── Heavy mech → Zergling runby + Hydra range ──
  else if (mechRatio > 0.3 && brain.intel.tankSeen >= 2) {
    brain.currentStrategy = 'anti-mech';
  }
  // ── Economy punishment (few army units scouted, they're greedy) ──
  else if (totalSeen < 4 && brain.waveCount >= 2) {
    brain.currentStrategy = 'economy-punish';
  }
  else {
    brain.currentStrategy = 'standard';
  }

  if (brain.currentStrategy !== oldStrategy) {
    brain.lastTechSwitchTime = gameTime;
    brain.strategySetTime = gameTime;

    // Update composition target for counter-strategies
    switch (brain.currentStrategy) {
      case 'anti-bio':
        brain.activeComposition = {
          units: [
            { type: UnitType.Baneling, ratio: 0.4, minCount: 4 },
            { type: UnitType.Hydralisk, ratio: 0.3, minCount: 3 },
            { type: UnitType.Roach, ratio: 0.2, minCount: 2 },
            { type: UnitType.Zergling, ratio: 0.1 },
          ],
          targetArmySize: brain.activeComposition?.targetArmySize ?? 30,
        };
        break;
      case 'anti-mech':
        brain.activeComposition = {
          units: [
            { type: UnitType.Zergling, ratio: 0.35, minCount: 6 },
            { type: UnitType.Hydralisk, ratio: 0.3, minCount: 3 },
            { type: UnitType.Ravager, ratio: 0.2, minCount: 2 },
            { type: UnitType.Roach, ratio: 0.15 },
          ],
          targetArmySize: brain.activeComposition?.targetArmySize ?? 30,
        };
        break;
      case 'timing-attack':
        brain.activeComposition = {
          units: [
            { type: UnitType.Zergling, ratio: 0.5, minCount: 6 },
            { type: UnitType.Roach, ratio: 0.3, minCount: 3 },
            { type: UnitType.Baneling, ratio: 0.2, minCount: 2 },
          ],
          targetArmySize: brain.activeComposition?.targetArmySize ?? 20,
        };
        break;
      // standard and economy-punish keep the build order's composition
    }
  }
}

/** Get strategy-adjusted unit weights — overrides reactive weights when strategy is active */
function getStrategyWeights(): Array<{ type: UnitType; costM: number; costG: number; weight: number }> | null {
  switch (brain.currentStrategy) {
    case 'anti-bio':
      // Mass Banelings + Hydras to counter Marines
      return [
        { type: UnitType.Baneling, costM: 25, costG: 25, weight: 40 },
        { type: UnitType.Hydralisk, costM: 100, costG: 50, weight: 25 },
        { type: UnitType.Roach, costM: 75, costG: 25, weight: 15 },
        { type: UnitType.Zergling, costM: 25, costG: 0, weight: 10 },
        { type: UnitType.Mutalisk, costM: 100, costG: 100, weight: 10 },
      ];

    case 'anti-mech':
      // Zergling swarm (surround tanks) + Hydras (outrange unsieged)
      return [
        { type: UnitType.Zergling, costM: 25, costG: 0, weight: 35 },
        { type: UnitType.Hydralisk, costM: 100, costG: 50, weight: 25 },
        { type: UnitType.Ravager, costM: 25, costG: 75, weight: 15 },
        { type: UnitType.Roach, costM: 75, costG: 25, weight: 15 },
        { type: UnitType.Mutalisk, costM: 100, costG: 100, weight: 10 },
      ];

    case 'timing-attack':
      // Cheap, fast army for immediate aggression
      return [
        { type: UnitType.Zergling, costM: 25, costG: 0, weight: 50 },
        { type: UnitType.Roach, costM: 75, costG: 25, weight: 30 },
        { type: UnitType.Baneling, costM: 25, costG: 25, weight: 20 },
      ];

    case 'economy-punish':
      // Fast harass units to punish greed
      return [
        { type: UnitType.Zergling, costM: 25, costG: 0, weight: 40 },
        { type: UnitType.Mutalisk, costM: 100, costG: 100, weight: 25 },
        { type: UnitType.Baneling, costM: 25, costG: 25, weight: 20 },
        { type: UnitType.Hydralisk, costM: 100, costG: 50, weight: 15 },
      ];

    default:
      return null; // use default phase-based weights
  }
}

// ═══════════════════════════════════════════
// ITERATION 5: Advanced Combat Awareness
// ═══════════════════════════════════════════
function runCombatAwareness(world: World, map: MapData, _gameTime: number): void {
  if (brain.currentDifficulty < Difficulty.Hard) return;

  let actionsThisTick = 0;
  const maxActions = brain.currentDifficulty === Difficulty.Brutal ? 6 : 3;

  const activeUnits = brain.isAttacking ? brain.armyEids : brain.defenseEids;

  for (const eid of activeUnits) {
    if (actionsThisTick >= maxActions) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    // ── Splash avoidance: spread out near siege tanks ──
    if (trySplashAvoidance(world, eid, map)) {
      actionsThisTick++;
      continue;
    }

    // ── Snipe low-HP targets for quick kills ──
    if (trySnipeLowHP(world, eid)) {
      actionsThisTick++;
      continue;
    }

    // ── Threat zone avoidance: don't walk into siege tank range ──
    if (tryAvoidThreatZone(world, eid, map)) {
      actionsThisTick++;
      continue;
    }
  }
}

/** Spread apart when near enemy splash damage sources (Siege Tanks) */
function trySplashAvoidance(world: World, eid: number, map: MapData): boolean {
  const ut = unitType[eid] as UnitType;
  // Only spread ranged/squishy units — Zerglings are expendable
  if (ut === UnitType.Zergling || ut === UnitType.Baneling) return false;

  // Check if any siege tank is in range
  let hasSplashThreat = false;
  let threatX = 0, threatY = 0;
  const dangerRange = THREAT_ZONE_RANGE * TILE_SIZE;
  const dangerRangeSq = dangerRange * dangerRange;

  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH | ATTACK)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;
    if (unitType[other] !== UnitType.SiegeTank) continue;

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    if (dx * dx + dy * dy < dangerRangeSq) {
      hasSplashThreat = true;
      threatX = posX[other];
      threatY = posY[other];
      break;
    }
  }

  if (!hasSplashThreat) return false;

  // Check for nearby friendly clumping
  let nearbyFriendlies = 0;
  const clumpRange = SPLASH_SPREAD_DIST * TILE_SIZE;
  const clumpRangeSq = clumpRange * clumpRange;

  for (const otherEid of brain.armyEids) {
    if (otherEid === eid) continue;
    if (!entityExists(world, otherEid) || hpCurrent[otherEid] <= 0) continue;
    const dx = posX[otherEid] - posX[eid];
    const dy = posY[otherEid] - posY[eid];
    if (dx * dx + dy * dy < clumpRangeSq) nearbyFriendlies++;
  }

  if (nearbyFriendlies < 2) return false; // not clumped enough to worry

  if (!spendAPM(APM_COST_MICRO)) return false;

  // Move perpendicular to threat direction to spread out
  const dx = posX[eid] - threatX;
  const dy = posY[eid] - threatY;
  const angle = Math.atan2(dy, dx);
  const spreadDir = rng.next() > 0.5 ? 1 : -1;
  const spreadAngle = angle + spreadDir * Math.PI * 0.5;

  const spreadX = posX[eid] + Math.cos(spreadAngle) * SPLASH_SPREAD_DIST * TILE_SIZE;
  const spreadY = posY[eid] + Math.sin(spreadAngle) * SPLASH_SPREAD_DIST * TILE_SIZE;

  commandMode[eid] = CommandMode.AttackMove;
  pathTo(eid, spreadX, spreadY, map);
  return true;
}

/** Retarget to an enemy with very low HP for a guaranteed kill */
function trySnipeLowHP(world: World, eid: number): boolean {
  if (atkRange[eid] <= 0) return false; // melee units don't snipe

  const scanRange = atkRange[eid] + 2 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;

  let bestTarget = 0;
  let bestHpRatio = SNIPE_HP_THRESHOLD;

  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;
    if (hasComponents(world, other, BUILDING)) continue; // don't snipe buildings

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    if (dx * dx + dy * dy > scanRangeSq) continue;

    const ratio = hpCurrent[other] / Math.max(1, hpMax[other]);
    if (ratio < bestHpRatio) {
      bestHpRatio = ratio;
      bestTarget = other;
    }
  }

  if (bestTarget > 0 && bestTarget !== targetEntity[eid]) {
    if (!spendAPM(APM_COST_MICRO)) return false;
    targetEntity[eid] = bestTarget;
    commandMode[eid] = CommandMode.AttackTarget;
    return true;
  }
  return false;
}

/** Avoid walking into siege tank range — path around if possible */
function tryAvoidThreatZone(world: World, eid: number, map: MapData): boolean {
  const ut = unitType[eid] as UnitType;
  // Only avoid with non-melee units or high-value units
  if (ut === UnitType.Zergling || ut === UnitType.Baneling) return false;
  if (movePathIndex[eid] < 0) return false; // not currently moving

  // Check for siege tanks in path
  const dangerRange = 13 * TILE_SIZE; // siege range
  const dangerRangeSq = dangerRange * dangerRange;
  const warningRange = (13 + 3) * TILE_SIZE; // a bit beyond siege range
  const warningRangeSq = warningRange * warningRange;

  let threatFound = false;
  let threatX = 0, threatY = 0;

  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;
    if (unitType[other] !== UnitType.SiegeTank) continue;

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    const distSq = dx * dx + dy * dy;
    if (distSq < warningRangeSq && distSq > dangerRangeSq * 0.25) {
      threatFound = true;
      threatX = posX[other];
      threatY = posY[other];
      break;
    }
  }

  if (!threatFound) return false;

  if (!spendAPM(APM_COST_MICRO)) return false;

  // Path around: move perpendicular to threat direction
  const dx = posX[eid] - threatX;
  const dy = posY[eid] - threatY;
  const angle = Math.atan2(dy, dx);
  const avoidDir = rng.next() > 0.5 ? 1 : -1;
  const avoidAngle = angle + avoidDir * Math.PI * 0.4;

  const avoidX = posX[eid] + Math.cos(avoidAngle) * 5 * TILE_SIZE;
  const avoidY = posY[eid] + Math.sin(avoidAngle) * 5 * TILE_SIZE;

  commandMode[eid] = CommandMode.AttackMove;
  pathTo(eid, avoidX, avoidY, map);
  return true;
}

// ─────────────────────────────────────────
// Utility
// ─────────────────────────────────────────
function pathTo(eid: number, destX: number, destY: number, map: MapData): void {
  const startTile = worldToTile(posX[eid], posY[eid]);
  let endTile = worldToTile(destX, destY);
  let tilePath = findPath(map, startTile.col, startTile.row, endTile.col, endTile.row);

  // Fallback: if destination is unwalkable, find nearest walkable tile
  if (tilePath.length === 0) {
    const nearest = findNearestWalkableTile(map, endTile.col, endTile.row);
    if (nearest) {
      endTile = nearest;
      tilePath = findPath(map, startTile.col, startTile.row, endTile.col, endTile.row);
    }
  }

  if (tilePath.length > 0) {
    const worldPath: Array<[number, number]> = simplifyAIPath(tilePath.map(([c, r]) => {
      const wp = tileToWorld(c, r);
      return [wp.x, wp.y] as [number, number];
    }));
    setPath(eid, worldPath);
  }
}

/** Remove collinear waypoints from AI paths */
function simplifyAIPath(path: Array<[number, number]>): Array<[number, number]> {
  if (path.length <= 2) return path;
  const result: Array<[number, number]> = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const [px, py] = result[result.length - 1];
    const [cx, cy] = path[i];
    const [nx, ny] = path[i + 1];
    if (Math.abs((cx - px) * (ny - cy) - (cy - py) * (nx - cx)) > 0.01) {
      result.push(path[i]);
    }
  }
  result.push(path[path.length - 1]);
  return result;
}
