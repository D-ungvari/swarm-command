import { isEgg } from './Eggs';
import { ArmorClass, CommandMode, Faction, MORPH_DEFS, morphsFrom, TILE_SIZE, type MorphDef, type UnitType } from '../constants';
import { COCOONS, MORPH_REFUND } from '../data/cocoons';
import { UNIT_DEFS } from '../data/units';
import {
  abilityReadyAt, armorClass, atkDamage, atkLastTime, baseArmor, BUILDING, burrowed, canTargetAir, canTargetGround, cargoCount, commandMode, digState, faction, HEALTH, hpCurrent, hpMax, isAir,
  isDetector, mindHome, morphProgress, morphTarget, morphTimeTotal, movePathIndex, moveSpeed, POSITION, supplyCost, targetEntity, unitType, UNIT_TYPE, velX, velY,
} from '../ecs/components';
import { hasCompletedBuilding } from '../ecs/queries';
import { hasComponents, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import type { MapData } from '../map/MapData';
import type { CommandEffectRejectionReason } from '../simulation/Commands';
import { activateUnitOrder, issueSemanticOrder, unitOrders } from '../simulation/Orders';
import { cancelChannels } from '../simulation/OrderTransitions';
import type { PlayerResources } from '../types';
import { supplyLeft } from './ProductionQueue';
import { runQueuedOrder } from './QueuedOrders';
import { dressUnit } from './UnitForm';
import { callOff } from './weapons';

/**
 * Units that turn into others. It is the same unit all along: it keeps its number, and with it its place in the selection and in the control groups, its
 * followers and attackers and its kills. While `morphTarget` is set it is a cocoon with values of its own; `unitType` still says what went in.
 */

export const inCocoon = (eid: number): boolean => morphTarget[eid] > 0;

const DRIFTING = new Set<number>([CommandType.Move, CommandType.AttackMove, CommandType.Patrol, CommandType.Stop, CommandType.HoldPosition, CommandType.Cancel]);
/** What a cocoon answers to: those in the air can be sent about, those on the ground take a place to go to afterwards. */
export const cocoonAnswers = (eid: number, type: CommandType): boolean => (isAir[eid] === 1 ? DRIFTING.has(type) : type === CommandType.Cancel || type === CommandType.Move || type === CommandType.Stop);

/** Leaves out the cocoons that cannot follow this command. */
export function withoutCocoons(command: GameCommand): GameCommand {
  if (!command.units?.some((eid) => inCocoon(eid) && !cocoonAnswers(eid, command.type))) return command;
  return { ...command, units: command.units.filter((eid) => !inCocoon(eid) || cocoonAnswers(eid, command.type)) };
}

const setSupply = (eid: number, supply: number, res: PlayerResources | undefined): void => {
  if (res) res.supplyUsed += supply - supplyCost[eid];
  supplyCost[eid] = supply;
};

/** Whether there is supply for what the new form takes more than the old one. */
export function hasSupplyToMorph(world: World, eid: number, to: UnitType, res: PlayerResources): boolean {
  const more = UNIT_DEFS[to]!.supply - supplyCost[eid];
  return more <= 0 || more <= supplyLeft(world, faction[eid] as Faction, res);
}

const canMorph = (eid: number, def: MorphDef): boolean =>
  morphsFrom(def, unitType[eid]) && hpCurrent[eid] > 0 && !inCocoon(eid) && mindHome[eid] === 0 && cargoCount[eid] === 0 && burrowed[eid] === 0 && digState[eid] === 0;

/** Begin as many of the morphs as there is money and supply for. Says why, if it was not all of them. */
export function morphUnits(world: World, units: readonly number[], to: UnitType, resources: Record<number, PlayerResources>): CommandEffectRejectionReason | null {
  const def = MORPH_DEFS.find((candidate) => candidate.to === to);
  const able = def ? units.filter((eid) => canMorph(eid, def)) : [];
  const res = resources[faction[able[0]]];
  if (!def || able.length === 0 || !res) return 'invalid-state';
  if (!hasCompletedBuilding(world, faction[able[0]] as Faction, def.requires)) return 'missing-prerequisite';
  for (const eid of able) {
    if (res.minerals < def.minerals) return 'insufficient-minerals';
    if (res.gas < def.gas) return 'insufficient-gas';
    if (!hasSupplyToMorph(world, eid, to, res)) return 'insufficient-supply';
    res.minerals -= def.minerals;
    res.gas -= def.gas;
    spin(world, eid, def, res);
  }
  return null;
}

function spin(world: World, eid: number, def: MorphDef, res: PlayerResources): void {
  const cocoon = COCOONS[def.to]!;
  const share = hpCurrent[eid] / hpMax[eid];
  cancelChannels(world, eid);
  callOff(eid);
  unitOrders(world).clear(eid);
  commandMode[eid] = CommandMode.Idle;
  movePathIndex[eid] = targetEntity[eid] = -1;
  velX[eid] = velY[eid] = 0;
  morphTarget[eid] = def.to;
  morphProgress[eid] = morphTimeTotal[eid] = def.time;
  hpMax[eid] = cocoon.life;
  hpCurrent[eid] = cocoon.life * share;
  baseArmor[eid] = cocoon.armor;
  armorClass[eid] = ArmorClass.Biological | (cocoon.massive ? ArmorClass.Massive : 0);
  moveSpeed[eid] = cocoon.speed * TILE_SIZE;
  atkDamage[eid] = canTargetGround[eid] = canTargetAir[eid] = isDetector[eid] = 0;
  setSupply(eid, UNIT_DEFS[def.to]!.supply, res);
}

/** Out of the cocoon as `type`. Orders given to it in there are kept. */
function unwrap(eid: number, type: number, heals: boolean, res: PlayerResources | undefined): void {
  const share = hpCurrent[eid] / hpMax[eid];
  const supply = supplyCost[eid];
  morphTarget[eid] = morphProgress[eid] = morphTimeTotal[eid] = 0;
  dressUnit(eid, type, res?.upgrades);
  // `dressUnit` has set the supply, but the owner still pays for the cocoon
  const mine = supplyCost[eid];
  supplyCost[eid] = supply;
  setSupply(eid, mine, res);
  if (!heals) hpCurrent[eid] = hpMax[eid] * share;
  // Weapon and abilities are those of another unit
  atkLastTime[eid] = abilityReadyAt[eid] = 0;
}

/** Turn a cocoon back into what went in, for most of the price. */
export function cancelMorph(world: World, eid: number, resources: Record<number, PlayerResources>): boolean {
  // An egg is cancelled at its hatchery, by the number of its order
  if (!inCocoon(eid) || isEgg(eid) || hpCurrent[eid] <= 0 || hasComponents(world, eid, BUILDING)) return false;
  const def = MORPH_DEFS.find(({ to }) => to === morphTarget[eid])!;
  const res = resources[faction[eid]];
  if (res) {
    res.minerals += Math.floor(def.minerals * MORPH_REFUND);
    res.gas += Math.floor(def.gas * MORPH_REFUND);
  }
  unwrap(eid, unitType[eid], false, res);
  if (isAir[eid] === 0) unitOrders(world).clear(eid);
  return true;
}

/** Give the cocoons on the ground among `units` a place to go to once they are out, or a unit to follow. Returns the others. */
export function rallyCocoons(world: World, units: readonly number[], x: number, y: number, friend: number, append: boolean): number[] {
  return units.filter((eid) => {
    if (!inCocoon(eid) || isAir[eid] === 1) return true;
    issueSemanticOrder(world, eid, friend > 0 && friend !== eid ? 'Follow' : 'Move', x, y, append, friend > 0 && friend !== eid ? friend : null);
    return false;
  });
}

export function morphSystem(world: World, dt: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (morphTarget[eid] === 0 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
    morphProgress[eid] -= dt;
    if (morphProgress[eid] > 0) continue;
    const to = morphTarget[eid];
    unwrap(eid, to, COCOONS[to]?.heals ?? true, resources[faction[eid]]);
    if (isAir[eid] === 0 && unitOrders(world).count(eid) > 0 && !runQueuedOrder(world, eid, map, gameTime)) activateUnitOrder(world, eid, map);
  }
}
