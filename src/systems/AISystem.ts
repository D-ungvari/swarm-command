import { canStartResearch, getUpgradeCost, startResearch } from './UpgradeSystem';
import { buildProgress, siegeMode, stimEndTime } from '../ecs/components';
import { SiegeMode } from '../constants';
import { burrowed, isAir, zoneState } from '../ecs/components';
import { isBunker } from './CargoSystem';
import { isTumor, tumorReady, tumorSpot } from './CreepTumorSystem';
import { canTargetAir, canTargetGround, cargoCapacity, cargoCount, loadedInto, moveSpeed, plannedBuilding, prodUnitType } from '../ecs/components';
import { CREEP_TUMOR_COST, LOCUST, TRANSFUSE_ENERGY_COST } from '../constants';
import { isMule } from './OrbitalSystem';
import { bodyGap } from '../ecs/bodies';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { giveOrder } from '../simulation/AiOrders';
import { hasCastOrder } from './CastOrders';
import { type World, entityExists, hasComponents } from '../ecs/world';
import { registerEntityLifecycleCleanup } from '../ecs/EntityLifecycle';
import {
  POSITION, BUILDING, HEALTH, UNIT_TYPE, WORKER, posX, posY, faction, hpCurrent, hpMax, commandMode, unitType, buildingType, buildState,
  targetEntity, movePathIndex, energy, injectTimer, atkDamage, atkRange, atkCooldown, atkLastTime, addonPending, upgradingTo, upgradeProgress,
  upgradeTimeTotal, larvaCount, workerState, workerTargetEid, workerBaseX, workerBaseY, resourceRemaining, addonType, morphTarget,
} from '../ecs/components';
import { findNearbyMinerals, findNearestMineral, hasCompletedBuilding } from '../ecs/queries';
import {
  Faction, UnitType, CommandMode, MAX_ENTITIES, TILE_SIZE, BuildingType, BuildState, MAP_COLS, MAP_ROWS, UpgradeType, Difficulty,
  DIFFICULTY_CONFIGS, INJECT_LARVA_COST, WorkerState, AddonType, isHatchType, MORPH_DEFS, TECHLAB_UNITS, isCommandCenter, isTownHall,
  ORBITAL_CALL_COST,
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
import { canPlace, startAddon } from './Construction';
import { resolveOrderRelationship } from '../simulation/OrderTransitions';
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


// ─────────────────────────────────────────
// Orders: everything a player would click goes through the same command code
// ─────────────────────────────────────────
function order(world: World, type: CommandType, units: number[], extra: Partial<GameCommand> = {}): void {
  if (units.length === 0) return;
  for (const eid of units) brain.ordered.add(eid);
  // Target 0 means the ground, whoever happens to stand there
  giveOrder(world, { type, units, targetEid: 0, ...extra });
}

function moveTo(world: World, units: number[], x: number, y: number): void {
  for (const eid of units) brain.goals.delete(eid);
  order(world, CommandType.Move, units, { wx: x, wy: y });
}

/** Attack-move, by way of a point if one is given. The units remember where they were going. */
function march(world: World, units: number[], x: number, y: number, by?: { x: number; y: number }): void {
  if (units.length === 0) return;
  const goal = { x, y };
  for (const eid of units) brain.goals.set(eid, goal);
  if (by) order(world, CommandType.AttackMove, units, { wx: by.x, wy: by.y });
  order(world, CommandType.AttackMove, units, { wx: x, wy: y, shiftHeld: by !== undefined });
}

/** After a bit of micro, go on to where the unit was sent. */
function carryOn(world: World, eid: number): void {
  const goal = brain.goals.get(eid);
  if (goal) order(world, CommandType.AttackMove, [eid], { wx: goal.x, wy: goal.y, shiftHeld: true });
}

/** Standing around with nothing to do and nothing to shoot at. */
function idle(world: World, eid: number): boolean {
  return commandMode[eid] === CommandMode.Idle && movePathIndex[eid] < 0 && targetEntity[eid] <= 0 && loadedInto[eid] === 0 &&
    !brain.ordered.has(eid) && !hasCastOrder(world, eid);
}

function living(world: World, units: Iterable<number>): number[] {
  return [...units].filter((eid) => entityExists(world, eid) && hpCurrent[eid] > 0);
}

/** One small correction per unit and `seconds`; without the pause they would twitch between two ideas. */
function mayMicro(eid: number, seconds: number): boolean {
  if (brain.cachedGameTime < brain.microAt[eid] || brain.ordered.has(eid)) return false;
  brain.microAt[eid] = brain.cachedGameTime + seconds;
  return true;
}

/** A point on the way from one place to another, `tiles` along it or halfway. */
function pointOnWay(map: MapData, from: { x: number; y: number }, to: { x: number; y: number }, tiles?: number): { x: number; y: number } {
  const goal = worldToTile(to.x, to.y);
  const start = worldToTile(from.x, from.y);
  const leave = findNearestWalkableTile(map, start.col, start.row, goal) ?? start;
  const arrive = findNearestWalkableTile(map, goal.col, goal.row, leave) ?? goal;
  const path = findPath(map, leave.col, leave.row, arrive.col, arrive.row);
  if (path.length === 0) return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const points = [from, ...path.map(([col, row]) => tileToWorld(col, row))];
  const legs = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
  let left = tiles === undefined ? legs.reduce((sum, leg) => sum + leg, 0) / 2 : tiles * TILE_SIZE;
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i]) return { x: points[i].x + ((points[i + 1].x - points[i].x) * left) / legs[i], y: points[i].y + ((points[i + 1].y - points[i].y) * left) / legs[i] };
    left -= legs[i];
  }
  return points[points.length - 1];
}

/** Tiles that must stay open across a passage before a tank may set up in it. */
const TANK_ROOM = 7;

/** Whether the ground is wide enough here that a sieged tank does not shut the army in behind it. */
function roomToPass(map: MapData, x: number, y: number): boolean {
  const { col, row } = worldToTile(x, y);
  const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < map.cols && r < map.rows && map.walkable[r * map.cols + c] === 1;
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let width = 1;
    for (let i = 1; i < TANK_ROOM && open(col + dc * i, row + dr * i); i++) width++;
    for (let i = 1; i < TANK_ROOM && open(col - dc * i, row - dr * i); i++) width++;
    if (width < TANK_ROOM) return false;
  }
  return true;
}

/** Where the army waits: in front of the base closest to the enemy. */
function rallyPoint(world: World, map: MapData): { x: number; y: number } {
  const [goalX, goalY] = towardsEnemy();
  let front = 0;
  let distance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !isTownHall(buildingType[eid]) || buildState[eid] !== BuildState.Complete) continue;
    const d = Math.hypot(posX[eid] - goalX, posY[eid] - goalY);
    if (d < distance) { distance = d; front = eid; }
  }
  if (front === 0) return tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
  if (front !== brain.rallyBase) {
    brain.rallyBase = front;
    brain.rally = pointOnWay(map, { x: posX[front], y: posY[front] }, { x: goalX, y: goalY }, RALLY_TILES);
  }
  return brain.rally;
}
const RALLY_TILES = 9;

/** Fresh troops walk to the rally point instead of standing where they hatched. */
function gatherTroops(world: World, map: MapData, army: Set<number>): void {
  if (brain.cachedGameTime < brain.nextGather) return;
  brain.nextGather = brain.cachedGameTime + 3;
  const at = rallyPoint(world, map);
  const stray = living(world, army).filter((eid) => (!brain.isAttacking || !brain.goals.has(eid)) && idle(world, eid) && Math.hypot(posX[eid] - at.x, posY[eid] - at.y) > 7 * TILE_SIZE);
  order(world, CommandType.AttackMove, stray, { wx: at.x, wy: at.y });
}

/** Troops that reached their goal and found nothing left to fight go for the next closest structure. */
function pressOn(world: World, army: Set<number>): void {
  if (!brain.isAttacking || brain.cachedGameTime < brain.nextPress) return;
  brain.nextPress = brain.cachedGameTime + 2;
  const waiting = living(world, army).filter((eid) => brain.goals.has(eid) && idle(world, eid));
  if (waiting.length === 0) return;
  const lead = waiting[0];
  let target = 0;
  let distance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0 || isTumor(eid)) continue;
    const d = Math.hypot(posX[eid] - posX[lead], posY[eid] - posY[lead]);
    if (d < distance) { distance = d; target = eid; }
  }
  if (target === 0) return;
  // A Medivac over the structure can do no more than it already does
  march(world, waiting.filter((eid) => atkDamage[eid] > 0 || Math.hypot(posX[eid] - posX[target], posY[eid] - posY[target]) > 3 * TILE_SIZE), posX[target], posY[target]);
}

// ─────────────────────────────────────────
// Money and building sites
// ─────────────────────────────────────────
/** A structure whose worker is on the way. It is paid for on arrival, so its price is kept back until then. */
interface Site {
  type: BuildingType;
  col: number;
  row: number;
  worker: number;
  tries: number;
  /** Undo whatever was ticked off when the worker set out. */
  giveUp?: () => void;
}

/** Take money out of this decision's budget; it returns to the bank at the end and the order itself pays. */
function reserve(res: PlayerResources, minerals: number, gas: number): void {
  res.minerals -= minerals;
  res.gas -= gas;
  brain.heldMinerals += minerals;
  brain.heldGas += gas;
}

function releaseMoney(res: PlayerResources | undefined): void {
  if (res) { res.minerals += brain.heldMinerals; res.gas += brain.heldGas; }
  brain.heldMinerals = brain.heldGas = 0;
}

function sendBuilder(world: World, site: Site): void {
  const at = tileToWorld(site.col, site.row);
  order(world, CommandType.BuildPlace, [site.worker], { data: site.type, wx: at.x, wy: at.y, targetEid: undefined });
}

/** Tick off sites that are under way and find a new worker for those that lost theirs. */
function watchSites(world: World, map: MapData): void {
  brain.sites = brain.sites.filter((site) => {
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING) || buildingType[eid] !== site.type || hpCurrent[eid] <= 0) continue;
      const tile = worldToTile(posX[eid], posY[eid]);
      if (Math.abs(tile.col - site.col) <= 1 && Math.abs(tile.row - site.row) <= 1) return false;
    }
    if (hpCurrent[site.worker] > 0 && commandMode[site.worker] === CommandMode.Build && plannedBuilding[site.worker] === site.type) return true;
    const at = tileToWorld(site.col, site.row);
    const worker = ++site.tries > 4 || !canPlace(map, brain.currentAIFaction, site.type, site.col, site.row) ? 0 : findAIBuilder(world, at.x, at.y);
    if (worker === 0) { site.giveUp?.(); return false; }
    site.worker = worker;
    sendBuilder(world, site);
    return true;
  });
}

/** Structures of a type that a worker is walking to. */
function sitesOf(type: BuildingType): number {
  return brain.sites.reduce((count, site) => count + (site.type === type ? 1 : 0), 0);
}

function crossesSite(col: number, row: number, width: number, height: number): boolean {
  return brain.sites.some((site) => {
    const def = BUILDING_DEFS[site.type]!;
    return Math.abs(site.col - col) < (def.tileWidth + width) / 2 + 1 && Math.abs(site.row - row) < (def.tileHeight + height) / 2 + 1;
  });
}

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
  const price = productionOrder(uType);
  if (res.minerals < price.minerals || res.gas < price.gas) return false;
  if (!hasSupplyFor(world, brain.currentAIFaction, res, uType)) return false;

  // Morph units (Baneling, Ravager, Lurker): find a source unit and morph it
  const morphDef = MORPH_DEFS.find(d => d.to === uType);
  if (morphDef) {
    if (!hasCompletedBuilding(world, brain.currentAIFaction, morphDef.requires)) return false;
    // Check morph cost (morph cost replaces unit cost)
    if (res.minerals < morphDef.minerals || res.gas < morphDef.gas) return false;
    // Find a source unit that isn't already morphing
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (unitType[eid] !== morphDef.from) continue;
      if (hpCurrent[eid] <= 0) continue;
      if (morphTarget[eid] !== 0 || brain.ordered.has(eid)) continue;
      reserve(res, morphDef.minerals, morphDef.gas);
      order(world, CommandType.Morph, [eid], { data: morphDef.to });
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
  res.minerals -= price.minerals;
  res.gas -= price.gas;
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
    let inExpansionDefense = [...brain.towerGuards.values()].includes(eid);
    for (const [, defenders] of brain.expansionDefenseEids) {
      if (defenders.has(eid)) { inExpansionDefense = true; break; }
    }
    if (armySet.has(eid) || brain.harassEids.has(eid) || brain.scoutEids.has(eid)
        || brain.defenseEids.has(eid) || brain.harassSquad1.has(eid) || brain.harassSquad2.has(eid)
        || brain.garrisonEids.has(eid) || brain.terranArmyEids.has(eid) || inExpansionDefense) continue;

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

function assignIdleWorkers(world: World): void {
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

  /** Workers taken off their job, to be given a new one below. */
  const freed = new Set<number>();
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
        if (brain.ordered.has(w)) continue;
        freed.add(w);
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
    if (nearest > 0) freed.add(nearest);
  }

  const crews = new Map<number, number[]>();
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (brain.ordered.has(eid) || (!freed.has(eid) && (workerState[eid] !== WorkerState.Idle || commandMode[eid] === CommandMode.Build))) continue;

    // Gas first if a Refinery needs workers
    const refinery = isMule(eid) ? 0 : unsaturatedRefineries.find((b) => (gasWorkerCounts.get(b) || 0) < 3) ?? 0;
    if (refinery > 0) {
      gasWorkerCounts.set(refinery, (gasWorkerCounts.get(refinery) || 0) + 1);
      order(world, CommandType.Move, [eid], { wx: posX[refinery], wy: posY[refinery], targetEid: refinery });
      continue;
    }

    // Otherwise mine at the base with the most room, on its least crowded patch
    const base = bases.length > 0 ? bases.reduce((a, b) => (b.load / b.patches < a.load / a.patches ? b : a)) : null;
    const patch = base ? findNearbyMinerals(world, posX[base.eid], posY[base.eid], BASE_MINERAL_RANGE)[0] ?? 0 : findNearestMineral(world, posX[eid], posY[eid]);
    if (patch === 0) continue;
    if (base) base.load++;
    const crew = crews.get(patch);
    if (crew) crew.push(eid); else crews.set(patch, [eid]);
  }
  // One click per base: the order itself spreads a crew over the patches around
  for (const [patch, crew] of crews) order(world, CommandType.Move, crew, { wx: posX[patch], wy: posY[patch], targetEid: patch });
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
        if (!isBuildable(map, col + dc, row + dr, width + 2, height + 2) || crossesSite(col + dc, row + dr, width, height)) continue;
        if (brain.currentAIFaction !== Faction.Zerg || map.creepMap[(row + dr) * map.cols + col + dc] === 1) return { col: col + dc, row: row + dr };
      }
    }
  }
  return null;
}

function hasGasBuildingAt(world: World, col: number, row: number): boolean {
  if (crossesSite(col, row, 1, 1)) return true;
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
  giveUp?: () => void,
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

  const at = tileToWorld(placeCol, placeRow);
  const worker = findAIBuilder(world, at.x, at.y);
  if (worker === 0) return false;
  reserve(res, bDef.costMinerals, bDef.costGas);
  const site: Site = { type: bType, col: placeCol, row: placeRow, worker, tries: 0, giveUp };
  brain.sites.push(site);
  sendBuilder(world, site);
  return true;
}

/** Closest worker free to build something, or 0. */
function findAIBuilder(world: World, x: number, y: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (commandMode[eid] === CommandMode.Build || brain.ordered.has(eid)) continue;
    const distance = Math.hypot(posX[eid] - x, posY[eid] - y);
    if (distance < bestDist) { best = eid; bestDist = distance; }
  }
  return best;
}


/** Send a new SCV to any structure whose builder was lost. */
function resumeConstruction(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (buildState[eid] !== BuildState.UnderConstruction || resolveOrderRelationship(world, 'builder', eid) !== null) continue;
    const worker = findAIBuilder(world, posX[eid], posY[eid]);
    if (worker > 0) order(world, CommandType.Move, [worker], { wx: posX[eid], wy: posY[eid], targetEid: eid });
  }
}

/** Workers past this number bring in little more. */
const MOST_WORKERS: Record<Difficulty, number> = {
  [Difficulty.Easy]: 24, [Difficulty.Normal]: 42, [Difficulty.Hard]: 58, [Difficulty.Brutal]: 66,
};

/** When each extra base is due, in seconds. Zerg expand first because their larva depend on it. */
const EXPANSION_TIMES = {
  [Faction.Zerg]: [30, 170, 330],
  [Faction.Terran]: [45, 240, 420],
};

function basesDue(gameTime: number): number {
  const times = brain.currentAIFaction === Faction.Zerg ? EXPANSION_TIMES[Faction.Zerg] : EXPANSION_TIMES[Faction.Terran];
  const delay = brain.currentDifficulty === Difficulty.Easy ? 2.5 : 1;
  return 1 + times.filter((time) => gameTime >= time * delay).length;
}

/** Bases standing, under construction or with a worker on the way. */
function basesStarted(world: World): number {
  let count = sitesOf(BuildingType.Hatchery) + sitesOf(BuildingType.CommandCenter);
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
        order(world, CommandType.CalldownMule, [eid], { wx: posX[patch], wy: posY[patch], targetEid: patch });
      }
    } else if (buildingType[eid] === BuildingType.CommandCenter && upgradingTo[eid] === 0) {
      site = eid;
    }
  }
  if (site === 0 || brain.currentDifficulty === Difficulty.Easy) return false;
  // Two Orbitals pay for themselves; later bases are far from home and get guns
  const next = countBuildings(world, BuildingType.OrbitalCommand) >= 2 ? BuildingType.PlanetaryFortress : BuildingType.OrbitalCommand;
  const def = BUILDING_DEFS[next]!;
  if (def.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, def.requires)) return false;
  if (res.gas < def.costGas) return false;
  // Let the last SCV finish and save up meanwhile
  if (res.minerals < def.costMinerals || queuedCount(site) > 0) return true;
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[site] = next;
  upgradeProgress[site] = upgradeTimeTotal[site] = def.buildTime;
  return false;
}

function countBuildings(world: World, type: BuildingType): number {
  let count = sitesOf(type);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && buildingType[eid] === type) count++;
  }
  return count;
}

function countGasBuildings(world: World): number {
  return countBuildings(world, BuildingType.Refinery) + countBuildings(world, BuildingType.Extractor);
}

function isBuildingNow(world: World, type: BuildingType): boolean {
  if (sitesOf(type) > 0) return true;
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
  let coming = sitesOf(BuildingType.SupplyDepot) * 8;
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
): void {
  const res = resources[brain.currentAIFaction];
  if (!res) return;

  brain.savingForTech = false;

  // 1. Assign idle workers to mine
  assignIdleWorkers(world);
  if (brain.currentAIFaction === Faction.Terran) resumeConstruction(world);

  // 2. Supply ahead of what the production can use up while the next batch is made
  const gap = res.supplyProvided + supplyComing(world) - res.supplyUsed - supplyInProduction(world, brain.currentAIFaction);
  if (res.supplyProvided < SUPPLY_CAP && gap < supplyMargin(world)) {
    if (brain.currentAIFaction === Faction.Zerg) {
      aiQueueUnit(world, UnitType.Overlord, resources);
    } else {
      const cc = findTerranCC(world);
      if (cc > 0 && res.minerals >= 100) {
        const ccTile = worldToTile(posX[cc], posY[cc]);
        aiBuildBuilding(world, BuildingType.SupplyDepot, ccTile.col + 4 + rng.nextInt(3), ccTile.row + rng.nextInt(3) - 1, map, resources);
      }
    }
  }

  if (gameTime >= brain.nextResearchCheck) {
    brain.nextResearchCheck = gameTime + 1;
    runResearch(world, res, gameTime);
  }

  if (brain.currentAIFaction === Faction.Terran && runOrbitals(world, res, gameTime)) return;

  // Workers without a break until every base is full; a base on its way counts
  const zerg = brain.currentAIFaction === Faction.Zerg;
  const workerCount = countAIWorkers(world);
  const baseCount = countAIBases(world);
  const army = brain.armyEids.size + brain.terranArmyEids.size + brain.defenseEids.size;
  const wanted = Math.min(MOST_WORKERS[brain.currentDifficulty], brain.workerCap + (basesStarted(world) - 1) * 16 + countGasBuildings(world) * 3);
  // Past the opening, workers and troops grow together. Zerg leans on Queens and larvae for safety, so its Drones run further ahead
  const armyLags = gameTime > 150 && workerCount > 20 + baseCount * 7 && army < workerCount * (zerg ? 0.4 : 0.45);
  // The first Zerg structures wait for no more Drones than a player would make first
  const opening = zerg && (basesStarted(world) < 2 || countBuildings(world, BuildingType.SpawningPool) === 0) && workerCount >= 16;
  if (workerCount < wanted && !opening && res.minerals >= 50 && (!armyLags || res.minerals >= 400)) {
    aiQueueUnit(world, zerg ? UnitType.Drone : UnitType.SCV, resources);
  }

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
    attemptExpansion(world, resources);
    return;
  }

  if (brain.currentAIFaction === Faction.Zerg) advanceHatchery(world, res, gameTime);

  // Terran: more Barracks once the existing ones cannot spend the income
  if (brain.currentAIFaction === Faction.Terran && gameTime > 150 && res.minerals >= 350 && (res.minerals >= 700 || !isBuildingNow(world, BuildingType.Barracks))) {
    const cc = findTerranCC(world);
    if (cc > 0 && countBuildings(world, BuildingType.Barracks) < 1 + baseCount * 2) {
      const at = worldToTile(posX[cc], posY[cc]);
      aiBuildBuilding(world, BuildingType.Barracks, at.col - 6 - rng.nextInt(6), at.row - 7 + rng.nextInt(8), map, resources);
    }
  }

  // Gas for the better units and upgrades keeps pace with the bases
  const gasBuilding = zerg ? BuildingType.Extractor : BuildingType.Refinery;
  const gasWanted = Math.min(zerg ? Math.ceil(baseCount * 1.5) : baseCount + 1, Math.floor(workerCount / 8));
  if (gameTime > 200 && res.gas < 150 && res.minerals >= 75 && countGasBuildings(world) < gasWanted && !isBuildingNow(world, gasBuilding)) {
    for (const base of findMiningBases(world)) {
      const at = worldToTile(posX[base.eid], posY[base.eid]);
      if (aiBuildBuilding(world, gasBuilding, at.col, at.row, map, resources)) break;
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
    checkTerranBuildingSchedule(world, map, resources, gameTime);
  } else {
    checkAIBuildingSchedule(world, map, resources, gameTime);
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
const APM_COST_MICRO = 3;        // kiting, splitting, pulling back wounded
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
const BANELING_CLUMP_THRESHOLD = 3; // enemies within splash range to detonate on
const SURROUND_SPREAD_ANGLE = 0.4;  // radians — spread angle for zergling surround
const WOUNDED_PULL_RATIO = 0.25;   // pull unit back when HP drops below 25%
const ROACH_REGEN_PULL_RATIO = 0.3; // pull Roaches back at 30% to regen

// ─────────────────────────────────────────
// Iteration 3: Engagement constants
// ─────────────────────────────────────────
const DISENGAGE_THRESHOLD = 0.4;   // disengage if our value drops below 40%

// ─────────────────────────────────────────
// Iteration 4: Adaptive strategy constants
// ─────────────────────────────────────────
const TECH_SWITCH_COOLDOWN = 60;   // seconds between tech switches

// ─────────────────────────────────────────
// Iteration 5: Combat awareness constants
// ─────────────────────────────────────────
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
  readonly towerGuards = new Map<number, number>();
  nextTower = 0;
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
  /** Where each unit was last sent to fight. */
  readonly goals = new Map<number, { x: number; y: number }>();
  /** Units that got an order in this decision; it takes effect with the next tick. */
  readonly ordered = new Set<number>();
  readonly microAt = new Float32Array(MAX_ENTITIES);
  sites: Site[] = [];
  heldMinerals = 0;
  heldGas = 0;
  rallyBase = 0;
  rally = { x: 0, y: 0 };
  nextGather = 0;
  nextPress = 0;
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
          completed = aiBuildBuilding(world, step.action.type, col, row, map, resources);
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
        if (attemptExpansion(world, resources)) {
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
  const squad: number[] = [];
  for (const eid of armySet) {
    if (peeled >= peelCount) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    squad.push(eid);
    brain.defenseEids.add(eid);
    armySet.delete(eid);
    peeled++;
  }
  march(world, squad, threatX, threatY);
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
        brain.goals.delete(eid);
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
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, () => brain.aiBuildingsPlaced.delete(i))) {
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
    let exists = sitesOf(crit.type) > 0;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (buildingType[eid] !== crit.type) continue;
      if (hpCurrent[eid] <= 0) continue;
      exists = true;
      break;
    }
    if (exists) continue;

    aiBuildBuilding(world, crit.type, hatchTile.col + crit.colOffset, hatchTile.row + crit.rowOffset, map, resources);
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
    const sent: number[] = [];
    for (const eid of brain.armyEids) {
      if (assigned >= needed) break;
      if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
      defenders.add(eid);
      brain.armyEids.delete(eid);
      // Send to expansion
      sent.push(eid);
      assigned++;
    }
    const post = tileToWorld(loc.col, loc.row);
    march(world, sent, ...towards(post.x, post.y, 5));
  }
}

// ─────────────────────────────────────────
// B.4b — Auto-build Terran buildings on time schedule
// ─────────────────────────────────────────
function checkTerranBuildingSchedule(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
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
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, () => brain.terranBuildingsPlaced.delete(i))) {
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

function runHarassSquads(world: World): void {
  // Dead units already pruned in pruneDeadUnits()

  // Fill squads from newly spawned units in armyEids
  fillHarassSquad(brain.harassSquad1, HARASS_SQUAD_SIZE);
  fillHarassSquad(brain.harassSquad2, HARASS_SQUAD_SIZE);

  // Dynamic harassment targets: find actual enemy worker clusters
  const target1 = findHarassTarget(world, false);
  const target2 = findHarassTarget(world, true);
  moveHarassSquadToTarget(world, brain.harassSquad1, target1);
  moveHarassSquadToTarget(world, brain.harassSquad2, target2);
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

  // Hang around close by while nobody is there
  const at = hasEnemyNearTarget ? targetWorld : tileToWorld(target.col + HARASS_PATROL_OFFSET, target.row + HARASS_PATROL_OFFSET);
  march(world, living(world, squad).filter((eid) => idle(world, eid) && Math.hypot(posX[eid] - at.x, posY[eid] - at.y) > 4 * TILE_SIZE), at.x, at.y);
}

/** One cheap soldier stands at each watchtower for its sight. */
function holdTowers(world: World, map: MapData, army: Set<number>): void {
  if (brain.isAttacking || army.size < TOWER_ARMY || brain.cachedGameTime < brain.nextTower) return;
  brain.nextTower = brain.cachedGameTime + 20;
  const kind = brain.currentAIFaction === Faction.Zerg ? UnitType.Zergling : UnitType.Marine;
  for (let i = 0; i < map.watchtowerPositions.length; i++) {
    if (brain.towerGuards.has(i)) continue;
    const guard = living(world, army).find((eid) => unitType[eid] === kind);
    if (guard === undefined) return;
    army.delete(guard);
    brain.towerGuards.set(i, guard);
    const at = tileToWorld(map.watchtowerPositions[i].col, map.watchtowerPositions[i].row);
    march(world, [guard], at.x, at.y);
  }
}
/** Fewer soldiers than this stay together. */
const TOWER_ARMY = 6;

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
function manageQueens(world: World, map: MapData): void {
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

    if (hasCastOrder(world, eid)) continue;
    const layer = creepLayer(world, eid);
    const patient = energy[eid] >= TRANSFUSE_ENERGY_COST ? woundedNear(world, eid) : 0;
    if (patient > 0 && spendAPM(APM_COST_MACRO)) {
      order(world, CommandType.Transfuse, [eid], { targetEid: patient });
    } else if (energy[eid] >= INJECT_LARVA_COST && injectTimer[home] <= 0 && !layer && distance <= QUEEN_LEASH) {
      if (spendAPM(APM_COST_MACRO)) order(world, CommandType.InjectLarva, [eid], { targetEid: home });
    } else if (energy[eid] >= CREEP_TUMOR_COST && (layer || energy[eid] >= 2 * INJECT_LARVA_COST) && countTumors(world) < MAX_STARTER_TUMORS && spendAPM(APM_COST_MACRO)) {
      // Injects first; spare energy goes into creep
      const spot = tumorSpot(map, posX[eid], posY[eid], ...towardsEnemy(), 3);
      if (spot) order(world, CommandType.PlantTumor, [eid], { wx: spot.x, wy: spot.y, targetEid: undefined });
    } else if (distance > QUEEN_LEASH && idle(world, eid)) {
      moveTo(world, [eid], posX[home], posY[home]);
    }
  }
}

/** The worst hurt friend close enough to be worth a Transfuse, or 0. */
function woundedNear(world: World, queen: number): number {
  let best = 0;
  let worst = 0.4;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === queen || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || hpMax[eid] < TRANSFUSE_WORTH || !hasComponents(world, eid, POSITION | HEALTH) || hasComponents(world, eid, BUILDING)) continue;
    const left = hpCurrent[eid] / hpMax[eid];
    if (left < worst && Math.hypot(posX[eid] - posX[queen], posY[eid] - posY[queen]) < 8 * TILE_SIZE) { worst = left; best = eid; }
  }
  return best;
}
/** Life a unit needs at full health for the energy to be well spent. */
const TRANSFUSE_WORTH = 120;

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

/** A spot `tiles` in front of a base, on the enemy's side. */
function towards(x: number, y: number, tiles: number): [number, number] {
  const [goalX, goalY] = towardsEnemy();
  const distance = Math.hypot(goalX - x, goalY - y) || 1;
  return [x + ((goalX - x) / distance) * tiles * TILE_SIZE, y + ((goalY - y) / distance) * tiles * TILE_SIZE];
}

/** Chain creep towards the enemy, stopping short of their base. */
function spreadCreep(world: World, map: MapData, gameTime: number): void {
  const [goalX, goalY] = towardsEnemy();
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!tumorReady(eid, gameTime) || faction[eid] !== brain.currentAIFaction || !hasComponents(world, eid, BUILDING)) continue;
    if (Math.hypot(posX[eid] - goalX, posY[eid] - goalY) < 30 * TILE_SIZE || !spendAPM(APM_COST_MACRO)) continue;
    // A little sideways variety keeps the chains from running into one line
    const spread = ((eid % 3) - 1) * 12 * TILE_SIZE;
    const spot = tumorSpot(map, posX[eid], posY[eid], goalX + spread, goalY - spread);
    if (spot) order(world, CommandType.PlantTumor, [eid], { wx: spot.x, wy: spot.y, targetEid: undefined });
  }
}


function runBunkers(world: World, map: MapData, resources: Record<number, PlayerResources>, gameTime: number): void {
  if (gameTime < 150) return;
  const [goalX, goalY] = towardsEnemy();
  for (let i = 0; i < Math.min(2, brain.expansionCount); i++) {
    if (brain.bunkerSites.has(i) || brain.terranArmyEids.size < 4) continue;
    const loc = brain.expansionLocations[i];
    const at = tileToWorld(loc.col, loc.row);
    const angle = Math.atan2(goalY - at.y, goalX - at.x);
    if (aiBuildBuilding(world, BuildingType.Bunker, Math.round(loc.col + Math.cos(angle) * 7), Math.round(loc.row + Math.sin(angle) * 7), map, resources, () => brain.bunkerSites.delete(i))) brain.bunkerSites.add(i);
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
      if (!hasCastOrder(world, eid)) order(world, CommandType.LoadTransport, [bunker], { data: eid, targetEid: undefined });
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
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING) || loadedInto[eid] > 0 || hasCastOrder(world, eid)) continue;
    let resume = false;
    switch (unitType[eid]) {
      case UnitType.Lurker:
      case UnitType.WidowMine: {
        const reach = unitType[eid] === UnitType.Lurker ? 8 : 5;
        const seek = unitType[eid] === UnitType.Lurker ? grounded : (other: number): boolean => !hasComponents(world, other, BUILDING);
        if (burrowed[eid] === 0) { if (nearestEnemy(world, eid, reach, seek) > 0) order(world, CommandType.Burrow, [eid], { data: 1 }); }
        else if (nearestEnemy(world, eid, reach + 3, seek) === 0) { order(world, CommandType.Burrow, [eid], { data: 2 }); resume = true; }
        break;
      }
      case UnitType.SiegeTank: {
        if (siegeMode[eid] === SiegeMode.Mobile) { if (nearestEnemy(world, eid, 12, grounded) > 0 && roomToPass(map, posX[eid], posY[eid])) order(world, CommandType.SiegeToggle, [eid], { data: 1 }); }
        else if (siegeMode[eid] === SiegeMode.Sieged && nearestEnemy(world, eid, 15, grounded) === 0) { order(world, CommandType.SiegeToggle, [eid], { data: 2 }); resume = true; }
        break;
      }
      case UnitType.Marine:
      case UnitType.Marauder: {
        // Stim for a fight, not for a lone scout, and never on a wounded soldier
        if (brain.currentDifficulty === Difficulty.Easy || !brain.cachedResources?.[brain.currentAIFaction]?.upgrades[UpgradeType.StimPack]) break;
        if (stimEndTime[eid] > gameTime || hpCurrent[eid] < hpMax[eid] * 0.6 || targetEntity[eid] <= 0) break;
        if (enemiesWithin(world, eid, 8, 4)) order(world, CommandType.Stim, [eid]);
        break;
      }
      case UnitType.SwarmHost: {
        if (atkLastTime[eid] > 0 && gameTime - atkLastTime[eid] < LOCUST.cooldown) break;
        const target = nearestEnemy(world, eid, 16, grounded);
        if (target > 0) order(world, CommandType.SpawnLocusts, [eid], { wx: posX[target], wy: posY[target] });
        break;
      }
      case UnitType.Liberator: {
        if (zoneState[eid] === 0) {
          const target = nearestEnemy(world, eid, 10, groundUnit);
          if (target > 0 && nearestEnemy(world, eid, 7, (other) => isAir[other] === 1) === 0) order(world, CommandType.DefenderZone, [eid], { wx: posX[target], wy: posY[target] });
        } else if (nearestEnemy(world, eid, 16, groundUnit) === 0) { order(world, CommandType.FighterMode, [eid]); resume = true; }
        break;
      }
      case UnitType.Raven: {
        if (energy[eid] < 50) break;
        const target = nearestEnemy(world, eid, 7, grounded);
        if (target > 0) order(world, CommandType.AutoTurret, [eid], { wx: (posX[eid] + posX[target]) / 2, wy: (posY[eid] + posY[target]) / 2 });
        break;
      }
      case UnitType.Ravager: {
        if (gameTime - atkLastTime[eid] < 5) break;
        const target = nearestEnemy(world, eid, 9, grounded);
        if (target > 0) order(world, CommandType.CorrosiveBile, [eid], { wx: posX[target], wy: posY[target] });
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
    const goal = brain.goals.get(eid) ?? findAttackTarget(world);
    march(world, [eid], goal.x, goal.y);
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
    for (const roster of [mind.armyEids, mind.harassEids, mind.scoutEids, mind.defenseEids, mind.queenEids, mind.harassSquad1, mind.harassSquad2, mind.terranArmyEids, mind.garrisonEids]) roster.delete(eid);
    mind.regroup.delete(eid);
    for (const [tower, guard] of mind.towerGuards) if (guard === eid) mind.towerGuards.delete(tower);
    mind.goals.delete(eid);
    mind.microAt[eid] = 0;
    for (const defenders of mind.expansionDefenseEids.values()) defenders.delete(eid);
  }
});

function runTerranAI(
  world: World,
  _dt: number,
  gameTime: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  updateDefenseGroup(world, gameTime);
  if (++brain.tickCounter < DECISION_INTERVAL) return;
  brain.tickCounter = 0;
  const diffConfig = DIFFICULTY_CONFIGS[brain.currentDifficulty];

  // ── APM refill for Terran AI ──
  const terranElapsed = gameTime - brain.lastDecisionTime;
  if (terranElapsed > 0) refillAPM(terranElapsed);

  // Build order execution (runs first, takes priority)
  executeBuildOrder(world, resources, gameTime, map);

  // Base defense check (B.1)
  checkBaseUnderAttack(world, gameTime, map, resources);

  // Macro management (worker production, supply, idle workers)
  runMacroManagement(world, map, resources, gameTime);

  runBunkers(world, map, resources, gameTime);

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

  holdTowers(world, map, brain.terranArmyEids);
  gatherTroops(world, map, brain.terranArmyEids);
  pressOn(world, brain.terranArmyEids);

  // Move out once the next wave is big enough
  const targetSize = Math.min(TERRAN_FIRST_WAVE[brain.currentDifficulty] + brain.waveCount * 6, Math.floor(40 * diffConfig.armySizeCapMultiplier));
  if (brain.terranArmyEids.size >= targetSize && gameTime - brain.terranLastWaveTime > TERRAN_WAVE_GAP) {
    const target = findAttackTarget(world);
    sendUnitsToAttack(world, brain.terranArmyEids, target.x, target.y, pickAttackAngle(target.x, target.y, map));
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
  resources: Record<number, PlayerResources>,
): void {
  for (const mind of brains.values()) {
    brain = mind;
    brain.ordered.clear();
    watchSites(world, map);
    const res = resources[brain.currentAIFaction];
    if (res) for (const site of brain.sites) reserve(res, BUILDING_DEFS[site.type]!.costMinerals, BUILDING_DEFS[site.type]!.costGas);
    think(world, dt, gameTime, map, resources);
    releaseMoney(res);
  }
}

function think(
  world: World,
  _dt: number,
  gameTime: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  brain.currentMap = map;
  brain.cachedResources = resources;
  brain.cachedGameTime = gameTime;

  if (brain.currentAIFaction === Faction.Terran) {
    runTerranAI(world, _dt, gameTime, map, resources);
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
  runMacroManagement(world, map, resources, gameTime);

  // Injects and creep before the army gets to spend the action budget
  if (brain.currentAIFaction === Faction.Zerg) {
    manageQueens(world, map);
    spreadCreep(world, map, gameTime);
    runSpecialists(world, map, gameTime);
  }

  // Rebuild critical buildings if destroyed
  checkCriticalBuildings(world, map, resources);

  // Attempt expansion after wave 5
  if (brain.waveCount >= 5 && !brain.hasExpanded) {
    attemptExpansion(world, resources);
  }

  // Build order execution (runs first, takes priority)
  executeBuildOrder(world, resources, gameTime, map);

  // Spawn units (APM-gated, macro cost)
  const spawnsThisTick = Math.min(MAX_SPAWNS_PER_DECISION, 2 + Math.floor(brain.waveCount / 2));
  for (let i = 0; i < spawnsThisTick; i++) {
    if (!spendAPM(APM_COST_MACRO)) break;
    trySpawnUnit(world, resources);
  }

  // Scouting (APM-gated)
  if (gameTime - brain.lastScoutSendTime > SCOUT_INTERVAL && brain.scoutEids.size < 2) {
    if (spendAPM(APM_COST_SCOUT)) {
      sendScout(world, gameTime);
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

  holdTowers(world, map, brain.armyEids);

  // B.6 — Persistent harassment squads
  runHarassSquads(world);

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

  keepScouting(world);
  if (!brain.isStaging && !brain.retreating) gatherTroops(world, map, brain.armyEids);
  pressOn(world, brain.armyEids);

  // ── Iteration 2: Tactical micro (APM-gated) ──
  if (brain.isAttacking || brain.defenseEids.size > 0) {
    runTacticalMicro(world, gameTime);
  }

  // ── Iteration 3: Engagement positioning ──
  if (brain.isAttacking) {
    runEngagementPositioning(world, gameTime);
  }

  // ── Iteration 5: Combat awareness ──
  if (brain.isAttacking || brain.defenseEids.size > 0) {
    runCombatAwareness(world);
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
function sendScout(world: World, gameTime: number): void {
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

  moveTo(world, [scoutEid], dest.x, dest.y);
}

/** A scout that has seen one place goes on to the next. */
function keepScouting(world: World): void {
  for (const eid of living(world, brain.scoutEids)) {
    if (!idle(world, eid)) continue;
    const next = brain.scoutWaypoints[rng.nextInt(brain.scoutWaypoints.length)];
    const dest = tileToWorld(next.col, next.row);
    if (Math.hypot(posX[eid] - dest.x, posY[eid] - dest.y) > 6 * TILE_SIZE) moveTo(world, [eid], dest.x, dest.y);
  }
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

    const at = rallyPoint(world, map);
    brain.regroupX = at.x;
    brain.regroupY = at.y;
    moveTo(world, living(world, brain.armyEids), at.x, at.y);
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
  reserve(res, cost, 0);
  const index = brain.expansionCount++;
  const plan: Site = { type: base, col: loc.col, row: loc.row, worker, tries: 0, giveUp: () => { brain.expansionCount = Math.min(brain.expansionCount, index); } };
  brain.sites.push(plan);
  sendBuilder(world, plan);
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

const REINFORCEMENT_SIZE = 8;

function decideAttack(world: World, map: MapData, gameTime: number, diffConfig: { waveIntervalBase: number; armySizeCapMultiplier: number }): void {
  if (brain.isAttacking) {
    // Reinforcements leave in groups, not one by one
    const fresh = living(world, brain.armyEids).filter((eid) => !brain.goals.has(eid));
    if (fresh.length >= REINFORCEMENT_SIZE) {
      const target = findAttackTarget(world);
      march(world, fresh, target.x, target.y);
    }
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
    sendUnitsToAttack(world, brain.armyEids, target.x, target.y, angle);
    return;
  }

  // Enter staging phase: gather army at staging point before attack
  brain.isStaging = true;
  brain.stagingStartTime = gameTime;
  // Gather halfway there
  const at = pointOnWay(map, rallyPoint(world, map), target);
  brain.stagingX = at.x;
  brain.stagingY = at.y;
  march(world, living(world, brain.armyEids), at.x, at.y);
}

/** Longest wait for stragglers before the attack starts anyway. */
const STAGING_SECONDS = 25;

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
  const timeout = gameTime - brain.stagingStartTime > STAGING_SECONDS;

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
      sendUnitsToAttack(world, brain.armyEids, target.x, target.y, angle);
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
  sendUnitsToAttack(world, set1, targetX, targetY, angle1);
  sendUnitsToAttack(world, set2, targetX, targetY, angle2);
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
  sendUnitsToAttack(world, mainForce, targetX, targetY, mainAngle);

  // Harass squad attacks the alternate entry point (far side of map)
  const harassTile = getHarassTarget();
  const harassWorld = tileToWorld(harassTile.col, harassTile.row);
  sendUnitsToAttack(world, harassSquad, harassWorld.x, harassWorld.y);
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
  sendUnitsToAttack(world, harassSet, target.x, target.y);
}

function sendUnitsToAttack(world: World, units: Set<number>, targetX: number, targetY: number, waypoint?: { x: number; y: number }): void {
  march(world, living(world, units), targetX, targetY, waypoint);
}

// ═══════════════════════════════════════════
// ITERATION 2: Tactical Micro Behaviors
// ═══════════════════════════════════════════
function runTacticalMicro(world: World, gameTime: number): void {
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
      if (tryKiteBack(world, eid, gameTime)) {
        microActions++;
        continue;
      }
    }

    // ── Baneling target optimization ──
    if (ut === UnitType.Baneling) {
      if (tryBanelingClumpTarget(world, eid)) {
        microActions++;
        continue;
      }
    }

    // ── Zergling surround ──
    if (ut === UnitType.Zergling) {
      if (trySurroundTarget(world, eid)) {
        microActions++;
        continue;
      }
    }

    // ── Pull wounded units back (not Zerglings — expendable) ──
    if (ut !== UnitType.Zergling && ut !== UnitType.Baneling) {
      const hpRatio = hpCurrent[eid] / Math.max(1, hpMax[eid]);
      const pullThreshold = ut === UnitType.Roach ? ROACH_REGEN_PULL_RATIO : WOUNDED_PULL_RATIO;
      if (hpRatio < pullThreshold && hpRatio > 0) {
        if (tryPullBack(world, eid)) {
          microActions++;
          continue;
        }
      }
    }
  }
}

/** Ranged units stutter-step: attack then back off during cooldown */
function tryKiteBack(world: World, eid: number, gameTime: number): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  // Backing off only pays against something with a shorter reach
  if (atkRange[eid] <= atkRange[tgtEid] || hasComponents(world, tgtEid, BUILDING)) return false;
  const wait = atkCooldown[eid] / 1000 - (gameTime - atkLastTime[eid]);
  if (wait < 0.2 || bodyGap(eid, tgtEid) > atkRange[eid] - TILE_SIZE / 2) return false;
  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01 || !mayMicro(eid, wait) || !spendAPM(APM_COST_MICRO)) return false;

  // As far as it gets before the weapon is ready again
  const step = Math.min(2 * TILE_SIZE, moveSpeed[eid] * wait);
  order(world, CommandType.Move, [eid], { wx: posX[eid] + (dx / dist) * step, wy: posY[eid] + (dy / dist) * step });
  if (brain.goals.has(eid)) carryOn(world, eid);
  else order(world, CommandType.AttackMove, [eid], { wx: posX[tgtEid], wy: posY[tgtEid], shiftHeld: true });
  return true;
}

/** Banelings seek the densest enemy clump to maximize splash */
function tryBanelingClumpTarget(world: World, eid: number): boolean {
  let bestClump = 0;
  let bestX = 0, bestY = 0;
  const scanRange = 10 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;
  const splashRange = 2 * TILE_SIZE;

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
    if (!mayMicro(eid, 1) || !spendAPM(APM_COST_MICRO)) return false;
    order(world, CommandType.Move, [eid], { wx: bestX, wy: bestY });
    carryOn(world, eid);
    return true;
  }
  return false;
}

/** Zerglings try to surround the target instead of a-moving head-on */
function trySurroundTarget(world: World, eid: number): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Only surround when approaching (3-6 tiles out)
  if (dist < 2 * TILE_SIZE || dist > 6 * TILE_SIZE || hasComponents(world, tgtEid, BUILDING)) return false;

  if (!mayMicro(eid, 3) || !spendAPM(APM_COST_MICRO)) return false;

  // Calculate angle to target and offset perpendicular
  const baseAngle = Math.atan2(dy, dx);
  const offset = (rng.next() > 0.5 ? 1 : -1) * (Math.PI * 0.5 + rng.next() * SURROUND_SPREAD_ANGLE);
  const surroundAngle = baseAngle + offset;

  // Move to a flanking position near the target
  const surroundDist = 1.5 * TILE_SIZE;
  const sx = posX[tgtEid] + Math.cos(surroundAngle) * surroundDist;
  const sy = posY[tgtEid] + Math.sin(surroundAngle) * surroundDist;

  order(world, CommandType.Move, [eid], { wx: sx, wy: sy });
  carryOn(world, eid);
  return true;
}

/** Pull a wounded unit back toward the nearest hatchery for regen */
function tryPullBack(world: World, eid: number): boolean {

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

  if (!mayMicro(eid, 2) || !spendAPM(APM_COST_MICRO)) return false;
  moveTo(world, [eid], posX[eid] + nx * pullDist, posY[eid] + ny * pullDist);
  return true;
}

// ═══════════════════════════════════════════
// ITERATION 3: Smart Engagement Decisions
// ═══════════════════════════════════════════
function runEngagementPositioning(world: World, _gameTime: number): void {
  if (brain.currentDifficulty < Difficulty.Normal) return;

  if (!hasEnemyContact(world)) return;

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
function runCombatAwareness(world: World): void {
  if (brain.currentDifficulty < Difficulty.Hard) return;

  let actionsThisTick = 0;
  const maxActions = brain.currentDifficulty === Difficulty.Brutal ? 6 : 3;

  const activeUnits = brain.isAttacking ? brain.armyEids : brain.defenseEids;

  for (const eid of activeUnits) {
    if (actionsThisTick >= maxActions) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    // ── Snipe low-HP targets for quick kills ──
    if (trySnipeLowHP(world, eid)) {
      actionsThisTick++;
      continue;
    }
  }
}


/** Retarget to an enemy with very low HP for a guaranteed kill */
function trySnipeLowHP(world: World, eid: number): boolean {
  if (atkRange[eid] <= 0) return false; // melee units don't snipe

  const scanRange = atkRange[eid] + TILE_SIZE / 2;
  const scanRangeSq = scanRange * scanRange;

  let bestTarget = 0;
  let bestHpRatio = SNIPE_HP_THRESHOLD;

  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;
    if (hasComponents(world, other, BUILDING) || loadedInto[other] > 0 || (isAir[other] === 1 ? canTargetAir[eid] : canTargetGround[eid]) !== 1) continue;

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
    if (!mayMicro(eid, 1.5) || !spendAPM(APM_COST_MICRO)) return false;
    order(world, CommandType.Move, [eid], { wx: posX[bestTarget], wy: posY[bestTarget], targetEid: bestTarget });
    carryOn(world, eid);
    return true;
  }
  return false;
}


