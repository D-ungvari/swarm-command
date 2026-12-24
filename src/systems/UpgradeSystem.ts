import { hasCompletedBuilding } from '../ecs/queries';
import { type World, hasComponents } from '../ecs/world';
import {
  BUILDING, POSITION, HEALTH, UNIT_TYPE,
  buildingType, buildState, faction, prodUnitType, prodProgress, prodTimeTotal,
  hpCurrent, hpMax, moveSpeed, atkCooldown, atkRange, unitType,
  addonType, addonPending, labProgress, labResearch, labTimeTotal,
} from '../ecs/components';
import { METABOLIC_BOOST_SPEED, MUSCULAR_AUGMENTS_SPEED, ADRENAL_COOLDOWN_MULT } from '../constants';
import { BuildState, BuildingType, UpgradeType, UnitType, AddonType, TILE_SIZE } from '../constants';
import type { PlayerResources } from '../types';

// ── Upgrade costs per type per level (0→1, 1→2, 2→3) ──
interface UpgradeCost { minerals: number; gas: number; time: number; }

/** 160/190/220 Blizzard seconds, at Faster speed. */
const LEVEL_TIMES = [114, 136, 157] as const;
const levels = (...costs: [number, number, number]): [UpgradeCost, UpgradeCost, UpgradeCost] =>
  costs.map((cost, i) => ({ minerals: cost, gas: cost, time: LEVEL_TIMES[i] })) as [UpgradeCost, UpgradeCost, UpgradeCost];

const UPGRADE_COSTS: Record<number, [UpgradeCost, UpgradeCost, UpgradeCost]> = {
  [UpgradeType.InfantryWeapons]: levels(100, 175, 250),
  [UpgradeType.InfantryArmor]: levels(100, 175, 250),
  [UpgradeType.VehicleWeapons]: levels(100, 175, 250),
  [UpgradeType.VehicleArmor]: levels(100, 175, 250),
  [UpgradeType.ZergMelee]: levels(100, 150, 200),
  [UpgradeType.ZergRanged]: levels(100, 150, 200),
  [UpgradeType.ZergCarapace]: levels(150, 225, 300),
};

// ── Unit-specific research costs (single-level, boolean unlock) ──
interface ResearchDef { minerals: number; gas: number; time: number; }

const RESEARCH_COSTS: Partial<Record<UpgradeType, ResearchDef>> = {
  [UpgradeType.StimPack]:         { minerals: 100, gas: 100, time: 100 },
  [UpgradeType.CombatShield]:     { minerals: 100, gas: 100, time: 79 },
  [UpgradeType.ConcussiveShells]: { minerals: 50,  gas: 50,  time: 43 },
  [UpgradeType.MetabolicBoost]:   { minerals: 100, gas: 100, time: 79 },
  [UpgradeType.AdrenalGlands]:    { minerals: 200, gas: 200, time: 93 },
  [UpgradeType.GroovedSpines]:    { minerals: 100, gas: 100, time: 57 },
  [UpgradeType.MuscularAugments]: { minerals: 100, gas: 100, time: 57 },
};

/** Returns cost for a unit-specific research, or null if already researched. */
export function getResearchCost(type: UpgradeType, currentLevel: number): UpgradeCost | null {
  if (currentLevel >= 1) return null; // boolean: 0→1 only
  const def = RESEARCH_COSTS[type];
  return def ? { minerals: def.minerals, gas: def.gas, time: def.time } : null;
}

/** Which research types each building type can perform. */
export const BUILDING_RESEARCH: Partial<Record<BuildingType, UpgradeType[]>> = {
  [BuildingType.Barracks]:      [UpgradeType.StimPack, UpgradeType.CombatShield, UpgradeType.ConcussiveShells],
  [BuildingType.SpawningPool]:  [UpgradeType.MetabolicBoost, UpgradeType.AdrenalGlands],
  [BuildingType.HydraliskDen]:  [UpgradeType.GroovedSpines, UpgradeType.MuscularAugments],
  [BuildingType.EngineeringBay]:   [UpgradeType.InfantryWeapons, UpgradeType.InfantryArmor],
  [BuildingType.Armory]:           [UpgradeType.VehicleWeapons, UpgradeType.VehicleArmor],
  [BuildingType.EvolutionChamber]: [UpgradeType.ZergMelee, UpgradeType.ZergRanged, UpgradeType.ZergCarapace],
};

/** Research types that require TechLab addon */
const TECHLAB_RESEARCH = new Set([
  UpgradeType.StimPack, UpgradeType.CombatShield, UpgradeType.ConcussiveShells,
]);

/**
 * Sentinel offset stored in prodUnitType for upgrade research.
 * Values 128+ mean "researching upgrade (value - 128)".
 * This avoids collision with UnitType values (1–14) and the idle sentinel (0).
 */
export const UPGRADE_RESEARCH_OFFSET = 128;

/** Encode an upgrade type for storage in prodUnitType. */
export function encodeResearch(type: UpgradeType): number {
  return type + UPGRADE_RESEARCH_OFFSET;
}

/** Decode an upgrade type from prodUnitType. Returns null if not a research marker. */
export function decodeResearch(value: number): UpgradeType | null {
  if (value < UPGRADE_RESEARCH_OFFSET) return null;
  return (value - UPGRADE_RESEARCH_OFFSET) as UpgradeType;
}

/** Returns cost for upgrading `type` from `currentLevel` to `currentLevel+1`, or null if maxed. */
export function getUpgradeCost(type: UpgradeType, currentLevel: number): UpgradeCost | null {
  // Boolean research types (unit-specific)
  if (RESEARCH_COSTS[type] !== undefined) {
    return getResearchCost(type, currentLevel);
  }
  // Leveled upgrades (weapons/armor, 3 levels)
  if (currentLevel >= 3) return null;
  return UPGRADE_COSTS[type]?.[currentLevel] ?? null;
}

const UPGRADE_BUILDINGS = new Set([
  BuildingType.EngineeringBay, BuildingType.EvolutionChamber, BuildingType.Armory,
  BuildingType.Barracks,
  BuildingType.SpawningPool, BuildingType.HydraliskDen,
]);

/**
 * Advances research timers on Engineering Bay and Evolution Chamber buildings.
 * Uses prodUnitType (with UPGRADE_RESEARCH_OFFSET applied) / prodProgress / prodTimeTotal.
 * ProductionSystem is guarded to skip these building types entirely.
 */
export function upgradeSystem(world: World, dt: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING)) continue;
    const bt = buildingType[eid] as BuildingType;
    if (!UPGRADE_BUILDINGS.has(bt)) continue;
    if (buildState[eid] !== BuildState.Complete) continue;

    if (labResearch[eid] > 0) {
      labProgress[eid] -= dt;
      if (labProgress[eid] <= 0) {
        finishResearch(world, faction[eid], labResearch[eid] - 1, resources);
        labResearch[eid] = labProgress[eid] = labTimeTotal[eid] = 0;
      }
    }

    const encoded = prodUnitType[eid];
    const upgradeType = decodeResearch(encoded);
    if (upgradeType === null) continue; // nothing being researched

    prodProgress[eid] -= dt;
    if (prodProgress[eid] <= 0) {
      finishResearch(world, faction[eid], upgradeType, resources);
      prodUnitType[eid] = 0;
      prodProgress[eid] = 0;
      prodTimeTotal[eid] = 0;
    }
  }
}

function finishResearch(world: World, owner: number, type: UpgradeType, resources: Record<number, PlayerResources>): void {
  const res = resources[owner];
  if (!res) return;
  res.upgrades[type] = Math.min(RESEARCH_COSTS[type] !== undefined ? 1 : 3, res.upgrades[type] + 1);
  applyResearchEffects(world, owner, type);
}

/** What `eid` is researching, in its own slot or its Tech Lab, or null. */
export function researchAt(eid: number): UpgradeType | null {
  return labResearch[eid] > 0 ? labResearch[eid] - 1 : decodeResearch(prodUnitType[eid]);
}

export function isResearching(world: World, owner: number, type: UpgradeType): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === owner && hpCurrent[eid] > 0 && hasComponents(world, eid, BUILDING) && researchAt(eid) === type) return true;
  }
  return false;
}

const ZERG_LEVELS: ReadonlySet<UpgradeType> = new Set([UpgradeType.ZergMelee, UpgradeType.ZergRanged, UpgradeType.ZergCarapace]);
/** The structure a player must own before starting the next level, or null. */
export function researchRequirement(type: UpgradeType, level: number): BuildingType | null {
  if (type === UpgradeType.AdrenalGlands) return BuildingType.Hive;
  if (level === 0) return null;
  if (ZERG_LEVELS.has(type)) return level === 1 ? BuildingType.Lair : BuildingType.Hive;
  return type === UpgradeType.InfantryWeapons || type === UpgradeType.InfantryArmor ? BuildingType.Armory : null;
}

/** Whether `eid` has a free slot for this kind of research. */
export function canStartResearch(eid: number, type: UpgradeType): boolean {
  return canBuildingResearch(eid, type) && addonPending[eid] === 0 && (TECHLAB_RESEARCH.has(type) ? labResearch[eid] === 0 : prodUnitType[eid] === 0);
}

export type ResearchResult = 'started' | 'busy' | 'missing-tech' | 'done' | 'too-expensive';
/** Pay for and begin the next level of `type` at `eid`. */
export function startResearch(world: World, eid: number, type: UpgradeType, res: PlayerResources): ResearchResult {
  const cost = getUpgradeCost(type, res.upgrades[type]);
  if (!cost) return 'done';
  const needs = researchRequirement(type, res.upgrades[type]);
  if (!canBuildingResearch(eid, type) || (needs !== null && !hasCompletedBuilding(world, faction[eid], needs))) return 'missing-tech';
  if (!canStartResearch(eid, type) || isResearching(world, faction[eid], type)) return 'busy';
  if (res.minerals < cost.minerals || res.gas < cost.gas) return 'too-expensive';
  res.minerals -= cost.minerals;
  res.gas -= cost.gas;
  if (TECHLAB_RESEARCH.has(type)) {
    labResearch[eid] = type + 1;
    labProgress[eid] = labTimeTotal[eid] = cost.time;
  } else {
    prodUnitType[eid] = encodeResearch(type);
    prodProgress[eid] = prodTimeTotal[eid] = cost.time;
  }
  return 'started';
}

/** Stop research at `eid` for a full refund. */
export function cancelResearch(eid: number, res: PlayerResources): boolean {
  const type = researchAt(eid);
  const cost = type === null ? null : getUpgradeCost(type, res.upgrades[type]);
  if (!cost) return false;
  res.minerals += cost.minerals;
  res.gas += cost.gas;
  if (labResearch[eid] > 0) labResearch[eid] = labProgress[eid] = labTimeTotal[eid] = 0;
  else prodUnitType[eid] = prodProgress[eid] = prodTimeTotal[eid] = 0;
  return true;
}

/** Apply immediate stat effects when a research completes (e.g. Combat Shield +10 HP) */
function applyResearchEffects(world: World, fac: number, type: UpgradeType): void {
  const bits = POSITION | HEALTH | UNIT_TYPE;
  switch (type) {
    case UpgradeType.CombatShield:
      // +10 HP to all existing Marines of this faction
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, bits)) continue;
        if (faction[eid] !== fac) continue;
        if (unitType[eid] !== UnitType.Marine) continue;
        hpMax[eid] += 10;
        hpCurrent[eid] = Math.min(hpCurrent[eid] + 10, hpMax[eid]);
      }
      break;
    case UpgradeType.MetabolicBoost:
      // Faster zerglings
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, bits)) continue;
        if (faction[eid] !== fac) continue;
        if (unitType[eid] !== UnitType.Zergling) continue;
        moveSpeed[eid] += METABOLIC_BOOST_SPEED * TILE_SIZE;
      }
      break;
    case UpgradeType.AdrenalGlands:
      // 18% faster attack for Zerglings (reduce cooldown)
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, bits)) continue;
        if (faction[eid] !== fac) continue;
        if (unitType[eid] !== UnitType.Zergling) continue;
        atkCooldown[eid] = Math.round(atkCooldown[eid] * ADRENAL_COOLDOWN_MULT);
      }
      break;
    case UpgradeType.GroovedSpines:
      // +1 tile range for Hydralisks
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, bits)) continue;
        if (faction[eid] !== fac) continue;
        if (unitType[eid] !== UnitType.Hydralisk) continue;
        atkRange[eid] += 1 * TILE_SIZE;
      }
      break;
    case UpgradeType.MuscularAugments:
      // +0.5 tile/s speed for Hydralisks
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, bits)) continue;
        if (faction[eid] !== fac) continue;
        if (unitType[eid] !== UnitType.Hydralisk) continue;
        moveSpeed[eid] += MUSCULAR_AUGMENTS_SPEED * TILE_SIZE;
      }
      break;
  }
}

/** Check if a building can research a given type (considers TechLab requirement) */
export function canBuildingResearch(eid: number, type: UpgradeType): boolean {
  const bt = buildingType[eid] as BuildingType;
  const available = BUILDING_RESEARCH[bt];
  if (!available || !available.includes(type)) return false;
  if (TECHLAB_RESEARCH.has(type) && addonType[eid] !== AddonType.TechLab) return false;
  return true;
}
