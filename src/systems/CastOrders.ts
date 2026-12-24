import { jammed } from './SpecialistSystem';
import {
  BLINDING_CLOUD_RANGE, CAUSTIC_SPRAY_RANGE, CommandMode, EMP_RANGE, KD8_RANGE, LOCKON_RANGE, NEURAL_PARASITE_RANGE, PARASITIC_BOMB_RANGE,
  ANTI_ARMOR, AUTO_TURRET, DEFENDER_ZONE, INTERFERENCE, SNIPE_RANGE, TILE_SIZE, TRANSFUSE_RANGE, VIPER_CONSUME_RANGE,
} from '../constants';
import { BUILDING, commandMode, hpCurrent, movePathIndex, posX, posY, renderWidth, velX, velY } from '../ecs/components';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { unitOrders } from '../simulation/Orders';

/** Reach in tiles. */
const CAST_RANGE: Partial<Record<CommandType, number>> = {
  [CommandType.Yamato]: 10,
  [CommandType.CorrosiveBile]: 9,
  [CommandType.KD8Charge]: KD8_RANGE,
  [CommandType.FungalGrowth]: 10,
  [CommandType.Abduct]: 9,
  [CommandType.EMP]: EMP_RANGE,
  [CommandType.BlindingCloud]: BLINDING_CLOUD_RANGE,
  [CommandType.ParasiticBomb]: PARASITIC_BOMB_RANGE,
  [CommandType.ViperConsume]: VIPER_CONSUME_RANGE,
  [CommandType.Snipe]: SNIPE_RANGE,
  [CommandType.Transfuse]: TRANSFUSE_RANGE,
  [CommandType.LockOn]: LOCKON_RANGE,
  [CommandType.CausticSpray]: CAUSTIC_SPRAY_RANGE,
  [CommandType.NeuralParasite]: NEURAL_PARASITE_RANGE,
  [CommandType.InjectLarva]: 1,
  [CommandType.PlantTumor]: 1,
  [CommandType.DefenderZone]: DEFENDER_ZONE.range,
  [CommandType.AutoTurret]: AUTO_TURRET.range,
  [CommandType.InterferenceMatrix]: INTERFERENCE.range,
  [CommandType.AntiArmorMissile]: ANTI_ARMOR.range,
  [CommandType.LoadTransport]: 1.2,
};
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
/** Shift-queued casts, per unit, waiting for its earlier orders to finish. */
const queuedByWorld = new WeakMap<World, Map<number, { command: GameCommand; target: EntityRef | null }[]>>();

/** The unit that has to close the distance: passengers walk to their transport, casters to their target. */
const moverOf = (command: GameCommand): number => (command.type === CommandType.LoadTransport ? command.data ?? command.targetEid ?? 0 : command.units?.[0] ?? 0);

function destination(world: World, command: GameCommand, target: EntityRef | null): { x: number; y: number; reach: number } | null {
  const range = CAST_RANGE[command.type]! * TILE_SIZE;
  if (target) {
    const eid = resolveEntityRef(world, target);
    if (eid === null || hpCurrent[eid] <= 0) return null;
    // Melee-range casts on a structure happen at its edge
    const body = hasComponents(world, eid, BUILDING) && range <= 2 * TILE_SIZE ? renderWidth[eid] / 2 : 0;
    return { x: posX[eid], y: posY[eid], reach: range + body };
  }
  return command.wx === undefined || command.wy === undefined ? null : { x: command.wx, y: command.wy, reach: range };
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
  let queued = queuedByWorld.get(world);
  if (!queued) queuedByWorld.set(world, queued = new Map());
  const waiting = queued;
  const busy = (eid: number): boolean => casts.has(eid) || waiting.has(eid) || unitOrders(world).count(eid) > 0;

  const out = commands.map((command) => {
    if (CAST_RANGE[command.type] === undefined || !command.units?.length) {
      // Any plain new order throws away what was queued behind the old one
      if (!command.shiftHeld) for (const eid of command.units ?? []) waiting.delete(eid);
      return command;
    }
    // A jammed caster cannot answer
    if (command.units.some((eid) => jammed(eid, gameTime))) command = { ...command, units: command.units.filter((eid) => !jammed(eid, gameTime)) };
    if (!command.units?.length) return command;
    const mover = moverOf(command);
    if (mover <= 0 || hasComponents(world, mover, BUILDING)) return command;
    // Several casters given one order keep the old rule: whoever is in range fires
    if (command.units.length > 1 && command.type !== CommandType.LoadTransport) return command;
    const targetId = command.type === CommandType.LoadTransport ? command.units[0] : command.targetEid;
    const target = targetId ? entityRef(world, targetId) : null;
    if (command.shiftHeld && busy(mover)) {
      waiting.set(mover, [...(waiting.get(mover) ?? []), { command, target }]);
      return { ...command, units: [], data: undefined, targetEid: undefined };
    }
    waiting.delete(mover);
    const at = destination(world, command, target);
    if (!at || Math.hypot(at.x - posX[mover], at.y - posY[mover]) <= at.reach) { pending.delete(mover); return command; }
    const orderToken = approach(world, mover, at, walk);
    if (orderToken === null) return command;
    pending.set(mover, { command, target, orderToken, repathAt: gameTime + REPATH_SECONDS });
    return { ...command, units: [], data: undefined, targetEid: undefined };
  });

  for (const [mover, cast] of pending) {
    if (hpCurrent[mover] <= 0 || unitOrders(world).active(mover)?.token !== cast.orderToken || commandMode[mover] !== CommandMode.Move) {
      // Arriving ends the walking order too; from there a last range check decides
      const at = hpCurrent[mover] > 0 && unitOrders(world).count(mover) === 0 && commandMode[mover] === CommandMode.Idle ? destination(world, cast.command, cast.target) : null;
      pending.delete(mover);
      if (at && Math.hypot(at.x - posX[mover], at.y - posY[mover]) <= at.reach + TILE_SIZE / 2) out.push(cast.command);
      continue;
    }
    const at = destination(world, cast.command, cast.target);
    if (!at) { pending.delete(mover); unitOrders(world).clear(mover); movePathIndex[mover] = -1; commandMode[mover] = CommandMode.Idle; continue; }
    if (Math.hypot(at.x - posX[mover], at.y - posY[mover]) <= at.reach) {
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
  for (const [mover, list] of waiting) {
    if (hpCurrent[mover] <= 0) { waiting.delete(mover); continue; }
    if (casts.has(mover) || unitOrders(world).count(mover) > 0) continue;
    const next = list.shift()!;
    if (list.length === 0) waiting.delete(mover);
    const at = destination(world, next.command, next.target);
    if (!at) continue;
    if (Math.hypot(at.x - posX[mover], at.y - posY[mover]) <= at.reach) { out.push(next.command); continue; }
    const orderToken = approach(world, mover, at, walk);
    if (orderToken !== null) casts.set(mover, { ...next, orderToken, repathAt: gameTime + REPATH_SECONDS });
  }
  return out;
}
