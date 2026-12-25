import { TILE_SIZE } from '../constants';
import { castTimes, FASTER } from '../data/castTimes';
import { faction, hpCurrent, loadedInto, posX, posY, unitType } from '../ecs/components';
import { entityRef, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import type { SimulationEventSink } from '../simulation/SimulationEvents';

/** A spell on its way. It goes on without its caster; a unit it was meant for is followed, and missed once that is dead or aboard something. */
export interface Projectile {
  readonly ability: number;
  readonly owner: number;
  readonly caster: EntityRef | null;
  readonly target: EntityRef | null;
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** Pixels per second of a match, and per second squared; 0 = top speed at once. */
  speed: number;
  readonly top: number;
  readonly acceleration: number;
  /** For what is thrown high or burns down a fuse: when it lands, whatever its way. 0 = when it gets there. */
  readonly at: number;
}

const flights = new WeakMap<World, Projectile[]>();

/** Let a spell fly. The view gets the usual projectile event unless the ability has a look of its own. */
export function launch(world: World, ability: number, caster: number, target: number, x: number, y: number, gameTime: number, events?: SimulationEventSink, at = 0): void {
  const missile = castTimes(ability).missile;
  const top = (missile?.speed ?? 0) * FASTER * TILE_SIZE;
  const acceleration = (missile?.acceleration ?? 0) * FASTER * FASTER * TILE_SIZE;
  let list = flights.get(world);
  if (!list) flights.set(world, list = []);
  list.push({
    ability, owner: faction[caster], caster: entityRef(world, caster), target: target > 0 ? entityRef(world, target) : null,
    x: posX[caster], y: posY[caster], toX: x, toY: y, speed: acceleration > 0 ? 0 : top, top, acceleration, at,
  });
  if (at > 0) return;
  // What speeds up on the way is shown at its average speed
  const way = Math.hypot(x - posX[caster], y - posY[caster]);
  const run = acceleration > 0 ? top ** 2 / (2 * acceleration) : 0;
  const shown = acceleration === 0 ? top : way < run ? Math.sqrt((way * acceleration) / 2) : way / (top / acceleration + (way - run) / top);
  events?.emit({ type: 'projectile', fromX: posX[caster], fromY: posY[caster], toX: x, toY: y, unitType: unitType[caster], speed: Math.max(1, shown), time: gameTime });
}

/** Everything in the air, for the rules and for whoever draws it. */
export const inFlight = (world: World): readonly Projectile[] => flights.get(world) ?? NONE;
const NONE: readonly Projectile[] = [];

/** Whether a spell of this kind is already on its way to a unit. */
export function meantFor(world: World, ability: number, target: number): boolean {
  return inFlight(world).some((one) => one.ability === ability && one.target?.id === target && one.target.generation === world.generation[target]);
}

/** The unit a spell follows, or 0 if it has none or lost it. */
export function followed(world: World, flight: Projectile): number {
  const eid = flight.target ? resolveEntityRef(world, flight.target) ?? 0 : 0;
  return eid > 0 && hpCurrent[eid] > 0 && loadedInto[eid] === 0 ? eid : 0;
}

export function moveProjectiles(world: World, dt: number, gameTime: number, land: (flight: Projectile, target: number) => void): void {
  const list = flights.get(world);
  if (!list) return;
  for (let i = 0; i < list.length; i++) {
    const flight = list[i];
    const target = followed(world, flight);
    if (target > 0) { flight.toX = posX[target]; flight.toY = posY[target]; }
    let there: boolean;
    if (flight.at > 0) there = gameTime + dt / 2 >= flight.at;
    else {
      if (flight.speed < flight.top) flight.speed = Math.min(flight.top, flight.speed + flight.acceleration * dt);
      const dx = flight.toX - flight.x;
      const dy = flight.toY - flight.y;
      const left = Math.hypot(dx, dy);
      const step = flight.speed * dt;
      there = left <= step;
      if (!there) { flight.x += (dx / left) * step; flight.y += (dy / left) * step; }
    }
    if (!there) continue;
    list.splice(i--, 1);
    land(flight, target);
  }
}
