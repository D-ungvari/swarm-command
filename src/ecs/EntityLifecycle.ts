import { partFromAddon } from './addons';
import { slotsOf } from './cargo';
import { resetCombatEntity } from '../systems/CombatSystem';
import {
  builderEid, causticTarget, cargoCount, loadedInto, lockOnTarget, neuralTarget, nextAutoAcquireTime,
  rallyTargetEid, resetComponents, selected, targetEntity, workerCountOnResource, workerTargetEid, unitType } from './components';
import { entityAllocated, entityExists, entityIsAlive, removeEntity, type World } from './world';
import { clearOrderRelationships } from '../simulation/OrderTransitions';

export type EntityLifecycleCleanup = (world: World, eid: number) => void;
const cleanupHooks = new Set<EntityLifecycleCleanup>();

/** Register system-owned EID caches for immediate invalidation at logical death. */
export function registerEntityLifecycleCleanup(cleanup: EntityLifecycleCleanup): () => void {
  cleanupHooks.add(cleanup);
  return () => cleanupHooks.delete(cleanup);
}

/** A unit goes over to another side: whoever keeps lists of units strikes it off, as if it had died. */
export function announceNewOwner(world: World, eid: number): void {
  selected[eid] = 0;
  for (const cleanup of [...cleanupHooks]) cleanup(world, eid);
}

/** Mark logical death once while preserving component data for death presentation. */
export function markEntityDead(world: World, eid: number): boolean {
  if (!entityIsAlive(world, eid)) return false;
  clearOrderRelationships(world, eid);
  world.alive[eid] = 0;
  selected[eid] = 0;
  partFromAddon(eid);
  for (const cleanup of [...cleanupHooks]) cleanup(world, eid);

  const resource = workerTargetEid[eid];
  if (resource > 0 && entityExists(world, resource) && workerCountOnResource[resource] > 0) {
    workerCountOnResource[resource]--;
  }
  workerTargetEid[eid] = -1;

  const transport = loadedInto[eid];
  if (transport > 0 && entityExists(world, transport)) {
    cargoCount[transport] = Math.max(0, cargoCount[transport] - slotsOf(eid));
    loadedInto[eid] = 0;
  }

  for (let other = 1; other < world.nextEid; other++) {
    if (!entityExists(world, other) || other === eid) continue;
    if (targetEntity[other] === eid) {
      targetEntity[other] = -1;
      nextAutoAcquireTime[other] = 0; // It looks for the next one at once, not after some more steps ahead
    }
    if (workerTargetEid[other] === eid) {
      workerTargetEid[other] = -1;
      if (workerCountOnResource[eid] > 0) workerCountOnResource[eid]--;
    }
    if (builderEid[other] === eid) builderEid[other] = -1;
    if (rallyTargetEid[other] === eid) rallyTargetEid[other] = 0;
    if (causticTarget[other] === eid) causticTarget[other] = -1;
    if (lockOnTarget[other] === eid) lockOnTarget[other] = -1;
    if (neuralTarget[other] === eid) neuralTarget[other] = -1;
  }
  workerCountOnResource[eid] = 0;
  return true;
}

/** Release an allocation exactly once and reset component plus system-local state. */
export function disposeEntity(world: World, eid: number): boolean {
  if (!entityAllocated(world, eid)) return false;
  markEntityDead(world, eid);
  resetCombatEntity(eid);
  resetComponents(eid);
  removeEntity(world, eid);
  return true;
}
