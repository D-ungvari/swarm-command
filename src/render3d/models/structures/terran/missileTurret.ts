import type { BufferGeometry } from 'three';
import {
  block, clamp01, cylinder, horn, lathe, ModelBuilder, Pattern, plate, S, sheet, smooth, TAU, tint,
  type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3,
} from '../../../kit';
import { blink, chip, hazard, loft, radial, Rig, rod, slab, T, vent } from './parts';

/** Elevation of the launch boxes in the authored pose. */
const TILT = 0.4;
const RACK: Vec3 = [0.335, 0.95, 0.02];
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);
const COLUMN = tint(S.hull, 0x7d868e);
const SHELL = tint(S.armor, S.armor.color, { pattern: Pattern.Inset });
const EYE = tint(S.lightRed, 0xff5a2a, { glow: 2.2 });
const WARHEAD = tint(S.hazard, 0xd8482a, { metal: 0.1, rough: 0.45 });
const MISSILE = tint(S.hull, 0xd4d8da, { metal: 0.1, rough: 0.5, wear: 0.1, pattern: Pattern.Plain });
/** Order in which the tubes of a box fire. */
const TUBES = [[0.062, 0.062], [-0.062, -0.062], [-0.062, 0.062], [0.062, -0.062]] as const;
const ROUNDS_L = ['roundL0', 'roundL1', 'roundL2', 'roundL3'] as const;
const ROUNDS_R = ['roundR0', 'roundR1', 'roundR2', 'roundR3'] as const;

/** Twin launch boxes on a rotating head over a four-footed pedestal, with a search radar on top. */
export function missileTurret(): Model {
  const b = new ModelBuilder();
  b.part('base').part('head', [0, 0.6, 0]).part('rackL', [0.18, 0.92, 0], 'head').part('rackR', [-0.18, 0.92, 0], 'head');
  ROUNDS_L.forEach((name) => b.part(name, [0, 0.92, 0], 'rackL'));
  ROUNDS_R.forEach((name) => b.part(name, [0, 0.92, 0], 'rackR'));
  b.part('sensor', [0, 1.1, -0.13], 'head').part('lamps', [0, 0.2, 0]);
  const base = new Rig(b, 'base');
  pedestal(base);
  head(base.on('head'));
  rack(base.on('rackL'), ROUNDS_L, 1);
  rack(base.on('rackR'), ROUNDS_R, -1);
  radar(base.on('sensor'));
  const muzzles = [{ part: 'rackL', at: inRack(1, 0, 0, 0.36) }, { part: 'rackR', at: inRack(-1, 0, 0, 0.36) }];
  return b.build({ fit: 1.5, height: 1.34, radius: 0.62, muzzles }, animate);
}

/** Point in a launch box: x across, y up its face, z along the tubes. */
function inRack(s: number, x: number, y: number, z: number): Vec3 {
  return [RACK[0] * s + x, RACK[1] + y * COS + z * SIN, RACK[2] + z * COS - y * SIN];
}

/** Seconds the idle head looks at one part of the sky. */
const WATCH = 5.2;
/** The second box fires this long after the first. */
const SECOND = 0.09;
/** An empty tube waits, then a new round rises into it. */
const EMPTY = 0.3;
const RISE = 0.42;

/** Bearing of the n-th look round. */
const bearing = (n: number, seed: number): number => 1.9 * Math.sin(n * 2.1 + seed * 6.28);
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
/** Servo: runs up quickly, checks for a moment, then jerks into place a little too far and settles. */
function servo(t: number): number {
  const x = clamp01(t);
  return 0.62 * smooth(x / 0.4) + 0.5 * smooth((x - 0.5) / 0.3) - 0.12 * smooth((x - 0.82) / 0.18);
}
/** Kick of one launch: hard back, then two damped swings. */
function kickOf(t: number): number {
  return t < 0 || t > 0.55 ? 0 : Math.exp(-t * 7.5) * Math.cos(t * 13) * smooth(t / 0.016);
}

function animate(p: Poses, s: AnimState): void {
  const time = s.time;
  const calm = 1 - s.combat;
  const live = s.build < 1 || s.death > 0 ? 0 : 1;
  const hurt = clamp01((0.45 - s.health) * 2.5);

  // Idle: swing to the next bearing, stop with a small shudder, listen
  const n = Math.floor(time / WATCH + s.seed);
  const t = (time / WATCH + s.seed - n) * WATCH;
  const from = bearing(n - 1, s.seed);
  const to = bearing(n, s.seed);
  const jar = t > 1.3 && t < 1.9 ? Math.exp(-(t - 1.3) * 9) * Math.sin((t - 1.3) * 34) * 0.03 : 0;
  const idle = live * (from + (to - from) * smooth(t / 1.3) + jar);
  // Engaged: the shortest way round to the target, a touch too far, then dead still
  const lock = smooth(s.combat) + 0.35 * s.combat * calm * calm * 4;
  p.head.ry = idle + wrap(s.aim - idle) * Math.min(1.12, lock);

  const shot = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const kickL = kickOf(shot);
  const kickR = kickOf(shot - SECOND);
  // At rest the boxes hang low and nod one after the other when the head has stopped
  const nodL = t > 1.7 && t < 2.7 ? Math.sin((t - 1.7) * Math.PI) ** 2 * 0.09 : 0;
  const nodR = t > 2.5 && t < 3.5 ? Math.sin((t - 2.5) * Math.PI) ** 2 * 0.09 : 0;
  const raised = servo(s.combat);
  tip(p.rackL, 0.3 - 0.42 * raised - (nodL * calm) + hurt * 0.16, kickL);
  tip(p.rackR, 0.3 - 0.42 * raised - (nodR * calm) + hurt * 0.05, kickR);
  p.head.ry += (kickR - kickL) * 0.05;
  p.head.rx = -(kickL + kickR) * 0.045 + 0.02 * hurt * Math.sin(time * 13);
  p.head.y = -(kickL + kickR) * 0.012;

  // Each attack empties one tube per box; the attack's number follows from the clock
  const volley = Math.round((time - s.sinceAttack) / s.attackPeriod);
  for (let i = 0; i < 4; i++) {
    const ago = (((volley - i) % 4) + 4) % 4;
    const since = ago === 0 || s.chained > 0.5 ? ago * s.attackPeriod : 99;
    load(p[ROUNDS_L[i]], shot + since);
    load(p[ROUNDS_R[i]], shot + since - SECOND);
  }

  // The radar sweeps an arc, halts at the end of each, and stares at the target once there is one
  const arc = time * 0.42;
  const turnNo = Math.floor(arc);
  const sweep = (turnNo + smooth((arc - turnNo) / 0.8)) * 2.1;
  p.sensor.ry = (sweep % TAU) * live;
  p.sensor.ry += wrap(-p.sensor.ry) * smooth(s.combat * 1.4) + 0.05 * Math.sin(time * 31) * s.combat;
  p.sensor.rx = -0.16 * raised + hurt * 0.4;
  p.lamps.y = live > 0 && blink(time, s.combat > 0.5 ? 0.36 : 1.9, 0.45, s.seed) ? 0 : -0.05;

  if (s.death > 0) {
    // The bearing breaks: the head slumps onto the pedestal, one box tears loose at its trunnion, the radar topples
    const fall = smooth(s.death * 1.6);
    const late = smooth((s.death - 0.2) * 1.7);
    const rock = s.death > 0.6 ? Math.sin((s.death - 0.6) * 24) * Math.exp(-(s.death - 0.6) * 8) * 0.06 : 0;
    p.head.ry = idle + s.aim;
    p.head.y = -0.1 * fall;
    p.head.rx = 0.34 * fall + rock;
    p.head.rz = 0.2 * fall;
    p.rackL.rx = 0.9 * late;
    p.rackL.y = -0.2 * late;
    p.rackL.x = 0.05 * late;
    p.rackL.rz = -0.35 * late;
    p.rackR.rx = -0.25 * late;
    p.sensor.rx = 1.3 * late;
    p.sensor.rz = 0.5 * late;
  }
}

/** Pitches a launch box and drives it back along its tubes. */
function tip(rack: PartPose, pitch: number, kick: number): void {
  rack.rx = pitch - kick * 0.17;
  rack.z = -kick * 0.14;
  rack.y = -kick * 0.05;
}

/** Slides a round along its tube: gone right after the shot, then up from the magazine with a click. */
function load(round: PartPose, since: number): void {
  const t = (since - EMPTY) / RISE;
  const push = since < 0 || t >= 1 ? 0 : t < 0 ? 1 : 1 - smooth(t) - 0.1 * Math.sin(smooth(t) * Math.PI) ** 4;
  round.y = -push * 0.26 * SIN;
  round.z = -push * 0.26 * COS;
}

function pedestal(r: Rig): void {
  r.add(loft([[0, 0.9, 0.9, 0.24], [0.05, 0.9, 0.9, 0.24], [0.085, 0.84, 0.84, 0.22]]), S.gunmetal);
  r.add(loft([[0.08, 0.66, 0.66, 0.18], [0.11, 0.66, 0.66, 0.18], [0.13, 0.6, 0.6, 0.16]]), T.mid);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const f = r.frame([0, 0, 0], yaw);
    hazard(f, [0, 0.09, 0.375], 0.32, 0.05);
    f.add(rod(0.018, 0.025, 6), T.pale, [0.2, 0.095, 0.375], [0, 0, 0], true);
  }
  // Four armoured feet with a clamp shoe, shell and hydraulic strut each
  radial(4, Math.PI / 4, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.25, 0.07, 0.24, { bevel: 0.02, taper: [0.88, 0.8] }), S.steel, [0, 0.075, 0.43]);
    f.add(block(0.2, 0.2, 0.28, { bevel: 0.035, taper: [0.78, 0.42], shear: [0, -0.06] }), SHELL, [0, 0.2, 0.405]);
    f.add(block(0.035, 0.17, 0.27, { bevel: 0.01, taper: [1, 0.5], shear: [0, -0.05] }), S.gunmetal, [0.105, 0.17, 0.4], [0, 0, 0.12], true);
    f.add(block(0.13, 0.05, 0.05, { bevel: 0.012 }), T.pale, [0, 0.135, 0.53]);
    f.add(rod(0.012, 0.02, 6), T.pale, [0.09, 0.115, 0.52], [0, 0, 0], true);
    f.add(cylinder(0.026, 0.026, 0.28, 8), T.pale, [0, 0.38, 0.235], [-0.55, 0, 0]);
    f.add(cylinder(0.038, 0.038, 0.13, 8), S.gunmetal, [0, 0.325, 0.27], [-0.55, 0, 0]);
    f.add(rod(0.03, 0.02, 8), S.gunmetal, [0, 0.308, 0.33]);
    r.on('lamps').frame([0, 0, 0], a).add(rod(0.02, 0.045, 8, 0.014), S.lightRed, [0, 0.33, 0.33]);
  });
  // Column: flared skirt, ribs, collar and geared slewing ring
  r.add(lathe([[0.27, 0.12], [0.265, 0.2], [0.21, 0.3], [0.2, 0.42], [0.235, 0.45], [0.235, 0.5], [0.19, 0.53], [0.19, 0.58]], 24, true), COLUMN);
  radial(8, Math.PI / 8, (a) => r.frame([0, 0, 0], a).add(block(0.035, 0.26, 0.05, { bevel: 0.01, taper: [1, 0.7] }), S.steel, [0, 0.29, 0.228], [-0.16, 0, 0]));
  r.add(cylinder(0.24, 0.24, 0.03, 24, 0.006), S.gunmetal, [0, 0.475, 0]);
  radial(16, 0, (a) => r.frame([0, 0, 0], a).add(chip(0.034, 0.045, 0.03), S.steel, [0, 0.475, 0.243]));
  // Service panel in front, power unit behind, cable to the ring
  r.add(block(0.15, 0.17, 0.06, { bevel: 0.016, taper: [0.9, 0.7] }), S.gunmetal, [0, 0.23, 0.26], [-0.12, 0, 0]);
  r.add(chip(0.09, 0.05, 0.012), T.windowBlue, [0, 0.262, 0.287], [-0.12, 0, 0]);
  for (const x of [-0.03, 0, 0.03]) r.add(chip(0.016, 0.02, 0.012), T.window, [x, 0.205, 0.293], [-0.12, 0, 0]);
  r.add(block(0.24, 0.17, 0.13, { bevel: 0.025 }), S.armorDark, [0, 0.2, -0.32]);
  vent(r, [0, 0.29, -0.32], 0.17, 0.09, 3);
  r.pipe([[0.09, 0.24, -0.3], [0.16, 0.34, -0.26], [0.12, 0.46, -0.2]], 0.018, S.rubber, 6);
  r.pipe([[-0.09, 0.24, -0.3], [-0.16, 0.34, -0.26], [-0.12, 0.46, -0.2]], 0.018, S.brass, 6);
}

function head(h: Rig): void {
  // Side profile, extruded across: [z, y]
  const profile = (w: number, o: ReadonlyArray<readonly [number, number]>, bevel: number): BufferGeometry => plate(o, w, bevel);
  const side: Vec3 = [0, -Math.PI / 2, 0];
  h.add(cylinder(0.25, 0.21, 0.07, 24), S.steel, [0, 0.6, 0]);
  h.add(profile(0.24, [[-0.2, 0.63], [0.19, 0.63], [0.27, 0.72], [0.21, 0.9], [0.07, 1.0], [-0.17, 1.0], [-0.25, 0.9], [-0.25, 0.7]], 0.02), T.pale, [0, 0, 0], side);
  // Cheek armour, slimmer than the body so the seam shows
  h.add(profile(0.05, [[-0.15, 0.65], [0.16, 0.65], [0.23, 0.73], [0.18, 0.87], [0.06, 0.955], [-0.14, 0.955], [-0.21, 0.88], [-0.21, 0.72]], 0.016), S.armor, [0.14, 0, 0], side, true);
  // Roof and brow plates
  h.add(slab(0.2, 0.04, 0.17, 0.035, 0.014), S.armor, [0, 1.01, 0.0]);
  h.add(block(0.2, 0.035, 0.15, { bevel: 0.012 }), S.armor, [0, 0.965, 0.15], [0.62, 0, 0]);
  h.add(chip(0.05, 0.01, 0.1), T.mark, [0, 0.984, 0.16], [0.62, 0, 0]);
  // Tracking eye: hooded housing, one large lens and two range finders
  h.add(block(0.19, 0.14, 0.09, { bevel: 0.022 }), S.gunmetal, [0, 0.805, 0.245], [-0.3, 0, 0]);
  h.add(lathe([[0.034, 0], [0.055, 0], [0.055, 0.03], [0.044, 0.035], [0.034, 0.012]], 16, true), S.steel, [0, 0.813, 0.285], [Math.PI / 2 - 0.3, 0, 0]);
  h.add(rod(0.04, 0.012, 14), S.glass, [0, 0.816, 0.294], [Math.PI / 2 - 0.3, 0, 0]);
  h.add(rod(0.017, 0.016, 10), EYE, [0, 0.818, 0.297], [Math.PI / 2 - 0.3, 0, 0]);
  h.add(block(0.13, 0.014, 0.055, { bevel: 0.005 }), S.steel, [0, 0.878, 0.29], [0.2, 0, 0]);
  for (const x of [-0.071, 0.071]) h.add(rod(0.013, 0.012, 8), T.windowBlue, [x, 0.835, 0.283], [Math.PI / 2 - 0.3, 0, 0]);
  h.add(block(0.2, 0.05, 0.04, { bevel: 0.012 }), S.gunmetal, [0, 0.69, 0.252], [0.5, 0, 0]);
  // Trunnions carry the boxes
  h.add(cylinder(0.055, 0.055, 0.5, 14), S.steel, [0, 0.92, 0], [0, 0, Math.PI / 2]);
  h.add(cylinder(0.082, 0.082, 0.05, 16), S.gunmetal, [0.18, 0.92, 0], [0, 0, Math.PI / 2], true);
  h.add(cylinder(0.02, 0.02, 0.24, 8), T.pale, [0.2, 0.76, 0.1], [0.5, 0, -0.18], true);
  // Electronics pack with radiator and hoses to the launchers
  h.add(block(0.2, 0.2, 0.1, { bevel: 0.025 }), S.armorDark, [0, 0.81, -0.285]);
  vent(h, [0, 0.82, -0.34], 0.15, 0.13, 4, [-Math.PI / 2, 0, 0]);
  for (const s of [1, -1]) h.pipe([[0.07 * s, 0.73, -0.3], [0.17 * s, 0.71, -0.27], [0.22 * s, 0.82, -0.18]], 0.019, S.rubber, 6);
}

/** One launch box: dark frame, separate armour shells, four tubes with a round in each. */
function rack(r: Rig, rounds: ReadonlyArray<string>, s: 1 | -1): void {
  const rot: Vec3 = [-TILT, 0, 0];
  const along: Vec3 = [Math.PI / 2 - TILT, 0, 0];
  const put = (g: BufferGeometry, surface: Surface, x: number, y: number, z: number, turn: Vec3 = rot): void => { r.add(g, surface, inRack(s, x * s, y, z), turn); };

  put(block(0.24, 0.24, 0.54, { bevel: 0.02 }), S.gunmetal, 0, 0, 0);
  // Armour shells on top, outside and below, split where the band runs round
  for (const [z, d] of [[0.115, 0.26], [-0.16, 0.2]] as const) {
    put(block(0.235, 0.035, d, { bevel: 0.012 }), S.armor, 0, 0.127, z);
    put(block(0.035, 0.225, d, { bevel: 0.012 }), S.armor, 0.127, 0, z);
    put(block(0.2, 0.03, d, { bevel: 0.01 }), S.armorDark, 0, -0.125, z);
  }
  put(block(0.275, 0.275, 0.035, { bevel: 0.01 }), S.steel, 0, 0, -0.04);
  put(chip(0.05, 0.01, 0.17), T.mark, 0.06, 0.147, 0.12);
  put(chip(0.17, 0.01, 0.035), S.hazard, 0, 0.147, -0.2);
  for (const x of [-0.085, 0.085]) for (const z of [0.215, -0.09]) put(rod(0.011, 0.02, 6), T.pale, x, 0.146, z);
  put(chip(0.012, 0.03, 0.17), S.gunmetal, 0.148, 0.03, 0.12);
  put(block(0.02, 0.15, 0.2, { bevel: 0.008 }), T.pale, -0.124, 0.015, 0.13);
  put(chip(0.012, 0.022, 0.14), S.hazard, -0.134, 0.045, 0.13);
  // Bezel with a cross web between the tubes
  for (const e of [1, -1]) {
    put(block(0.3, 0.036, 0.07, { bevel: 0.012 }), T.pale, 0, 0.132 * e, 0.265);
    put(block(0.036, 0.23, 0.07, { bevel: 0.012 }), T.pale, 0.132 * e, 0, 0.265);
  }
  put(chip(0.23, 0.23, 0.01), T.black, 0, 0, 0.272);
  // Rear blast plate
  put(block(0.26, 0.26, 0.04, { bevel: 0.014 }), S.steel, 0, 0, -0.275);

  const collar = lathe([[0.042, -0.02], [0.056, -0.02], [0.056, 0.025], [0.046, 0.032], [0.042, 0.0]], 14, true);
  const nose = lathe([[0.038, -0.05], [0.038, 0.015], [0.031, 0.05], [0.017, 0.085], [0, 0.1]], 12);
  const nozzle = lathe([[0.03, 0.04], [0.036, 0.0], [0.047, -0.025], [0.036, -0.025], [0.022, 0.0]].reverse() as [number, number][], 12, true);
  TUBES.forEach(([x, y], i) => {
    put(collar, S.steel, x, y, 0.28, along);
    const to = r.on(rounds[i]);
    const shell = (g: BufferGeometry, surface: Surface, z: number): void => { to.add(g, surface, inRack(s, x * s, y, z), along); };
    shell(nose, MISSILE, 0.3);
    shell(lathe([[0.0385, 0], [0.0395, 0.002], [0.0395, 0.012], [0.037, 0.016]], 12, true), WARHEAD, 0.3);
    shell(rod(0.013, 0.03, 8, 0.004), EYE, 0.4);
    put(nozzle, S.gunmetal, x, y, -0.3, along);
    put(rod(0.024, 0.01, 8), T.black, x, y, -0.304, along);
  });
  // Lifting lug at the hinge
  put(block(0.05, 0.13, 0.13, { bevel: 0.015 }), S.steel, -0.137, -0.03, -0.02);
}

/** Sweeping search radar: wide curved reflector leaning back on a mast, feed horn held out in front. */
function radar(r: Rig): void {
  const c = r.frame([0, 0, -0.13]);
  c.add(cylinder(0.05, 0.075, 0.06, 14), S.gunmetal, [0, 1.03, 0]);
  c.add(cylinder(0.034, 0.034, 0.07, 10), S.steel, [0, 1.085, 0]);
  c.add(block(0.09, 0.07, 0.11, { bevel: 0.018 }), S.armor, [0, 1.145, -0.02]);
  // Reflector: a parabolic strip, its face turned a little to the sky
  const low: Vec3[] = [];
  const high: Vec3[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 4 - 1;
    const x = u * 0.21;
    const bow = u * u * 0.1;
    low.push(c.place([x, 1.13 + u * u * 0.02, -0.03 + bow]));
    high.push(c.place([x * 0.92, 1.285 - u * u * 0.035, -0.125 + bow]));
  }
  r.b.add(r.part, sheet(low, high, 0.014, 2), T.mark);
  r.b.add(r.part, horn(high, 0.011, 0.011, 5, 12), S.hazard);
  r.b.add(r.part, horn(low, 0.011, 0.011, 5, 12), S.steel);
  for (const x of [-0.11, 0, 0.11]) c.add(chip(0.014, 0.17, 0.026), S.gunmetal, [x * 0.96, 1.205, -0.094 + (x / 0.21) ** 2 * 0.1], [-0.55, 0, 0]);
  c.pipe([[0, 1.14, 0.03], [0, 1.15, 0.09], [0, 1.19, 0.13]], 0.01, S.steel, 5);
  c.add(cylinder(0.018, 0.032, 0.05, 8), S.gunmetal, [0, 1.205, 0.12], [-1.0, 0, 0]);
}
