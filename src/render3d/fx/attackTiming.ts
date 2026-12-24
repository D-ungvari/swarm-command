/** Pure rules of when and where a blow is seen to land. */

/** An attack counts as following the last one when it starts within this many periods of it. */
const CHAIN = 1.35;
/** A contact noticed later than this is not shown any more: the unit has just come into view. */
export const STALE = 0.2;

export function chainedAttack(start: number, previousStart: number, period: number): number {
  return previousStart > 0 && start - previousStart <= period * CHAIN ? 1 : 0;
}

/** Moment of a blow after its start, as the animators count it. Never quite 0. */
export function contactTime(damagePoint: number, period: number): number {
  return Math.max(0.001, Math.min(damagePoint, period * 0.7));
}

/** The simulation lands a blow on the tick nearest to its moment; whoever compares times with contactTime allows for half a tick. */
export const HALF_TICK = 1 / 120;

/** The rules hit at once with every weapon, so whatever flies has to be quick: seconds from muzzle to target at most. */
const LONGEST_STREAK = 0.066;
const LONGEST_LOB = 0.125;

export function flightTime(distance: number, speed: number, streak: boolean): number {
  return Math.max(0.03, Math.min(streak ? LONGEST_STREAK : LONGEST_LOB, speed > 0 ? distance / speed : 0));
}

/** How far a melee attacker of this size may be drawn away from where it stands. */
export function lungeLimit(radius: number): number {
  return Math.max(0.2, Math.min(0.45, 0.45 - (radius - 0.5) * 0.36));
}

const BACK = -0.1;

/** Tiles to shift towards the target at contact: what is missing between the weapon's tip and the target's surface. */
export function lungeFor(distanceToSurface: number, reach: number, radius: number): number {
  return Math.max(BACK, Math.min(lungeLimit(radius), distanceToSurface - reach));
}

/** Reach of a model that does not state its own. */
export function usualReach(radius: number): number { return radius * 1.25; }

/** Distance from the middle of a square of this half size to its edge in the direction (dx, dz). */
export function squareEdge(half: number, dx: number, dz: number): number {
  return half / Math.max(0.01, Math.max(Math.abs(dx), Math.abs(dz)));
}
