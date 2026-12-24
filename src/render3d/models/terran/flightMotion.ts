import { clamp01, type AnimState } from '../../kit';

/**
 * What an aircraft carries over from one frame to the next. Animators only see the present state, so each craft is recognised by its
 * seed and the distance it has flown, as in tankMotion.ts.
 */
export interface Flight {
  seed: number;
  stride: number;
  time: number;
  speed: number;
  /** Lift engines: tilt towards the way it wants to go. They answer first. */
  lean: number; leanV: number;
  /** Body hanging in them: follows late and swings past. Positive is nose down. */
  pitch: number; pitchV: number;
  /** Positive lifts the left side (+X). */
  roll: number; rollV: number;
  /** Tail, arms and antennas trailing behind a turn. */
  trail: number; trailV: number;
  /** Rotor angles of the left and right side, and of a tail rotor. */
  spinL: number; spinR: number; spinT: number;
}

export interface Handling {
  /** Engine tilt and body pitch at full speed. */
  lean: number; pitch: number;
  /** Extra tilt and swing for each tile per second gained or lost. */
  leanKick: number; pitchKick: number;
  /** Bank for each radian per second of turning, standing still and at full speed. */
  bank: number; bankFast: number;
  /** Swing of the body: square of its natural rate, and damping. */
  stiff: number; damp: number;
  /** Rotor speed in radians per second. */
  rotor: number;
}

const HASH = 97;
const pool: Flight[] = Array.from({ length: HASH * 2 }, () => ({
  seed: -1, stride: 0, time: 0, speed: 0, lean: 0, leanV: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, trail: 0, trailV: 0, spinL: 0, spinR: 0, spinT: 0,
}));

const bankOf = (s: AnimState, h: Handling): number => Math.max(-0.55, Math.min(0.55, -s.turn * (h.bank + (h.bankFast - h.bank) * s.move)));

/** Call once per animator run. Steady flight and a standing hover look the same as without any memory. */
export function flight(s: AnimState, h: Handling): Flight {
  const bucket = (Math.round(s.seed * HASH) % HASH) * 2;
  const near = (f: Flight): boolean => f.seed === s.seed && Math.abs(f.stride - s.stride) < 1.5 && s.time >= f.time && s.time - f.time < 0.3;
  const first = pool[bucket];
  const second = pool[bucket + 1];
  const known = near(first) ? first : near(second) ? second : null;
  const f = known ?? (first.time <= second.time ? first : second);
  if (!known) {
    f.seed = s.seed; f.stride = s.stride; f.time = s.time;
    f.speed = s.move * 3.5;
    f.lean = h.lean * s.move; f.pitch = h.pitch * s.move; f.roll = bankOf(s, h); f.trail = -s.turn;
    f.leanV = f.pitchV = f.rollV = f.trailV = 0;
    f.spinL = (s.time * h.rotor) % 6.2832; f.spinR = -f.spinL; f.spinT = (s.time * 19) % 6.2832;
    return f;
  }
  const dt = s.time - f.time;
  if (dt < 1e-5) return f;
  const speed = f.speed + ((s.stride - f.stride) / dt - f.speed) * (1 - Math.exp(-dt * 13));
  const push = Math.max(-5, Math.min(5, speed - f.speed));
  f.speed = speed;
  f.stride = s.stride;
  f.time = s.time;
  f.leanV += push * h.leanKick;
  f.pitchV += push * h.pitchKick;
  const lean = h.lean * s.move;
  const pitch = h.pitch * s.move;
  const roll = bankOf(s, h);
  const steps = Math.min(16, Math.ceil(dt / 0.017));
  const k = dt / steps;
  for (let i = 0; i < steps; i++) {
    f.leanV += ((lean - f.lean) * 150 - f.leanV * 15) * k; f.lean += f.leanV * k;
    f.pitchV += ((pitch - f.pitch) * h.stiff - f.pitchV * h.damp) * k; f.pitch += f.pitchV * k;
    f.rollV += ((roll - f.roll) * h.stiff * 1.5 - f.rollV * h.damp * 1.3) * k; f.roll += f.rollV * k;
    f.trailV += ((-s.turn - f.trail) * 60 - f.trailV * 6) * k; f.trail += f.trailV * k;
  }
  // The side that has to climb round the turn works harder; both work to get going
  const effort = Math.min(3, Math.abs(push) * 14) + s.move * 2;
  f.spinL = (f.spinL + dt * (h.rotor + effort - s.turn * 0.8)) % 6.2832;
  f.spinR = (f.spinR - dt * (h.rotor + effort + s.turn * 0.8)) % 6.2832;
  f.spinT = (f.spinT + dt * (18 + s.turn * 2.5)) % 6.2832;
  return f;
}

/** Slow wander of something that is never quite still; two uneven waves, -1..1. */
export function wander(time: number, rate: number, phase: number): number {
  return Math.sin(time * rate + phase) * 0.62 + Math.sin(time * rate * 1.73 + phase * 2.3 + 1) * 0.38;
}

/** Flight path of a wreck `t` seconds after it broke: how much of the fall is behind it, 0..1, reaching the ground at `land`. */
export function plunge(t: number, land: number): number {
  const u = clamp01(t / land);
  return u * u * (0.75 + 0.25 * u);
}
