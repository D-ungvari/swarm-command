import { MAX_ENTITIES, MAX_LIVE_ENTITIES } from '../constants';

/**
 * Minimal hand-rolled ECS using TypedArrays for cache-friendly access.
 *
 * - Entity = integer ID (1-based, 0 = no entity)
 * - Component = set of parallel TypedArrays
 * - System = function that iterates over entities with required components
 * - Bitmask tracks which components each entity has
 */

// Each component gets a unique bit
let nextBit = 0;

export function componentBit(): number {
  if (nextBit >= 32) throw new Error('Max 32 component types (use BigInt if more needed)');
  return 1 << nextBit++;
}

export interface World {
  /** Bitmask of which components each entity has */
  mask: Uint32Array;
  /** Monotonically increasing allocation identity for each reusable slot. */
  generation: Uint32Array;
  /** Slot has an allocation, including entities in their presentation death. */
  allocated: Uint8Array;
  /** Logical gameplay life. Dying entities remain allocated for presentation. */
  alive: Uint8Array;
  /** Entity IDs that are free for reuse */
  freeList: number[];
  /** Next entity ID to allocate if freeList is empty */
  nextEid: number;
  /** Number of living entities */
  entityCount: number;
}

export function createWorld(): World {
  return {
    mask: new Uint32Array(MAX_ENTITIES),
    generation: new Uint32Array(MAX_ENTITIES),
    allocated: new Uint8Array(MAX_ENTITIES),
    alive: new Uint8Array(MAX_ENTITIES),
    freeList: [],
    nextEid: 1, // 0 is reserved for "no entity"
    entityCount: 0,
  };
}

export function addEntity(world: World): number {
  const recycled = world.freeList.length > 0;
  const eid = recycled ? world.freeList[world.freeList.length - 1] : world.nextEid;
  if (eid <= 0 || eid >= MAX_LIVE_ENTITIES) throw new Error(`Entity limit reached (${MAX_LIVE_ENTITIES})`);
  if (recycled) world.freeList.pop();
  else world.nextEid++;

  world.generation[eid] = (world.generation[eid] + 1) >>> 0 || 1;
  world.allocated[eid] = 1;
  world.alive[eid] = 1;
  world.mask[eid] = 0;
  world.entityCount++;
  return eid;
}

export function removeEntity(world: World, eid: number): void {
  if (!Number.isInteger(eid) || eid <= 0 || eid >= MAX_ENTITIES || world.allocated[eid] === 0) return;
  world.allocated[eid] = 0;
  world.alive[eid] = 0;
  world.mask[eid] = 0;
  world.freeList.push(eid);
  world.entityCount--;
}

export function entityExists(world: World, eid: number): boolean {
  return entityAllocated(world, eid) && world.mask[eid] !== 0;
}

/** Whether an ID currently owns an allocation, even before components are attached. */
export function entityAllocated(world: World, eid: number): boolean {
  return Number.isInteger(eid) && eid > 0 && eid < MAX_ENTITIES && world.allocated[eid] !== 0;
}

/** True while an allocated entity can still participate in gameplay. */
export function entityIsAlive(world: World, eid: number): boolean {
  return entityAllocated(world, eid) && world.alive[eid] === 1;
}

export interface EntityRef {
  readonly id: number;
  readonly generation: number;
}

/** Capture a stable reference to a currently allocated entity. */
export function entityRef(world: World, eid: number): EntityRef | null {
  if (!entityAllocated(world, eid)) return null;
  return Object.freeze({ id: eid, generation: world.generation[eid] });
}

/** Resolve only if the slot still belongs to this allocation and remains alive. */
export function resolveEntityRef(world: World, ref: EntityRef | null | undefined): number | null {
  if (!ref || !Number.isInteger(ref.generation) || !entityIsAlive(world, ref.id) || world.generation[ref.id] !== ref.generation) return null;
  return ref.id;
}

/** Check if entity has all given component bits */
export function hasComponents(world: World, eid: number, bits: number): boolean {
  return entityIsAlive(world, eid) && hasComponentsIncludingDead(world, eid, bits);
}

/** Component membership for presentation and cleanup while death animation is active. */
export function hasComponentsIncludingDead(world: World, eid: number, bits: number): boolean {
  return entityAllocated(world, eid) && (world.mask[eid] & bits) === bits;
}

/** Iterate over all entities matching a bitmask */
export function* queryEntities(world: World, bits: number): Generator<number> {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (entityIsAlive(world, eid) && (world.mask[eid] & bits) === bits) {
      yield eid;
    }
  }
}

/** Faster non-generator version for hot loops */
export function queryEntitiesArray(world: World, bits: number, out: number[]): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (entityIsAlive(world, eid) && (world.mask[eid] & bits) === bits) {
      out[count++] = eid;
    }
  }
  return count;
}
