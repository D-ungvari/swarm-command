import { changingForm, jammed } from './SpecialistSystem';
import { CommandMode, TILE_SIZE } from '../constants';
import { castTimes, TRANSIENT } from '../data/castTimes';
import { BUILDING, castAbility, castStage, commandMode, hpCurrent, movePathIndex, posX, posY, setPath, velX, velY } from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { casting, CastStage } from '../ecs/casting';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { unitOrders } from '../simulation/Orders';
import { CAST_RANGE, castRange } from './castRanges';
import { briefly, readyAt } from './CasterChoice';
import { breakOff } from './CastSystem';
import { canBoard } from './CargoSystem';

const REPATH_SECONDS = 0.4;

interface PendingCast {
  command: GameCommand;
  target: EntityRef | null;
  /** The approach order; anything newer cancels the cast. */
  orderToken: string;
  repathAt: number;
}

type Walk = (eid: number, x: number, y: number) => void;

const pendingByWorld = new WeakMap<World, Map<number, PendingCast>>();
/** Transports on their way to meet a passenger, with the order that sends them. */
const ferriesByWorld = new WeakMap<World, Map<number, string>>();
/** Shift-queued casts, per unit, waiting for its earlier orders to finish. */
const queuedByWorld = new WeakMap<World, Map<number, { command: GameCommand; target: EntityRef | null }[]>>();

/** Orders given to a unit whose cast they cannot interrupt, or with Shift behind one. They follow one by one when it is free. */
const heldByWorld = new WeakMap<World, Map<number, { command: GameCommand; target: EntityRef | null }[]>>();

/** The unit that has to close the distance: passengers walk to their transport, casters to their target. */
const moverOf = (command: GameCommand): number => (command.type === CommandType.LoadTransport ? command.data ?? command.targetEid ?? 0 : command.units?.[0] ?? 0);

/** Where the cast has to happen, or null once its target is gone. */
function destination(world: World, command: GameCommand, target: EntityRef | null): { x: number; y: number; eid: number } | null {
  if (target) {
    const eid = resolveEntityRef(world, target);
    return eid === null || hpCurrent[eid] <= 0 ? null : { x: posX[eid], y: posY[eid], eid };
  }
  return command.wx === undefined || command.wy === undefined ? null : { x: command.wx, y: command.wy, eid: 0 };
}

/** Reach runs edge to edge against a target, as weapons do; a spot on the ground counts from the middle. */
function inReach(type: CommandType, mover: number, at: { x: number; y: number; eid: number }, slack = 0): boolean {
  const gap = at.eid > 0 ? bodyGap(mover, at.eid) : Math.hypot(at.x - posX[mover], at.y - posY[mover]);
  return gap <= castRange(type, mover) * TILE_SIZE + slack;
}

/** Whether a unit is casting, or has a cast on its way: walking up to it, or queued behind other orders. */
export function hasCastOrder(world: World, eid: number): boolean {
  return casting(eid) || onItsWay(world, eid);
}

function onItsWay(world: World, eid: number): boolean {
  return pendingByWorld.get(world)?.has(eid) === true || queuedByWorld.get(world)?.has(eid) === true;
}

/** Drop every cast that waits for this unit, held back, queued or walked up to. */
export function forgetCasts(world: World, eid: number): void {
  for (const waiting of [pendingByWorld, queuedByWorld, heldByWorld]) waiting.get(world)?.delete(eid);
}

/** Casts that a unit has been told to do and has not begun: walking up to one, or with others behind it. */
export function castsAhead(world: World, eid: number): CommandType[] {
  const list: CommandType[] = [];
  const walking = pendingByWorld.get(world)?.get(eid);
  if (walking) list.push(walking.command.type);
  for (const waits of [queuedByWorld, heldByWorld]) for (const { command } of waits.get(world)?.get(eid) ?? []) if (CAST_RANGE[command.type] !== undefined) list.push(command.type);
  return list;
}

/** A queued cast sits out a cooldown of a moment, such as that between two transfusions, instead of coming to nothing. */
const catchesBreath = (eid: number, { type }: GameCommand, gameTime: number): boolean => castTimes(type).cooldown !== undefined && briefly(type) && readyAt(eid, type) > gameTime;

/** Casts still waiting for their caster to get there, for tools that look for stuck units. */
export function pendingCast(world: World, eid: number): CommandType | undefined {
  return pendingByWorld.get(world)?.get(eid)?.command.type;
}

/** Taking another shape, or going into the ground and out of it. With Shift they wait for what comes before them. */
const FORM_CHANGES: ReadonlySet<CommandType> = new Set([CommandType.SiegeToggle, CommandType.Burrow, CommandType.BanelingBurrow, CommandType.RoachBurrow, CommandType.FighterMode]);
/** The computer looks again by itself and gives its orders anew. */
const waitsForForm = (eid: number, command: GameCommand): boolean => command.computer !== true && changingForm(eid);

/** Whether an order has to wait for the cast of this unit. The computer lets its own preparations finish. */
function mustWait(eid: number, command: GameCommand): boolean {
  const { firm, firmFinish } = castTimes(castAbility[eid]);
  return firm === true || (firmFinish === true && castStage[eid] === CastStage.Finish) || (command.computer === true && castStage[eid] === CastStage.Prepare);
}

/**
 * Orders to units that are casting: some casts nothing can interrupt, and then the order waits, as every order with Shift does; the others are broken off by it.
 * Neither can anything interrupt a change of shape.
 * Stop is the Cancel button of what can be cancelled. Returns the commands to run now, in place, followed by those whose wait is over.
 */
export function holdOrders(world: World, commands: readonly GameCommand[], gameTime: number): GameCommand[] {
  let held = heldByWorld.get(world);
  if (!held) heldByWorld.set(world, held = new Map());
  const waiting = held;
  /** Units told to cast in this very step. */
  let told = null as Set<number> | null;
  const out = commands.map((command) => {
    if (!command.units?.length || TRANSIENT.has(command.type)) return command;
    if (command.type === CommandType.LoadTransport) {
      // An order to the passenger rather than to its transport
      const passenger = moverOf(command);
      if (passenger <= 0 || !casting(passenger) || !mustWait(passenger, command)) { if (passenger > 0) breakOff(world, passenger, gameTime); return command; }
      waiting.set(passenger, [{ command, target: null }]);
      return { ...command, units: [], data: undefined, targetEid: undefined };
    }
    let kept: number[] | null = null;
    for (const eid of command.units) {
      const behind = command.shiftHeld === true && (casting(eid) || waitsForForm(eid, command) || told?.has(eid) === true || waiting.has(eid)
        || (FORM_CHANGES.has(command.type) && command.computer !== true && unitOrders(world).count(eid) > 0) || (CAST_RANGE[command.type] === undefined && onItsWay(world, eid)));
      if (casting(eid) && !behind) {
        if (command.type === CommandType.Stop && castTimes(castAbility[eid]).cancelable) breakOff(world, eid, gameTime);
        if (!casting(eid) || !mustWait(eid, command)) { breakOff(world, eid, gameTime); waiting.delete(eid); continue; }
      } else if (!behind && !waitsForForm(eid, command)) {
        waiting.delete(eid);
        if (CAST_RANGE[command.type] !== undefined || command.type === CommandType.TacticalJump) (told ??= new Set()).add(eid);
        continue;
      }
      const item = { command: { ...command, units: [eid] }, target: command.targetEid ? entityRef(world, command.targetEid) : null };
      waiting.set(eid, command.shiftHeld ? [...(waiting.get(eid) ?? []), item] : [item]);
      kept ??= [...command.units];
      kept.splice(kept.indexOf(eid), 1);
    }
    if (kept === null) return command;
    return kept.length > 0 ? { ...command, units: kept } : { ...command, units: [], data: undefined, targetEid: undefined };
  });
  for (const [eid, list] of waiting) {
    if (hpCurrent[eid] <= 0) { waiting.delete(eid); continue; }
    if (casting(eid) || changingForm(eid) || told?.has(eid) === true || onItsWay(world, eid)) continue;
    if (FORM_CHANGES.has(list[0].command.type) && unitOrders(world).count(eid) > 0) continue;
    if (catchesBreath(eid, list[0].command, gameTime)) continue;
    const { command, target } = list.shift()!;
    if (list.length === 0) waiting.delete(eid);
    // Whoever it was aimed at may be gone by now, and the number belong to another
    const gone = target !== null && resolveEntityRef(world, target) === null;
    if (gone && CAST_RANGE[command.type] !== undefined) continue;
    out.push(gone ? { ...command, targetEid: 0 } : command);
  }
  return out;
}

function approach(world: World, eid: number, at: { x: number; y: number }, walk: Walk): string | null {
  walk(eid, at.x, at.y);
  return unitOrders(world).active(eid)?.token ?? null;
}

/**
 * Turn casts on something out of reach into "walk up, then cast".
 * Returns the commands to run this tick; diverted ones stay in place with no actors so results still line up.
 */
export function resolveCastRange(world: World, commands: readonly GameCommand[], gameTime: number, walk: Walk): GameCommand[] {
  let pending = pendingByWorld.get(world);
  if (!pending) pendingByWorld.set(world, pending = new Map());
  const casts = pending;
  let ferries = ferriesByWorld.get(world);
  if (!ferries) ferriesByWorld.set(world, ferries = new Map());
  const flying = ferries;
  let queued = queuedByWorld.get(world);
  if (!queued) queuedByWorld.set(world, queued = new Map());
  const waiting = queued;
  const busy = (eid: number): boolean => casting(eid) || casts.has(eid) || waiting.has(eid) || unitOrders(world).count(eid) > 0;

  const out = commands.map((command) => {
    if (CAST_RANGE[command.type] === undefined || !command.units?.length) {
      // Any plain new order throws away what was queued behind the old one
      if (!command.shiftHeld && !TRANSIENT.has(command.type)) for (const eid of command.units ?? []) waiting.delete(eid);
      return command;
    }
    // A jammed caster cannot answer
    if (command.units.some((eid) => jammed(eid, gameTime))) command = { ...command, units: command.units.filter((eid) => !jammed(eid, gameTime)) };
    if (!command.units?.length) return command;
    const mover = moverOf(command);
    // A dug-in mine cannot walk up to anybody
    if (mover <= 0 || hasComponents(world, mover, BUILDING) || command.type === CommandType.MineAttack) return command;
    const targetId = command.type === CommandType.LoadTransport ? command.units[0] : command.targetEid;
    const target = targetId ? entityRef(world, targetId) : null;
    if (command.shiftHeld && busy(mover)) {
      waiting.set(mover, [...(waiting.get(mover) ?? []), { command, target }]);
      return { ...command, units: [], data: undefined, targetEid: undefined };
    }
    waiting.delete(mover);
    const at = destination(world, command, target);
    if (!at || inReach(command.type, mover, at)) { pending.delete(mover); return command; }
    // A transport that can fly comes to meet whoever it is to take aboard
    const transport = command.type === CommandType.LoadTransport ? command.units[0] : 0;
    if (transport > 0 && !command.shiftHeld && !hasComponents(world, transport, BUILDING) && canBoard(world, transport, mover)) {
      walk(transport, posX[mover], posY[mover]);
      const token = unitOrders(world).active(transport)?.token;
      if (token !== undefined) flying.set(transport, token);
    }
    const orderToken = approach(world, mover, at, walk);
    // Out of reach and unable to walk there: nothing comes of it
    if (orderToken !== null) pending.set(mover, { command, target, orderToken, repathAt: gameTime + REPATH_SECONDS });
    return { ...command, units: [], data: undefined, targetEid: undefined };
  });

  for (const [mover, cast] of pending) {
    if (hpCurrent[mover] <= 0 || unitOrders(world).active(mover)?.token !== cast.orderToken || commandMode[mover] !== CommandMode.Move) {
      // Arriving ends the walking order too; from there a last range check decides
      const at = hpCurrent[mover] > 0 && unitOrders(world).count(mover) === 0 && commandMode[mover] === CommandMode.Idle ? destination(world, cast.command, cast.target) : null;
      pending.delete(mover);
      if (at && inReach(cast.command.type, mover, at, TILE_SIZE / 2)) out.push(cast.command);
      continue;
    }
    const at = destination(world, cast.command, cast.target);
    if (!at) { pending.delete(mover); unitOrders(world).clear(mover); movePathIndex[mover] = -1; commandMode[mover] = CommandMode.Idle; continue; }
    if (inReach(cast.command.type, mover, at)) {
      pending.delete(mover);
      unitOrders(world).clear(mover);
      movePathIndex[mover] = -1;
      velX[mover] = velY[mover] = 0;
      commandMode[mover] = CommandMode.Idle;
      out.push(cast.command);
    } else if (cast.target && gameTime >= cast.repathAt) {
      const orderToken = approach(world, mover, at, walk);
      if (orderToken === null) pending.delete(mover); else { cast.orderToken = orderToken; cast.repathAt = gameTime + REPATH_SECONDS; }
    }
  }
  // Nobody left to meet: it stops where it is, unless it has been told something else meanwhile
  for (const [transport, token] of flying) {
    const same = hpCurrent[transport] > 0 && unitOrders(world).active(transport)?.token === token;
    if (same && [...casts.values()].some(({ command }) => command.type === CommandType.LoadTransport && command.units?.[0] === transport)) continue;
    flying.delete(transport);
    if (!same) continue;
    // It has arrived where it stands, and so what is queued behind the meeting comes next
    setPath(transport, [[posX[transport], posY[transport]]]);
    velX[transport] = velY[transport] = 0;
  }
  for (const [mover, list] of waiting) {
    if (hpCurrent[mover] <= 0) { waiting.delete(mover); continue; }
    if (casting(mover) || casts.has(mover) || unitOrders(world).count(mover) > 0 || catchesBreath(mover, list[0].command, gameTime)) continue;
    // A cast let go in this very step has not begun yet: a second one beside it would take its place
    if (out.some((command) => CAST_RANGE[command.type] !== undefined && command.units?.length && moverOf(command) === mover)) continue;
    const next = list.shift()!;
    if (list.length === 0) waiting.delete(mover);
    const at = destination(world, next.command, next.target);
    if (!at) continue;
    if (inReach(next.command.type, mover, at)) { out.push(next.command); continue; }
    const orderToken = approach(world, mover, at, walk);
    if (orderToken !== null) casts.set(mover, { ...next, orderToken, repathAt: gameTime + REPATH_SECONDS });
  }
  return out;
}
