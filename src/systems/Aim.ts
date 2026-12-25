import { healable } from './AbilitySystem';
import { ArmorClass, BuildState, isHatchType, TILE_SIZE, UnitType } from '../constants';
import {
  armorClass, BUILDING, buildingType, buildState, cargoCount, castAbility, castTarget, draggedBy, faction, HEALTH, hpCurrent, hpMax, isAir, loadedInto, POSITION, posX, posY, UNIT_TYPE, unitType,
} from '../ecs/components';
import { findEnemyAt, findFriendlyAt, findFriendlyBuildingAt } from '../ecs/queries';
import { hasComponents, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import { isMemory } from './Memory';
import { canTakeExtraSupplies } from './OrbitalSystem';
import { repairable } from './QueuedOrders';
import { canJam } from './SpecialistSystem';

/**
 * What an ability may be aimed at, with the words that StarCraft II itself has for a wrong target (the "e_cmd..." and "Error/..." lines of its GameStrings.txt).
 * The rules in CommandSystem decide again when the spell goes off; this is what the player hears at the click.
 */
type Check = readonly [fits: (world: World, eid: number) => boolean, message: string];
interface Aim { readonly own: boolean; readonly checks: readonly Check[] }

const structure = (world: World, eid: number): boolean => hasComponents(world, eid, BUILDING);
const noStructure: Check = [(world, eid) => !structure(world, eid), "Can't target structures"];
const onlyStructure: Check = [structure, 'Must target structures'];

/** An Infestor has its tentacle on the way to this unit or holds it already. */
export function mindSought(world: World, eid: number): boolean {
  for (let other = 1; other < world.nextEid; other++) if (castAbility[other] === CommandType.NeuralParasite && castTarget[other] === eid) return true;
  return false;
}

const AIMS: Partial<Record<CommandType, Aim>> = {
  [CommandType.Yamato]: { own: false, checks: [] },
  [CommandType.Snipe]: { own: false, checks: [noStructure, [(_, eid) => (armorClass[eid] & ArmorClass.Biological) !== 0, 'Must target biological units']] },
  [CommandType.Abduct]: { own: false, checks: [
    noStructure, [(_, eid) => unitType[eid] !== UnitType.Ultralisk, "Can't target Frenzied units"],
    [(_, eid) => castAbility[eid] !== CommandType.TacticalJump, "Can't target a Tactical Jumping unit"], [(_, eid) => draggedBy[eid] < 1, 'Target already being abducted'],
  ] },
  [CommandType.ParasiticBomb]: { own: false, checks: [noStructure, [(_, eid) => isAir[eid] === 1, 'Must target air units']] },
  [CommandType.NeuralParasite]: { own: false, checks: [
    noStructure, [(_, eid) => unitType[eid] !== UnitType.Ultralisk, "Can't target Frenzied units"], [(_, eid) => cargoCount[eid] === 0, "Can't do that while occupied"],
    [(world, eid) => !mindSought(world, eid), "Can't be targeted by multiple units"],
  ] },
  [CommandType.LockOn]: { own: false, checks: [] },
  [CommandType.MineAttack]: { own: false, checks: [noStructure] },
  [CommandType.Heal]: { own: true, checks: [noStructure, [(_, eid) => healable(eid), 'Must target biological units'], [(_, eid) => hpCurrent[eid] < hpMax[eid], 'Target already at full Life']] },
  [CommandType.InterferenceMatrix]: { own: false, checks: [noStructure, [canJam, 'Must target a Mechanical or Psionic unit']] },
  [CommandType.CausticSpray]: { own: false, checks: [onlyStructure] },
  [CommandType.ViperConsume]: { own: true, checks: [onlyStructure, [(_, eid) => buildState[eid] === BuildState.Complete, "Can't target units under construction"]] },
  [CommandType.Transfuse]: { own: true, checks: [[(_, eid) => hpCurrent[eid] < hpMax[eid], 'Target already at full Life']] },
  [CommandType.Repair]: { own: true, checks: [
    [(world, eid) => !structure(world, eid) || buildState[eid] === BuildState.Complete, "Can't target units under construction"],
    [(world, eid) => repairable(world, eid, faction[eid]), 'Must target a damaged mechanical unit'],
  ] },
  [CommandType.InjectLarva]: { own: true, checks: [[(world, eid) => structure(world, eid) && isHatchType(buildingType[eid]) && buildState[eid] === BuildState.Complete, 'Must target a Hatchery, Lair, or Hive']] },
  [CommandType.ExtraSupplies]: { own: true, checks: [[(world, eid) => canTakeExtraSupplies(world, eid, faction[eid]), 'Must target a friendly Supply Depot without Extra Supplies']] },
};

/** Whether an ability wants a unit or structure under the cursor. */
export const needsTarget = (ability: CommandType): boolean => AIMS[ability] !== undefined;

/** Why an ability cannot be used on this, in the game's words, or null if it can. `eid` is 0 for bare ground. */
export function wrongTarget(world: World, ability: CommandType, owner: number, eid: number): string | null {
  const aim = AIMS[ability];
  if (!aim) return null;
  if (isMemory(eid)) return 'Must target visible unit';
  if (eid <= 0 || !hasComponents(world, eid, POSITION | HEALTH) || hpCurrent[eid] <= 0 || loadedInto[eid] > 0) return 'Must target unit';
  if (!hasComponents(world, eid, BUILDING) && !hasComponents(world, eid, UNIT_TYPE)) return "Can't target that unit";
  if (aim.own && faction[eid] !== owner) return 'Must target your own units';
  if (!aim.own && faction[eid] === owner) return "Can't target your own units";
  if (faction[eid] === 0) return "Can't target neutral units";
  return aim.checks.find(([fits]) => !fits(world, eid))?.[1] ?? null;
}

/** Tiles that a click may miss the middle of a hatchery by: on the minimap it is only a few pixels wide. */
const HATCHERY_REACH = 5;

function hatcheryBeside(world: World, owner: number, x: number, y: number): number {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (isHatchType(buildingType[eid]) && faction[eid] === owner && hpCurrent[eid] > 0 && Math.hypot(posX[eid] - x, posY[eid] - y) <= HATCHERY_REACH * TILE_SIZE && wrongTarget(world, CommandType.InjectLarva, owner, eid) === null) return eid;
  }
  return 0;
}

/**
 * The same for a click: `picked` is what was drawn under the cursor, but anything close to the point that suits will do, as the rules see it.
 * `other` finds what else lies there, for the reason.
 */
export function wrongAim(world: World, ability: CommandType, owner: number, picked: number, x: number, y: number, other: () => number): string | null {
  const aim = AIMS[ability];
  if (!aim) return null;
  const near = aim.own ? [picked, findFriendlyAt(world, x, y, owner), findFriendlyBuildingAt(world, x, y, owner)] : [picked, findEnemyAt(world, x, y, owner)];
  if (ability === CommandType.InjectLarva) near.push(hatcheryBeside(world, owner, x, y));
  let reason: string | null = null;
  for (const eid of near) {
    if (eid <= 0) continue;
    const why = wrongTarget(world, ability, owner, eid);
    if (why === null) return null;
    reason ??= why;
  }
  return reason ?? wrongTarget(world, ability, owner, other());
}
