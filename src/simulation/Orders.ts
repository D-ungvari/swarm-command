import { type EntityRef, entityRef, resolveEntityRef, type World } from '../ecs/world';
import { CommandMode, WorkerState } from '../constants';
import {
  causticTarget, commandMode, movePathIndex, moveTargetX, moveTargetY,
  patrolOriginX, patrolOriginY, posX, posY, setPath, targetEntity, velX, velY,
  workerState, workerTargetEid,
} from '../ecs/components';
import type { MapData } from '../map/MapData';
import { leaveGate, wayToGate } from '../map/Gates';
import { routeTo } from '../map/Routes';

/** Development-only capacity. B03 must supply and certify the release ruleset limit. */
export const DEVELOPMENT_MAX_UNIT_ORDERS = 64;

export type UnitOrderKind = 'Move' | 'AttackMove' | 'AttackTarget' | 'Patrol' | 'HoldPosition' | 'LeaveGround' | 'Settle'
  // Carried out by systems/QueuedOrders.ts
  | 'Follow' | 'Gather' | 'Repair'
  /** Fly there and let everybody out. With a target, which is the transport itself, out where it is by then. */
  | 'Unload' | 'Explode' | 'Return';
export interface UnitOrder {
  readonly token: string;
  readonly kind: UnitOrderKind;
  /** The point a patrol of several started from, added so that the round includes it. */
  readonly home?: boolean;
  readonly x: number;
  readonly y: number;
  readonly target: EntityRef | null;
}

interface EntityQueue {
  readonly owner: EntityRef;
  items: UnitOrder[];
}

/** Per-world semantic intent store. Paths are deliberately not stored here. */
export class UnitOrderStore {
  private readonly queues = new Map<number, EntityQueue>();
  private nextToken = 1;
  /** Hears every order as it is given; for onlookers such as the Watchdog. */
  onIssue?: (eid: number, order: UnitOrder) => void;

  constructor(readonly world: World, readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('Unit order capacity must be a positive integer');
  }

  issue(eid: number, order: Omit<UnitOrder, 'token'>, append: boolean): { accepted: boolean; activated: boolean; token?: string } {
    const owner = entityRef(this.world, eid);
    if (!owner) return { accepted: false, activated: false };
    let queue = this.getQueue(eid);
    if (!queue || !append) {
      queue = { owner, items: [] };
      this.queues.set(eid, queue);
    }
    if (append && queue.items.length >= this.capacity) return { accepted: false, activated: false };
    const activated = queue.items.length === 0;
    const token = `order-${this.nextToken++}`;
    const item = Object.freeze({ ...order, token });
    queue.items.push(item);
    this.onIssue?.(eid, item);
    return { accepted: true, activated, token };
  }

  active(eid: number): UnitOrder | null {
    return this.getQueue(eid)?.items[0] ?? null;
  }

  /**
   * A patrol leg is done and more points wait: go round to the next, with the place it set out from as one of them. False for a plain patrol
   * between two points.
   */
  patrolOn(eid: number, homeX: number, homeY: number): boolean {
    const items = this.getQueue(eid)?.items;
    if (!items || items.length < 2 || items[0].kind !== 'Patrol' || items[1].kind !== 'Patrol') return false;
    if (!items.some((item) => item.home)) items.push(Object.freeze({ kind: 'Patrol' as const, x: homeX, y: homeY, target: null, home: true, token: `order-${this.nextToken++}` }));
    items.push(items.shift()!);
    return true;
  }

  /** Turn what a unit is doing into a walk to a spot; what is queued behind it stays. */
  redirect(eid: number, kind: 'Move' | 'AttackMove', x: number, y: number): void {
    const items = this.getQueue(eid)?.items;
    if (items?.length) items[0] = Object.freeze({ kind, x, y, target: null, token: `order-${this.nextToken++}` });
  }

  advance(eid: number): UnitOrder | null {
    const queue = this.getQueue(eid);
    if (!queue) return null;
    queue.items.shift();
    if (queue.items.length === 0) {
      this.queues.delete(eid);
      return null;
    }
    return queue.items[0];
  }

  clear(eid: number): void { this.queues.delete(eid); }
  count(eid: number): number { return this.getQueue(eid)?.items.length ?? 0; }
  snapshot(eid: number): readonly UnitOrder[] { return this.getQueue(eid)?.items.slice() ?? []; }

  private getQueue(eid: number): EntityQueue | undefined {
    const queue = this.queues.get(eid);
    if (!queue) return undefined;
    if (resolveEntityRef(this.world, queue.owner) === null) {
      this.queues.delete(eid);
      return undefined;
    }
    return queue;
  }
}

const stores = new WeakMap<World, UnitOrderStore>();

/** Configure one simulation world's capacity from its active ruleset/session. */
export function configureUnitOrders(world: World, capacity: number): UnitOrderStore {
  const existing = stores.get(world);
  if (existing) {
    if (existing.capacity !== capacity) throw new Error('Unit order capacity cannot change during a simulation session');
    return existing;
  }
  const store = new UnitOrderStore(world, capacity);
  stores.set(world, store);
  return store;
}

/** Access only an explicitly configured simulation or test-fixture store. */
export function unitOrders(world: World): UnitOrderStore {
  const store = stores.get(world);
  if (!store) throw new Error('Unit orders require a capacity from the active ruleset or an explicit development fixture');
  return store;
}

export function activateOrderRoute(world: World, eid: number, map: MapData, x?: number, y?: number): boolean {
  const order = unitOrders(world).active(eid);
  if (!order || order.kind === 'HoldPosition' || order.kind === 'AttackTarget' || order.kind === 'LeaveGround') return false;
  const goalX = x ?? order.x;
  const goalY = y ?? order.y;
  let path = routeTo(eid, goalX, goalY, map);
  leaveGate(eid);
  if (order.kind === 'Move' || order.kind === 'AttackMove') path = wayToGate(eid, goalX, goalY, map, path) ?? path;
  const orderMode = order.kind === 'AttackMove' ? CommandMode.AttackMove : order.kind === 'Patrol' ? CommandMode.Patrol : CommandMode.Move;
  commandMode[eid] = orderMode;
  targetEntity[eid] = -1;
  moveTargetX[eid] = goalX;
  moveTargetY[eid] = goalY;
  velX[eid] = 0;
  velY[eid] = 0;
  workerState[eid] = WorkerState.Idle;
  workerTargetEid[eid] = -1;
  causticTarget[eid] = -1;
  if (path.length > 0) setPath(eid, path); else movePathIndex[eid] = -1;
  return true;
}

export function activateAttackTarget(world: World, eid: number): boolean {
  const order = unitOrders(world).active(eid);
  const target = order?.target ? resolveEntityRef(world, order.target) : null;
  if (!order || (order.kind !== 'AttackTarget' && order.kind !== 'AttackMove') || target === null) return false;
  commandMode[eid] = CommandMode.AttackTarget;
  targetEntity[eid] = target;
  movePathIndex[eid] = -1;
  return true;
}

/** Keep patrol endpoints in the existing compatibility arrays used by combat and UI. */
export function initializePatrol(world: World, eid: number, destinationX: number, destinationY: number): void {
  patrolOriginX[eid] = posX[eid];
  patrolOriginY[eid] = posY[eid];
  const result = unitOrders(world).issue(eid, {
    kind: 'Patrol', x: destinationX, y: destinationY, target: null,
  }, false);
  if (result.accepted) {
    // Existing patrol code alternates the origin and outbound point at each leg.
    moveTargetX[eid] = destinationX;
    moveTargetY[eid] = destinationY;
  }
}

export function modeForOrder(order: UnitOrder): CommandMode {
  switch (order.kind) {
    case 'Move': return CommandMode.Move;
    case 'AttackMove': return CommandMode.AttackMove;
    case 'AttackTarget': return CommandMode.AttackTarget;
    case 'Patrol': return CommandMode.Patrol;
    case 'HoldPosition': return CommandMode.HoldPosition;
    case 'Settle': case 'Follow': case 'Unload': case 'Explode': return CommandMode.Move;
    case 'Gather': case 'Repair': case 'Return': return CommandMode.Gather;
    case 'LeaveGround': return CommandMode.Idle;
  }
}

export function issueSemanticOrder(
  world: World, eid: number, kind: UnitOrderKind, x: number, y: number,
  append: boolean, targetEid: number | null = null,
): { accepted: boolean; activated: boolean; token?: string } {
  const target = targetEid === null ? null : entityRef(world, targetEid);
  return unitOrders(world).issue(eid, { kind, x, y, target }, append);
}

export function activateUnitOrder(world: World, eid: number, map: MapData, routeX?: number, routeY?: number): boolean {
  const order = unitOrders(world).active(eid);
  if (!order) return false;
  if (order.kind === 'HoldPosition') {
    commandMode[eid] = CommandMode.HoldPosition;
    targetEntity[eid] = -1;
    movePathIndex[eid] = -1;
    velX[eid] = 0;
    velY[eid] = 0;
    workerState[eid] = WorkerState.Idle;
    workerTargetEid[eid] = -1;
    causticTarget[eid] = -1;
    return true;
  }
  if (order.kind === 'AttackTarget') return activateAttackTarget(world, eid);
  if ((order.kind === 'Unload' && order.target) || order.kind === 'Explode') {
    commandMode[eid] = CommandMode.Move;
    movePathIndex[eid] = -1;
    velX[eid] = velY[eid] = 0;
    return true;
  }
  if (order.target && activateAttackTarget(world, eid)) return true;
  if (order.kind === 'Patrol' && commandMode[eid] !== CommandMode.Patrol) {
    patrolOriginX[eid] = posX[eid];
    patrolOriginY[eid] = posY[eid];
  }
  return activateOrderRoute(world, eid, map, routeX, routeY);
}

export function finishActiveOrder(world: World, eid: number): UnitOrder | null {
  const next = unitOrders(world).advance(eid);
  if (!next) {
    commandMode[eid] = CommandMode.Idle;
    movePathIndex[eid] = -1;
    targetEntity[eid] = -1;
  }
  return next;
}

export function orderCapacity(world: World): number { return unitOrders(world).capacity; }
export function canAppendOrder(world: World, eid: number): boolean {
  const store = unitOrders(world);
  return store.count(eid) < store.capacity;
}
