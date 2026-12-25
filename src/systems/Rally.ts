import { BuildingType, isHatchType, ResourceType, UnitType } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { BUILDING, buildingType, hpCurrent, loadedInto, posX, posY, RESOURCE, rallyTargetEid, rallyX, rallyY, resourceRemaining, resourceType, unitType, WORKER } from '../ecs/components';
import { type EntityRef, entityRef, hasComponents, resolveEntityRef, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { activateUnitOrder, issueSemanticOrder } from '../simulation/Orders';
import { setOrderRelationship } from '../simulation/OrderTransitions';
import { isGasBuilding } from './Construction';
import { runQueuedOrder } from './QueuedOrders';

/**
 * Where new units go: one place after another, each a spot, a resource or a unit. The first of them lives on the structure itself
 * (`rallyX`, `rallyY`, `rallyTargetEid`), what follows with Shift in here.
 *
 * Hatcheries keep a second one for their workers, as Blizzard's RallyHatchery does: the first takes no workers, the second only them, and a
 * right click sets the second on resources and the first anywhere else. Queens go by neither.
 */
export interface RallyLeg { x: number; y: number; target: EntityRef | null }
/** `smart` is the right click, which finds out by what it hit. */
export type RallyKind = 'smart' | 'units' | 'workers';
/** The same as `data` of a command, where 0 or nothing is the right click. */
export const RALLY_UNITS = 1;
export const RALLY_WORKERS = 2;

interface Legs { readonly owner: EntityRef; units: RallyLeg[]; workers: RallyLeg[] }
const legsByWorld = new WeakMap<World, Map<number, Legs>>();
/** Points one structure can line up. */
const MAX_LEGS = 16;

function legsOf(world: World, eid: number, make: boolean): Legs | null {
  let all = legsByWorld.get(world);
  if (!all) { if (!make) return null; legsByWorld.set(world, all = new Map()); }
  const known = all.get(eid);
  if (known && resolveEntityRef(world, known.owner) !== null) return known;
  if (known) all.delete(eid);
  const owner = make ? entityRef(world, eid) : null;
  if (!owner) return null;
  const legs: Legs = { owner, units: [], workers: [] };
  all.set(eid, legs);
  return legs;
}

const isResource = (world: World, eid: number): boolean => eid > 0 && resourceRemaining[eid] > 0
  && (hasComponents(world, eid, BUILDING) ? isGasBuilding(buildingType[eid]) : hasComponents(world, eid, RESOURCE) && resourceType[eid] === ResourceType.Mineral);

/** Whether a structure has a rally point: whatever makes units, and a Bunker for those who leave it. */
export const rallies = (type: number): boolean => type === BuildingType.Bunker || (BUILDING_DEFS[type]?.produces.length ?? 0) > 0;

export function clearRally(world: World, eid: number): void {
  rallyX[eid] = rallyY[eid] = -1;
  setOrderRelationship(world, 'rally', eid, 0);
  legsByWorld.get(world)?.delete(eid);
}

/** Point the units of a structure somewhere. With `append` they go there after the places set before. False when the list is full. */
export function setRally(world: World, eid: number, x: number, y: number, target: number, append: boolean, kind: RallyKind = 'smart'): boolean {
  const forWorkers = isHatchType(buildingType[eid]) && (kind === 'workers' || (kind === 'smart' && isResource(world, target)));
  const leg: RallyLeg = { x, y, target: target > 0 && target !== eid ? entityRef(world, target) : null };
  if (forWorkers) {
    const legs = legsOf(world, eid, true)!;
    if (append && legs.workers.length >= MAX_LEGS) return false;
    legs.workers = append ? [...legs.workers, leg] : [leg];
    return true;
  }
  if (append && rallyX[eid] >= 0) {
    const legs = legsOf(world, eid, true)!;
    if (legs.units.length >= MAX_LEGS - 1) return false;
    legs.units.push(leg);
    return true;
  }
  const known = legsOf(world, eid, false);
  if (known) known.units = [];
  rallyX[eid] = x;
  rallyY[eid] = y;
  setOrderRelationship(world, 'rally', eid, leg.target ? target : 0);
  return true;
}

/** Visit the places in order: those of the units, or those that a hatchery keeps for its workers. `target` is 0 for a spot and for what is gone. */
export function forEachRallyLeg(world: World, eid: number, workers: boolean, visit: (x: number, y: number, target: number, last: boolean) => void): void {
  const legs = legsOf(world, eid, false);
  const show = (leg: RallyLeg, last: boolean): void => {
    const target = resolveEntityRef(world, leg.target) ?? 0;
    // Its last known place, once it is gone
    if (target > 0) { leg.x = posX[target]; leg.y = posY[target]; }
    visit(leg.x, leg.y, target, last);
  };
  if (workers) {
    const list = legs?.workers ?? [];
    for (let i = 0; i < list.length; i++) show(list[i], i === list.length - 1);
    return;
  }
  if (rallyX[eid] < 0) return;
  const target = rallyTargetEid[eid];
  if (target > 0 && hpCurrent[target] > 0 && !isResource(world, target)) { rallyX[eid] = posX[target]; rallyY[eid] = posY[target]; }
  const list = legs?.units ?? [];
  visit(rallyX[eid], rallyY[eid], target, list.length === 0);
  for (let i = 0; i < list.length; i++) show(list[i], i === list.length - 1);
}

/** Keep the flag on a unit that walks about, so that it stands where the unit was last once that is gone. */
export function rallySystem(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    const target = rallyTargetEid[eid];
    if (target > 0 && unitType[target] > 0 && hpCurrent[target] > 0) { rallyX[eid] = posX[target]; rallyY[eid] = posY[target]; }
  }
  for (const { units, workers } of legsByWorld.get(world)?.values() ?? []) {
    for (const list of [units, workers]) for (const leg of list) {
      const target = resolveEntityRef(world, leg.target);
      if (target !== null && unitType[target] > 0) { leg.x = posX[target]; leg.y = posY[target]; }
    }
  }
}

/**
 * Send a fresh unit off: plain moves, mining at the first resource for a worker, and following if the last place is a unit.
 * False when nothing is set for its kind.
 */
export function sendToRally(world: World, from: number, unit: number, map: MapData): boolean {
  const worker = hasComponents(world, unit, WORKER);
  const hatchery = isHatchType(buildingType[from]);
  if (hatchery && unitType[unit] === UnitType.Queen) return false;
  let given = 0;
  let mining = false;
  forEachRallyLeg(world, from, hatchery && worker, (x, y, target, last) => {
    if (mining) return;
    mining = worker && isResource(world, target);
    const follow = last && target > 0 && unitType[target] > 0 && loadedInto[target] === 0;
    if (mining) issueSemanticOrder(world, unit, 'Gather', x, y, given++ > 0, target);
    else if (follow) issueSemanticOrder(world, unit, 'Follow', x, y, given++ > 0, target);
    else issueSemanticOrder(world, unit, 'Move', x, y, given++ > 0);
  });
  if (given === 0) return false;
  if (!runQueuedOrder(world, unit, map, 0)) activateUnitOrder(world, unit, map);
  return true;
}
