import { TILE_SIZE, CommandMode, SiegeMode, UnitType, WorkerState } from '../constants';
import { CALL_FOR_HELP_PERIOD, CALL_FOR_HELP_RADIUS, FLEE_RANGE, FLEES, LEASH } from '../data/targeting';
import { bodyGap } from '../ecs/bodies';
import { casting } from '../ecs/casting';
import {
  ATTACK, atkDamage, burrowed, canTargetAir, canTargetGround, commandMode, faction, hpCurrent, isAir, loadedInto, MOVEMENT, moveSpeed, nextHelpCall, posX, posY, siegeMode,
  targetEntity, unitType, workerState,
} from '../ecs/components';
import { spatialHash } from '../ecs/SpatialHash';
import { hasComponents, type World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import { sendTo } from '../map/Routes';
import { sideSees } from './FogSystem';
import { headsHome } from './Posts';
import { rooted } from './SpecialistSystem';
import { leavesAlone } from './Targeting';

export const CHASE_LEASH_RANGE = LEASH * TILE_SIZE;

/** Free to answer an attack: only somebody without orders is. Everyone on the way keeps to the enemies within its scan. */
const free = (world: World, eid: number): boolean => commandMode[eid] === CommandMode.Idle && targetEntity[eid] < 1 && hpCurrent[eid] > 0 && loadedInto[eid] === 0
  && moveSpeed[eid] > 0 && siegeMode[eid] === SiegeMode.Mobile && burrowed[eid] === 0 && !rooted(eid) && !casting(eid) && hasComponents(world, eid, MOVEMENT) && !headsHome(eid);

/**
 * What an enemy's hit sets off, be it from a weapon or a spell (ResponseFlags of CEffectDamage): the victim turns on the attacker or runs from it,
 * and friends nearby come to help. `attacker` is 0 when it is dead by now.
 */
export function answer(world: World, victim: number, attacker: number, map: MapData | undefined, gameTime: number): void {
  if (!map || attacker < 1 || hpCurrent[attacker] <= 0 || hpCurrent[victim] <= 0 || faction[attacker] === faction[victim]) return;
  if (free(world, victim) && workerState[victim] === WorkerState.Idle) {
    if (!FLEES.has(unitType[victim])) turnOn(world, victim, attacker, map);
    else flee(victim, attacker, map);
  }
  if (gameTime < nextHelpCall[victim]) return;
  nextHelpCall[victim] = gameTime + CALL_FOR_HELP_PERIOD;
  const radius = CALL_FOR_HELP_RADIUS * TILE_SIZE;
  for (const ally of spatialHash.queryRadius(posX[victim], posY[victim], radius)) {
    if (faction[ally] !== faction[victim] || FLEES.has(unitType[ally]) || !free(world, ally)) continue;
    if (Math.hypot(posX[ally] - posX[victim], posY[ally] - posY[victim]) <= radius && bodyGap(ally, attacker) <= CHASE_LEASH_RANGE) turnOn(world, ally, attacker, map);
  }
}

/** Return fire, even at one beyond its own scan, as long as somebody sees it. */
function turnOn(world: World, eid: number, attacker: number, map: MapData): void {
  if (atkDamage[eid] <= 0 || leavesAlone(eid, attacker) || !hasComponents(world, eid, ATTACK) || !sideSees(world, faction[eid], attacker, map) || unitType[eid] === UnitType.WidowMine || unitType[eid] === UnitType.Lurker) return;
  if ((isAir[attacker] === 1 ? canTargetAir[eid] : canTargetGround[eid]) === 1) targetEntity[eid] = attacker;
}

function flee(eid: number, attacker: number, map: MapData): void {
  const away = Math.atan2(posY[eid] - posY[attacker], posX[eid] - posX[attacker]);
  const inside = (value: number, tiles: number): number => Math.max(TILE_SIZE, Math.min((tiles - 1) * TILE_SIZE, value));
  if (sendTo(eid, inside(posX[eid] + Math.cos(away) * FLEE_RANGE * TILE_SIZE, map.cols), inside(posY[eid] + Math.sin(away) * FLEE_RANGE * TILE_SIZE, map.rows), map)) {
    commandMode[eid] = CommandMode.Move;
  }
}
