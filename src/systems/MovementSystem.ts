import { casting, stunned } from '../ecs/casting';
import { jumping, jumpsCliffs } from '../ecs/jumping';
import { fly, takeOff } from './CliffJump';
import { rooted } from './SpecialistSystem';
import { type World, hasComponents, resolveEntityRef } from '../ecs/world';
import {
  POSITION, MOVEMENT, WORKER, buildingType,
  posX, posY, velX, velY,
  moveSpeed, moveTargetX, moveTargetY,
  movePathIndex, pathLengths, getPathWaypoint, waypointX, waypointY,
  slowFactor, siegeMode, faction, hpCurrent, bodyRadius, burrowed,
  patrolOriginX, patrolOriginY, commandMode, targetEntity,
  isAir, lastMovedTime, nextAutoAcquireTime,
  loadedInto, mindHome, morphTarget,
  boostEndTime, draggedUntil, jumpLength, gatherLegSpeed, gatherSpeed, gatherLeft, workerState, unitType,
} from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { spatialHash } from '../ecs/SpatialHash';
import { SiegeMode, CommandMode, UnitType, WorkerState, MAP_WIDTH, MAP_HEIGHT, MAX_ENTITIES, TILE_SIZE, WORKER_ACCELERATION, Faction, MEDIVAC_BOOST_SPEED_MULT, MEDIVAC_HEAL_RANGE, ANABOLIC_ON_CREEP, MUSCULAR_AUGMENTS_ON_CREEP, ARRIVAL_THRESHOLD } from '../constants';
import type { MapData } from '../map/MapData';
import { findNearestWalkableTile, worldToTile, tileToWorld } from '../map/MapData';
import { MAX_UNIT_RADIUS, alliedPushPriority } from '../data/bodies';
import { MOBILE_FORMS } from '../data/mobileStructures';
import { gateStillShut, waitsAtGate, wayToGate } from '../map/Gates';
import { clearWalkFor, sendTo } from '../map/Routes';
import { standsStill } from './MobileStructures';
import { closedByTank } from './SiegedGround';
import { activateOrderRoute, activateUnitOrder, finishActiveOrder, unitOrders } from '../simulation/Orders';

let tick = 0;

/** Within this distance of a corner a unit may squeeze past it. */
const CORNER_REACH = 1.5 * TILE_SIZE;

/** Where each unit last came to rest on an order, and whether it ran into friends already resting there. */
const restX = new Float32Array(MAX_ENTITIES).fill(-1e6);
const restY = new Float32Array(MAX_ENTITIES).fill(-1e6);
/** Who is found near a unit, and near the spot it was sent to. */
const neighbours = new Int32Array(MAX_ENTITIES);
const around = new Int32Array(MAX_ENTITIES);
/** The tick in which friends were found on the spot an order leads to, and that spot: it says nothing about any later order. */
const crowdedAt = new Int32Array(MAX_ENTITIES).fill(-1);
const jostledAt = new Int32Array(MAX_ENTITIES).fill(-1);
const jostleTime = new Float32Array(MAX_ENTITIES);
const jostleX = new Float32Array(MAX_ENTITIES);
const jostleY = new Float32Array(MAX_ENTITIES);
const crowdedX = new Float32Array(MAX_ENTITIES);
const crowdedY = new Float32Array(MAX_ENTITIES);
/** How long a unit has been bumping into friends on the spot of one order, and that spot. */
const crowdTime = new Float32Array(MAX_ENTITIES);
const bumpX = new Float32Array(MAX_ENTITIES);
const bumpY = new Float32Array(MAX_ENTITIES);

/** What units are doing goes by a count of ticks: every match begins it anew, or the same numbers would not play the same match twice. */
export function restartMovement(): void {
  tick = 0;
  restX.fill(-1e6);
  restY.fill(-1e6);
  crowdedAt.fill(-1);
  jostledAt.fill(-1);
  jostleTime.fill(0);
  crowdTime.fill(0);
  closing.fill(0);
}

function isGathering(world: World, eid: number): boolean {
  if (!hasComponents(world, eid, WORKER)) return false;
  const state = workerState[eid];
  return state === WorkerState.MovingToResource || state === WorkerState.Mining || state === WorkerState.ReturningToBase;
}

/** Close an order that cannot get any nearer to its goal and start the next one. */
function endRoute(world: World, eid: number, map: MapData): void {
  velX[eid] = velY[eid] = 0;
  const next = finishActiveOrder(world, eid);
  if (next) { activateUnitOrder(world, eid, map); return; }
  commandMode[eid] = CommandMode.Idle;
  nextAutoAcquireTime[eid] = 0;
}

/** Whether a unit is still under the order that brought it to a gate. */
function hasWay(world: World, eid: number): boolean {
  const kind = unitOrders(world).active(eid)?.kind;
  return kind === 'Move' || kind === 'AttackMove';
}

/** At the end of its way, short of the goal of its order: whether a shut gate of its own side is why. It waits there, ready to fight, and keeps the order. */
function stopAtGate(world: World, eid: number, map: MapData): boolean {
  if (!hasWay(world, eid) || targetEntity[eid] >= 1) return false;
  if (!waitsAtGate(eid)) {
    const order = unitOrders(world).active(eid)!;
    if (!wayToGate(eid, order.x, order.y, map, [])) return false;
    activateOrderRoute(world, eid, map);
    return true;
  }
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
  if (commandMode[eid] === CommandMode.Move) commandMode[eid] = CommandMode.Idle;
  nextAutoAcquireTime[eid] = 0;
  return true;
}

/**
 * Moves entities along their paths toward their targets,
 * then applies separation steering to prevent unit stacking.
 * Runs every tick.
 */
export function movementSystem(world: World, dt: number, map?: MapData, gameTime = 0): void {
  const bits = POSITION | MOVEMENT;
  tick++;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;

    // Skip dead or loaded units
    if (hpCurrent[eid] <= 0) continue;
    if (loadedInto[eid] > 0) { jumpLength[eid] = 0; continue; }

    // Whoever is over a cliff lands first, whatever happens to it
    if (jumping(eid)) {
      if (draggedUntil[eid] > gameTime) jumpLength[eid] = 0;
      else { fly(eid, dt); lastMovedTime[eid] = gameTime; continue; }
    }

    // Siege immobilization: sieged or transitioning tanks can't move
    const sm = siegeMode[eid] as SiegeMode;
    if (sm === SiegeMode.Sieged || sm === SiegeMode.Packing || sm === SiegeMode.Unpacking || rooted(eid)) {
      velX[eid] = 0;
      velY[eid] = 0;
      movePathIndex[eid] = -1;

      continue;
    }

    // Stunned units can't move, and casters stand
    if (stunned(eid, gameTime) || casting(eid)) {
      velX[eid] = 0;
      velY[eid] = 0;
      lastMovedTime[eid] = gameTime;
      continue;
    }

    // On the attack-move a Medivac stays with its patient, then flies on
    if (unitType[eid] === UnitType.Medivac && targetEntity[eid] > 0 && (commandMode[eid] === CommandMode.AttackMove || (commandMode[eid] === CommandMode.Idle && movePathIndex[eid] < 0))) {
      flyToPatient(eid, targetEntity[eid], dt, gameTime);
      lastMovedTime[eid] = gameTime;
      continue;
    }

    let pathIdx = movePathIndex[eid];

    const activeOrder = unitOrders(world).active(eid);
    if (pathIdx < 0 && activeOrder?.kind === 'AttackTarget' && activeOrder.target) {
      const targetAlive = resolveEntityRef(world, activeOrder.target);
      if (targetAlive === null) {
        const next = finishActiveOrder(world, eid);
        if (next && map) activateUnitOrder(world, eid, map);
      }
    }

    // A unit without a path is idle, not stuck: start the clock when its next path begins.
    if (pathIdx < 0) lastMovedTime[eid] = gameTime;

    // Stuck detection: if has a path but hasn't moved in 1.5s, repath to destination
    if (gameTime > 0 && pathIdx >= 0 && gameTime - lastMovedTime[eid] > 1.5) {
      // Try to repath to the final waypoint instead of just stopping
      const finalIdx = pathLengths[eid] - 1;
      const finalWp = finalIdx >= 0 ? getPathWaypoint(eid, finalIdx) : null;
      if (finalWp && map) {
        if (!sendTo(eid, finalWp[0], finalWp[1], map)) {
          movePathIndex[eid] = -1;
          if (commandMode[eid] === CommandMode.Move) {
            commandMode[eid] = CommandMode.Idle;
            nextAutoAcquireTime[eid] = 0;
          }
        }
      } else {
        movePathIndex[eid] = -1;
        if (commandMode[eid] === CommandMode.Move) {
          commandMode[eid] = CommandMode.Idle;
          nextAutoAcquireTime[eid] = 0;
        }
      }
      lastMovedTime[eid] = gameTime;
      pathIdx = movePathIndex[eid]; // re-read after potential repath
    }
    if (pathIdx < 0 && !(waitsAtGate(eid) && gateStillShut(eid) && hasWay(world, eid))) {
      const order = unitOrders(world).active(eid);
      if (map && order?.kind === 'Patrol' && targetEntity[eid] < 1) {
        commandMode[eid] = CommandMode.Patrol;
        const goalX = moveTargetX[eid] >= 0 ? moveTargetX[eid] : order.x;
        const goalY = moveTargetY[eid] >= 0 ? moveTargetY[eid] : order.y;
        activateOrderRoute(world, eid, map, goalX, goalY);
        pathIdx = movePathIndex[eid];
      } else if (map && order?.kind === 'AttackMove' && targetEntity[eid] < 1) {
        commandMode[eid] = CommandMode.AttackMove;
        const remaining = Math.hypot(order.x - posX[eid], order.y - posY[eid]);
        if (remaining <= TILE_SIZE) {
          const next = finishActiveOrder(world, eid);
          if (next) activateUnitOrder(world, eid, map);
          else nextAutoAcquireTime[eid] = 0;
          continue;
        }
        activateOrderRoute(world, eid, map);
        pathIdx = movePathIndex[eid];
        // Nothing leads any closer: this is as far as the order goes
        if (pathIdx < 0) { endRoute(world, eid, map); continue; }
      } else if (map && order?.kind === 'Move') {
        commandMode[eid] = CommandMode.Move;
        if (Math.hypot(order.x - posX[eid], order.y - posY[eid]) <= ARRIVAL_THRESHOLD) {
          const next = finishActiveOrder(world, eid);
          if (next) activateUnitOrder(world, eid, map);
          else nextAutoAcquireTime[eid] = 0;
          continue;
        }
        activateOrderRoute(world, eid, map);
        pathIdx = movePathIndex[eid];
        if (pathIdx < 0) { endRoute(world, eid, map); continue; }
      }
    }

    if (pathIdx < 0) {
      // If patrolling and idle (path cleared by combat), re-issue path toward origin
      if (commandMode[eid] === CommandMode.Patrol && map && targetEntity[eid] < 1) {
        if (!sendTo(eid, patrolOriginX[eid], patrolOriginY[eid], map)) {
          commandMode[eid] = CommandMode.Idle;
          velX[eid] = 0;
          velY[eid] = 0;
          continue;
        }
      } else if (commandMode[eid] === CommandMode.AttackMove && !waitsAtGate(eid) && map && targetEntity[eid] < 1
                 && moveTargetX[eid] >= 0 && moveTargetY[eid] >= 0) {
        // Attack-move resume: re-path toward original destination after killing a target
        if (!sendTo(eid, moveTargetX[eid], moveTargetY[eid], map)) {
          commandMode[eid] = CommandMode.Idle;
          velX[eid] = 0;
          velY[eid] = 0;
          continue;
        }
      } else {
        velX[eid] = 0;
        velY[eid] = 0;
        continue;
      }
      pathIdx = movePathIndex[eid];
      if (pathIdx < 0) continue;
    }

    // Whoever sees the next corner already need not touch this one, least of all with a sieged tank on top of it.
    // Being close will do as well: friends meeting at a corner would otherwise circle around it.
    if (map && pathIdx + 1 < pathLengths[eid] && (tick + eid) % 4 === 0 && !isGathering(world, eid)) {
      const corner = getPathWaypoint(eid, pathIdx)!;
      const beyond = getPathWaypoint(eid, pathIdx + 1)!;
      const away = Math.hypot(corner[0] - posX[eid], corner[1] - posY[eid]);
      const width = away < CORNER_REACH ? 2 : bodyRadius[eid];
      if (clearWalkFor(eid, map, posX[eid], posY[eid], beyond[0], beyond[1], width)) movePathIndex[eid] = ++pathIdx;
    }

    // Get current waypoint
    if (pathIdx < 0 || pathIdx >= pathLengths[eid]) {
      // Path complete
      movePathIndex[eid] = -1;
      velX[eid] = 0;
      velY[eid] = 0;
      const active = unitOrders(world).active(eid);
      if (map && stopAtGate(world, eid, map)) continue;
      if (active?.kind === 'Move') {
        const next = finishActiveOrder(world, eid);
        if (next && map) activateUnitOrder(world, eid, map);
        nextAutoAcquireTime[eid] = 0;
        continue;
      }
      if (commandMode[eid] === CommandMode.Move) {
        commandMode[eid] = CommandMode.Idle;
        nextAutoAcquireTime[eid] = 0;
      }
      continue;
    }

    // The spot is taken by friends sent to the same place: settle beside them instead of shoving
    if (crowdedAt[eid] === tick - 1) {
      const order = unitOrders(world).active(eid);
      if (!order && commandMode[eid] === CommandMode.Idle && targetEntity[eid] < 1) {
        movePathIndex[eid] = -1;
        velX[eid] = velY[eid] = 0;
        continue;
      }
      if (order && Math.fround(order.x) === crowdedX[eid] && Math.fround(order.y) === crowdedY[eid] && targetEntity[eid] < 1 && (order.kind === 'Move' || order.kind === 'AttackMove')) {
        restX[eid] = order.x;
        restY[eid] = order.y;
        movePathIndex[eid] = -1;
        velX[eid] = velY[eid] = 0;
        const next = finishActiveOrder(world, eid);
        if (next && map) activateUnitOrder(world, eid, map);
        nextAutoAcquireTime[eid] = 0;
        continue;
      }
    }

    const tx = waypointX(eid, pathIdx), ty = waypointY(eid, pathIdx);
    const dx = tx - posX[eid];
    const dy = ty - posY[eid];
    const distSq = dx * dx + dy * dy;

    if (distSq < ARRIVAL_THRESHOLD * ARRIVAL_THRESHOLD || jostledAt[eid] === tick - 1) {
      movePathIndex[eid]++;
      if (movePathIndex[eid] >= pathLengths[eid]) {
        // Path complete
        const active = unitOrders(world).active(eid);
        if (map && stopAtGate(world, eid, map)) continue;
        if (active && active.kind !== 'Patrol') { restX[eid] = active.x; restY[eid] = active.y; }
        if (active?.kind === 'Move') {
          const next = finishActiveOrder(world, eid);
          velX[eid] = 0;
          velY[eid] = 0;
          if (next && map) activateUnitOrder(world, eid, map);
          nextAutoAcquireTime[eid] = 0;
          continue;
        }
        if (active?.kind === 'AttackMove' && targetEntity[eid] < 1) {
          const remaining = Math.hypot(active.x - posX[eid], active.y - posY[eid]);
          if (remaining <= TILE_SIZE) {
            const next = finishActiveOrder(world, eid);
            velX[eid] = 0;
            velY[eid] = 0;
            if (next && map) activateUnitOrder(world, eid, map);
            else nextAutoAcquireTime[eid] = 0;
            continue;
          }
        }
        if (commandMode[eid] === CommandMode.Patrol && map && unitOrders(world).patrolOn(eid, patrolOriginX[eid], patrolOriginY[eid])) {
          activateOrderRoute(world, eid, map);
        } else if (commandMode[eid] === CommandMode.Patrol && map) {
          // Swap endpoints: use waypoint destination (not current pos) to prevent drift
          const newTargetX = patrolOriginX[eid];
          const newTargetY = patrolOriginY[eid];
          patrolOriginX[eid] = tx;
          patrolOriginY[eid] = ty;
          moveTargetX[eid] = newTargetX;
          moveTargetY[eid] = newTargetY;
          // Re-path to the old origin
          if (!sendTo(eid, newTargetX, newTargetY, map)) {
            // No path found — stop patrol
            movePathIndex[eid] = -1;
      
            commandMode[eid] = CommandMode.Idle;
            velX[eid] = 0;
            velY[eid] = 0;
          }
        } else {
          movePathIndex[eid] = -1;
          velX[eid] = 0;
          velY[eid] = 0;
          // Reset Move to Idle so units auto-attack and retaliate after arriving
          if (commandMode[eid] === CommandMode.Move) {
            commandMode[eid] = CommandMode.Idle;
            nextAutoAcquireTime[eid] = 0;
          }
        }
      }
      continue;
    }

    if (map && jumpsCliffs(eid) && takeOff(eid, map)) {
      fly(eid, dt);
      lastMovedTime[eid] = gameTime;
      continue;
    }

    // Apply slow debuff: reduce effective speed
    let effectiveSpeed = slowFactor[eid] > 0
      ? moveSpeed[eid] * (1 - slowFactor[eid])
      : moveSpeed[eid];

    // Creep bonus: Zerg units on creep move 30% faster
    // SC2 excludes air units and Drones from the creep bonus.
    if (map && (mindHome[eid] || faction[eid]) === Faction.Zerg && isAir[eid] === 0 && unitType[eid] !== UnitType.Drone) {
      const col = Math.floor(posX[eid] / TILE_SIZE);
      const row = Math.floor(posY[eid] / TILE_SIZE);
      if (col >= 0 && col < map.cols && row >= 0 && row < map.rows) {
        if (map.creepMap[row * map.cols + col] === 1) {
          effectiveSpeed *= buildingType[eid] > 0 ? MOBILE_FORMS[buildingType[eid]]?.onCreep ?? 1 : unitType[eid] === UnitType.Queen ? 2.67 : unitType[eid] === UnitType.Hydralisk && moveSpeed[eid] > 3.5 * TILE_SIZE ? MUSCULAR_AUGMENTS_ON_CREEP : unitType[eid] === UnitType.Ultralisk && moveSpeed[eid] > 4.2 * TILE_SIZE ? ANABOLIC_ON_CREEP : 1.3;
        }
      }
    }

    // Medivac Boost
    if (boostEndTime[eid] > 0 && gameTime < boostEndTime[eid]) {
      effectiveSpeed *= MEDIVAC_BOOST_SPEED_MULT;
    }

    if (gatherLegSpeed[eid] > 0 && (workerState[eid] === WorkerState.MovingToResource || workerState[eid] === WorkerState.ReturningToBase)) {
      // Gathering speed and braking again, as a worker does
      const gain = WORKER_ACCELERATION * TILE_SIZE;
      const braking = Math.sqrt(2 * gain * Math.max(0, gatherLeft[eid]));
      gatherSpeed[eid] = Math.min(gatherSpeed[eid] + gain * dt, gatherLegSpeed[eid], Math.max(GATHER_CREEP_UP, braking));
      effectiveSpeed = Math.min(effectiveSpeed, gatherSpeed[eid]);
      gatherLeft[eid] -= effectiveSpeed * dt;
    }

    const dist = Math.sqrt(distSq);
    const speed = effectiveSpeed * dt;
    const nx = dx / dist;
    const ny = dy / dist;
    velX[eid] = nx * effectiveSpeed;
    velY[eid] = ny * effectiveSpeed;

    let stepX = nx * speed;
    let stepY = ny * speed;
    // Pushed off its line, a unit slides along a wall instead of cutting through its edge
    if (map && isAir[eid] === 0 && commandMode[eid] !== CommandMode.Build && !isGathering(world, eid) && !enterable(map, posX[eid] + stepX, posY[eid] + stepY) && enterable(map, posX[eid], posY[eid])) {
      if (enterable(map, posX[eid], posY[eid] + stepY) && Math.abs(stepY) > 0.05) stepX = 0;
      else if (enterable(map, posX[eid] + stepX, posY[eid]) && Math.abs(stepX) > 0.05) stepY = 0;
      // In an inner corner there is nothing to slide along: it stands until it has found another way
      else stepX = stepY = 0;
      if ((tick + eid) % 8 === 0) aroundTheCorner(eid, map);
    }
    posX[eid] += stepX;
    posY[eid] += stepY;
    if (gameTime > 0) {
      lastMovedTime[eid] = gameTime;
    }
  }

  separationPass(world, dt, map, gameTime);
}

/** Close in until it can heal with a little to spare, so that it does not start and stop behind a patient that walks. */
function flyToPatient(eid: number, patient: number, dt: number, gameTime: number): void {
  const gap = bodyGap(eid, patient);
  const range = MEDIVAC_HEAL_RANGE * TILE_SIZE;
  if (gap > range) closing[eid] = 1;
  else if (gap <= range - TILE_SIZE) closing[eid] = 0;
  velX[eid] = velY[eid] = 0;
  if (closing[eid] === 0) return;
  const dx = posX[patient] - posX[eid], dy = posY[patient] - posY[eid];
  const distance = Math.max(1, Math.hypot(dx, dy));
  const speed = moveSpeed[eid] * (1 - slowFactor[eid]) * (gameTime < boostEndTime[eid] ? MEDIVAC_BOOST_SPEED_MULT : 1);
  velX[eid] = dx / distance * speed;
  velY[eid] = dy / distance * speed;
  posX[eid] += velX[eid] * dt;
  posY[eid] += velY[eid] * dt;
}
const closing = new Uint8Array(MAX_ENTITIES);
/** However little is left by the reckoning, a worker that was pushed off its line still gets there. */
const GATHER_CREEP_UP = TILE_SIZE / 2;

/** Friends may push a unit back behind the corner it has just turned. It walks to that corner again instead of leaning on the wall. */
function aroundTheCorner(eid: number, map: MapData): void {
  const at = movePathIndex[eid];
  const next = getPathWaypoint(eid, at);
  if (!next || clearWalkFor(eid, map, posX[eid], posY[eid], next[0], next[1], 1)) return;
  const corner = at > 0 ? getPathWaypoint(eid, at - 1) : null;
  // Something new stands on the way from that corner: it is no use going back to it
  if (corner && clearWalkFor(eid, map, corner[0], corner[1], next[0], next[1], 1) && clearWalkFor(eid, map, posX[eid], posY[eid], corner[0], corner[1], 1)) {
    if (Math.hypot(corner[0] - posX[eid], corner[1] - posY[eid]) > ARRIVAL_THRESHOLD) movePathIndex[eid] = at - 1;
  } else if ((tick + eid) % 32 === 0) {
    const goal = getPathWaypoint(eid, pathLengths[eid] - 1)!;
    sendTo(eid, goal[0], goal[1], map);
  }
}

/** The tile a position is in once it is stored: rounded to a Float32, a spot a hair before a wall lies inside it. */
const tileAt = (map: MapData, x: number, y: number): number => Math.floor(Math.fround(y) / TILE_SIZE) * map.cols + Math.floor(Math.fround(x) / TILE_SIZE);

/** Open ground, or ground that only a dug-in tank closes. */
function enterable(map: MapData, x: number, y: number): boolean {
  const tile = tileAt(map, x, y);
  return map.walkable[tile] === 1 || closedByTank(map, tile);
}

/** Air units share space loosely and only drift apart; ground units are solid. */
const AIR_STIFFNESS = 0.12;
const GROUND_STIFFNESS = 0.6;
/** Share of the push turned sideways, so two units meeting head on slide past each other. */
const SLIDE = 0.35;

/** 0 stands its ground, 1 gives way freely. Fighting, sieged and holding units do not budge. */
function yields(eid: number): number {
  // A cocoon goes nowhere by itself, but friends push it aside: Blizzard gives it a speed and the body of a unit
  if (morphTarget[eid] > 0 && isAir[eid] === 0) return 0.7;
  if (siegeMode[eid] !== SiegeMode.Mobile || moveSpeed[eid] === 0 || rooted(eid) || burrowed[eid] === 1 || commandMode[eid] === CommandMode.HoldPosition || commandMode[eid] === CommandMode.Build) return 0;
  if (movePathIndex[eid] >= 0) return 1;
  return targetEntity[eid] >= 1 ? 0.05 : 0.7;
}

/** Keep bodies from overlapping. Friends shove idle friends aside; enemies block each other. */
function separationPass(world: World, dt: number, map?: MapData, gameTime = 0): void {
  const bits = POSITION | MOVEMENT;
  spatialHash.ensureBuilt(world);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (bodyRadius[eid] <= 0 || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || jumping(eid) || !hasComponents(world, eid, bits) || standsStill(world, eid)) continue;
    const gathering = isGathering(world, eid);
    if (map && !gathering && isAir[eid] === 0 && movePathIndex[eid] < 0 && commandMode[eid] !== CommandMode.Build) leaveSolidGround(eid, map, dt);
    const count = spatialHash.queryInto(neighbours, posX[eid], posY[eid], bodyRadius[eid] + MAX_UNIT_RADIUS);
    for (let i = 0; i < count; i++) {
      const other = neighbours[i];
      if (other <= eid || bodyRadius[other] <= 0 || hpCurrent[other] <= 0 || loadedInto[other] > 0 || jumping(other) || isAir[eid] !== isAir[other]) continue;
      if (!hasComponents(world, other, bits) || standsStill(world, other)) continue;
      // "Mineral walk": gathering workers pass through other units, as in SC2
      if (gathering || isGathering(world, other)) continue;
      // Whoever is burrowed is walked over
      if (burrowed[eid] !== burrowed[other]) continue;
      const reach = bodyRadius[eid] + bodyRadius[other];
      let dx = posX[other] - posX[eid];
      let dy = posY[other] - posY[eid];
      const distSq = dx * dx + dy * dy;
      if (distSq >= reach * reach) continue;
      // Flyers pass over one another on the move and spread out once they stop
      const air = isAir[eid] === 1;
      if (air && (movePathIndex[eid] >= 0 || movePathIndex[other] >= 0)) {
        const together = movePathIndex[eid] >= 0 && movePathIndex[other] >= 0;
        if (!together || distSq > reach * reach * 0.2) continue;
      }
      // Two on the way to the same spot both have it once they are this close; pushing each other off it would never end
      if (movePathIndex[eid] >= 0 && movePathIndex[other] >= 0 && faction[eid] === faction[other] && nearlyThere(world, eid) && nearlyThere(world, other)) { crowd(world, eid); crowd(world, other); }
      else if (movePathIndex[eid] >= 0 && movePathIndex[other] >= 0 && faction[eid] === faction[other]) jostle(eid, other, dt);
      let dist = Math.sqrt(distSq);
      if (dist < 0.1) { const angle = eid * 2.4; dx = Math.cos(angle); dy = Math.sin(angle); dist = 1; }

      if (faction[eid] === faction[other]) { checkCrowded(world, eid, other, dt); checkCrowded(world, other, eid, dt); }
      let a = yields(eid);
      let b = yields(other);
      if (a + b === 0) { if (movePathIndex[eid] < 0 && movePathIndex[other] < 0 && siegeMode[eid] === SiegeMode.Mobile && siegeMode[other] === SiegeMode.Mobile) a = b = 0.5; else continue; }
      // The big ones come through their own lines: whoever is smaller steps out of the whole overlap
      if (faction[eid] === faction[other]) {
        const rank = alliedPushPriority(unitType[eid]) - alliedPushPriority(unitType[other]);
        if (rank > 0 && movePathIndex[eid] >= 0 && b > 0) { a = 0; b = 1; }
        else if (rank < 0 && movePathIndex[other] >= 0 && a > 0) { a = 1; b = 0; }
      }
      // An enemy cannot be shoved, only walked around
      if (faction[eid] !== faction[other] && a !== b) { if (a > b) b = 0; else a = 0; }
      const overlap = Math.min((reach - dist) * (air ? AIR_STIFFNESS : GROUND_STIFFNESS), 90 * dt + 1);
      const nx = dx / dist;
      const ny = dy / dist;
      const slide = movePathIndex[eid] >= 0 || movePathIndex[other] >= 0 ? SLIDE : 0;
      const px = (nx - ny * slide) * overlap / (a + b);
      const py = (ny + nx * slide) * overlap / (a + b);
      if (a > 0) nudge(eid, -px * a, -py * a, map, gameTime);
      if (b > 0) nudge(other, px * b, py * b, map, gameTime);
    }
  }
}

/**
 * Friends who want the same corner push each other off it, and may circle around it for ever when what lies beyond
 * cannot be seen from there. After half a second the nearer one has reached it, which leaves it free for the next.
 */
function jostle(eid: number, other: number, dt: number): void {
  const at = movePathIndex[eid], theirs = movePathIndex[other];
  if (at < 0 || at >= pathLengths[eid] || theirs < 0 || theirs >= pathLengths[other]) return;
  const x = waypointX(eid, at), y = waypointY(eid, at);
  if (x !== waypointX(other, theirs) || y !== waypointY(other, theirs)) return;
  const a = Math.hypot(x - posX[eid], y - posY[eid]), b = Math.hypot(x - posX[other], y - posY[other]);
  if (a >= bodyRadius[eid] * 1.5 || b >= bodyRadius[other] * 1.5) return;
  const nearer = a <= b ? eid : other;
  if (jostledFor(eid, x, y, dt) > 0.5 && nearer === eid) jostledAt[eid] = tick;
  if (jostledFor(other, x, y, dt) > 0.5 && nearer === other) jostledAt[other] = tick;
}

/** Seconds this unit has been pushed about at this corner. */
function jostledFor(eid: number, x: number, y: number, dt: number): number {
  if (x !== jostleX[eid] || y !== jostleY[eid]) { jostleTime[eid] = 0; jostleX[eid] = x; jostleY[eid] = y; }
  return jostleTime[eid] += dt;
}

/** Whether a unit is all but where it was sent. */
function nearlyThere(world: World, eid: number): boolean {
  const order = unitOrders(world).active(eid);
  if (!order) {
    // Several who gave up a chase walk to where they last saw the same enemy, without any order
    if (commandMode[eid] !== CommandMode.Idle || targetEntity[eid] >= 1) return false;
    const end = pathLengths[eid] - 1;
    return end >= 0 && Math.hypot(waypointX(eid, end) - posX[eid], waypointY(eid, end) - posY[eid]) < bodyRadius[eid] * 1.5;
  }
  return (order.kind === 'Move' || order.kind === 'AttackMove') && Math.hypot(order.x - posX[eid], order.y - posY[eid]) < bodyRadius[eid] * 1.5;
}

/** Whoever comes to rest under a new structure, a rising depot or the corner of a cliff walks out to the nearest open tile. */
function leaveSolidGround(eid: number, map: MapData, dt: number): void {
  const { col, row } = worldToTile(posX[eid], posY[eid]);
  const tile = row * map.cols + col;
  // Whoever fights a dug-in tank may stand right up against it
  if (map.walkable[tile] === 1 || (targetEntity[eid] >= 1 && closedByTank(map, tile)) || rooted(eid) || burrowed[eid] === 1 || siegeMode[eid] !== SiegeMode.Mobile || moveSpeed[eid] === 0) return;
  const open = findNearestWalkableTile(map, col, row, { col, row });
  if (!open) return;
  const goal = tileToWorld(open.col, open.row);
  const dx = goal.x - posX[eid];
  const dy = goal.y - posY[eid];
  const step = Math.min(1, (moveSpeed[eid] * dt) / Math.max(1, Math.hypot(dx, dy)));
  posX[eid] += dx * step;
  posY[eid] += dy * step;
}

/** Friends have taken the spot this unit's order leads to. */
function crowd(world: World, eid: number): void {
  const order = unitOrders(world).active(eid);
  crowdedAt[eid] = tick;
  if (!order) return;
  crowdedX[eid] = order.x;
  crowdedY[eid] = order.y;
}

/** Flag a mover that has bumped into a friend resting at its own destination. */
function checkCrowded(world: World, mover: number, resting: number, dt: number): void {
  if (movePathIndex[mover] < 0 || movePathIndex[resting] >= 0) return;
  const order = unitOrders(world).active(mover);
  if (!order && nearlyThere(world, mover)) crowd(world, mover);
  if (!order || (order.kind !== 'Move' && order.kind !== 'AttackMove')) return;
  // Somebody who will not budge has dug in on the very spot: beside it is there
  if (yields(resting) === 0 && Math.hypot(order.x - posX[resting], order.y - posY[resting]) < bodyRadius[resting] + bodyRadius[mover]) { crowd(world, mover); return; }
  if (Math.hypot(order.x - restX[resting], order.y - restY[resting]) > 1.5 * TILE_SIZE) return;
  // One who has rested there before and now stands shooting on the way there holds no place
  if (unitOrders(world).active(resting) || targetEntity[resting] >= 1) return;
  const away = Math.hypot(order.x - posX[mover], order.y - posY[mover]);
  if (away > 8 * TILE_SIZE) return;
  // Settle once inside the disc the crowd needs; until then keep working around it, but not forever
  let resters = 0;
  const count = spatialHash.queryInto(around, order.x, order.y, 5 * TILE_SIZE);
  for (let i = 0; i < count; i++) {
    const eid = around[i];
    if (movePathIndex[eid] < 0 && faction[eid] === faction[mover] && Math.hypot(order.x - restX[eid], order.y - restY[eid]) <= 1.5 * TILE_SIZE) resters++;
  }
  const crowdReach = bodyRadius[mover] * 1.25 * Math.sqrt(resters + 1);
  if (away > crowdReach + 3 * TILE_SIZE) return;
  if (Math.fround(order.x) !== bumpX[mover] || Math.fround(order.y) !== bumpY[mover]) { crowdTime[mover] = 0; bumpX[mover] = order.x; bumpY[mover] = order.y; }
  crowdTime[mover] += dt;
  if (away <= crowdReach || crowdTime[mover] > 1.2) { crowd(world, mover); crowdTime[mover] = 0; }
}

const standable = (map: MapData, x: number, y: number): boolean => map.walkable[tileAt(map, x, y)] === 1;

/** Move a unit a little unless that would put it on blocked ground. */
function nudge(eid: number, dx: number, dy: number, map: MapData | undefined, gameTime: number): void {
  const x = Math.max(TILE_SIZE / 2, Math.min(MAP_WIDTH - TILE_SIZE / 2, posX[eid] + dx));
  const y = Math.max(TILE_SIZE / 2, Math.min(MAP_HEIGHT - TILE_SIZE / 2, posY[eid] + dy));
  if (!map || isAir[eid] === 1 || standable(map, x, y)) { posX[eid] = x; posY[eid] = y; }
  // With its back to a wall it gives way along it
  else if (standable(map, x, posY[eid])) posX[eid] = x;
  else if (standable(map, posX[eid], y)) posY[eid] = y;
  else return;
  if (gameTime > 0 && movePathIndex[eid] < 0) lastMovedTime[eid] = gameTime;
}
