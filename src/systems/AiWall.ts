import { BuildingType, BuildState, CommandMode, Faction, isTownHall, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { UNIT_DEFS } from '../data/units';
import {
  atkDamage, BUILDING, buildingType, buildState, burrowed, cloaked, commandMode, depotLowered, faction, hpCurrent, isAir, loadedInto, movePathIndex, moveSpeed, POSITION, posX, posY, UNIT_TYPE, unitType, WORKER,
  workerCarrying, workerState,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import { siteCentre } from '../map/Footprint';
import type { TerrainTheme } from '../map/layouts';
import { enemyStart, playerStart, worldToTile, type MapData } from '../map/MapData';
import type { TilePos } from '../map/layouts';
import { giveOrder } from '../simulation/AiOrders';
import { unitOrders } from '../simulation/Orders';
import { waitsAtGate } from '../map/Gates';
import { canPlace, leadsThrough } from './Construction';

/**
 * The computer's Terran wall: at the top of its main ramp, of its first Barracks and its first Supply Depots. The Depots are the gate: down for
 * its own troops, up when Zerg come and nobody of its own is before it. `AISystem` asks `wallSite` where to build and calls `keepWall` every tick; the rest is here.
 */
export interface WallPart extends TilePos { readonly type: BuildingType }

const depot = (col: number, row: number): WallPart => ({ type: BuildingType.SupplyDepot, col, row });
const barracks = (col: number, row: number): WallPart => ({ type: BuildingType.Barracks, col, row });

/**
 * Walls by map, for the start at the upper left and at the lower right; the ramps are mirrored, but a Barracks has its add-on on the right in both.
 * Every one shuts the ramp, leaves room for the add-on and opens at least two tiles wide (`tests/systems/AiWall.test.ts`). The ramp of Iron
 * Bastion is eight tiles wide and leads to two bases: too much for the start of a match.
 */
const WALLS: Partial<Record<TerrainTheme, readonly [readonly WallPart[], readonly WallPart[]]>> = {
  verdant: [[barracks(32, 30), depot(30, 31), depot(28, 31)], [barracks(99, 97), depot(97, 97), depot(95, 97)]],
  canyon: [[barracks(32, 30), depot(30, 31)], [barracks(99, 98), depot(97, 97), depot(95, 97)]],
  strait: [[barracks(31, 28), depot(33, 31), depot(29, 31)], [barracks(99, 97), depot(97, 97), depot(95, 97)]],
  ember: [[depot(31, 31), depot(33, 31)], [barracks(99, 98), depot(97, 97), depot(95, 97)]],
  frost: [[barracks(31, 28), depot(33, 31), depot(29, 31)], [barracks(99, 97), depot(97, 97), depot(95, 97)]],
};

/** Seconds into the match after which no more parts go up: by then the army holds the ground before the ramp. */
const BUILD_UNTIL = 330;
/** Tiles from a gate within which Zerg close it; a Supply Depot sees 10. */
const ALARM = 9;
/** Seconds that one of its own needs to pass, with a moment to shut it again. */
const PASSING = 1.2;
/** Seconds without Zerg before it opens again. */
const CALM = 2;
/** Own troops this many times as strong as what stands before the gate go out and fight. */
const SURE = 2;
const LOOK_EVERY = 0.25;

/** Minerals at which the first builder leaves for the ramp: twelve SCVs mine the rest of a Supply Depot's price while it walks. */
const SEND_AT = 55;

/** Seconds the first builder waits at the ramp before it is let go. */
const PATIENCE = 15;

/** The first builder of a match, on its way to the ramp ahead of the money, and when it left. */
const ahead = new WeakMap<World, { eid: number; since: number }>();
const lastAlarm = new WeakMap<World, number>();
const lastLook = new WeakMap<World, number>();

/** The wall of a start, 0 at the upper left and 1 at the lower right. */
export function wallParts(map: MapData, start: 0 | 1): readonly WallPart[] {
  return (map.theme && WALLS[map.theme])?.[start] ?? [];
}

/** The wall of the main base a player still holds. */
function wallOf(world: World, map: MapData, owner: Faction): readonly WallPart[] {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!isTownHall(buildingType[eid]) || faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING | POSITION)) continue;
    const at = worldToTile(posX[eid], posY[eid]);
    if (isAt(at, playerStart(map))) return wallParts(map, 0);
    if (isAt(at, enemyStart(map))) return wallParts(map, 1);
  }
  return [];
}

const isAt = (a: TilePos, b: TilePos): boolean => Math.abs(a.col - b.col) <= 1 && Math.abs(a.row - b.row) <= 1;

/** Where the next structure of a kind belongs in the wall, or null when the wall has no use for it. */
export function wallSite(world: World, map: MapData, owner: Faction, type: number, gameTime: number, underWay: readonly TilePos[]): TilePos | null {
  if (gameTime > BUILD_UNTIL || owner !== Faction.Terran || (type !== BuildingType.SupplyDepot && type !== BuildingType.Barracks)) return null;
  const wall = wallOf(world, map, owner);
  const open = wall.filter((part) => canPlace(map, owner, part.type, part.col, part.row) && !underWay.some((site) => site.col === part.col && site.row === part.row));
  const next = open.find((part) => part.type === type);
  if (!next) return null;
  // A Supply Depot under construction is up: the last part waits until there is a gate to go through
  const gates = gatesOf(world, wall, owner);
  if (open.length === 1 && gates.length === 0) return null;
  // Nobody builds in front of their claws; without a gate there is nobody who would see them
  return gates.length > 0 && strengthNear(world, map, wall, owner).foes > 0 ? null : { col: next.col, row: next.row };
}

/** Whether somebody of the owner's wants through the gate: waits at it, stands on it or is about to walk over it. */
function wanted(world: World, gates: readonly number[], owner: Faction): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== owner || hpCurrent[eid] <= 0 || isAir[eid] === 1 || loadedInto[eid] > 0 || !hasComponents(world, eid, UNIT_TYPE | POSITION) || hasComponents(world, eid, BUILDING)) continue;
    for (const gate of gates) {
      const away = Math.max(Math.abs(posX[eid] - posX[gate]), Math.abs(posY[eid] - posY[gate]));
      if (away > 4 * TILE_SIZE) continue;
      if (away < TILE_SIZE || (waitsAtGate(eid) && unitOrders(world).active(eid)) || (movePathIndex[eid] >= 0 && leadsThrough(eid, posX[gate], posY[gate], TILE_SIZE, TILE_SIZE))) return true;
    }
  }
  return false;
}

/** Whether an enemy could be through the gate before one of the owner's has passed and it is shut again. */
function slipsIn(eid: number, away: number): boolean {
  return away < moveSpeed[eid] * PASSING + 1.5 * TILE_SIZE;
}

/** Supply of the fighting ground troops near the gates: of the enemy before the wall, and of the owner behind and before it. */
function strengthNear(world: World, map: MapData, wall: readonly WallPart[], owner: Faction): { foes: number; close: boolean; within: number; without: number } {
  const found = { foes: 0, close: false, within: 0, without: 0 };
  const gates = wall.filter((part) => part.type === BuildingType.SupplyDepot).map((part) => siteCentre(part.type, part.col, part.row));
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0 || atkDamage[eid] <= 0 || isAir[eid] === 1 || loadedInto[eid] > 0 || !hasComponents(world, eid, UNIT_TYPE | POSITION) || hasComponents(world, eid, BUILDING)) continue;
    if (unitType[eid] === UnitType.SCV || unitType[eid] === UnitType.Drone) continue;
    const mine = faction[eid] === owner;
    if (!mine && (faction[eid] === Faction.None || cloaked[eid] === 1 || burrowed[eid] === 1)) continue;
    let away = Infinity;
    for (const at of gates) away = Math.min(away, Math.hypot(posX[eid] - at.x, posY[eid] - at.y));
    if (away > ALARM * TILE_SIZE) continue;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    const inside = map.elevation[row * map.cols + col] === 1;
    const supply = Math.max(0.5, UNIT_DEFS[unitType[eid]]?.supply ?? 1);
    if (mine) found[inside ? 'within' : 'without'] += supply;
    // Whoever is in the main already is no reason to shut the gate behind them
    else if (!inside) { found.foes += supply; found.close ||= slipsIn(eid, away); }
  }
  return found;
}

/**
 * Raise the gate when Zerg come, unless the owner's troops still stand before it or are strong enough to go out, and lower it once they are
 * gone, or for a moment for somebody who wants through while no Zerg is near enough to slip in.
 */
export function keepWall(world: World, map: MapData, owner: Faction, gameTime: number, minerals: number): void {
  if (owner !== Faction.Terran || gameTime - (lastLook.get(world) ?? -1) < LOOK_EVERY) return;
  lastLook.set(world, gameTime);
  const wall = wallOf(world, map, owner);
  if (wall.length === 0) return;
  if (!ahead.has(world) && minerals >= SEND_AT) sendAhead(world, wall, owner, gameTime);
  const gates = gatesOf(world, wall, owner);
  if (gates.length === 0) return;
  const { foes, close, within, without } = strengthNear(world, map, wall, owner);
  if (without > 0 || (!close && wanted(world, gates, owner))) lastAlarm.delete(world);
  else if (foes > 0 && within < foes * SURE) lastAlarm.set(world, gameTime);
  const shut = gameTime - (lastAlarm.get(world) ?? -Infinity) < CALM;
  const turn = gates.filter((eid) => (depotLowered[eid] === 1) === shut);
  if (turn.length > 0) giveOrder(world, { type: CommandType.DepotLower, units: turn });
}

/** The SCV that waits at the ramp for its order to build, or 0. Nobody else is to use it meanwhile. */
export function waitingBuilder(world: World, gameTime: number): number {
  const sent = ahead.get(world);
  if (!sent || gameTime - sent.since > PATIENCE || hpCurrent[sent.eid] <= 0 || commandMode[sent.eid] === CommandMode.Build) return 0;
  return sent.eid;
}

/** As people do, have an SCV at the ramp when the money for the first Supply Depot is there: everything else waits for that one. */
function sendAhead(world: World, wall: readonly WallPart[], owner: Faction, gameTime: number): void {
  const first = wall.find((part) => part.type === BuildingType.SupplyDepot)!;
  const at = siteCentre(first.type, first.col, first.row);
  let best = 0;
  let nearest = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.SCV || faction[eid] !== owner || hpCurrent[eid] <= 0 || workerCarrying[eid] > 0 || workerState[eid] === WorkerState.Mining || !hasComponents(world, eid, WORKER | POSITION)) continue;
    const distance = Math.hypot(posX[eid] - at.x, posY[eid] - at.y);
    if (distance < nearest) { best = eid; nearest = distance; }
  }
  ahead.set(world, { eid: best, since: gameTime });
  if (best > 0) giveOrder(world, { type: CommandType.Move, units: [best], wx: at.x, wy: at.y, targetEid: 0 });
}

function gatesOf(world: World, wall: readonly WallPart[], owner: Faction): number[] {
  const gates: number[] = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (buildingType[eid] !== BuildingType.SupplyDepot || faction[eid] !== owner || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || !hasComponents(world, eid, BUILDING)) continue;
    const at = worldToTile(posX[eid], posY[eid]);
    if (wall.some((part) => part.type === BuildingType.SupplyDepot && part.col === at.col && part.row === at.row)) gates.push(eid);
  }
  return gates;
}
