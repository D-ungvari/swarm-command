import { type AnimState } from '../../kit';

/**
 * What a tank carries over from one frame to the next: how far its two sides have rolled, and the springs that let hull, antenna and
 * turret lag behind. Animators only see the present state, so each vehicle is recognised by its seed and the distance it has driven.
 */
export interface Drive {
  seed: number;
  stride: number;
  time: number;
  /** Extra distance the right side has rolled ahead of the hull, and the left side behind it. */
  spin: number;
  speed: number;
  /** Hull on its suspension; positive pitch is nose down. */
  pitch: number; pitchV: number;
  roll: number; rollV: number;
  /** Antenna tip, fore and aft and sideways. */
  whip: number; whipV: number;
  sway: number; swayV: number;
  /** Turret yaw against the hull. */
  yaw: number; yawV: number;
}

const HASH = 97;
const pool: Drive[] = Array.from({ length: HASH * 2 }, () => ({
  seed: -1, stride: 0, time: 0, spin: 0, speed: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, whip: 0, whipV: 0, sway: 0, swayV: 0, yaw: 0, yawV: 0,
}));

function reset(d: Drive, s: AnimState, yaw: number): void {
  d.seed = s.seed; d.stride = s.stride; d.time = s.time;
  d.speed = s.move * 3; d.yaw = yaw;
  d.spin = d.pitch = d.pitchV = d.roll = d.rollV = d.whip = d.whipV = d.sway = d.swayV = d.yawV = 0;
}

const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** `yaw` is where the turret should point, `halfTrack` the distance from the centre to a track. */
export function drive(s: AnimState, yaw: number, halfTrack: number): Drive {
  const bucket = (Math.round(s.seed * HASH) % HASH) * 2;
  const near = (d: Drive): boolean => d.seed === s.seed && Math.abs(d.stride - s.stride) < 1 && s.time >= d.time && s.time - d.time < 0.3;
  const first = pool[bucket];
  const second = pool[bucket + 1];
  const known = near(first) ? first : near(second) ? second : null;
  const d = known ?? (first.time <= second.time ? first : second);
  if (!known) { reset(d, s, yaw); return d; }
  const dt = s.time - d.time;
  if (dt < 1e-5) return d;

  const speed = d.speed + ((s.stride - d.stride) / dt - d.speed) * (1 - Math.exp(-dt * 14));
  const push = speed - d.speed;
  d.speed = speed;
  d.stride = s.stride;
  d.time = s.time;
  d.spin = (d.spin + s.turn * halfTrack * dt) % 1200;
  // Pulling away lifts the nose, braking dips it; the antenna swings against both
  d.pitchV -= push * 0.34;
  d.whipV -= push * 1.1;
  d.yaw -= s.turn * dt * 0.35;
  const lean = Math.max(-0.05, Math.min(0.05, s.turn * d.speed * 0.006));
  const steps = Math.min(16, Math.ceil(dt / 0.017));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    d.pitchV += (-d.pitch * 85 - d.pitchV * 5.5) * h; d.pitch += d.pitchV * h;
    d.rollV += ((lean - d.roll) * 85 - d.rollV * 6) * h; d.roll += d.rollV * h;
    d.whipV += (-d.whip * 230 - d.whipV * 2.6 - d.pitchV * 14) * h; d.whip += d.whipV * h;
    d.swayV += (-d.sway * 230 - d.swayV * 2.6 - d.rollV * 14) * h; d.sway += d.swayV * h;
    d.yawV += (wrap(yaw - d.yaw) * 260 - d.yawV * 23) * h; d.yaw += d.yawV * h;
  }
  return d;
}

/** Seconds since the shell left the barrel; negative while the attack is still winding up. */
export function sinceShot(s: AnimState): number {
  return s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
}

/** Barrel travel: back within two frames, a moment at the stop, then home. */
export function slide(t: number, rest: number, home: number): number {
  if (t <= 0) return 0;
  if (t < 0.03) return t / 0.03;
  const u = (t - 0.03 - rest) / home;
  return u <= 0 ? 1 : u < 1 ? 1 - u * u * (3 - 2 * u) : 0;
}

/** Mass on springs after a blow: 1 soon after it, then swinging out. */
export function rock(t: number, rate: number, damping: number): number {
  if (t <= 0 || t > 3) return 0;
  const rise = Math.min(1, t / 0.05);
  return rise * Math.exp(-t * damping) * Math.cos(Math.max(0, t - 0.05) * rate);
}

function noise(i: number): number {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** Lookout: holds a bearing, then slews to the next one. -1..1. */
export function scan(time: number, hold: number, slew: number): number {
  const c = time / (hold + slew);
  const i = Math.floor(c);
  const u = Math.max(0, ((c - i) * (hold + slew) - hold) / slew);
  const from = noise(i);
  return from + (noise(i + 1) - from) * u * u * (3 - 2 * u);
}

/** Bump 0 -> 1 -> 0 between two marks of a transformation. */
export function bump(t: number, from: number, to: number): number {
  return t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI);
}
