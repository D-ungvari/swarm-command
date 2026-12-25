import { CommandMode, ResourceType } from '../constants';
import { commandMode, hpCurrent, resourceType, UNIT_TYPE, WORKER, workerCarrying } from '../ecs/components';
import { entityRef, hasComponents, resolveEntityRef, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { unitOrders } from '../simulation/Orders';
import { addWorkerTask, carryingHome, mustWait, workerTasks, type WorkerTask } from './Construction';

/** Orders that with Shift wait for what a worker has to do. */
const QUEUEABLE: ReadonlySet<number> = new Set([CommandType.Move, CommandType.AttackMove, CommandType.Patrol, CommandType.HoldPosition, CommandType.ReturnCargo, CommandType.Repair]);
/** Orders that without Shift throw the list away. A new structure says so itself, once it is accepted. */
const REPLACING: ReadonlySet<number> = new Set([...QUEUEABLE, CommandType.Stop, CommandType.LoadTransport]);

/** Orders that come off a list, which they must not throw away. */
const released = new WeakSet<GameCommand>();

/**
 * Put a Shift order on the list of each worker that is not free for it, and drop the lists of those that get a new order.
 * Returns what is left to carry out now, or null when nothing is.
 */
export function takeTurn(world: World, command: GameCommand): GameCommand | null {
  const { units, type } = command;
  if (!units?.length || released.has(command)) return command;
  if (!command.shiftHeld) {
    if (REPLACING.has(type)) for (const eid of units) workerTasks(world).delete(eid);
    return command;
  }
  if (!QUEUEABLE.has(type)) return command;
  const free = units.filter((eid) => {
    if (!hasComponents(world, eid, WORKER) || !mustWait(world, eid)) return true;
    const target = command.targetEid !== undefined ? entityRef(world, command.targetEid) : null;
    addWorkerTask(world, eid, { kind: 'order', command: { ...command, units: [eid], shiftHeld: false }, target });
    return false;
  });
  if (free.length === units.length) return command;
  return free.length > 0 ? { ...command, units: free } : null;
}

/**
 * Hand every worker that has become free the next thing on its list. Structures are passed to `build`; orders come back to be carried out with those
 * of this step. A worker that has been given something new meanwhile (`ordered`) is left alone.
 */
export function releaseWorkerJobs(
  world: World, ordered: ReadonlySet<number>, build: (worker: number, task: WorkerTask & { kind: 'build' }) => void,
): GameCommand[] {
  const out: GameCommand[] = [];
  const tasks = workerTasks(world);
  for (const [worker, list] of tasks) {
    if (hpCurrent[worker] <= 0 || !hasComponents(world, worker, UNIT_TYPE)) { tasks.delete(worker); continue; }
    if (ordered.has(worker) || commandMode[worker] === CommandMode.Build || carryingHome(worker) || unitOrders(world).count(worker) > 0) continue;
    if (list[0]?.kind === 'return') list.shift();
    // Whatever else it has taken to by itself ends the list
    else if (commandMode[worker] !== CommandMode.Idle) { tasks.delete(worker); continue; }
    const next = list.shift();
    // A queued Return Cargo has its trip to make before what comes after it
    if (next?.kind === 'order' && next.command.type === CommandType.ReturnCargo && workerCarrying[worker] > 0 && list.length > 0) list.unshift({ kind: 'return' });
    if (list.length === 0) tasks.delete(worker);
    if (next?.kind === 'build') build(worker, next);
    else if (next?.kind === 'order') {
      const { command, target } = next;
      // Nothing to take home any more
      if (command.type === CommandType.ReturnCargo && workerCarrying[worker] <= 0) continue;
      const stale = target !== null && resolveEntityRef(world, target) === null;
      const gone = stale || (command.targetEid !== undefined && resourceType[command.targetEid] === ResourceType.Mineral && hpCurrent[command.targetEid] <= 0);
      const order: GameCommand = gone ? { ...command, targetEid: undefined } : { ...command };
      released.add(order);
      out.push(order);
    }
  }
  return out;
}
