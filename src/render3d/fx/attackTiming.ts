import type { Delivery } from './weapons';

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

/** Seconds a Reaper takes to throw its charge, and until its hand lets go of it. */
export const THROW_TIME = 0.55;
export const CHARGE_THROW = 0.33;
/** Seconds until the mortar of a Ravager lets go of a bile. */
export const BILE_THROW = 0.14;

/** The simulation lands a blow on the tick nearest to its moment; whoever compares times with contactTime allows for half a tick. */
export const HALF_TICK = 1 / 120;

/** The rules hit at once with every weapon, so whatever flies has to be quick: seconds from muzzle to target at most. */
const LONGEST_STREAK = 0.066;
const LONGEST_LOB = 0.125;

export function flightTime(distance: number, speed: number, streak: boolean): number {
  return Math.max(0.03, Math.min(streak ? LONGEST_STREAK : LONGEST_LOB, speed > 0 ? distance / speed : 0));
}

/** Seconds in which flames and spines run the length of their reach. */
const SWEEP_TIME = 0.085;
/** A beam crosses any distance in this time. */
export const BEAM_TIME = 0.05;
/** The later rounds of a volley follow the first one within this time, for the rules count them all at once. */
const VOLLEY_SPREAD = 0.1;

/** Tiles per second of fire and spines on their way along the ground. */
export function frontSpeed(speed: number, reach: number): number { return Math.max(speed, reach / SWEEP_TIME); }

/** Seconds from the muzzle to a target this far away; so much earlier than its damage a shot leaves, if its windup is long enough. */
export function travelTime(delivery: Delivery, distance: number, speed: number, reach: number): number {
  switch (delivery) {
    case 'melee': case 'burst': case 'lash': return 0;
    case 'flame': case 'spines': return distance / frontSpeed(speed, reach);
    case 'laser': return BEAM_TIME;
    default: return flightTime(distance, speed, delivery === 'streak');
  }
}

/** Seconds between the rounds of a volley that may take `spread` seconds in all. */
export function volleyGap(gap: number, shots: number, spread = VOLLEY_SPREAD): number { return shots > 1 ? Math.min(gap, spread / (shots - 1)) : 0; }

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
