/**
 * Where idle units belong. Whoever goes after an enemy without an order comes back to where it stood once nobody is left to fight.
 * From GameData: AcquireLeashRadius 21 and AcquireLeashResetRadius 5. The data does not explain them; read here as: beyond 21 tiles from its post
 * a unit gives up and minds no enemy until it is within 5 tiles of it again.
 */
import { CommandMode, SiegeMode, TILE_SIZE } from '../constants';
import { LEASH, LEASH_RESET } from '../data/targeting';
import {
  awayFromPost, burrowed, commandMode, homeTries, loadedInto, movePathIndex, moveSpeed, nextHomeTry, overextended, posX, posY, postX, postY, siegeMode, targetEntity, WORKER,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { sendTo } from '../map/Routes';
import { unitOrders } from '../simulation/Orders';
import { rooted } from './SpecialistSystem';

const ARRIVED = TILE_SIZE;
/** Somebody else may stand there by now: after so many tries this will do. */
const TRIES = 3;
const PAUSE = 0.5;

/** On the way back from beyond the leash. */
export const headsHome = (eid: number): boolean => overextended[eid] === 1;

export function leavePost(eid: number): void {
  awayFromPost[eid] = overextended[eid] = homeTries[eid] = 0;
  nextHomeTry[eid] = 0;
}

/** Without orders and free to walk. Anything else makes a new place its post. */
const atEase = (world: World, eid: number): boolean => commandMode[eid] === CommandMode.Idle && !unitOrders(world).active(eid) && moveSpeed[eid] > 0 && burrowed[eid] === 0
  && siegeMode[eid] === SiegeMode.Mobile && loadedInto[eid] === 0 && !rooted(eid) && !hasComponents(world, eid, WORKER);
const awayBy = (eid: number): number => Math.hypot(posX[eid] - postX[eid], posY[eid] - postY[eid]);

/** For somebody with a target: remembers where it stood, and calls it back when it has gone too far. */
export function beyondLeash(world: World, eid: number, gameTime: number, map: MapData): boolean {
  if (targetEntity[eid] < 1) return false;
  if (!atEase(world, eid)) { leavePost(eid); return false; }
  if (awayFromPost[eid] === 0) { awayFromPost[eid] = 1; postX[eid] = posX[eid]; postY[eid] = posY[eid]; }
  homeTries[eid] = 0;
  nextHomeTry[eid] = 0;
  if (awayBy(eid) <= LEASH * TILE_SIZE) return false;
  targetEntity[eid] = -1;
  overextended[eid] = 1;
  movePathIndex[eid] = -1;
  goHome(world, eid, gameTime, map);
  return true;
}

/** For somebody without a target: whether it has to go home before it may look for one. */
export function comesHome(world: World, eid: number, gameTime: number, map: MapData): boolean {
  if (awayFromPost[eid] === 0) return false;
  if (!atEase(world, eid)) { leavePost(eid); return false; }
  if (overextended[eid] === 1 && awayBy(eid) <= LEASH_RESET * TILE_SIZE) overextended[eid] = 0;
  if (overextended[eid] === 0) return false;
  goHome(world, eid, gameTime, map);
  return true;
}

/** Nobody left to fight: back to the post, if it has left one. */
export function goHome(world: World, eid: number, gameTime: number, map: MapData): void {
  if (awayFromPost[eid] === 0 || (movePathIndex[eid] >= 0 && homeTries[eid] > 0)) return;
  if (awayBy(eid) <= ARRIVED || homeTries[eid] >= TRIES || !atEase(world, eid)) { leavePost(eid); return; }
  if (gameTime < nextHomeTry[eid]) return;
  nextHomeTry[eid] = gameTime + PAUSE;
  homeTries[eid]++;
  if (!sendTo(eid, postX[eid], postY[eid], map)) leavePost(eid);
}
