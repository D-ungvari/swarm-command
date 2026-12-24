import { type EntityRef, entityRef, resolveEntityRef, type World } from '../ecs/world';
import { CommandMode, WorkerState } from '../constants';
import {
  causticTarget, commandMode, movePathIndex, moveTargetX, moveTargetY,
  patrolOriginX, patrolOriginY, posX, posY, setPath, targetEntity, velX, velY,
  workerState, workerTargetEid,
} from '../ecs/components';
import type { MapData } from '../map/MapData';
import { findNearestWalkableTile, tileToWorld, worldToTile } from '../map/MapData';
import { findPath } from '../map/Pathfinder';
import { simplifyPath } from '../utils/pathUtils';

/** Development-only capacity. B03 must supply and certify the release ruleset limit. */
export const DEVELOPMENT_MAX_UNIT_ORDERS = 64;

export type UnitOrderKind = 'Move' | 'AttackMove' | 'AttackTarget' | 'Patrol' | 'HoldPosition';
export interface UnitOrder {
  readonly token: string;
  readonly kind: UnitOrderKind;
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
    queue.items.push(Object.freeze({ ...order, token }));
    return { accepted: true, activated, token };
  }

  active(eid: number): UnitOrder | null {
    return this.getQueue(eid)?.items[0] ?? null;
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
  if (!order || order.kind === 'HoldPosition' || order.kind === 'AttackTarget') return false;
  const goalX = x ?? order.x;
  const goalY = y ?? order.y;
  const from = worldToTile(posX[eid], posY[eid]);
  let to = worldToTile(goalX, goalY);
  if (to.col >= 0 && to.col < map.cols && to.row >= 0 && to.row < map.rows && map.walkable[to.row * map.cols + to.col] !== 1) {
    const nearest = findNearestWalkableTile(map, to.col, to.row, from);
    if (nearest) to = nearest;
  }
  const tilePath = from.col === to.col && from.row === to.row ? [[to.col, to.row] as [number, number]] : findPath(map, from.col, from.row, to.col, to.row);
  let path = tilePath.length > 0
    ? simplifyPath(tilePath.map(([col, row]) => {
      const point = tileToWorld(col, row);
      return [point.x, point.y] as [number, number];
    }))
    : [[goalX, goalY] as [number, number]];
  if (path.length > 0) {
    const last = path[path.length - 1];
    const tile = worldToTile(last[0], last[1]);
    if (tile.col >= 0 && tile.col < map.cols && tile.row >= 0 && tile.row < map.rows && map.walkable[tile.row * map.cols + tile.col] !== 1) {
      const nearest = findNearestWalkableTile(map, tile.col, tile.row, from);
      if (nearest) {
        const point = tileToWorld(nearest.col, nearest.row);
        path[path.length - 1] = [point.x, point.y];
      }
    }
  }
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
  setPath(eid, path);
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
