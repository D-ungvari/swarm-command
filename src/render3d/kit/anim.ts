/** Small motion helpers shared by the animators. */
import type { AnimState } from './model';

export const TAU = Math.PI * 2;

export function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function smooth(t: number): number { const x = clamp01(t); return x * x * (3 - 2 * x); }

/** 1 at the moment of an attack, easing back to 0 after `duration` seconds. Recoil, muzzle climb. */
export function kick(sinceAttack: number, duration: number): number {
  return sinceAttack < duration ? (1 - sinceAttack / duration) ** 2 : 0;
}

/** Old: peaks when the attack begins, not when it lands. Use coil and blow. 0 -> 1 -> 0 swing; `windup` before and `recover` after, for melee. */
export function strike(sinceAttack: number, period: number, windup: number, recover: number): number {
  if (sinceAttack < recover) return 1 - smooth(sinceAttack / recover);
  const until = period - sinceAttack;
  if (until > 0 && until < windup) return smooth(1 - until / windup) * 0.6;
  return 0;
}

/** Two-segment leg solver: hip and knee pitch that put the foot `reach` ahead and `lift` up. */
export function stepCycle(phase: number, stance = 0.6): { swing: number; lift: number } {
  const t = phase - Math.floor(phase);
  if (t < stance) return { swing: 1 - (t / stance) * 2, lift: 0 };
  const u = (t - stance) / (1 - stance);
  return { swing: -1 + smooth(u) * 2, lift: Math.sin(u * Math.PI) };
}

type Attack = Pick<AnimState, 'sinceAttack' | 'attackPeriod' | 'contactAt' | 'chained' | 'combat'>;
type Turnable = { rx: number };

/** A melee weapon rests this long where it landed. Meant to be felt, not seen. */
export const HOLD = 0.03;
/** Share of the time before contact spent drawing back; the rest is the swing itself. */
const DRAW = 0.45;
const contactOf = (s: Attack): number => Math.max(0.04, Math.min(s.contactAt, s.attackPeriod * 0.7));

/** 0..1: drawn back for a blow. Starts `lead` seconds before the next attack is due, peaks early in the attack, gone at contact. */
export function coil(s: Attack, lead = 0.14): number {
  const contact = contactOf(s);
  const t = s.sinceAttack;
  if (t < contact) {
    const drawn = contact * DRAW;
    return (t < drawn ? lerp(0.6 * s.chained, 1, smooth(t / drawn)) : 1 - ((t - drawn) / (contact - drawn)) ** 2) * s.combat;
  }
  const until = s.attackPeriod - t;
  if (until > lead) return 0;
  // Out of reach by the time it is due: ease back instead of freezing
  return 0.6 * (until > 0 ? smooth(1 - until / lead) : 1 - smooth(-until / 0.2)) * s.combat;
}

/** 0..1: the blow. Accelerates to exactly 1 at contact, rests there for a moment, then recovers in time for the next one. */
export function blow(s: Attack, recover = 0.25): number {
  const contact = contactOf(s);
  const t = s.sinceAttack;
  const drawn = contact * DRAW;
  if (t < drawn) return 0;
  if (t < contact) return ((t - drawn) / (contact - drawn)) ** 2 * s.combat;
  const back = Math.max(0.06, Math.min(recover, s.attackPeriod - contact - HOLD));
  return (1 - smooth((t - contact - HOLD) / back)) * s.combat;
}

/** Recoil of a shot: 1 when it leaves the muzzle, easing to 0 after `duration` seconds. */
export function recoil(s: Attack, duration: number): number {
  const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  return t < 0 ? 0 : kick(t, duration);
}

/**
 * Tiles a foot is ahead of its resting place. While planted it moves back exactly as fast as the body moves forward, so it stays where
 * it stands. `length` is the ground covered in one full cycle, `offset` 0..1 the foot's place in the gait, `stance` the planted share.
 */
export function footAhead(stride: number, length: number, offset: number, stance = 0.6): number {
  const c = stride / length + offset;
  const t = c - Math.floor(c);
  const half = (length * stance) / 2;
  if (t < stance) return half - t * length;
  return -half + smooth((t - stance) / (1 - stance)) * 2 * half;
}

/** 0..1: height of the same foot in its swing, 0 while planted. */
export function footLift(stride: number, length: number, offset: number, stance = 0.6): number {
  const c = stride / length + offset;
  const t = c - Math.floor(c);
  return t < stance ? 0 : Math.sin(((t - stance) / (1 - stance)) * Math.PI);
}

const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/**
 * Bends a two-part leg so that its foot stands `ahead` and `up` tiles from where it rests. `knee` and `foot` are [y, z] from the hip in
 * the rest pose; the knee keeps bending to the side it rests on. Only `rx` is set, so take out what the body itself does: pass
 * `up - body.y`, and subtract the body's own pitch from `upper.rx`.
 */
export function stepLeg(upper: Turnable, lower: Turnable, knee: readonly [number, number], foot: readonly [number, number], ahead: number, up: number): void {
  const [ky, kz] = knee;
  const [fy, fz] = foot;
  const thigh = Math.hypot(ky, kz);
  const shin = Math.hypot(fy - ky, fz - kz);
  const kneeAngle = Math.atan2(kz, ky);
  const side = wrap(kneeAngle - Math.atan2(fz, fy)) < 0 ? -1 : 1;
  const y = fy + up;
  const z = fz + ahead;
  const reach = Math.max(Math.abs(thigh - shin) + 1e-4, Math.min(thigh + shin - 1e-4, Math.hypot(y, z)));
  const cos = (thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach);
  const bent = Math.atan2(z, y) + side * Math.acos(Math.max(-1, Math.min(1, cos)));
  const scale = reach / Math.max(1e-4, Math.hypot(y, z));
  const lowerAngle = Math.atan2(z * scale - Math.sin(bent) * thigh, y * scale - Math.cos(bent) * thigh);
  upper.rx = wrap(bent - kneeAngle);
  lower.rx = wrap(lowerAngle - Math.atan2(fz - kz, fy - ky) - upper.rx);
}
