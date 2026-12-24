import { clamp01, coil, kick, lerp, smooth, type AnimState, type Animator, type Poses } from '../../kit';
import { hump } from './dropshipMotion';

/** Flight, deployment and firing of the Liberator; the shapes are in liberator.ts. */

/** Tiles per second at full speed. */
const TOP_SPEED = 4.72;
/** Engine angles: 0 pushes ahead, negative turns the thrust down. */
const HOVER = -0.5;
const DOWN = -1.46;
/**
 * The ship takes its own time to change shape, a little less than the rules give it (2.86 s, and 1.07 s back). The renderer runs
 * through `alt` faster than that, which is how a real order is told from a slowly posed one.
 */
const DEPLOY_SECONDS = 2.45;
const PACK_SECONDS = 1.05;
const POSED = 1.3;
/** Rails are modelled extended; this far they slide home. */
const EXTENSION = 0.56;
/** Seconds between the left and the right launcher, as in fx/weapons.ts. */
const GAP = 0.08;

/** What the heavy ship carries over from frame to frame, found again by its seed. */
interface Ship {
  seed: number; time: number; stride: number; alt: number;
  /** Progress of the change of shape, and whether it runs at its own pace. */
  deploy: number; own: boolean;
  speed: number; turn: number; thrust: number;
  pitch: number; pitchV: number;
  roll: number; rollV: number;
  lift: number; liftV: number;
  surge: number; surgeV: number;
  engine: number; engineV: number;
  split: number; splitV: number;
  fin: number; finV: number;
}

const HASH = 97;
const POOL = 3;
const pool: Ship[] = Array.from({ length: HASH * POOL }, () => ({
  seed: -1, time: 0, stride: 0, alt: 0, deploy: 0, own: false, speed: 0, turn: 0, thrust: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0,
  lift: 0, liftV: 0, surge: 0, surgeV: 0, engine: 0, engineV: 0, split: 0, splitV: 0, fin: 0, finV: 0,
}));

const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
const pitchRest = (speed: number): number => 0.13 * clamp01(speed);
const rollRest = (turn: number, speed: number): number => limit(-turn * (0.06 + 0.1 * clamp01(speed)), 0.5);
const engineRest = (speed: number): number => lerp(HOVER, 0, smooth(speed));
const splitRest = (turn: number): number => limit(turn * 0.13, 0.35);

function settle(f: Ship, s: AnimState): void {
  f.seed = s.seed; f.time = s.time; f.stride = s.stride; f.alt = s.alt;
  f.deploy = s.alt; f.own = false;
  f.speed = s.move; f.turn = s.turn;
  f.thrust = s.move;
  f.pitch = pitchRest(s.move);
  f.roll = rollRest(s.turn, s.move);
  f.engine = engineRest(s.move);
  f.split = splitRest(s.turn);
  f.pitchV = f.rollV = f.lift = f.liftV = f.surge = f.surgeV = f.engineV = f.splitV = f.fin = f.finV = 0;
}

function follows(f: Ship, s: AnimState): boolean {
  const dt = s.time - f.time;
  return f.seed === s.seed && dt >= 0 && dt < 0.3 && Math.abs(f.stride - s.stride) < 0.3 + dt * 12 && Math.abs(f.alt - s.alt) < 0.1 + dt * 2;
}

function advance(s: AnimState): Ship {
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

  const speed = f.speed + (Math.min(1.2, (s.stride - f.stride) / dt / TOP_SPEED) - f.speed) * (1 - Math.exp(-dt * 9));
  const push = speed - f.speed;
  const swing = s.turn - f.turn;
  f.speed = speed; f.turn = s.turn; f.stride = s.stride; f.time = s.time;

  if (Math.abs(s.alt - f.alt) > dt * POSED) f.own = true;
  f.alt = s.alt;
  if (f.own) {
    f.deploy = s.alt > f.deploy ? Math.min(s.alt, f.deploy + dt / DEPLOY_SECONDS) : Math.max(s.alt, f.deploy - dt / PACK_SECONDS);
    if (f.deploy === s.alt && (s.alt === 0 || s.alt === 1)) f.own = false;
  } else f.deploy = s.alt;

  f.thrust += (clamp01(speed) - f.thrust) * (1 - Math.exp(-dt * 3));
  f.thrust = Math.min(1.7, f.thrust + Math.max(0, push) * 1.6 + Math.abs(swing) * 0.03);

  // A mass this size answers late and swings on: the nose drops to pull away, the whole ship rears to stop
  f.pitchV += push * (push < 0 ? 3 : 2.1);
  f.liftV -= push * 0.5;
  f.surgeV -= push * 0.7;
  if (push < 0) f.engineV += push * 9;
  f.finV += push * 3.4;

  const pitch = pitchRest(speed);
  const roll = rollRest(s.turn, speed);
  const engine = engineRest(speed);
  const split = splitRest(s.turn);
  const steps = Math.min(12, Math.ceil(dt / 0.02));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    f.pitchV += ((pitch - f.pitch) * 15 - f.pitchV * 3.7) * h; f.pitch += f.pitchV * h;
    f.rollV += ((roll - f.roll) * 15 - f.rollV * 4.4) * h; f.roll += f.rollV * h;
    f.liftV += (-f.lift * 9 - f.liftV * 3) * h; f.lift += f.liftV * h;
    f.surgeV += (-f.surge * 16 - f.surgeV * 5) * h; f.surge += f.surgeV * h;
    f.engineV += ((engine - f.engine) * 40 - f.engineV * 8) * h; f.engine += f.engineV * h;
    f.splitV += ((split - f.split) * 40 - f.splitV * 8) * h; f.split += f.splitV * h;
    f.finV += (-f.fin * 60 - f.finV * 5) * h; f.fin += f.finV * h;
  }
  return f;
}

/** Moves between two marks, runs a little past the end and drops into its lock. */
function latch(t: number, from: number, to: number, over: number): number {
  const x = (t - from) / (to - from);
  return x < 0.8 ? smooth(x / 0.8) * (1 + over) : 1 + over * (1 - smooth((x - 0.8) / 0.2));
}
/** Damped swing after a blow, `t` seconds later. */
const ring = (t: number, length: number, rate: number): number => (t > 0 && t < length ? Math.sin(t * rate) * (1 - t / length) ** 2 : 0);
/** A shot: thrown back within a few hundredths of a second, then slowly home. */
const thrown = (t: number, length: number): number => (t < -1e-4 ? 0 : t < 0.035 ? 0.35 + 0.65 * (t / 0.035) : kick(t - 0.035, length));
const gone = (t: number): number => (t < 0 ? 0 : t);

export const animateLiberator: Animator = (p, s) => {
  const f = advance(s);
  const d = f.deploy;
  const alive = s.death > 0 ? 0 : 1;
  const air = 1 - smooth(d * 4);
  const calm = (1 - smooth(s.move * 2)) * (1 - s.combat) * alive;

  // Stages of the change: thrust down, outriggers out and locked, snout open, cannon down, rails out, jets on
  const tilt = latch(d, 0, 0.26, 0.05);
  const spread = latch(d, 0.14, 0.44, 0.12);
  const open = latch(d, 0.34, 0.58, 0.1);
  const swing = latch(d, 0.46, 0.76, 0.06);
  const extend = latch(d, 0.72, 0.95, 0.03);
  const live = smooth((d - 0.93) / 0.07);
  const settling = d > 0 && d < 1 ? 1 : 0;
  const jolt = settling * (hump(d, 0.41, 0.5) + 0.7 * hump(d, 0.55, 0.62) + 1.2 * hump(d, 0.72, 0.8) + 1.4 * hump(d, 0.91, 0.99));
  const flare = hump(d, 0, 0.34);

  // --- Weapons. Hatches open, both drums wind back, then each throws its missile and kicks
  const contact = Math.min(s.contactAt, s.attackPeriod * 0.7);
  const since = s.sinceAttack - contact;
  const ready = coil(s, 0.34);
  const kickL = air * thrown(since, 0.55);
  const kickR = air * thrown(since - GAP, 0.55);
  const buck = air * (ring(gone(since), 0.9, 15) + 0.8 * ring(gone(since - GAP), 0.9, 15));
  // The long gun: rails slam home, the ship is thrown back, swings and is caught by its jets
  const slam = live * thrown(since, 0.95);
  const sway = live * ring(gone(since), 1, 9.5);
  const hum = live * ready;

  // --- Idle life, each ship at its own time: looks left and right, tries its flaps, turns its drums over
  const t = s.time + s.seed * 40;
  const beat = t / 10 - Math.floor(t / 10);
  const look = calm * (hump(beat, 0.04, 0.24) - hump(beat, 0.22, 0.44));
  const testL = calm * air * (hump(beat, 0.5, 0.56) + hump(beat, 0.63, 0.7));
  const testR = calm * air * (hump(beat, 0.56, 0.62) + hump(beat, 0.63, 0.7));
  const reelL = calm * air * hump(beat, 0.74, 0.86);
  const reelR = calm * air * hump(beat, 0.82, 0.95);
  // A slow swell under the hull in flight; over its zone the ship stands still
  const swell = Math.sin(t * 1.25) * air * alive;
  const swellLate = Math.sin(t * 1.25 - 0.8) * air * alive;
  const roam = Math.sin(t * 0.8 + 1) * air * alive;

  const { body } = p;
  body.x = 0.018 * roam * (1 - s.move);
  body.y = swell * 0.045 * (1 - s.move * 0.6) + f.lift * air + 0.05 * flare - 0.018 * jolt + 0.05 * swing;
  body.z = f.surge * air - 0.12 * swing - 0.09 * (kickL + kickR) - 0.17 * slam + 0.02 * hum;
  body.rx = f.pitch * (1 - tilt) + 0.022 * swellLate * (1 - s.move) - 0.16 * flare + 0.016 * jolt + 0.05 * ready * air - 0.085 * (kickL + kickR) + 0.05 * buck
    - 0.1 * slam - 0.05 * sway + 0.015 * hum;
  body.rz = f.roll * (1 - tilt) + 0.03 * roam * (1 - s.move) + 0.13 * (kickL - kickR) - 0.012 * sway;
  body.ry = 0.05 * look + 0.07 * (kickR - kickL);

  p.sensor.ry = look * 0.95 + limit(s.aim, 0.9) * s.combat + limit(f.split, 0.4) * s.move;
  p.sensor.rx = 0.05 * hum;

  // --- Engines swing with speed, against each other in turns, and take the strain of every shot
  const engine = lerp(f.engine, DOWN, tilt) - 0.04 * swellLate - 0.1 * (kickL + kickR);
  p.engL.rx = Math.max(-2.1, engine - f.split * (1 - tilt) + 0.3 * slam + 0.05 * sway);
  p.engR.rx = Math.max(-2.1, engine + f.split * (1 - tilt) + 0.3 * slam + 0.05 * sway);
  p.engL.rz = -0.05 * tilt; p.engR.rz = 0.05 * tilt;

  // --- Snout: the halves part on the cannon's line and nod with it
  const nod = open * 0.37 + 0.05 * slam - 0.03 * buck + 0.012 * swell;
  p.jawL.rx = p.jawR.rx = nod;
  p.jawL.x = open * 0.035; p.jawR.x = -p.jawL.x;
  p.jawL.ry = open * 0.06 + 0.05 * slam; p.jawR.ry = -p.jawL.ry;

  // --- Drums, hatches, outriggers, flaps
  p.drumL.rx = -tilt * 0.55 - 0.16 * ready * air - 0.42 * kickL - 0.5 * reelL;
  p.drumR.rx = -tilt * 0.55 - 0.16 * ready * air - 0.42 * kickR - 0.5 * reelR;
  const hatch = air * Math.max(ready, smooth((0.42 - since) / 0.2) * (since > -1e-4 ? 1 : 0) * s.combat);
  p.lidL.rx = -1.45 * Math.max(hatch, reelL * 0.35);
  p.lidR.rx = -1.45 * Math.max(hatch, reelR * 0.35);
  const trail = 0.2 * clamp01(f.speed) * (1 - spread) + f.fin * (1 - spread);
  p.finL.rx = trail; p.finR.rx = trail;
  const flex = 0.05 * slam + 0.04 * sway + 0.03 * jolt;
  p.finL.rz = spread * 1.08 + 0.05 * swellLate - 0.25 * f.roll * air + 0.2 * testL + flex;
  p.finR.rz = -(spread * 1.08 + 0.05 * swellLate + 0.25 * f.roll * air + 0.2 * testR + flex);
  const brake = clamp01(-f.engineV * 0.25) * air + 0.5 * flare;
  const elevator = limit(f.split * 1.5, 0.45) * air;
  p.flapL.rx = 0.5 * testL + 0.7 * brake + elevator + 0.3 * tilt - 0.15 * slam;
  p.flapR.rx = 0.5 * testR + 0.7 * brake - elevator + 0.3 * tilt - 0.15 * slam;

  // --- Cannon: folded against the belly, swung out, rails run out; every shot drives them deep into their housings
  p.arm.rx = (1 - swing) * 1.55 + 0.06 * slam;
  p.gun.rx = (swing - 1) * 1.55 + swing * 0.07 - 0.05 * slam + 0.025 * sway;
  p.gun.ry = limit(s.aim, 0.35) * s.combat * live;
  p.gun.z = -0.09 * slam;
  p.rails.z = (extend - 1) * EXTENSION - 0.44 * slam + 0.03 * hum;
  // Tip coils light up once the rails are out; before a shot the arc between them grows, with it it breaks
  p.charge.sx = p.charge.sy = Math.max(0.02, live * (1 + 0.12 * hum));
  const jump = Math.floor(s.time * 14);
  const arc = live * (1 - smooth(slam * 2.5));
  p.arc.sx = arc > 0.5 ? 1 : 0.02;
  p.arc.sy = (jump % 2 === 0 ? 1 : -1) * (0.4 + (jump % 5) * 0.25 + hum * 2) * arc + 0.02;
  p.arc.sz = p.arc.sx * (0.6 + (jump % 3) * 0.3 + hum);
  p.arc.z = Math.sin(jump * 2.4) * 0.05;

  // --- Fire: main thrust by speed; outrigger jets hold the ship over its zone and answer the gun
  const flicker = 1 + Math.sin(s.time * 47) * 0.09 + Math.sin(s.time * 31 + 2) * 0.07;
  const burn = (0.45 + 0.6 * f.thrust + 0.35 * flare + 0.7 * slam + 0.25 * (kickL + kickR)) * (1 - 0.15 * live);
  const turnPush = limit(f.turn * 0.09, 0.25) * air;
  p.fireL.sz = Math.max(0.05, burn - turnPush) * flicker;
  p.fireR.sz = Math.max(0.05, burn + turnPush) * flicker;
  p.fireL.sx = p.fireL.sy = p.fireR.sx = p.fireR.sy = 0.85 + 0.12 * f.thrust;
  const hold = smooth((spread - 0.7) / 0.3);
  const trim = Math.sin(s.time * 5.3 + s.seed * 9) * Math.sin(s.time * 2.1);
  p.jetL.rz = -p.finL.rz; p.jetR.rz = -p.finR.rz;
  p.jetL.sy = Math.max(0.03, hold * (0.75 + 0.25 * trim + 1.1 * slam + 0.5 * jolt) * flicker);
  p.jetR.sy = Math.max(0.03, hold * (0.75 - 0.25 * trim + 1.1 * slam + 0.5 * jolt) * flicker);
  p.jetL.sx = p.jetL.sz = p.jetR.sx = p.jetR.sz = 0.35 + 0.65 * hold;

  const flash = s.time / 1.2 + s.seed;
  p.strobe.sx = p.strobe.sy = p.strobe.sz = flash - Math.floor(flash) < 0.2 ? 1 : 0.01;
  if (s.death > 0) fall(p, s);
};

/** Ground under a crashed hull, measured from the hover height. */
const CRASH = -2.3;

/** One engine dies first: the ship rolls over it, goes down nose first, tumbling, and lands on its back. */
function fall(p: Poses, s: AnimState): void {
  const { death } = s;
  const side = s.seed > 0.5 ? 1 : -1;
  const drop = clamp01(death / 0.82);
  const hit = clamp01((death - 0.82) / 0.18);
  const bounce = Math.sin(hit * Math.PI) * 0.09;
  const { body } = p;
  body.y += CRASH * drop * drop + bounce;
  body.x += side * 0.25 * drop;
  body.rz += -side * (0.4 * smooth(death * 3) + 2.5 * drop * drop + 0.12 * smooth(hit));
  body.rx += 0.62 * smooth(death * 1.6) - 0.7 * smooth(hit);
  body.ry += side * 1.4 * drop * drop;
  const [dead, last] = side > 0 ? [p.engR, p.engL] : [p.engL, p.engR];
  const [cold, choke] = side > 0 ? [p.fireR, p.fireL] : [p.fireL, p.fireR];
  dead.rx += 0.7 * smooth(death * 2.4);
  dead.rz += side * 0.3 * smooth(death * 2);
  last.rx -= 0.5 * drop;
  cold.sz *= 1 - smooth(death * 8);
  choke.sz *= (0.5 + 0.9 * Math.abs(Math.sin(s.time * 23))) * (1 - drop);
  p.jetL.sy *= 1 - drop; p.jetR.sy *= 1 - drop;
  p.jawL.rx += 0.16 * hit; p.jawR.rx += 0.3 * hit;
  p.jawL.ry += 0.12 * hit; p.jawR.ry -= 0.18 * hit;
  p.finL.rz += 0.5 * hit; p.finR.rz -= 0.7 * hit;
  p.flapL.rx += 0.6 * drop; p.flapR.rx -= 0.4 * drop;
  p.sensor.ry += side * 1.2 * drop;
  p.charge.sx = p.charge.sy *= 1 - drop;
  p.arc.sx = 0.02;
  if (death > 0.4) p.strobe.sx = p.strobe.sy = p.strobe.sz = 0.01;
}
