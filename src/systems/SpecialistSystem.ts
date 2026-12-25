import {
  ANTI_ARMOR, AUTO_TURRET, BROODLING, CommandMode, DEFENDER_ZONE, INTERFERENCE, LOCUST, RAVEN_ENERGY_MAX, RAVEN_ENERGY_REGEN,
  ArmorClass, makeup, SiegeMode, TILE_SIZE, UnitType,
} from '../constants';
import { UNIT_DEFS } from '../data/units';
import { ADAPTIVE_TALONS, BURROW_TIMES, DRILLING_CLAWS, Trait } from '../data/upgrades';
import {
  armorShredEnd, atkLastTime, BUILDING, burrowed, cloaked, commandMode, digState, digUntil, energy, expiresAt, faction, hpCurrent, isAir, jammedUntil, loadedInto,
  morphTarget, movePathIndex, posX, posY, siegeMode, targetEntity, transformUntil, UNIT_TYPE, unitType, velX, velY, zoneState, zoneUntil, zoneX, zoneY,
} from '../ecs/components';
import { flightSeconds } from '../data/castTimes';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import { findNearestWalkableTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { unitOrders } from '../simulation/Orders';
import { sideSees } from './FogSystem';
import { launch, meantFor } from './Projectiles';
import { castRange } from './castRanges';
import { hasTrait, setPace } from './UnitTraits';

/** Abilities of the units that change the ground they stand on or bring others along. */

export const enum Dig { None = 0, Down = 1, Up = 2 }
export const enum Zone { None = 0, Deploying = 1, Active = 2, Leaving = 3 }

/** Roaches with Tunneling Claws and Infestors keep moving underground. */
const tunnels = (eid: number): boolean => unitType[eid] === UnitType.Infestor || (unitType[eid] === UnitType.Roach && hasTrait(eid, Trait.Tunneling));

/** Units that cannot move until they pull up again or have changed their shape. */
export function rooted(eid: number): boolean {
  return zoneState[eid] !== Zone.None || digState[eid] !== Dig.None || (burrowed[eid] === 1 && !tunnels(eid)) || transformUntil[eid] > 0 || (morphTarget[eid] > 0 && isAir[eid] === 0);
}
/** Whether the unit is changing its shape, digging or setting itself up. Nothing interrupts that, so orders wait for it. */
export const changingForm = (eid: number): boolean =>
  transformUntil[eid] > 0 || digState[eid] !== Dig.None || zoneState[eid] === Zone.Deploying || zoneState[eid] === Zone.Leaving
  || siegeMode[eid] === SiegeMode.Packing || siegeMode[eid] === SiegeMode.Unpacking;
/** Dug in, or about to be: it goes nowhere before it is told to come up again. */
export const planted = (eid: number): boolean =>
  siegeMode[eid] === SiegeMode.Sieged || siegeMode[eid] === SiegeMode.Unpacking || zoneState[eid] === Zone.Deploying || zoneState[eid] === Zone.Active
  || ((burrowed[eid] === 1 || digState[eid] === Dig.Down) && !tunnels(eid));
/** Underground only Lurkers fight. */
export const canFight = (eid: number): boolean => unitType[eid] === UnitType.Lurker || (burrowed[eid] === 0 && digState[eid] !== Dig.Down);
export const jammed = (eid: number, gameTime: number): boolean => jammedUntil[eid] > gameTime;

function halt(world: World, eid: number): void {
  unitOrders(world).clear(eid);
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.Idle;
}

/** Tiles around a burrowing Widow Mine in which ground units are told of it. */
const MINE_WARNING = 5;

/**
 * Patch 5.0.13: a Widow Mine that burrows beside enemies gives them an attack alert, provided that they see it. One that lies there already does not when they come near.
 */
function warnOfMine(world: World, mine: number, map: MapData | undefined, events: SimulationEventSink | undefined): void {
  let told = 0;
  for (let other = 1; other < world.nextEid; other++) {
    const side = faction[other];
    if (side === faction[mine] || side === 0 || side === told || hpCurrent[other] <= 0 || isAir[other] === 1 || loadedInto[other] > 0 || !hasComponents(world, other, UNIT_TYPE)) continue;
    if (bodyGap(mine, other) > MINE_WARNING * TILE_SIZE || !sideSees(world, side, mine, map)) continue;
    events?.emit({ type: 'warning', x: posX[mine], y: posY[mine], faction: side });
    told = side;
  }
}

export function setBurrow(world: World, eid: number, down: boolean, gameTime: number, events?: SimulationEventSink, map?: MapData): boolean {
  const times = BURROW_TIMES[unitType[eid]];
  if (!times || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || digState[eid] !== Dig.None || morphTarget[eid] > 0 || (burrowed[eid] === 1) === down) return false;
  halt(world, eid);
  burrowed[eid] = cloaked[eid] = 0;
  if (down && unitType[eid] === UnitType.WidowMine) warnOfMine(world, eid, map, events);
  digState[eid] = down ? Dig.Down : Dig.Up;
  const way = down ? 'down' : 'up';
  const saved = hasTrait(eid, Trait.DrillingClaws) ? DRILLING_CLAWS[way] : hasTrait(eid, Trait.Talons) ? ADAPTIVE_TALONS[way] : 0;
  digUntil[eid] = gameTime + times[way] - saved;
  return true;
}

export function deployZone(world: World, eid: number, x: number, y: number, gameTime: number): boolean {
  if (unitType[eid] !== UnitType.Liberator || hpCurrent[eid] <= 0 || zoneState[eid] !== Zone.None) return false;
  if (Math.hypot(x - posX[eid], y - posY[eid]) > (castRange(CommandType.DefenderZone, eid) + 0.5) * TILE_SIZE) return false;
  halt(world, eid);
  zoneX[eid] = x;
  zoneY[eid] = y;
  zoneState[eid] = Zone.Deploying;
  zoneUntil[eid] = gameTime + DEFENDER_ZONE.deploy;
  return true;
}

export function leaveZone(eid: number, gameTime: number): boolean {
  if (zoneState[eid] !== Zone.Active || hpCurrent[eid] <= 0) return false;
  zoneState[eid] = Zone.Leaving;
  zoneUntil[eid] = gameTime + DEFENDER_ZONE.leave;
  targetEntity[eid] = -1;
  return true;
}

interface Arrival { type: UnitType; owner: number; x: number; y: number; at: number; life: number; target: number; goal?: { x: number; y: number } }
const arrivals = new WeakMap<World, Arrival[]>();
/** Locusts on the ground that cannot do anything yet; their time to live begins afterwards. */
const unfoldings = new WeakMap<World, { locust: EntityRef; until: number; goal?: { x: number; y: number } }[]>();
function arrive(world: World, arrival: Arrival): void {
  const list = arrivals.get(world);
  if (list) list.push(arrival); else arrivals.set(world, [arrival]);
}

export function spawnLocusts(world: World, host: number, x: number, y: number, gameTime: number): boolean {
  if (unitType[host] !== UnitType.SwarmHost || hpCurrent[host] <= 0) return false;
  if (atkLastTime[host] > 0 && gameTime - atkLastTime[host] < LOCUST.cooldown) return false;
  atkLastTime[host] = gameTime;
  const angle = Math.atan2(y - posY[host], x - posX[host]);
  for (const side of [-0.5, 0.5]) {
    arrive(world, {
      type: UnitType.Locust, owner: faction[host], x: posX[host] + Math.cos(angle + side) * TILE_SIZE * 1.2, y: posY[host] + Math.sin(angle + side) * TILE_SIZE * 1.2,
      at: gameTime + LOCUST.flight, life: LOCUST.life, target: 0, goal: { x, y },
    });
  }
  return true;
}

/** The young that a Brood Lord throws gets up beside its prey as soon as it has hit that, or where that was; `from` is the direction it came from. */
export function hatchBroodling(world: World, owner: number, x: number, y: number, from: number, side: number, target: number, gameTime: number): void {
  const angle = from + side * 0.7;
  arrive(world, { type: UnitType.Broodling, owner, x: x + Math.cos(angle) * TILE_SIZE, y: y + Math.sin(angle) * TILE_SIZE, at: gameTime, life: BROODLING.life, target });
}

export function dropAutoTurret(world: World, raven: number, x: number, y: number, map: MapData, gameTime: number): boolean {
  if (unitType[raven] !== UnitType.Raven || hpCurrent[raven] <= 0 || energy[raven] < AUTO_TURRET.energy) return false;
  const tile = worldToTile(x, y);
  if (tile.col < 0 || tile.row < 0 || tile.col >= map.cols || tile.row >= map.rows || map.walkable[tile.row * map.cols + tile.col] !== 1) return false;
  energy[raven] -= AUTO_TURRET.energy;
  const lands = gameTime + flightSeconds(CommandType.AutoTurret, Math.hypot(x - posX[raven], y - posY[raven]) / TILE_SIZE);
  launch(world, CommandType.AutoTurret, raven, 0, x, y, gameTime, undefined, lands);
  // Its time runs from the order, not from the landing
  arrive(world, { type: UnitType.AutoTurret, owner: faction[raven], x, y, at: lands, life: gameTime + AUTO_TURRET.life - lands, target: 0 });
  return true;
}

/** Interference Matrix works on machines and psionics. */
export function canJam(world: World, eid: number): boolean {
  if (!hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING)) return false;
  return (makeup(unitType[eid], UNIT_DEFS[unitType[eid]].faction) & (ArmorClass.Mechanical | ArmorClass.Psionic)) !== 0;
}

export function jam(world: World, raven: number, target: number, gameTime: number, events?: SimulationEventSink): boolean {
  if (unitType[raven] !== UnitType.Raven || hpCurrent[raven] <= 0 || energy[raven] < INTERFERENCE.energy) return false;
  if (target <= 0 || hpCurrent[target] <= 0 || faction[target] === faction[raven] || !canJam(world, target)) return false;
  // Patch 5.0.13: not on one that is hit or about to be
  if (jammed(target, gameTime) || meantFor(world, CommandType.InterferenceMatrix, target)) return false;
  energy[raven] -= INTERFERENCE.energy;
  launch(world, CommandType.InterferenceMatrix, raven, target, posX[target], posY[target], gameTime, events);
  return true;
}

/** The missile follows `target` if it was given one, and bursts there or on the spot. */
export function shredArmor(world: World, raven: number, target: number, x: number, y: number, gameTime: number, events?: SimulationEventSink): boolean {
  if (unitType[raven] !== UnitType.Raven || hpCurrent[raven] <= 0 || energy[raven] < ANTI_ARMOR.energy) return false;
  energy[raven] -= ANTI_ARMOR.energy;
  launch(world, CommandType.AntiArmorMissile, raven, target, x, y, gameTime, events);
  return true;
}

export const armorLost = (eid: number, gameTime: number): number => (armorShredEnd[eid] > gameTime ? ANTI_ARMOR.armor : 0);

/** Whom a deployed Liberator shoots at inside its zone: the highest rank (below 0: not at all), then the nearest. It stays with its target until something better comes. */
export function zoneTarget(world: World, eid: number, rank: (other: number) => number): number {
  const reach = DEFENDER_ZONE.radius * TILE_SIZE;
  let best = 0;
  let bestDistance = reach;
  let bestRank = -1;
  let held = -1;
  for (let other = 1; other < world.nextEid; other++) {
    // Defender Mode hits units on the ground, never structures
    if (faction[other] === faction[eid] || faction[other] === 0 || hpCurrent[other] <= 0 || isAir[other] === 1 || loadedInto[other] > 0) continue;
    if (!hasComponents(world, other, UNIT_TYPE) || hasComponents(world, other, BUILDING)) continue;
    const worth = rank(other);
    if (worth < 0) continue;
    const distance = gapToPoint(other, zoneX[eid], zoneY[eid]);
    if (other === targetEntity[eid] && distance <= reach) held = worth;
    if (distance <= reach && (worth > bestRank || (worth === bestRank && distance < bestDistance))) { best = other; bestDistance = distance; bestRank = worth; }
  }
  return held >= bestRank && held >= 0 ? targetEntity[eid] : best;
}

export type SendUnits = (units: number[], x: number, y: number, mode: CommandMode) => void;

export function specialistSystem(
  world: World, dt: number, gameTime: number, map: MapData, spawnUnit: (type: number, owner: number, x: number, y: number) => number, send: SendUnits,
): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0) continue;
    setPace(eid);
    if (digState[eid] !== Dig.None && gameTime >= digUntil[eid]) {
      if (digState[eid] === Dig.Down) burrowed[eid] = cloaked[eid] = 1;
      digState[eid] = Dig.None;
    }
    if (zoneState[eid] !== Zone.None && zoneState[eid] !== Zone.Active && gameTime >= zoneUntil[eid]) {
      zoneState[eid] = zoneState[eid] === Zone.Deploying ? Zone.Active : Zone.None;
    }
    if (unitType[eid] === UnitType.Raven && energy[eid] < RAVEN_ENERGY_MAX) energy[eid] = Math.min(RAVEN_ENERGY_MAX, energy[eid] + RAVEN_ENERGY_REGEN * dt);
  }
  const shells = unfoldings.get(world);
  if (shells) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const { locust, until, goal } = shells[i];
      if (gameTime < until) continue;
      shells.splice(i, 1);
      const eid = resolveEntityRef(world, locust) ?? 0;
      if (eid === 0 || hpCurrent[eid] <= 0) continue;
      loadedInto[eid] = 0;
      expiresAt[eid] = gameTime + LOCUST.life;
      if (goal) send([eid], goal.x, goal.y, CommandMode.AttackMove);
    }
  }
  const list = arrivals.get(world);
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const next = list[i];
    if (gameTime < next.at) continue;
    list.splice(i, 1);
    const tile = worldToTile(next.x, next.y);
    const open = findNearestWalkableTile(map, tile.col, tile.row);
    const at = open && (open.col !== tile.col || open.row !== tile.row) ? tileToWorld(open.col, open.row) : next;
    const eid = spawnUnit(next.type, next.owner, at.x, at.y);
    if (eid <= 0) continue;
    if (next.type === UnitType.Locust) {
      loadedInto[eid] = eid;
      const waiting = unfoldings.get(world) ?? [];
      unfoldings.set(world, waiting);
      waiting.push({ locust: entityRef(world, eid)!, until: gameTime + LOCUST.unfold, goal: next.goal });
      continue;
    }
    expiresAt[eid] = gameTime + next.life;
    if (next.goal) send([eid], next.goal.x, next.goal.y, CommandMode.AttackMove);
    else if (next.target > 0 && hpCurrent[next.target] > 0) targetEntity[eid] = next.target;
  }
}
