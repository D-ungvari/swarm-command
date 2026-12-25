import type { BufferGeometry } from 'three';
import {
  block, clamp01, coil, cylinder, horn, lathe, ModelBuilder, Pattern, plate, S, smooth, tint,
  type AnimState, type Model, type PartPose, type Placement, type Poses, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { swing } from './radial';
import { beam, bolts, box, DARK, fuse, HALF_PI, hull, louvres, MECH, PALE, piston, rod, stage, turned } from './parts';

const BLACK = tint(S.frame, 0x0d0e11, { rough: 0.8 });
const STRIPES = tint(S.hazard, 0xc98f22, { pattern: Pattern.Hazard });
const SPARK = tint(S.lightBlue, 0xcfe6ff, { glow: 2 });
const SCOPE = tint(S.lightGreen, 0x38ff86, { glow: 1.4 });
const AMBER = tint(S.lightWarm, 0xff7a26, { glow: 1 });
/** Height of the gun axis. */
const AXIS = 0.66;
/** Height of the swivel, and how far the head hangs below the place it is drawn at. */
const NECK = 0.26;
const DROP = 0.16;
/** Distance of the hinges of the petals from the middle. */
const HINGE = 0.25;
const SLATE = tint(S.hull, 0x59626c, { metal: 0.4 });
const DIAGONALS = [0, 1, 2, 3].map((i) => Math.PI / 4 + i * HALF_PI);
const FEET = DIAGONALS.map((_, i) => `foot${i}`);
/** Shots of one burst and the seconds between them, as the renderer draws them. */
const BURST = 4;
const GAP = 1 / 30;
const SIXTH = Math.PI / 3;

/** Turned shape with flat faces, one of them toward +Z. */
function faceted(profile: ReadonlyArray<readonly [number, number]>, sides: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const geometry = lathe(profile, sides, true).rotateY(Math.PI / sides);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Drop-in sentry gun: the capsule it came in lies open round it as four painted petals. On the small hub in the middle turns one
 * rotary cannon, far too large for its mount, between two short shields, fed by a belt from a yellow ammunition drum.
 */
export function autoTurret(): Model {
  const b = new ModelBuilder();
  b.part('base').part('head', [0, NECK, 0], 'base').part('gun', [0, AXIS, -0.02], 'head').part('spin', [0, AXIS, 0], 'gun')
    .part('shieldL', [0.12, 0.5 - DROP, 0], 'head').part('shieldR', [-0.12, 0.5 - DROP, 0], 'head').part('lamp', [0, AXIS + 0.16, -0.36], 'gun')
    .part('sparks', [0, 0.5 - DROP, 0.02], 'head');
  DIAGONALS.forEach((a, i) => b.part(FEET[i], [Math.sin(a) * HINGE, 0.12, Math.cos(a) * HINGE], 'base'));
  buildBase(b);
  buildHead(b);
  buildGun(b);
  buildSparks(b);
  return b.build({ height: 0.92, radius: 0.76, muzzles: [{ part: 'gun', at: [0, AXIS, 0.7] }] }, animate);
}

const noise = (n: number): number => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };

/**
 * Folded (`alt` 1) it is a pod: feet up against the ring, head sunk, shields shut round the gun that points to the sky. Unfolding
 * runs in stages: feet slam down, the head rises, the shields part, the gun swings level.
 */
function animate(p: Poses, s: AnimState): void {
  const out = 1 - clamp01(s.alt);
  const feet = stage(out, 0, 0.3);
  const rise = stage(out, 0.26, 0.58);
  const part = stage(out, 0.5, 0.78);
  const level = stage(out, 0.62, 0.94);
  const awake = stage(out, 0.9, 1);
  const time = s.time + s.seed * 23;
  const idle = (1 - s.combat) * awake * Math.exp(-s.death * 6);

  // ---- The search: every couple of seconds a new bearing, reached in four small servo steps; the gun looks up or down after it
  const pace = time * 0.52;
  const k = Math.floor(pace);
  const u = pace - k;
  const q = clamp01(u / 0.42) * 4;
  const steps = (Math.floor(q) + smooth((q - Math.floor(q)) * 2)) / 4;
  const here = (noise(k) - 0.5) * 2.7;
  const last = (noise(k - 1) - 0.5) * 2.7;
  const moving = u < 0.42 ? 1 : 0;
  const settle = u > 0.42 ? Math.exp(-(u - 0.42) * 26) * Math.sin((u - 0.42) * 90) : 0;
  const tilt = noise(k + 31) * 0.22 - 0.06;
  const tiltBefore = noise(k + 30) * 0.22 - 0.06;
  const nod = tiltBefore + (tilt - tiltBefore) * smooth((u - 0.46) * 9);

  // ---- The burst: every round knocks the gun back, the climb adds up and is caught again
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  let kick = 0;
  let climb = 0;
  if (since >= 0) {
    const n = Math.min(BURST - 1, Math.floor(since / GAP));
    kick = Math.exp(-(since - n * GAP) * 24);
    climb = ((n + 1) / BURST) * Math.exp(-Math.max(0, since - (BURST - 1) * GAP) * 11);
  }
  const brace = coil(s, 0.08);

  const { base, head, gun, shieldL, shieldR, lamp, sparks } = p;
  sparks.sx = sparks.sy = sparks.sz = 0.0001;
  // In a fight it ducks behind its shields
  head.y = -0.1 * (1 - rise) - 0.045 * s.combat * awake - 0.012 * kick;
  head.ry = s.aim * s.combat + (last + (here - last) * steps + settle * 0.03) * idle - climb * 0.025 * Math.sin(s.time * 60);
  head.rx = -climb * 0.055 - kick * 0.02 + brace * 0.03;
  gun.rx = (nod + settle * 0.012) * idle + 0.03 * s.combat - 0.075 * climb + 0.04 * brace - 1.42 * (1 - level) - Math.sin(level * Math.PI) * 0.05;
  gun.y = -0.05 * (1 - level);
  // Axis of the recoil follows the gun
  const back = 0.11 * kick + 0.04 * climb - 0.03 * brace - 0.035 * s.combat * awake;
  gun.z = -back * Math.cos(gun.rx);
  gun.y += back * Math.sin(gun.rx);

  // Barrels turn a whole number of sixths in one attack, so that attacks join without a jump, and run down afterwards
  const speed = (18 * SIXTH) / s.attackPeriod;
  const coast = 12 * SIXTH;
  const beyond = Math.max(0, s.sinceAttack - s.attackPeriod);
  p.spin.rz = speed * Math.min(s.sinceAttack, s.attackPeriod) + coast * (1 - Math.exp((-beyond * speed) / coast))
    + smooth(s.combat) * SIXTH * 8 + (moving ? steps : 1) * SIXTH + k * SIXTH;

  // Shields: shut round the gun, open, pulled a little closer in a fight; they rattle with the burst
  const rattle = climb * Math.sin(s.time * 170) * 0.012 + 0.05 * kick;
  const shut = 1 - part;
  const follow = (here - last) * (moving ? 0.05 : 0) * idle;
  shieldL.ry = -0.5 * shut - 0.2 * s.combat * part - rattle + follow;
  shieldR.ry = 0.5 * shut + 0.2 * s.combat * part + rattle + follow;
  shieldL.x = -0.1 * shut;
  shieldR.x = 0.1 * shut;
  shieldL.rx = shieldR.rx = 0.17 * shut + 0.05 * s.combat * part - 0.06 * kick;
  shieldL.rz = 0.03 * Math.sin(part * Math.PI);
  shieldR.rz = -shieldL.rz;
  const beat = s.time / (s.combat > 0.5 ? 0.3 : 1.1);
  lamp.sx = lamp.sy = lamp.sz = Math.max(0.0001, (beat - Math.floor(beat) < 0.5 ? 1 : 0.25) * awake);

  // Feet slam down one after the other and the ring jumps
  for (let i = 0; i < 4; i++) {
    const down = clamp01(feet * 1.3 - i * 0.1);
    swing(p[FEET[i]], DIAGONALS[i], -1.75 * (1 - down * down));
  }
  base.y = 0.05 * Math.sin(clamp01((out - 0.2) / 0.16) * Math.PI) - 0.006 * kick;

  if (out > 0.02 && out < 0.25) crackle(sparks, s.time, 0.4);

  if (s.death > 0) {
    // The feet give way on one side and it falls over that way, a shield torn off and the gun swinging
    const t = clamp01(s.death * 3);
    const fall = t * t;
    const sway = Math.exp(-s.death * 5) * Math.sin(s.death * 26) * t;
    base.rz = 1.32 * fall;
    base.rx = 0.1 * fall;
    base.y = 0.05 * Math.sin(t * Math.PI) + 0.05 * fall;
    base.x = 0.2 * fall;
    for (let i = 0; i < 2; i++) swing(p[FEET[i]], DIAGONALS[i], -0.8 * fall);
    swing(p[FEET[2]], DIAGONALS[2], -1.3 * fall);
    swing(p[FEET[3]], DIAGONALS[3], -0.9 * fall);
    head.rz = 0.2 * fall;
    head.rx = 0.1 * fall;
    head.y = -0.1 * fall;
    head.ry += 0.5 * fall;
    gun.rx = 0.55 * fall + 0.16 * sway;
    shieldL.rz = -1.15 * fall;
    shieldL.x = 0.12 * fall;
    shieldL.y = -0.2 * fall;
    shieldR.rz = 0.42 * fall;
    lamp.sx = lamp.sy = lamp.sz = Math.sin(s.death * 80) > 0.3 && t < 0.9 ? 1 : 0.0001;
    if (s.death < 0.95) crackle(sparks, s.death, 1.05 - 0.4 * s.death);
  }
}

/** A short circuit: the star of sparks jumps to another place and size a few times a second, and is gone in between. */
function crackle(sparks: PartPose, time: number, strength: number): void {
  const n = Math.floor(time * 22);
  if (noise(n + 7) < 0.35) return;
  sparks.sx = sparks.sy = sparks.sz = (0.5 + 0.8 * noise(n)) * strength;
  sparks.ry = noise(n + 1) * 6.28;
  sparks.rx = noise(n + 2) * 1.6;
  // Out of the broken shield arms, on one side or the other
  sparks.x = noise(n + 3) < 0.5 ? -0.17 : 0.17;
  sparks.y = 0.05 + 0.12 * noise(n + 4);
}

function buildSparks(b: ModelBuilder): void {
  for (let i = 0; i < 7; i++) {
    const yaw = i * 2.4;
    const up = 0.5 + ((i * 5) % 7) * 0.17;
    b.add('sparks', box(0.008, 0.07 + (i % 3) * 0.05, 0.008), SPARK, {
      at: [Math.sin(yaw) * Math.sin(up) * 0.17, 0.5 - DROP + Math.cos(up) * 0.17, 0.02 + Math.cos(yaw) * Math.sin(up) * 0.17],
      rot: [Math.cos(yaw) * up, 0, -Math.sin(yaw) * up],
    });
  }
}

function buildBase(b: ModelBuilder): void {
  // Small hub on the ground with a swivel post
  b.add('base', faceted([[0.12, 0.02], [0.27, 0.01], [0.3, 0.035], [0.3, 0.085], [0.24, 0.13], [0.15, 0.145], [0.13, 0.12]], 12), SLATE);
  b.add('base', lathe([[0.15, 0.1], [0.15, 0.14], [0.1, 0.16], [0.085, 0.18], [0.085, 0.2], [0.13, 0.215], [0.13, 0.245], [0.09, 0.255], [0, 0.255]], 14, true), DARK);
  b.add('base', fuse(Array.from({ length: 6 }, (_, i) => [box(0.04, 0.02, 0.026), { at: [Math.sin(i * SIXTH) * 0.132, 0.23, Math.cos(i * SIXTH) * 0.132], rot: [0, i * SIXTH, 0] as Vec3 }])), PALE);

  // Petal of the capsule: a curved shell lying on its back edge, painted outside, ribbed at the rim, a claw at the tip
  const shell: Array<[number, number]> = [[0.2, 0.1], [0.24, 0.15], [0.36, 0.168], [0.5, 0.14], [0.62, 0.075], [0.7, 0], [0.655, 0], [0.59, 0.045], [0.48, 0.095], [0.36, 0.118], [0.26, 0.105]];
  const paint = (z0: number, z1: number, y0: number, y1: number): Array<[number, number]> => [[z0, y0 - 0.006], [z1, y1 - 0.006], [z1 + 0.012, y1 + 0.016], [z0 + 0.006, y0 + 0.02]];
  DIAGONALS.forEach((yaw, i) => {
    const place: Placement = { rot: [0, yaw, 0] };
    const add = (g: BufferGeometry, surface: Surface, to = FEET[i]): void => { b.add(to, g, surface, place); };
    add(hull(shell, 0.27, { bevel: 0.012, front: 0.62 }), SLATE);
    add(hull(paint(0.27, 0.485, 0.158, 0.146), 0.235, { bevel: 0.007, front: 0.96 }), S.armor);
    add(hull(paint(0.5, 0.615, 0.14, 0.078), 0.2, { bevel: 0.007, front: 0.84 }), i % 2 ? S.armor : STRIPES);
    add(hull([[0.625, 0.07], [0.7, 0.055], [0.735, 0], [0.64, 0]], 0.13, { bevel: 0.008, front: 0.75 }), PALE);
    add(fuse([-0.085, 0.085].map((x) => [bolts([[x, 0, 0]], 0.011, 0.012), { at: [0, 0.184, 0.3] }] as const)), DARK);
    // Hinge on the hub, and the ram that throws the petal open
    add(fuse([[block(0.2, 0.06, 0.08, { bevel: 0.012, taper: [0.9, 0.7] }), { at: [0, 0.125, 0.25] }]]), DARK, 'base');
    const [sleeve, shaft] = piston([0, 0.15, 0.15], [0, 0.185, 0.33], 0.018);
    add(sleeve, DARK);
    add(shaft, PALE);
  });
}

function buildHead(b: ModelBuilder): void {
  const head = (g: BufferGeometry, surface: Surface, [x, y, z]: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], mirror?: true): void => {
    b.add('head', g, surface, { at: [x, y - DROP, z], rot }, mirror);
  };
  // Swivel and yoke
  head(faceted([[0.05, 0.4], [0.12, 0.405], [0.14, 0.425], [0.14, 0.46], [0.11, 0.49], [0, 0.49]], 12), MECH);
  head(hull([[-0.12, 0.47], [0.1, 0.47], [0.13, 0.55], [0.09, 0.7], [-0.09, 0.7], [-0.15, 0.58]], 0.17, { bevel: 0.016, top: 0.75 }), DARK);
  head(hull([[0.09, 0.49], [0.125, 0.49], [0.156, 0.56], [0.114, 0.69], [0.08, 0.69]], 0.11, { bevel: 0.01, top: 0.7 }), S.armor);
  head(fuse([[louvres(0.05, 0.07, 4, 0.016), { at: [0, 0.625, 0.142], rot: [1.25, 0, 0] }]]), DARK);
  head(hull([[-0.045, 0.62], [0.045, 0.62], [0.06, 0.72], [0.05, 0.86], [0.02, 0.9], [-0.02, 0.9], [-0.05, 0.86], [-0.06, 0.72]], 0.03, { bevel: 0.007 }), MECH, [0.118, 0, -0.02], [0, 0, 0], true);
  head(cylinder(0.034, 0.034, 0.05, 12, 0.006), PALE, [0.13, AXIS + DROP, -0.02], [0, 0, HALF_PI], true);
  // Ammunition drum behind the yoke; the belt climbs out of it
  head(cylinder(0.12, 0.12, 0.17, 14, 0.014), S.hazard, [0.055, 0.56, -0.24], [0, 0, HALF_PI]);
  head(cylinder(0.075, 0.075, 0.182, 12, 0.008), DARK, [0.055, 0.56, -0.24], [0, 0, HALF_PI]);
  head(block(0.09, 0.08, 0.14, { bevel: 0.012 }), DARK, [0.03, 0.54, -0.13]);
  head(horn([[-0.05, 0.49, -0.1], [-0.12, 0.5, -0.17], [-0.12, 0.66, -0.2], [-0.06, 0.77, -0.17]], 0.013, 0.013, 7, 12), S.rubber);

  // Short shields, drawn facing +Z and then turned outward and leaned back
  const place: Placement = { at: [0.285, 0.52, 0.09], rot: [-0.24, 0.42, 0], scale: [0.92, 0.62, 1] };
  const add = (g: BufferGeometry, s: Surface, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]): void => {
    b.add('shieldL', fuse([[fuse([[g, { at, rot }]]), place]]), s, {}, 'shieldR');
  };
  add(plate([[-0.085, -0.36], [0.085, -0.36], [0.125, -0.31], [0.135, 0.02], [0.1, 0.14], [0.1, 0.3], [-0.1, 0.3], [-0.1, 0.14], [-0.135, 0.02], [-0.125, -0.31]], 0.046, 0.01), MECH);
  // Side wings sit a step behind
  add(plate([[-0.16, -0.24], [0.16, -0.24], [0.19, -0.19], [0.19, 0.0], [0.15, 0.09], [-0.15, 0.09], [-0.19, 0.0], [-0.19, -0.19]], 0.03, 0.008), PALE, [0, 0, -0.028]);
  // Painted cap wraps the top and carries the vent slots
  add(plate([[-0.118, 0.17], [-0.07, 0.215], [0.07, 0.215], [0.118, 0.17], [0.142, 0.21], [0.128, 0.375], [0.112, 0.392], [-0.112, 0.392], [-0.128, 0.375], [-0.142, 0.21]], 0.068, 0.01), S.armor);
  add(fuse([-2, -1, 0, 1, 2].map((k) => [box(0.017, 0.082, 0.072), { at: [k * 0.041, 0.312, 0], rot: [0, 0, -0.5] as Vec3 }] as const)), BLACK);
  // Riveted lower panel with stencil bars
  add(plate([[-0.082, -0.33], [0.082, -0.33], [0.1, -0.31], [0.1, -0.02], [0.066, 0.03], [-0.066, 0.03], [-0.1, -0.02], [-0.1, -0.31]], 0.03, 0.009), S.armor, [0, 0, 0.026]);
  add(plate([[-0.05, -0.17], [0.05, -0.17], [0.05, -0.06], [0.025, -0.03], [-0.05, -0.03]], 0.012, 0.004), S.armorDark, [0, 0, 0.041]);
  add(fuse([0, 1, 2].map((k) => [box(0.07 - k * 0.014, 0.012, 0.004), { at: [-0.012 - k * 0.007, -0.228 - k * 0.024, 0.041] }] as const)), PALE);
  add(bolts([[-0.08, 0, 0.29], [0.08, 0, 0.29], [-0.082, 0, 0.03], [0.082, 0, 0.03], [-0.165, -0.03, 0.17], [0.165, -0.03, 0.17], [-0.165, -0.03, 0.03], [0.165, -0.03, 0.03]], 0.0085, 0.01).rotateX(HALF_PI), DARK, [0, 0, 0.043]);
  add(box(0.008, 0.17, 0.004), BLACK, [0, 0.123, 0.0235]);
  add(fuse([-1, 1].map((s) => [box(0.006, 0.11, 0.006), { at: [s * 0.108, 0.09, 0.022], rot: [0, 0, s * 0.27] as Vec3 }] as const)), AMBER);
  // Back: ribs, and the arms that carry the plate
  add(fuse([-1, 1].map((s) => [block(0.024, 0.6, 0.03, { bevel: 0.006 }), { at: [s * 0.06, 0, -0.045] as Vec3 }] as const)), DARK);
  add(fuse([0.21, 0.05, -0.13, -0.29].map((y) => [block(0.18, 0.026, 0.024, { bevel: 0.005 }), { at: [0, y, -0.052] as Vec3 }] as const)), MECH);
  for (const [from, to] of [[[0.08, 0.37, -0.02], [0.24, 0.4, 0.08]], [[0.09, 0.48, -0.02], [0.25, 0.57, 0.05]]] as const) {
    b.add('shieldL', beam(from, to, 0.04, 0.045, { bevel: 0.008 }), DARK, {}, 'shieldR');
  }
  b.add('shieldL', rod([0.1, 0.42, -0.05], [0.25, 0.51, 0.035], 0.013, 8), PALE, {}, 'shieldR');
}

function buildGun(b: ModelBuilder): void {
  const gun = (g: BufferGeometry, s: Surface, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]): void => {
    b.add('gun', g, s, { at: [at[0], AXIS + at[1], at[2]], rot });
  };
  // Receiver: long box high at the back, ribs and a painted spine
  gun(hull([[-0.46, -0.05], [-0.4, -0.085], [0.0, -0.085], [0.05, -0.06], [0.05, 0.05], [-0.04, 0.085], [-0.4, 0.1], [-0.46, 0.07]], 0.18, { bevel: 0.016, top: 0.86 }), DARK);
  gun(hull([[-0.4, 0.09], [-0.06, 0.077], [-0.08, 0.108], [-0.37, 0.124]], 0.1, { bevel: 0.007, top: 0.85 }), S.armor);
  gun(fuse([0, 1, 2, 3].map((k) => [block(0.122, 0.018, 0.02, { bevel: 0.004 }), { at: [0, 0.117 - k * 0.0025, -0.31 + k * 0.05], rot: [0.05, 0, 0] as Vec3 }] as const)), PALE);
  gun(fuse([-1, 1].map((s) => [hull([[-0.36, -0.05], [-0.05, -0.05], [-0.03, 0.0], [-0.1, 0.045], [-0.36, 0.05]], 0.014, { bevel: 0.004 }), { at: [s * 0.09, 0, 0] as Vec3 }] as const)), MECH);
  gun(hull([[-0.5, -0.045], [-0.45, -0.062], [-0.45, 0.078], [-0.5, 0.058]], 0.15, { bevel: 0.01 }), PALE);
  gun(fuse([-0.03, 0.03].map((x) => [cylinder(0.017, 0.02, 0.03, 10, 0.003), { at: [x, 0.005, -0.51], rot: [HALF_PI, 0, 0] as Vec3 }] as const)), BLACK);
  gun(turned([[0.0, 0.03], [0.088, 0.03], [0.095, 0.045], [0.095, 0.085], [0.08, 0.1], [0, 0.1]], 14), MECH);
  gun(fuse([[rod([0, 0.094, 0.02], [0, 0.094, 0.315], 0.012, 8)]]), PALE);
  gun(block(0.05, 0.05, 0.12, { bevel: 0.01 }), DARK, [0, -0.1, 0.04]);

  // Perforated sleeve over the muzzle half, with a painted band
  const sleeve = (profile: ReadonlyArray<readonly [number, number]>): BufferGeometry => faceted(profile, 10).rotateX(HALF_PI);
  gun(sleeve([[0.07, 0.285], [0.09, 0.285], [0.1, 0.298], [0.107, 0.3], [0.107, 0.36], [0.1, 0.37], [0.1, 0.575], [0.108, 0.585], [0.108, 0.635], [0.092, 0.652], [0.074, 0.652], [0.074, 0.6]]), MECH);
  gun(sleeve([[0.108, 0.303], [0.114, 0.309], [0.114, 0.351], [0.108, 0.357]]), S.armor);
  // Two rails carry the sleeve past the bare barrels
  gun(fuse([-1, 1].map((s) => [box(0.014, 0.034, 0.22), { at: [s * 0.088, 0, 0.19] as Vec3 }] as const)), PALE);
  const slot = fuse([[box(0.017, 0.01, 0.062), { rot: [0, 0.5, 0] }]]);
  gun(fuse(Array.from({ length: 20 }, (_, i) => {
    const a = ((i % 10) / 10) * Math.PI * 2;
    return [slot, { at: [Math.sin(a) * 0.0925, Math.cos(a) * 0.0925, i < 10 ? 0.425 : 0.52], rot: [0, 0, -a] as Vec3 }] as const;
  })), BLACK);

  // Six barrels on two carrier discs
  const ringAt = (r: number, z: number): Vec3[] => Array.from({ length: 6 }, (_, k) => [Math.sin(k * 1.0472) * r, Math.cos(k * 1.0472) * r, z]);
  const spin = (g: BufferGeometry, s: Surface): void => { b.add('spin', g, s, { at: [0, AXIS, 0] }); };
  spin(fuse(ringAt(0.048, 0).map((at) => [turned([[0.0, 0.08], [0.0185, 0.08], [0.0185, 0.64], [0.0205, 0.645], [0.0205, 0.668], [0.017, 0.672], [0.011, 0.672], [0.01, 0.63], [0, 0.63]], 8), { at }] as const)), PALE);
  spin(fuse([[turned([[0, 0.15], [0.07, 0.15], [0.074, 0.156], [0.074, 0.176], [0, 0.18]], 12)], [turned([[0, 0.6], [0.066, 0.6], [0.07, 0.606], [0.07, 0.63], [0, 0.634]], 12)], [turned([[0, 0.1], [0.02, 0.1], [0.02, 0.65], [0, 0.66]], 8)]]), DARK);

  // Belt: cartridges fanned along an arch from the drum into the right of the receiver
  const N = 20;
  const arch = (t: number): Vec3 => {
    const a = -0.5 + t * 3.5;
    return [0.1 + 0.115 * Math.sin(Math.min(Math.PI, Math.max(0, a))) + 0.02 * (1 - t), 0.0 + 0.155 * -Math.cos(a) * (a > 1.57 ? 0.75 : 1) - 0.06, -0.24];
  };
  const shells: Array<readonly [BufferGeometry, Placement]> = [];
  const links: Array<readonly [BufferGeometry, Placement]> = [];
  const round = turned([[0, -0.07], [0.0125, -0.07], [0.0125, 0.035], [0.007, 0.055], [0.003, 0.075]], 7);
  for (let i = 0; i < N; i++) {
    const at = arch(i / (N - 1));
    const next = arch((i + 0.5) / (N - 1));
    shells.push([round, { at }]);
    links.push([block(0.012, 0.022, 0.05, { bevel: 0.003 }), { at: next, rot: [0, 0, Math.atan2(next[1] - at[1], next[0] - at[0])] }]);
  }
  gun(fuse(shells), S.brass);
  gun(fuse(links), DARK);
  gun(block(0.05, 0.08, 0.17, { bevel: 0.01 }), MECH, [0.105, 0.05, -0.24]);

  // Twin scopes on the other side, one above the other
  for (const [y, z] of [[0.075, -0.1], [-0.02, -0.14]] as const) {
    gun(fuse([[turned([[0, -0.1], [0.036, -0.1], [0.044, -0.088], [0.044, 0.07], [0.05, 0.078], [0.05, 0.098], [0.042, 0.106], [0.036, 0.1], [0, 0.1]], 6)]]), MECH, [-0.155, y, z]);
    gun(box(0.052, 0.014, 0.006), SCOPE, [-0.155, y, z + 0.103], [0, 0, 0.5]);
    gun(block(0.06, 0.03, 0.05, { bevel: 0.006 }), DARK, [-0.115, y, z]);
    gun(turned([[0.0445, -0.03], [0.049, -0.026], [0.049, 0.0], [0.0445, 0.004]], 6), S.armor, [-0.155, y, z]);
  }
  gun(cylinder(0.014, 0.018, 0.04, 10, 0.003), DARK, [0, 0.14, -0.36]);
  b.add('lamp', cylinder(0.012, 0.014, 0.02, 10, 0.003), AMBER, { at: [0, AXIS + 0.168, -0.36] });
}
