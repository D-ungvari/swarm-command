import { AddonType, Faction, isHatchType, LARVA_MAX, LARVA_REGEN_TIME, UnitType } from '../constants';
import { productionOrder } from '../data/techTree';
import {
  addonType, BUILDING, buildingType, faction, hpCurrent, larvaCount, larvaRegenTimer, prodProgress, prodQueue, prodQueueLen, prodQueueProgress,
  prodQueueTimeTotal, prodSlot2Progress, prodSlot2TimeTotal, prodSlot2UnitType, prodTimeTotal, prodUnitType, PROD_QUEUE_MAX, prodSerial, prodQueueSerial,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { PlayerResources } from '../types';
import { cancelResearch, UPGRADE_RESEARCH_OFFSET } from './UpgradeSystem';

export const SUPPLY_CAP = 200;
const TRAINING_QUEUE = 5;
const REACTOR_QUEUE = 8;

let nextSerial = 1;

const needsLarva = (eid: number, type: number): boolean => isHatchType(buildingType[eid]) && type !== UnitType.Queen;

/** Everything being made or waiting here, eggs included. */
export function queuedCount(eid: number): number {
  return (prodUnitType[eid] !== 0 ? 1 : 0) + (prodSlot2UnitType[eid] !== 0 ? 1 : 0) + prodQueueLen[eid];
}

/** How many of `type` are being made or waiting here. */
export function countOf(eid: number, type: number): number {
  let count = prodUnitType[eid] === type ? 1 : 0;
  for (let i = 0; i < prodQueueLen[eid]; i++) if (prodQueue[eid * PROD_QUEUE_MAX + i] === type) count++;
  return count;
}

/** Whether another `type` fits; eggs are limited by larvae, everything else by the five-slot queue. */
export function hasQueueRoom(eid: number, type: number): boolean {
  if (queuedCount(eid) >= PROD_QUEUE_MAX) return false;
  if (needsLarva(eid, type)) return true;
  if (isHatchType(buildingType[eid])) return countOf(eid, UnitType.Queen) < TRAINING_QUEUE;
  return queuedCount(eid) < queueSlots(eid);
}

/** How many orders fit here at once. */
export const queueSlots = (eid: number): number => (addonType[eid] === AddonType.Reactor ? REACTOR_QUEUE : TRAINING_QUEUE);

export const hasLarvaFor = (eid: number, type: number): boolean => !needsLarva(eid, type) || larvaCount[eid] > 0;

/** Start or queue a unit. The caller has checked and paid for it. */
export function enqueueProduction(eid: number, type: number): void {
  const { time } = productionOrder(type);
  if (needsLarva(eid, type)) {
    larvaCount[eid]--;
    if (larvaRegenTimer[eid] <= 0 && larvaCount[eid] < LARVA_MAX) larvaRegenTimer[eid] = LARVA_REGEN_TIME;
  }
  const serial = needsLarva(eid, type) ? nextSerial++ : 0;
  if (prodUnitType[eid] === 0) {
    prodSerial[eid] = serial;
    prodUnitType[eid] = type;
    prodProgress[eid] = prodTimeTotal[eid] = time;
  } else if (addonType[eid] === AddonType.Reactor && prodSlot2UnitType[eid] === 0) {
    prodSlot2UnitType[eid] = type;
    prodSlot2Progress[eid] = prodSlot2TimeTotal[eid] = time;
  } else {
    const slot = eid * PROD_QUEUE_MAX + prodQueueLen[eid];
    prodQueue[slot] = type;
    prodQueueSerial[slot] = serial;
    prodQueueProgress[slot] = prodQueueTimeTotal[slot] = time;
    prodQueueLen[eid]++;
  }
}

export function removeQueued(eid: number, index: number): void {
  const base = eid * PROD_QUEUE_MAX;
  const last = prodQueueLen[eid] - 1;
  for (let i = index; i < last; i++) {
    prodQueue[base + i] = prodQueue[base + i + 1];
    prodQueueProgress[base + i] = prodQueueProgress[base + i + 1];
    prodQueueTimeTotal[base + i] = prodQueueTimeTotal[base + i + 1];
    prodQueueSerial[base + i] = prodQueueSerial[base + i + 1];
  }
  prodQueue[base + last] = 0;
  prodQueueSerial[base + last] = 0;
  prodQueueProgress[base + last] = prodQueueTimeTotal[base + last] = 0;
  prodQueueLen[eid] = last;
}

/** Take back the most recent order with a full refund. A cancelled egg becomes a larva again. */
export function cancelLastProduction(eid: number, res: PlayerResources): boolean {
  // Eggs are cancelled one by one in StarCraft II; what stands in the hatchery's own queue goes first
  if (isHatchType(buildingType[eid]) && cancelResearch(eid, res)) return true;
  let type = 0;
  if (prodQueueLen[eid] > 0) {
    type = prodQueue[eid * PROD_QUEUE_MAX + prodQueueLen[eid] - 1];
    removeQueued(eid, prodQueueLen[eid] - 1);
  } else if (prodSlot2UnitType[eid] > 0) {
    type = prodSlot2UnitType[eid];
    prodSlot2UnitType[eid] = 0;
    prodSlot2Progress[eid] = prodSlot2TimeTotal[eid] = 0;
  } else if (prodUnitType[eid] > 0 && prodUnitType[eid] < UPGRADE_RESEARCH_OFFSET) {
    type = prodUnitType[eid];
    prodUnitType[eid] = 0;
    prodProgress[eid] = prodTimeTotal[eid] = 0;
  }
  if (type === 0) return cancelResearch(eid, res);
  if (needsLarva(eid, type)) larvaCount[eid]++;
  const order = productionOrder(type);
  res.minerals += order.minerals;
  res.gas += order.gas;
  return true;
}

/** Take back one egg. It becomes a larva again, with a full refund. */
export function cancelEgg(eid: number, serial: number, res: PlayerResources): boolean {
  if (serial === 0 || !isHatchType(buildingType[eid])) return false;
  let type = 0;
  if (prodUnitType[eid] > 0 && prodSerial[eid] === serial) {
    type = prodUnitType[eid];
    prodUnitType[eid] = 0;
    prodProgress[eid] = prodTimeTotal[eid] = 0;
  }
  for (let i = 0; type === 0 && i < prodQueueLen[eid]; i++) {
    if (prodQueueSerial[eid * PROD_QUEUE_MAX + i] !== serial) continue;
    type = prodQueue[eid * PROD_QUEUE_MAX + i];
    removeQueued(eid, i);
  }
  if (type === 0) return false;
  larvaCount[eid]++;
  const order = productionOrder(type);
  res.minerals += order.minerals;
  res.gas += order.gas;
  return true;
}

/** Supply already taken by units that are being made but have not appeared yet. */
export function supplyInProduction(world: World, owner: Faction): number {
  let total = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (prodUnitType[eid] === 0 && prodSlot2UnitType[eid] === 0) continue;
    if (faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    if (prodUnitType[eid] > 0 && prodUnitType[eid] < UPGRADE_RESEARCH_OFFSET) total += productionOrder(prodUnitType[eid]).supply;
    if (prodSlot2UnitType[eid] > 0) total += productionOrder(prodSlot2UnitType[eid]).supply;
    if (!isHatchType(buildingType[eid])) continue;
    for (let i = 0; i < prodQueueLen[eid]; i++) total += productionOrder(prodQueue[eid * PROD_QUEUE_MAX + i]).supply;
  }
  return total;
}

/** Supply that neither a unit nor an egg has taken. Below zero for a player who has lost Overlords or depots. */
export function supplyLeft(world: World, owner: Faction, res: PlayerResources): number {
  return Math.min(SUPPLY_CAP, res.supplyProvided) - res.supplyUsed - supplyInProduction(world, owner);
}

export function hasSupplyFor(world: World, owner: Faction, res: PlayerResources, type: number): boolean {
  const { supply } = productionOrder(type);
  return supply === 0 || supply <= supplyLeft(world, owner, res);
}

/** Add everything `owner` is making or has queued to `out`, indexed by unit type. Zerglings hatch in pairs. */
export function addUnitsInProduction(world: World, owner: Faction, out: Uint16Array): void {
  const add = (type: number): void => { if (type > 0 && type < UPGRADE_RESEARCH_OFFSET) out[type] += productionOrder(type).units; };
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    add(prodUnitType[eid]);
    add(prodSlot2UnitType[eid]);
    for (let i = 0; i < prodQueueLen[eid]; i++) add(prodQueue[eid * PROD_QUEUE_MAX + i]);
  }
}
