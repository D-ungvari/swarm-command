import type { World } from '../ecs/world';
import type { GameCommand } from '../input/CommandQueue';

/** Orders the computer players gave since the last tick. They run through the same command code as the player's. */
const waiting = new WeakMap<World, GameCommand[]>();

export function giveOrder(world: World, command: GameCommand): void {
  const list = waiting.get(world);
  const order = { ...command, computer: true };
  if (list) list.push(order); else waiting.set(world, [order]);
}

export function takeOrders(world: World): readonly GameCommand[] {
  const list = waiting.get(world);
  if (!list || list.length === 0) return [];
  waiting.delete(world);
  return list;
}
