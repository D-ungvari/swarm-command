import { clamp01, type AnimState } from '../../kit';

/**
 * What a heavy flyer carries over from one frame to the next: real speed, springs for hull and engine pods, fan revolutions and the
 * healing arm. Animators only see the present state, so each ship is recognised by its seed and the distance it has flown.
 */
export interface Flight {
  seed: number;
  stride: number;
  time: number;
  combat: number;
  alt: number;
  /** Speed as a share of the unboosted top speed. */
  speed: number;
  pitch: number; pitchV: number;
  roll: number; rollV: number;
  lift: number; liftV: number;
  /** Pod angles: -PI/2 stands upright, 0 points ahead. */
  left: number; leftV: number;
  right: number; rightV: number;
  /** Tail swings after the hull. */
  tail: number; tailV: number;
  turn: number;
  thrust: number;
  /** Fan angle in radians. */
  fan: number;
  /** Afterburner 0..1, and the flare as it lights. */
  boost: number;
  flare: number;
  /** Healing arm: 0 folded, 1 reaching out. */
  arm: number;
}

const HASH = 97;
const POOL = 3;
const pool: Flight[] = Array.from({ length: HASH * POOL }, () => ({
  seed: -1, stride: 0, time: 0, combat: 0, alt: 0, speed: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, lift: 0, liftV: 0, left: 0, leftV: 0, right: 0, rightV: 0,
  tail: 0, tailV: 0, turn: 0, thrust: 0, fan: 0, boost: 0, flare: 0, arm: 0,
}));

const HOVER = -1.18;
const CRUISE = -0.05;
/** Only the afterburner flies faster than this share of the top speed. */
const BOOSTED = 1.22;

const podRest = (speed: number): number => {
  const c = clamp01(speed);
  return HOVER + (CRUISE - HOVER) * c * c * (3 - 2 * c);
};
const lean = (turn: number, speed: number): number => Math.max(-0.42, Math.min(0.42, -turn * (0.05 + 0.075 * clamp01(speed))));
const scissor = (turn: number): number => Math.max(-0.3, Math.min(0.3, turn * 0.1));

/** Ship as it would be after flying like this for a while. */
function settle(f: Flight, s: AnimState): void {
  f.seed = s.seed; f.stride = s.stride; f.time = s.time; f.combat = s.combat; f.alt = s.alt;
  f.boost = s.alt;
  f.speed = s.move * (1 + s.alt * 0.7);
  f.pitch = pitchRest(f);
  f.roll = lean(s.turn, f.speed);
  f.left = podRest(f.speed) - scissor(s.turn);
  f.right = podRest(f.speed) + scissor(s.turn);
  f.turn = s.turn;
  f.thrust = thrustRest(f);
  f.fan = s.time * 17;
  f.arm = s.combat;
  f.pitchV = f.rollV = f.lift = f.liftV = f.leftV = f.rightV = f.tail = f.tailV = f.flare = 0;
}

function pitchRest(f: Flight): number { return clamp01(f.speed) * 0.075 + f.boost * 0.07; }
function thrustRest(f: Flight): number { return 0.3 + clamp01(f.speed) * 0.4 + f.boost * 0.5; }

/** Is this the same ship a frame later? The blends of the renderer never jump, so a jump tells another ship. */
function follows(f: Flight, s: AnimState): boolean {
  const dt = s.time - f.time;
  return f.seed === s.seed && dt >= 0 && dt < 0.3 && Math.abs(f.stride - s.stride) < 0.3 + dt * 12
    && Math.abs(f.combat - s.combat) < 0.2 + dt * 9 && Math.abs(f.alt - s.alt) < 0.2 + dt * 2;
}

/** Advance the ship to this frame. `topSpeed` in tiles per second, without the afterburner. */
export function flight(s: AnimState, topSpeed: number): Flight {
  const bucket = (Math.round(s.seed * HASH) % HASH) * POOL;
  let f = pool[bucket];
  let known = false;
  for (let i = 0; i < POOL; i++) {
    const c = pool[bucket + i];
    if (follows(c, s)) { f = c; known = true; break; }
    if (c.time < f.time) f = c;
  }
  if (!known) { settle(f, s); return f; }
  const dt = s.time - f.time;
  if (dt < 1e-5) return f;

  const speed = f.speed + ((s.stride - f.stride) / dt / topSpeed - f.speed) * (1 - Math.exp(-dt * 12));
  const push = speed - f.speed;
  f.speed = speed;
  f.stride = s.stride;
  f.time = s.time;
  f.combat = s.combat;
  f.alt = s.alt;
  const lit = speed > BOOSTED || s.alt > 0.5 ? 1 : 0;
  if (lit && f.boost < 0.15) f.flare = 1;
  f.boost += (lit - f.boost) * (1 - Math.exp(-dt * (lit ? 9 : 4)));
  f.flare *= Math.exp(-dt * 3.2);
  f.thrust += (thrustRest(f) - f.thrust) * (1 - Math.exp(-dt * 5));
  // Engines answer every change of pace, braking included
  f.thrust = Math.min(1.5, f.thrust + Math.abs(push) * 0.9 + Math.abs(s.turn - f.turn) * 0.05);
  f.fan = (f.fan + dt * (12 + f.thrust * 14)) % (Math.PI * 2000);
  f.arm += (s.combat - f.arm) * (1 - Math.exp(-dt * (s.combat > f.arm ? 7 : 3.5)));

  // Pulling away dips the nose and sags; braking rears up while the pods swing past the vertical to push against the way
  f.pitchV += push * (push < 0 ? 2.1 : 1.4);
  f.liftV -= push * 0.42;
  if (push < 0) { f.leftV += push * 5.5; f.rightV += push * 5.5; }
  f.tailV -= (s.turn - f.turn) * 0.32;
  f.turn = s.turn;

  const roll = lean(s.turn, speed);
  const rest = podRest(speed);
  const split = scissor(s.turn);
  const pitch = pitchRest(f);
  const steps = Math.min(12, Math.ceil(dt / 0.02));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    f.pitchV += ((pitch - f.pitch) * 20 - f.pitchV * 4.6) * h; f.pitch += f.pitchV * h;
    f.rollV += ((roll - f.roll) * 24 - f.rollV * 5.6) * h; f.roll += f.rollV * h;
    f.liftV += (-f.lift * 11 - f.liftV * 3.6) * h; f.lift += f.liftV * h;
    f.leftV += ((rest - split - f.left) * 52 - f.leftV * 9.5) * h; f.left += f.leftV * h;
    f.rightV += ((rest + split - f.right) * 52 - f.rightV * 9.5) * h; f.right += f.rightV * h;
    f.tailV += (-f.tail * 130 - f.tailV * 7) * h; f.tail += f.tailV * h;
  }
  return f;
}

/** Smooth hump 0 -> 1 -> 0 between two moments. */
export function hump(t: number, from: number, to: number): number {
  return t <= from || t >= to ? 0 : 0.5 - 0.5 * Math.cos(((t - from) / (to - from)) * Math.PI * 2);
}

/** Double beat of a heart, 0..1. */
export function heartbeat(time: number, period: number): number {
  const t = time - Math.floor(time / period) * period;
  return Math.max(hump(t, 0, 0.22), 0.75 * hump(t, 0.24, 0.5));
}
