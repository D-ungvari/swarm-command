import { AddonType, BuildState, isHatchType, UnitType, type BuildingType, type UpgradeType } from '../constants';
import { BUILDING_RESEARCH, upgradeDef, type UpgradeCost } from '../data/upgrades';
import {
  addonPending, addonType, BUILDING, buildingType, buildState, faction, hpCurrent, labProgress, labResearch, labTimeTotal, prodProgress, prodQueue, prodQueueLen, prodTimeTotal,
  prodUnitType, PROD_QUEUE_MAX, RESEARCH_WAITING_MAX, researchWaiting, researchWaitingLen, upgradingTo,
} from '../ecs/components';
import { hasCompletedBuilding } from '../ecs/queries';
import { type World, hasComponents } from '../ecs/world';
import type { PlayerResources } from '../types';
import { upgradeEveryone } from './UnitTraits';

/** Research: paying, waiting, cancelling. What there is to research stands in data/upgrades.ts, what it does to units in UnitTraits.ts. */

export { BUILDING_RESEARCH };

/**
 * Sentinel offset stored in prodUnitType for upgrade research.
 * Values 128+ mean "researching upgrade (value - 128)".
 * This avoids collision with UnitType values and the idle sentinel (0).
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

/** What the step from `currentLevel` to the next costs, or null once there is none. */
export function getUpgradeCost(type: UpgradeType, currentLevel: number): UpgradeCost | null {
  return upgradeDef(type)?.costs[currentLevel] ?? null;
}

/** Tech Labs research beside their structure, and hatcheries beside their eggs. */
const besideWork = (eid: number, type: UpgradeType): boolean => upgradeDef(type)?.lab === true || isHatchType(buildingType[eid]);

/** A hatchery grows Queens, does research and mutates one after another. */
export function queenGrowing(eid: number): boolean {
  if (prodUnitType[eid] === UnitType.Queen) return true;
  for (let i = 0; i < prodQueueLen[eid]; i++) if (prodQueue[eid * PROD_QUEUE_MAX + i] === UnitType.Queen) return true;
  return false;
}
const hatcheryBusy = (eid: number): boolean => isHatchType(buildingType[eid]) && (upgradingTo[eid] !== 0 || queenGrowing(eid));

export function upgradeSystem(world: World, dt: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING)) continue;
    if (BUILDING_RESEARCH[buildingType[eid] as BuildingType] === undefined || buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0) continue;

    if (labResearch[eid] > 0) {
      labProgress[eid] -= dt;
      if (labProgress[eid] <= 0) {
        const done = labResearch[eid] - 1;
        labResearch[eid] = labProgress[eid] = labTimeTotal[eid] = 0;
        finishResearch(world, faction[eid], done, resources);
      }
    }
    const own = decodeResearch(prodUnitType[eid]);
    if (own !== null) {
      prodProgress[eid] -= dt;
      if (prodProgress[eid] <= 0) {
        prodUnitType[eid] = prodProgress[eid] = prodTimeTotal[eid] = 0;
        finishResearch(world, faction[eid], own, resources);
      }
    }
    if (researchWaitingLen[eid] > 0) startNext(eid, resources[faction[eid]]);
  }
}

/** Whatever waits first begins as soon as its place is free. It has been paid for. */
function startNext(eid: number, res: PlayerResources | undefined): void {
  const base = eid * RESEARCH_WAITING_MAX;
  const type = researchWaiting[base] - 1;
  if (!res || !canStartResearch(eid, type)) return;
  const cost = getUpgradeCost(type, res.upgrades[type]);
  for (let i = 1; i < researchWaitingLen[eid]; i++) researchWaiting[base + i - 1] = researchWaiting[base + i];
  researchWaiting[base + --researchWaitingLen[eid]] = 0;
  if (cost) begin(eid, type, cost.time);
}

function begin(eid: number, type: UpgradeType, time: number): void {
  if (besideWork(eid, type)) {
    labResearch[eid] = type + 1;
    labProgress[eid] = labTimeTotal[eid] = time;
  } else {
    prodUnitType[eid] = encodeResearch(type);
    prodProgress[eid] = prodTimeTotal[eid] = time;
  }
}

function finishResearch(world: World, owner: number, type: UpgradeType, resources: Record<number, PlayerResources>): void {
  const res = resources[owner];
  if (!res || getUpgradeCost(type, res.upgrades[type]) === null) return;
  res.upgrades[type]++;
  upgradeEveryone(world, owner, type);
}

/** What `eid` is researching, in its own slot or its Tech Lab, or null. */
export function researchAt(eid: number): UpgradeType | null {
  return labResearch[eid] > 0 ? labResearch[eid] - 1 : decodeResearch(prodUnitType[eid]);
}

/** Under way somewhere, or waiting its turn. */
export function isResearching(world: World, owner: number, type: UpgradeType): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    if (researchAt(eid) === type) return true;
    for (let i = 0; i < researchWaitingLen[eid]; i++) if (researchWaiting[eid * RESEARCH_WAITING_MAX + i] === type + 1) return true;
  }
  return false;
}

/** The structure a player must own before starting the next level, or null. */
export function researchRequirement(type: UpgradeType, level: number): BuildingType | null {
  return upgradeDef(type)?.needs?.[level] ?? null;
}

/** Whether `eid` could begin this research at once. */
export function canStartResearch(eid: number, type: UpgradeType): boolean {
  return canBuildingResearch(eid, type) && addonPending[eid] === 0 && !hatcheryBusy(eid) && (besideWork(eid, type) ? labResearch[eid] === 0 : prodUnitType[eid] === 0);
}

export type ResearchResult = 'started' | 'queued' | 'busy' | 'queue-full' | 'missing-tech' | 'done' | 'too-expensive';
/** Pay for the next level of `type` at `eid` and begin it, or with `wait` put it behind the research under way there. */
export function startResearch(world: World, eid: number, type: UpgradeType, res: PlayerResources, wait = false): ResearchResult {
  const cost = getUpgradeCost(type, res.upgrades[type]);
  if (!cost) return 'done';
  const needs = researchRequirement(type, res.upgrades[type]);
  if (!canBuildingResearch(eid, type) || (needs !== null && !hasCompletedBuilding(world, faction[eid], needs))) return 'missing-tech';
  if (isResearching(world, faction[eid], type) || addonPending[eid] > 0) return 'busy';
  const now = researchWaitingLen[eid] === 0 && canStartResearch(eid, type);
  if (!now && !wait) return 'busy';
  if (!now && researchWaitingLen[eid] >= RESEARCH_WAITING_MAX) return 'queue-full';
  if (res.minerals < cost.minerals || res.gas < cost.gas) return 'too-expensive';
  res.minerals -= cost.minerals;
  res.gas -= cost.gas;
  if (now) begin(eid, type, cost.time);
  else researchWaiting[eid * RESEARCH_WAITING_MAX + researchWaitingLen[eid]++] = type + 1;
  return now ? 'started' : 'queued';
}

/** Take back the last research ordered at `eid` for a full refund. */
export function cancelResearch(eid: number, res: PlayerResources): boolean {
  const waiting = researchWaitingLen[eid] > 0;
  const type = waiting ? researchWaiting[eid * RESEARCH_WAITING_MAX + researchWaitingLen[eid] - 1] - 1 : researchAt(eid);
  const cost = type === null ? null : getUpgradeCost(type, res.upgrades[type]);
  if (!cost) return false;
  res.minerals += cost.minerals;
  res.gas += cost.gas;
  if (waiting) researchWaiting[eid * RESEARCH_WAITING_MAX + --researchWaitingLen[eid]] = 0;
  else if (labResearch[eid] > 0) labResearch[eid] = labProgress[eid] = labTimeTotal[eid] = 0;
  else prodUnitType[eid] = prodProgress[eid] = prodTimeTotal[eid] = 0;
  return true;
}

/** Whether this structure does this research, with a Tech Lab where one is needed. */
export function canBuildingResearch(eid: number, type: UpgradeType): boolean {
  const def = upgradeDef(type);
  return def !== undefined && def.at.includes(buildingType[eid]) && (def.lab !== true || addonType[eid] === AddonType.TechLab);
}
