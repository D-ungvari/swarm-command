import { clamp01, kick, lerp, smooth, type AnimState, type PartPose, type Poses } from '../../kit';
import { plunge } from './flightMotion';

/**
 * The heaviest thing in the sky: everything it does starts late and ends late. `alt` is the charge of the beam cannon (an attack that
 * begins while it is charged is its shot), `work` the charge of a tactical jump.
 */

/** Batteries in the order in which they fire: yaw part, recoiling part, place [x, z], how far they can turn. The order of `meta.muzzles`. */
const BATTERIES = [
  { turn: 'tipL', slide: 'tipL', x: 1.0, z: 1.02, arc: 0.4 },
  { turn: 'armR', slide: 'armR', x: -0.62, z: 1.2, arc: 0.32 },
  { turn: 'turretL', slide: 'gunsL', x: 0.47, z: -0.42, arc: 2.6 },
  { turn: 'tipR', slide: 'tipR', x: -1.0, z: 1.02, arc: 0.4 },
  { turn: 'armL', slide: 'armL', x: 0.62, z: 1.2, arc: 0.32 },
  { turn: 'turretR', slide: 'gunsR', x: -0.47, z: -0.42, arc: 2.6 },
] as const;
/** Seconds between two shots of the ship; attacks start on ticks of the simulation. */
const BEAT = 1 / 6;
/** Typical distance to a target, to let every gun point at the same spot. */
const TARGET_AWAY = 6;

/** What the hull remembers between frames, one row for each of the 97 seeds: time, then turn rate, speed, thrust, battle and the push of the salvo
 * back, sideways and round, each as the hull feels it and as given. */
const ROWS = 97;
const FIELDS = 15;
const memory = new Float64Array(ROWS * FIELDS).fill(-1);

function clamp(v: number, limit: number): number { return v < -limit ? -limit : v > limit ? limit : v; }

/** Easing towards the present with a time constant of `tau` seconds. */
function follow(row: number, field: number, target: number, dt: number, tau: number): number {
  const felt = row + field;
  const given = felt + 1;
  // The same moment again: the second picture of a frame, or another ship of the same seed, which then goes without delay
  if (dt === 0) return memory[given] === target ? memory[felt] : target;
  memory[given] = target;
  return memory[felt] = dt < 0 || dt > 1.5 ? target : memory[felt] + (target - memory[felt]) * (1 - Math.exp(-dt / tau));
}

/** One engine: `level` 0 idling to 1 full, more than 1 while it surges. */
function flare(p: PartPose, s: AnimState, level: number, phase: number): void {
  const flicker = 1 + Math.sin(s.time * 43 + phase) * 0.07 + Math.sin(s.time * 29 + phase * 2) * 0.05;
  p.sz = Math.max(0.001, (0.45 + level * 0.95) * flicker);
  p.sx = p.sy = Math.max(0.001, 0.72 + level * 0.3);
}

function light(p: PartPose, on: number): void { p.sx = p.sy = p.sz = Math.max(0.001, on); }

export function sail(p: Poses, s: AnimState): void {
  const row = (Math.round(s.seed * ROWS) % ROWS) * FIELDS;
  const dt = memory[row] < 0 ? -1 : s.time - memory[row];
  memory[row] = s.time;
  const lean = follow(row, 1, s.turn, dt, 0.65);
  const way = follow(row, 3, s.move, dt, 0.8);
  // Thrust reaches the hull late as well, so the bow lifts slowly instead of snapping up
  const surge = follow(row, 5, s.move - way, dt, 0.4);

  const t = s.time;
  const charge = smooth(s.alt);
  const jump = smooth(s.work);
  const alive = 1 - s.death;
  const calm = 1 - way * 0.6;
  const swell = t * 0.7 + s.seed * 6.3;
  // The beam cannon's shot runs through the whole ship; the wings feel it a moment later
  const shot = s.alt > 0.5 ? s.alt : 0;
  const slam = shot * kick(s.sinceAttack, 1.3) * smooth(s.sinceAttack / 0.05);
  const echo = shot * kick(Math.max(0, s.sinceAttack - 0.14), 1.3) * smooth((s.sinceAttack - 0.14) / 0.1);
  const tremble = (charge * (1 - slam) * 0.004 + jump * jump * 0.009) * Math.sin(t * 61);

  batteries(p, s, 1 - charge);
  // The salvo shoves the hull away from the target and leans it over; every single shot jars it. In battle it works like a ship in a
  // swell, slowly heaving its broadsides about
  const fight = follow(row, 7, s.combat, dt, 0.9) * (1 - charge) * (1 - jump) * calm;
  const astern = follow(row, 9, salvo.jolt * Math.cos(s.aim), dt, 0.16);
  const abeam = follow(row, 11, salvo.jolt * Math.sin(s.aim), dt, 0.16);
  const round = follow(row, 13, salvo.round, dt, 0.12);
  const jar = salvo.jolt * Math.sin(t * 97) * 0.007;

  const { body } = p;
  body.y = Math.sin(swell) * 0.035 * calm + tremble - jump * 0.03 + jar + Math.sin(swell * 1.35 + 0.6) * 0.045 * fight;
  body.x = Math.sin(swell * 0.9) * 0.07 * fight - abeam * 0.075;
  // Trails behind its true place while under way: it leaves late and drifts the last stretch to a stop
  body.z = -way * 0.24 - slam * 0.2 - jump * 0.16 - astern * 0.075;
  body.rx = way * 0.018 - surge * 0.085 + Math.sin(swell * 0.8) * 0.008 * calm - slam * 0.075 + charge * 0.02 - astern * 0.03 + Math.sin(swell * 1.1 + 2) * 0.022 * fight;
  body.rz = clamp(-lean * 0.05, 0.12) + Math.sin(swell * 0.63 + 1) * 0.012 * calm + abeam * 0.06 + round * 0.012 + Math.sin(swell * 1.25) * 0.05 * fight;
  body.ry = -(s.turn - lean) * 0.04 + tremble * 0.3 + round * 0.022 + Math.sin(swell * 0.77 + 1.3) * 0.035 * fight;
  if (jump > 0.9) body.sz = 1 + (jump - 0.9) * 1.4;

  // Stern wings: long levers, always a little behind the hull
  const sag = Math.sin(swell - 0.9) * 0.012 * calm + echo * 0.05 * Math.cos(s.sinceAttack * 16) + Math.sin(swell * 1.25 - 1) * 0.03 * fight;
  const twist = (s.turn - lean) * 0.012 + abeam * 0.02 + jar * 1.5;
  p.wingL.rz = sag + twist;
  p.wingR.rz = -sag + twist;
  p.wingL.rx = p.wingR.rx = -surge * 0.045 + echo * 0.03 + astern * 0.03;

  beamCannon(p, s, charge, slam);

  // Small engines light first, then port, then starboard; on a turn the outer one pushes harder
  const cut = s.death > 0 ? s.death * 5 : 0;
  const push = clamp(lean * 0.12, 0.25);
  // They hold the ship against its own guns
  const gust = jump * (1.5 + Math.sin(t * 17) * 0.2) + fight * 0.22 + Math.max(0, astern) * 0.3;
  ignite(p.fireC, s, way, 0.02, 0.3, gust - cut, 0);
  ignite(p.fireD, s, way, 0.1, 0.3, gust - cut * 0.8, 1.7);
  ignite(p.fireB, s, way, 0.24, 0.35, push + gust - cut * 0.6, 3.1);
  ignite(p.fireA, s, way, 0.42, 0.35, gust - push - cut * 0.45, 4.6);

  // Radar sweeps, stops on something, sweeps on
  p.radar.ry = t * 0.9 + Math.sin(t * 0.9) * 0.8;
  // Search lamps look over the ground on their own
  p.lampL.ry = Math.sin(t * 0.37 + s.seed * 9) * 0.9 + 0.3;
  p.lampR.ry = Math.sin(t * 0.31 + 2 + s.seed * 5) * 0.9 - 0.3;
  p.lampL.rx = 0.3 + Math.sin(t * 0.53) * 0.25;
  p.lampR.rx = 0.3 + Math.sin(t * 0.47 + 1) * 0.25;
  const beat = (t * 0.55 + s.seed) % 1;
  light(p.run0, alive * lamp(beat, 0));
  light(p.run1, alive * lamp(beat, 0.13));
  const third = alive * lamp(beat, 0.26);
  const last = alive * lamp(beat, 0.39);
  light(p.runL2, third); light(p.runR2, third);
  light(p.runL3, last); light(p.runR3, last);

  const hurt = clamp01((0.35 - s.health) * 3) * 0.6;
  const blaze = Math.max(hurt, smooth(s.death * 5));
  p.blaze.sx = p.blaze.sz = Math.max(0.001, blaze);
  p.blaze.sy = Math.max(0.001, blaze * (1 + Math.sin(t * 23) * 0.18 + Math.sin(t * 37 + 1) * 0.12));

  if (s.death > 0) founder(p, s.death, s.seed < 0.5 ? 1 : -1);
}

function lamp(beat: number, at: number): number { return beat > at && beat < at + 0.17 ? 1 : 0; }

function ignite(p: PartPose, s: AnimState, way: number, from: number, over: number, extra: number, phase: number): void {
  const x = clamp01((way - from) / over);
  // Each one lights with a burst and settles; only while it speeds up
  const burst = s.move > way ? Math.sin(x * Math.PI) * 0.7 : 0;
  flare(p, s, Math.max(-0.47, smooth(x) + burst + extra), phase);
}

/** What the batteries do to the hull in this frame: push along the line of fire, and round to port. */
const salvo = { jolt: 0, round: 0 };

/** Every gun finds the target by itself; one after the other fires, so that the salvo rolls along the ship. */
function batteries(p: Poses, s: AnimState, free: number): void {
  const now = Math.round((s.time - s.sinceAttack) / BEAT);
  const released = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const tx = Math.sin(s.aim) * TARGET_AWAY;
  const tz = Math.cos(s.aim) * TARGET_AWAY;
  salvo.jolt = salvo.round = 0;
  for (let i = 0; i < 6; i++) {
    const gun = BATTERIES[i];
    const side = gun.x > 0 ? 1 : -1;
    const engaged = smooth(s.combat * 1.7 - (i % 3) * 0.35) * free;
    const track = clamp(Math.atan2(tx - gun.x, tz - gun.z), gun.arc);
    // In peace one battery at a time wakes up, looks to the side and settles again
    const watch = (s.time * 0.11 + s.seed + i / 6) % 1;
    const look = smooth(watch * 14) * (1 - smooth(watch * 14 - 2.4));
    const drift = Math.sin(s.time * (0.23 + i * 0.03) + i * 2.1) * 0.05;
    const turn = p[gun.turn];
    turn.ry = lerp(side * (look * Math.min(0.9, gun.arc * 0.8)) + drift, track + Math.sin(s.time * 2.3 + i * 1.9) * 0.015, engaged);
    const slide = p[gun.slide];
    slide.rx = lerp(0.03 + look * 0.1, 0.2, engaged);
    // Shots ago of this battery, and how long
    const back = (((now - i) % 6) + 6) % 6;
    const age = released + back * BEAT;
    if (back > 0 && s.chained < 0.5) continue;
    const kicked = age < 0 ? 0 : kick(age, 0.6) * engaged;
    slide.z -= kicked * 0.19;
    slide.rx -= kicked * 0.13;
    // The deck guns are the lightest
    const force = kicked * (gun.arc > 1 ? 0.6 : 1);
    salvo.jolt += force;
    salvo.round += force * gun.x * Math.cos(s.aim);
  }
}

/** The jaws of the prow swing open, the cannon slides out, light creeps forward along the spine and gathers in the throat. */
function beamCannon(p: Poses, s: AnimState, charge: number, slam: number): void {
  const open = smooth(clamp01(s.alt * 1.8));
  const jolt = slam * Math.sin(s.sinceAttack * 40) * 0.03;
  p.jawL.ry = open * 0.26 + jolt;
  p.jawR.ry = -open * 0.26 - jolt;
  p.jawL.x = open * 0.045;
  p.jawR.x = -open * 0.045;
  p.cannon.z = open * 0.13 - slam * 0.24;
  p.charge.sz = Math.max(0.001, clamp01(s.alt * 1.3) * (1 - slam));
  const spent = 1 - Math.min(1, slam * 1.4);
  const breath = 0.7 + Math.sin(s.time * 2.2) * 0.08;
  const glare = lerp(breath, 1.16 + Math.sin(s.time * 34) * 0.05, charge) * (0.25 + 0.75 * spent);
  p.core.sx = p.core.sy = p.core.sz = glare;
  p.core.z = charge * 0.12;
  p.halo.rz = s.time * 0.5 + s.alt * s.alt * 9;
  p.halo.z = charge * 0.14;
}

/** One jolt of `width` from 0 on. */
function pulseAt(t: number, width: number): number { return t <= 0 || t >= width * 2 ? 0 : Math.sin((t / (width * 2)) * Math.PI); }

/** Share of the death after which the wreck strikes the ground; the effects set off the crash just after it. */
const IMPACT = 0.7;

/** Fires break out, the back breaks at the reactor and it goes down in two halves, which strike one after the other and lie rolled apart. */
function founder(p: Poses, death: number, side: number): void {
  const { body, fore } = p;
  const list = smooth(clamp01(death / 0.14));
  const broken = smooth((death - 0.1) / 0.4);
  const fall = plunge(death - 0.03, IMPACT - 0.03);
  const hit = smooth((death - IMPACT) / 0.1);
  // The stern comes down a moment after the bow
  const slam = pulseAt(death - IMPACT, 0.07) * 0.1;
  body.y = -2.74 * fall + slam;
  body.x = side * 0.25 * fall;
  body.z = -0.1 * fall;
  body.rx = 0.05 * list + 0.32 * broken * (1 - hit) - 0.07 * hit;
  body.rz = -side * (0.14 * list + 0.3 * fall * (1 - hit) + 0.3 * hit);
  body.ry = side * 0.35 * fall;
  fore.rx = 0.3 * broken * (1 - hit) + 0.12 * hit;
  fore.rz = side * (0.35 * broken + 0.5 * hit);
  fore.ry = -side * (0.12 * broken + 0.24 * hit);
  fore.x = -side * 0.12 * hit;
  fore.z = 0.12 * broken + 0.16 * hit;
  fore.y = -0.14 * broken + 0.04 * hit;
  p.armL.rx = p.armR.rx = p.tipL.rx = p.tipR.rx = 0.4 * list;
  p.gunsL.rx = p.gunsR.rx = 0.3 * list;
  p.turretL.y = 0.16 * slam; p.turretR.rz = 0.5 * hit; p.turretR.y = -0.04 * hit;
  // The stern wings snap at the root
  p.wingL.rz = -0.12 * broken + (side > 0 ? 0.35 : -0.55) * hit;
  p.wingR.rz = 0.12 * broken + (side > 0 ? 0.55 : -0.35) * hit;
  p.wingL.x = 0.1 * hit; p.wingR.x = -0.1 * hit;
  p.wingL.ry = 0.2 * hit; p.wingR.ry = 0.3 * hit;
  p.radar.rx = 1.3 * hit;
  p.blaze.sx = p.blaze.sz = p.blaze.sx * (1 - 0.5 * hit);
  p.blaze.sy *= 1 - 0.6 * hit;
  light(p.core, 1 - list);
}
