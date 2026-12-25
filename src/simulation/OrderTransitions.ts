import { cargoSize } from '../data/cargo';
import {
  builderEid, causticTarget, cargoCount, loadedInto, lockOnEndTime, lockOnTarget,
  neuralEndTime, neuralStunEndTime, neuralTarget, rallyTargetEid, targetEntity,
  workerCarrying, workerCountOnResource, workerState, workerTargetEid, unitType,
} from '../ecs/components';
import { entityRef, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { MAX_ENTITIES, UnitType, WorkerState } from '../constants';

export type OrderRelationship = 'worker' | 'builder' | 'cargo' | 'target' | 'rally' | 'caustic' | 'lock-on' | 'neural';
type Relationship = OrderRelationship;
interface Reservation { readonly worker: EntityRef; readonly resource: EntityRef; readonly shares: boolean }
interface TransitionState {
  refs: Map<number, EntityRef>;
  reservations: Map<number, Reservation>;
  cargoIsGas: Map<number, { readonly worker: EntityRef; readonly isGas: boolean }>;
}

const states = new WeakMap<World, TransitionState>();

function stateFor(world: World): TransitionState {
  let state = states.get(world);
  if (!state) {
    state = { refs: new Map(), reservations: new Map(), cargoIsGas: new Map() };
    states.set(world, state);
  }
  return state;
}

const KINDS: readonly Relationship[] = ['worker', 'builder', 'cargo', 'target', 'rally', 'caustic', 'lock-on', 'neural'];
const KIND_INDEX = Object.fromEntries(KINDS.map((kind, index) => [kind, index])) as Record<Relationship, number>;
/** One number for each relationship and owner: these are looked up for every worker in every tick. */
function key(kind: Relationship, owner: number): number { return KIND_INDEX[kind] * MAX_ENTITIES + owner; }

function field(kind: Relationship, owner: number): number {
  switch (kind) {
    case 'worker': return workerTargetEid[owner];
    case 'builder': return builderEid[owner];
    case 'cargo': return loadedInto[owner];
    case 'target': return targetEntity[owner];
    case 'rally': return rallyTargetEid[owner];
    case 'caustic': return causticTarget[owner];
    case 'lock-on': return lockOnTarget[owner];
    case 'neural': return neuralTarget[owner];
  }
}

function writeField(kind: Relationship, owner: number, target: number): void {
  switch (kind) {
    case 'worker': workerTargetEid[owner] = target; break;
    case 'builder': builderEid[owner] = target; break;
    case 'cargo': loadedInto[owner] = target; break;
    case 'target': targetEntity[owner] = target; break;
    case 'rally': rallyTargetEid[owner] = target; break;
    case 'caustic': causticTarget[owner] = target; break;
    case 'lock-on': lockOnTarget[owner] = target; break;
    case 'neural': neuralTarget[owner] = target; break;
  }
}

/** Set one persistent relationship and capture the target allocation identity. */
export function setOrderRelationship(world: World, kind: Relationship, owner: number, target: number): void {
  const state = stateFor(world);
  const ref = target > 0 ? entityRef(world, target) : null;
  const relationKey = key(kind, owner);
  if (ref) state.refs.set(relationKey, ref);
  else state.refs.delete(relationKey);
  writeField(kind, owner, ref ? target : (kind === 'cargo' || kind === 'rally' ? 0 : -1));
}

/** Resolve a persistent relationship, clearing it if its allocation has gone stale. */
export function resolveOrderRelationship(world: World, kind: Relationship, owner: number): number | null {
  const relationKey = key(kind, owner);
  const current = field(kind, owner);
  const state = stateFor(world);
  if (current <= 0) {
    state.refs.delete(relationKey);
    return null;
  }
  let ref = state.refs.get(relationKey);
  // Capture legacy assignments once; lifecycle cleanup removes them before an ID can be reused.
  if (!ref) {
    ref = entityRef(world, current) ?? undefined;
    if (ref) state.refs.set(relationKey, ref);
  }
  const resolved = ref ? resolveEntityRef(world, ref) : null;
  if (resolved === null || resolved !== current) {
    state.refs.delete(relationKey);
    writeField(kind, owner, kind === 'cargo' || kind === 'rally' ? 0 : -1);
    return null;
  }
  return resolved;
}

/** Reserve one mining slot. Repeating the same transition cannot double count it. */
export function beginMiningReservation(world: World, worker: number, resource: number): boolean {
  const workerRef = entityRef(world, worker);
  const resourceRef = entityRef(world, resource);
  if (!workerRef || !resourceRef) return false;
  const state = stateFor(world);
  const existing = state.reservations.get(worker);
  if (existing && existing.worker.generation === workerRef.generation &&
      existing.resource.id === resourceRef.id && existing.resource.generation === resourceRef.generation) return false;
  releaseMiningReservation(world, worker);
  const shares = unitType[worker] === UnitType.MULE;
  state.reservations.set(worker, { worker: workerRef, resource: resourceRef, shares });
  setOrderRelationship(world, 'worker', worker, resource);
  if (!shares) workerCountOnResource[resource]++;
  workerState[worker] = WorkerState.Mining;
  return true;
}

/** Release a mining slot at most once, including when the resource is already dead. */
export function releaseMiningReservation(world: World, worker: number): boolean {
  const state = stateFor(world);
  const reservation = state.reservations.get(worker);
  if (!reservation) return false;
  state.reservations.delete(worker);
  const currentWorker = entityRef(world, worker);
  if (!currentWorker || currentWorker.generation !== reservation.worker.generation) return false;
  if (!reservation.shares && resolveEntityRef(world, reservation.resource) !== null && workerCountOnResource[reservation.resource.id] > 0) {
    workerCountOnResource[reservation.resource.id]--;
  }
  return true;
}

/** Preserve the return resource type after a final harvest depletes its source. */
export function recordWorkerCargoKind(world: World, worker: number, isGas: boolean): void {
  const ref = entityRef(world, worker);
  if (ref) stateFor(world).cargoIsGas.set(worker, { worker: ref, isGas });
}

/** Consume the remembered resource type when the worker deposits its carried load. */
export function takeWorkerCargoKind(world: World, worker: number): boolean | null {
  const state = stateFor(world);
  const stored = state.cargoIsGas.get(worker);
  state.cargoIsGas.delete(worker);
  if (!stored) return null;
  const current = entityRef(world, worker);
  return current && current.generation === stored.worker.generation ? stored.isGas : null;
}

/** Cancel worker-owned activity and its reservation before a replacement order starts. */
export function cancelWorkerActivity(world: World, worker: number): void {
  releaseMiningReservation(world, worker);
  workerState[worker] = WorkerState.Idle;
  setOrderRelationship(world, 'worker', worker, -1);
}

/** Detach a builder from unfinished construction when a replacement order interrupts it. */
export function releaseBuilderAssignment(world: World, worker: number): void {
  for (let building = 1; building < world.nextEid; building++) {
    if (builderEid[building] !== worker) continue;
    if (resolveOrderRelationship(world, 'builder', building) !== worker) continue;
    setOrderRelationship(world, 'builder', building, -1);
  }
}

/** Break channel relationships and their mirrored expiry state for one actor. */
export function cancelChannels(world: World, owner: number): void {
  const neuralVictim = resolveOrderRelationship(world, 'neural', owner);
  if (neuralVictim !== null) neuralStunEndTime[neuralVictim] = 0;
  setOrderRelationship(world, 'caustic', owner, -1);
  setOrderRelationship(world, 'lock-on', owner, -1);
  setOrderRelationship(world, 'neural', owner, -1);
  lockOnEndTime[owner] = 0;
  neuralEndTime[owner] = 0;
}

/** Clear relationships to or from an allocation at logical death. */
export function clearOrderRelationships(world: World, eid: number): void {
  const state = stateFor(world);
  releaseMiningReservation(world, eid);
  for (const kind of KINDS) {
    const relationKey = key(kind, eid);
    state.refs.delete(relationKey);
    const linked = field(kind, eid);
    if (kind === 'cargo' && linked > 0) cargoCount[linked] = Math.max(0, cargoCount[linked] - cargoSize(unitType[eid]));
    if (kind === 'neural' && linked > 0) neuralStunEndTime[linked] = 0;
    if (linked > 0) writeField(kind, eid, kind === 'cargo' || kind === 'rally' ? 0 : -1);
  }
  lockOnEndTime[eid] = 0;
  neuralEndTime[eid] = 0;
  state.cargoIsGas.delete(eid);

  const dyingGeneration = world.generation[eid];
  for (const [relationKey, ref] of state.refs) {
    if (ref.id !== eid || ref.generation !== dyingGeneration) continue;
    const owner = relationKey % MAX_ENTITIES;
    const kind = KINDS[(relationKey - owner) / MAX_ENTITIES];
    if (field(kind, owner) === eid) {
      writeField(kind, owner, kind === 'cargo' || kind === 'rally' ? 0 : -1);
      if (kind === 'cargo') cargoCount[eid] = Math.max(0, cargoCount[eid] - cargoSize(unitType[owner]));
      if (kind === 'worker') {
        state.reservations.delete(owner);
        if (!(workerCarrying[owner] > 0 && workerState[owner] === WorkerState.ReturningToBase)) {
          workerState[owner] = WorkerState.Idle;
        }
      }
      if (kind === 'lock-on') lockOnEndTime[owner] = 0;
      if (kind === 'neural') neuralEndTime[owner] = 0;
    }
    state.refs.delete(relationKey);
  }
  workerCountOnResource[eid] = 0;
}
