import {
  block, clamp01, cylinder, Detail, footAhead, footLift, gem, horn, lathe, ModelBuilder, plate, recoil, ring, S, smooth, sphere, tint,
  type AnimState, type Model, type Placement, type Poses, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import type { BufferGeometry } from 'three';
import { mound } from '../zerg/anatomy';
import { swing } from './radial';
import { along, beam, bolts, box, DARK, fuse, HALF_PI, hide, hull, louvres, MECH, PALE, rod, stage, turned } from './parts';

/** Sensor and warhead glow. */
const EYE = tint(S.lightRed, 0xff1204, { glow: 0.95, detail: Detail.None });
const PUPIL = tint(S.lightWarm, 0xffb060, { glow: 2.4 });
const CORE = tint(S.lightWarm, 0xffa040, { glow: 2.2 });
/** Small status lamps and joint caps. */
const AMBER = tint(S.lightWarm, 0xff7a26, { glow: 0.9 });
const BLACK = tint(S.frame, 0x0d0e11, { rough: 0.8 });
const DEAD_GLASS = tint(S.glass, 0x2a0806);
const WARHEAD = tint(S.hazard, 0xc9301a, { rough: 0.4 });
/** Leg blades: bare steel, worn bright. */
const BARE = tint(S.hull, 0xc3c8cc, { metal: 0.6, rough: 0.36, wear: 0.7 });
const SOIL: Surface = { color: 0x6b5344, metal: 0, rough: 0.95 };

const LEGS = [0, 1, 2, 3] as const;
const YAW = LEGS.map((i) => Math.PI / 4 + i * HALF_PI);
const SIN = YAW.map(Math.sin);
const COS = YAW.map(Math.cos);
const THIGHS = LEGS.map((i) => `thigh${i}`);
const SHINS = LEGS.map((i) => `shin${i}`);
const SPIKES = LEGS.map((i) => `spike${i}`);

// Leg joints in the plane of the leg: [distance from the body axis, height]
const HIP = [0.122, 0.195] as const;
const KNEE = [0.262, 0.335] as const;
const ANKLE = [0.376, 0.2] as const;
const FOOT = [0.432, 0] as const;
const L1 = Math.hypot(KNEE[0] - HIP[0], KNEE[1] - HIP[1]);
const L2 = Math.hypot(ANKLE[0] - KNEE[0], ANKLE[1] - KNEE[1]);
const REST1 = Math.atan2(HIP[1] - KNEE[1], KNEE[0] - HIP[0]);
const REST2 = Math.atan2(KNEE[1] - ANKLE[1], ANKLE[0] - KNEE[0]);

/** Ground covered in one round of steps, and the share of it a foot stands. */
const STRIDE = 0.66;
const STANCE = 0.52;
/** The renderer runs `stride` on by this much per radian while the mine turns on the spot. */
const PIVOT = 0.282;
/** How far the body sinks when it digs in: only the lid stays above the ground. */
const DEPTH = 0.374;
const BODY_SCALE = 1.12;
/** The missile is modelled this far from its tube, up and forward in the open, so that the drum does not shade it. */
const STORE = [0.1, 0.37] as const;

/** Octagonal turned shape with flat faces, one of them toward +Z. */
function oct(profile: ReadonlyArray<readonly [number, number]>): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const geometry = lathe(profile, 8, true).rotateY(Math.PI / 8);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Puts the point of leg `i` on (x, y, z), measured from the body axis and the height the hips are at. `lean` tips the spike: negative
 * sends its point outward.
 */
function placeLeg(p: Poses, i: number, x: number, y: number, z: number, lean: number): void {
  const fx = x - SIN[i] * HIP[0];
  const fz = z - COS[i] * HIP[0];
  const far = Math.hypot(fx, fz);
  const yaw = Math.atan2(fx * COS[i] - fz * SIN[i], fx * SIN[i] + fz * COS[i]);
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  const dr = FOOT[0] - ANKLE[0];
  const dy = FOOT[1] - ANKLE[1];
  const reach = far - (dr * cl + dy * sl);
  const height = y - (-dr * sl + dy * cl) - HIP[1];
  const d = Math.max(0.03, Math.min(L1 + L2 - 0.001, Math.hypot(reach, height)));
  // The knee stands high, like a crab's
  const a1 = Math.atan2(-height, reach) - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const a2 = Math.atan2(-height - Math.sin(a1) * L1, reach - Math.cos(a1) * L1);
  swing(p[THIGHS[i]], YAW[i], a1 - REST1, yaw);
  swing(p[SHINS[i]], YAW[i], a2 - REST2 - (a1 - REST1), 0);
  swing(p[SPIKES[i]], YAW[i], lean - (a2 - REST2), 0);
}

const noise = (n: number): number => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };

/**
 * Walking mine: an eight-sided launcher drum with one red eye under a scowling brow and two aerials, carried on four high-kneed legs
 * that end in steel spikes. It scuttles like a crab. Dug in, only the lid of the launcher shows.
 */
export function widowMine(): Model {
  const b = new ModelBuilder();
  b.part('chassis', [0, HIP[1], 0])
    .part('body', [0, 0.25, 0], 'chassis')
    .part('lid', [0, 0.392, -0.108], 'body')
    .part('lamp', [0, 0.43, 0], 'lid')
    .part('missile', [0, 0.3 + STORE[0], STORE[1]], 'body')
    .part('eye', EYE_AT, 'body')
    .part('brow', EYE_AT, 'body')
    .part('aerials', [0, 0.36, -0.06], 'body');
  for (const i of LEGS) {
    const at = (j: readonly [number, number]): Vec3 => [SIN[i] * j[0], j[1], COS[i] * j[0]];
    b.part(THIGHS[i], at(HIP), 'chassis').part(SHINS[i], at(KNEE), THIGHS[i]).part(SPIKES[i], at(ANKLE), SHINS[i]);
  }
  buildBody(b);
  buildLid(b);
  buildLegs(b);
  buildEarth(b);

  return b.build({ height: 0.6, radius: 0.47, muzzles: [{ part: 'body', at: [0, 0.47, 0] }] }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const dig = clamp01(s.alt);
  const up = 1 - dig;
  const time = s.time + s.seed * 17;
  const turning = Math.min(1, Math.max(0, Math.abs(s.turn) - 0.2) * 1.5) * clamp01((0.5 - s.move) * 6) * up;
  // Full steps at any speed: the pace comes from the ground covered
  const go = clamp01(s.move * 4) * (1 - turning) * up;
  const calm = (1 - clamp01(s.move * 4)) * (1 - s.combat) * up;
  const stride = s.stride + s.seed * STRIDE;
  const beat = (stride / STRIDE) * Math.PI * 2;

  // ---- Launcher: the eye flares, the lid is flung open, the missile stands in the tube at contact and is gone after it
  const contact = Math.max(0.04, Math.min(s.contactAt, s.attackPeriod * 0.7));
  const since = s.sinceAttack;
  const gone = since - contact;
  const firing = since < contact;
  // Dark until the next missile is in the tube; the lamp stutters on again shortly before
  const charge = firing || since >= s.attackPeriod ? 1 : stage(since, s.attackPeriod - 1.4, s.attackPeriod - 0.1);
  const stutter = charge >= 1 ? 1 : charge * (Math.sin(since * 61) > 0.2 - charge ? 1 : 0);
  const flare = firing ? (since / contact) ** 2 : 0;
  let open = 0;
  if (firing) open = stage(since / contact, 0.2, 0.95) * 1.05;
  else if (gone < 1.05) open = gone < 0.55 ? 1 + 0.14 * Math.exp(-7 * gone) * Math.cos(gone * 30) : 1 - stage(gone, 0.55, 0.85) + 0.05 * Math.abs(Math.sin((gone - 0.85) * 26)) * clamp01((gone - 0.85) * 90) * clamp01((1.05 - gone) * 5);
  // Buried and bored, it lifts the lid a finger's breadth and looks round
  const peekAt = time * 0.17 - Math.floor(time * 0.17);
  const peek = stage(dig, 0.9, 1) * stutter * (peekAt < 0.12 ? Math.sin((peekAt / 0.12) * Math.PI) : 0);
  p.lid.rx = -2 * open - peek * 0.16;
  p.lid.ry = peek * Math.sin(time * 5) * 0.1;
  const breath = 0.86 + 0.14 * Math.sin(s.time * (3 + 9 * s.combat) + s.seed * 6);
  const glow = Math.max(0.0001, stutter * (breath + flare * 0.9));
  p.lamp.sx = p.lamp.sz = Math.min(1.2, glow);
  p.lamp.sy = Math.min(1.7, glow);
  p.lamp.y = 0.012 * flare;
  p.eye.sx = p.eye.sy = p.eye.sz = Math.max(0.0001, stutter * (0.94 + breath * 0.06 + flare * 0.12));
  const missile = p.missile;
  hide(p, 'missile', firing ? 1 : 0);
  missile.z = -STORE[1];
  missile.y = -STORE[0] + 0.19 * stage(since / contact, 0.45, 1);
  const kickBack = recoil(s, 0.4);

  // ---- Body
  // Darting glances: it snaps to a new direction, freezes, snaps again
  const step = time * 0.85;
  const from = Math.floor(step);
  const dart = step - from;
  const look = noise(from - 1) + (noise(from) - noise(from - 1)) * smooth(dart * 6);
  const nod = noise(from + 40) - 0.5;
  const shiver = Math.exp(-dart * 9) * Math.sin(dart * 42);
  const sink = stage(dig, 0.12, 0.96);
  const drill = Math.sin(clamp01((dig - 0.08) / 0.88) * Math.PI);
  const crouch = stage(dig, 0, 0.16) * (1 - sink);
  const slew = s.turn * 0.05 * (go + turning);
  const { chassis, body, aerials, brow } = p;
  chassis.y = -DEPTH * sink - 0.045 * crouch + Math.cos(beat * 2 + 0.6) * 0.012 * (go + turning)
    + Math.sin(time * 2.1) * 0.004 * calm - kickBack * 0.045 * (1 - 0.6 * dig) - 0.02 * s.combat * up;
  chassis.x = Math.sin(beat) * 0.012 * go;
  chassis.rz = 0;
  body.sx = body.sy = body.sz = BODY_SCALE;
  // Runs a little sidelong, now over one shoulder, now over the other
  body.ry = Math.sin(s.stride * 1.1 + s.seed * 6) * 0.3 * go + Math.sin(beat) * 0.07 * (go + turning) + slew + (look - 0.5) * 1.5 * calm
    + Math.PI * 2 * sink * stage(dig, 0.1, 0.9) + Math.sin(dig * 70) * 0.06 * drill;
  body.rz = Math.sin(beat + 0.5) * 0.075 * go - s.turn * 0.02 * go + Math.sin(dig * 55) * 0.05 * drill;
  body.rx = 0.085 * go + Math.cos(beat * 2) * 0.035 * go + (nod * 0.22 + shiver * 0.03) * calm - 0.05 * s.combat * up - kickBack * 0.1 * up;
  brow.y = -(0.004 + 0.012 * s.combat + 0.01 * go) * (0.6 + 0.4 * clamp01(s.combat + go)) - (dart > 0.55 && dart < 0.62 ? 0.02 : 0) * calm;
  // Aerials lag behind everything and quiver after each jerk; underground they are drawn in
  aerials.y = -0.29 * stage(dig, 0, 0.7);
  aerials.rx = -0.14 * go + Math.cos(beat * 2 - 1.3) * 0.05 * go + shiver * 0.07 * calm + kickBack * 0.2 * Math.cos(gone * 34) * up;
  aerials.rz = -Math.sin(beat - 0.7) * 0.07 * go - s.turn * 0.035 + shiver * 0.05 * calm;

  // ---- Legs
  // One foot drums on the ground now and then
  const wait = time * 0.19;
  const drummer = Math.floor(noise(Math.floor(wait) + 7) * 4);
  const drum = (wait - Math.floor(wait)) * 5.2;
  const taps = drum < 0.75 ? Math.abs(Math.sin(drum * 4 * Math.PI)) * Math.sin((drum / 0.75) * Math.PI) * calm : 0;
  const sideways = s.turn < 0 ? -1 : 1;
  const brace = 0.03 * s.combat * up + 0.035 * crouch;
  const fall = s.death > 0 ? clamp01(s.death * 2.4) : 0;
  const drop = fall * fall;
  const curl = s.death > 0 ? smooth((s.death - 0.22) / 0.4) : 0;
  for (let i = 0; i < 4; i++) {
    const offset = (i & 1) * 0.5 + (i === 1 || i === 2 ? 0.05 : 0);
    const ahead = footAhead(stride, STRIDE, offset, STANCE);
    const lift = footLift(stride, STRIDE, offset, STANCE) * (0.1 * go + 0.07 * turning) + (i === drummer ? taps * 0.035 : 0);
    const round = YAW[i] + (sideways * ahead * turning * 0.75) / PIVOT;
    let r = FOOT[0] + brace;
    let y = lift;
    // Folding up while it drills: the spikes hold the ground first, then follow the body down
    r += (0.2 - r) * stage(dig, 0.3, 0.95);
    y += (-DEPTH - 0.075 - y) * stage(dig, 0.28, 1);
    // A dead one draws its legs in like a spider
    const late = clamp01(curl * 1.3 - i * 0.09);
    r += (0.25 + 0.03 * i - r) * late + 0.05 * Math.sin(fall * Math.PI);
    y += (0.05 + 0.04 * (i & 1)) * late;
    const x = Math.sin(round) * r;
    const z = Math.cos(round) * r + ahead * go;
    const far = Math.hypot(x - SIN[i] * HIP[0], z - COS[i] * HIP[0]);
    const lean = -(far - (FOOT[0] - HIP[0])) * (1.4 - dig) - lift * 2.4 + 1.45 * late;
    placeLeg(p, i, x - chassis.x, y - chassis.y, z, lean);
  }

  // ---- Earth: a heap grows round the lid, clods fly in bursts while it digs in or out
  const heap = stage(dig, 0.15, 0.8);
  p.mound.y = 0.106;
  p.mound.sx = p.mound.sz = Math.max(0.0001, heap);
  p.mound.sy = Math.max(0.0001, heap * (1 + drill * 0.5));
  for (let k = 0; k < 2; k++) {
    const pose = k === 0 ? p.sprayA : p.sprayB;
    // Whole bursts, three and two, so that every clod has landed when it is dug in
    const u = dig * (3 - k);
    const t = u - Math.floor(u);
    const on = dig > 0 && dig < 1 ? 1 : 0;
    pose.y = 0.2 + (1.5 * t * (1 - t) - 0.16 * t) * on;
    pose.ry = Math.floor(u) * 1.9 + k;
    pose.sx = pose.sz = Math.max(0.0001, (0.35 + 0.95 * t) * on);
    pose.sy = Math.max(0.0001, (0.7 + 0.5 * t) * on);
  }

  if (s.death > 0) {
    // Jumps, comes down on its side; the lid springs open over a dead tube
    chassis.y = Math.sin(fall * Math.PI) * 0.12 - 0.105 * drop;
    chassis.rz = 0.42 * drop;
    chassis.rx = -0.12 * drop;
    body.ry = 0.5 * drop;
    p.lid.rx = -1.2 * smooth((fall - 0.4) * 2.5);
    const dying = fall < 0.8 && Math.sin(s.death * 90) > -0.2 ? 1 - fall * 0.5 : 0.0001;
    p.lamp.sx = p.lamp.sy = p.lamp.sz = dying;
    p.eye.sx = p.eye.sy = p.eye.sz = dying;
    aerials.rx = 0.5 * drop;
    aerials.rz = -0.3 * drop;
  }
}

/** Centre of the eye ball socket. */
const EYE_AT: Vec3 = [0, 0.22, 0.13];

function buildBody(b: ModelBuilder): void {
  const around = (n: number, r: number, y: number, offset = 0): Vec3[] =>
    Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2 + offset) * r, y, Math.cos((i / n) * Math.PI * 2 + offset) * r]);

  // Lower body: drill spike, cone, hip block
  b.add('chassis', oct([[0, 0.1], [0.05, 0.1], [0.096, 0.13], [0.118, 0.165], [0.118, 0.215], [0.1, 0.232], [0, 0.232]]), MECH);
  b.add('chassis', lathe([[0, 0.045], [0.012, 0.05], [0.02, 0.07], [0.034, 0.072], [0.034, 0.082], [0.046, 0.086], [0.046, 0.105], [0, 0.105]], 12, true), PALE);
  b.add('chassis', fuse(LEGS.map((i) => [block(0.074, 0.06, 0.05, { bevel: 0.01 }), { at: [SIN[i] * 0.108, 0.19, COS[i] * 0.108], rot: [0, YAW[i], 0] as Vec3 }])), DARK);
  b.add('chassis', ring(0.112, 0.007, 16, 6), S.rubber, { at: [0, 0.235, 0] });

  // Core and the dark waist the shields hang around
  b.add('body', oct([[0, 0.236], [0.1, 0.236], [0.112, 0.25], [0.112, 0.33], [0.1, 0.345], [0.07, 0.345]]), DARK);
  // Collar with a deep launch well
  b.add('body', oct([[0.1, 0.322], [0.132, 0.33], [0.148, 0.346], [0.148, 0.366], [0.13, 0.386], [0.104, 0.39], [0.092, 0.386], [0.09, 0.376]]), MECH);
  b.add('body', cylinder(0.092, 0.092, 0.008, 16, 0), BLACK, { at: [0, 0.376, 0] });
  // Eaves over the hips, and pale clamps between them
  const eave = hull([[0.104, 0.374], [0.15, 0.352], [0.196, 0.312], [0.206, 0.322], [0.162, 0.374], [0.108, 0.392]], 0.1, { bevel: 0.007, front: 1.3 });
  const inlay = hull([[0.122, 0.386], [0.156, 0.372], [0.187, 0.342], [0.192, 0.348], [0.16, 0.38], [0.124, 0.393]], 0.05, { bevel: 0.004, front: 1.3 });
  const corners = (g: BufferGeometry): BufferGeometry => fuse(LEGS.map((i) => [g, { rot: [0, YAW[i], 0] as Vec3 }]));
  b.add('body', corners(eave), S.armor);
  b.add('body', corners(inlay), DARK);
  const clamp = hull([[0.098, 0.376], [0.128, 0.379], [0.15, 0.356], [0.157, 0.362], [0.134, 0.391], [0.1, 0.392]], 0.036, { bevel: 0.004 });
  b.add('body', fuse(LEGS.map((i) => [clamp, { rot: [0, i * HALF_PI, 0] as Vec3 }])), PALE);
  b.add('body', bolts(around(8, 0.13, 0.386, 0.32), 0.006, 0.006), PALE);
  // Struts between waist and collar
  b.add('body', fuse(LEGS.map((i) => [beam([0, 0.255, 0.108], [0, 0.332, 0.134], 0.02, 0.016, { bevel: 0.003 }), { rot: [0, YAW[i], 0] as Vec3 }])), PALE);

  // Front column: heat window, braced hatch, then the eye
  b.add('body', hull([[0.09, 0.345], [0.132, 0.338], [0.16, 0.262], [0.146, 0.236], [0.09, 0.225]], 0.084, { bevel: 0.007, top: 0.86 }), MECH);
  const face: Placement = { at: [0, 0.291, 0.1515], rot: [-0.345, 0, 0] };
  const front = (g: BufferGeometry, s: Surface): void => { b.add('body', fuse([[g, face]]), s); };
  front(fuse([[block(0.036, 0.034, 0.006, { bevel: 0.002 }), { at: [0, 0.026, 0.001] }]]), AMBER);
  front(fuse([-0.022, 0.022].map((x) => [block(0.007, 0.044, 0.012, { bevel: 0.002 }), { at: [x, 0.026, 0.002] }] as const)), PALE);
  front(fuse([[block(0.066, 0.042, 0.01, { bevel: 0.004 }), { at: [0, -0.018, 0] }]]), PALE);
  front(fuse([[box(0.05, 0.028, 0.008), { at: [0, -0.018, 0.0025] }]]), BLACK);
  front(fuse([-1, 1].map((s) => [box(0.052, 0.007, 0.008), { at: [0, -0.018, 0.005], rot: [0, 0, 0.5 * s] as Vec3 }] as const)), PALE);

  // The eye bulges out of the chin and looks slightly up, so it shows from the game camera
  const eye = (g: BufferGeometry, s: Surface): void => { b.add('body', fuse([[g, { at: EYE_AT, rot: [-0.46, 0, 0] }]]), s); };
  const lit = (g: BufferGeometry, s: Surface): void => { b.add('eye', fuse([[g, { at: EYE_AT, rot: [-0.46, 0, 0] }]]), s); };
  eye(turned([[0, -0.05], [0.044, -0.05], [0.06, -0.018], [0.06, 0.022], [0.052, 0.036], [0.052, 0.044], [0.043, 0.049], [0.038, 0.036], [0, 0.036]], 18), DARK);
  eye(turned([[0.0605, -0.008], [0.066, -0.004], [0.066, 0.012], [0.0605, 0.017]], 18), PALE);
  eye(fuse(Array.from({ length: 8 }, (_, k) => [box(0.016, 0.012, 0.018), { at: [Math.sin(k * 0.785) * 0.057, Math.cos(k * 0.785) * 0.057, 0.032], rot: [0, 0, -k * 0.785] as Vec3 }])), MECH);
  eye(fuse([[sphere(0.0375, 12), { at: [0, 0, 0.031], scale: [1, 1, 0.5] }]]), DEAD_GLASS);
  lit(fuse([[sphere(0.0385, 16), { at: [0, 0, 0.032], scale: [1, 1, 0.55] }]]), EYE);
  eye(turned([[0.026, 0.044], [0.028, 0.0485], [0.024, 0.0505], [0.021, 0.0485]], 16), BLACK);
  eye(turned([[0.013, 0.05], [0.0145, 0.0535], [0.011, 0.054], [0.009, 0.052]], 12), BLACK);
  lit(fuse([[sphere(0.0085, 8), { at: [0, 0, 0.0515], scale: [1, 1, 0.5] }]]), PUPIL);
  eye(fuse([0, 1, 2].map((k) => [box(0.006, 0.015, 0.006), { at: [Math.sin(k * 2.094) * 0.033, Math.cos(k * 2.094) * 0.033, 0.044], rot: [0, 0, -k * 2.094] as Vec3 }])), BLACK);

  // Scowling brow that comes down over the eye
  b.add('brow', fuse([[fuse([
    [plate([[0, 0.022], [0.056, 0.042], [0.05, 0.062], [0.024, 0.078], [-0.024, 0.078], [-0.05, 0.062], [-0.056, 0.042]], 0.03, 0.005), { at: [0, 0, 0.05] }],
  ]), { at: EYE_AT, rot: [-0.46, 0, 0] }]]), S.armor);
  b.add('brow', fuse([[fuse([[box(0.05, 0.007, 0.004), { at: [0, 0.06, 0.066] }]]), { at: EYE_AT, rot: [-0.46, 0, 0] }]]), S.hazard);

  // Side drums: stabiliser wheels with a warning ring
  const drum = (g: BufferGeometry, s: Surface): void => { b.add('body', fuse([[g, { at: [0.1, 0.268, 0], rot: [0, HALF_PI, 0] }]]), s, {}, true); };
  drum(turned([[0, 0], [0.048, 0], [0.052, 0.012], [0.052, 0.04], [0.044, 0.052], [0.03, 0.052], [0.026, 0.044], [0, 0.044]], 16), DARK);
  drum(turned([[0.0525, 0.014], [0.057, 0.018], [0.057, 0.036], [0.0525, 0.04]], 16), S.hazard);
  drum(turned([[0, 0.042], [0.021, 0.042], [0.021, 0.05], [0.015, 0.054], [0, 0.054]], 12), AMBER);
  drum(fuse(Array.from({ length: 4 }, (_, k) => [box(0.01, 0.03, 0.008), { at: [Math.sin(k * HALF_PI) * 0.036, Math.cos(k * HALF_PI) * 0.036, 0.052], rot: [0, 0, -k * HALF_PI] as Vec3 }])), PALE);

  // Back: power pack with louvres, filler and two hoses
  b.add('body', hull([[-0.2, 0.225], [-0.09, 0.215], [-0.09, 0.345], [-0.15, 0.342], [-0.2, 0.3]], 0.094, { bevel: 0.009, top: 0.9 }), S.armorDark);
  b.add('body', fuse([[louvres(0.066, 0.056, 4, 0.016), { at: [0, 0.262, -0.203], rot: [-HALF_PI, 0, 0] }]]), PALE);
  b.add('body', fuse([[louvres(0.06, 0.04, 3, 0.012), { at: [0, 0.325, -0.176], rot: [-0.7, 0, 0] }]]), DARK);
  b.add('body', fuse([-0.026, 0.026].map((x) => [cylinder(0.011, 0.014, 0.05, 10, 0.003), { at: [x, 0.212, -0.17] }] as const)), DARK);
  b.add('body', horn([[0.045, 0.3, -0.17], [0.085, 0.312, -0.15], [0.108, 0.29, -0.09], [0.1, 0.27, -0.04]], 0.0085, 0.0085, 7, 12), S.rubber, {}, true);
  b.add('body', horn([[0.03, 0.235, 0.14], [0.075, 0.232, 0.135], [0.1, 0.25, 0.09], [0.098, 0.262, 0.04]], 0.007, 0.007, 7, 12), S.rubber, {}, true);

  // Aerials: two tall tapering fins behind the collar
  b.add('body', block(0.036, 0.075, 0.062, { bevel: 0.008, taper: [0.85, 0.9] }), DARK, { at: [0.122, 0.352, -0.088], rot: [-0.1, -0.5, 0.0] }, true);
  const fin = hull([[-0.032, 0.0], [0.03, 0.0], [0.026, 0.07], [0.012, 0.2], [-0.008, 0.215], [-0.018, 0.2], [-0.036, 0.05]], 0.026, { bevel: 0.005, top: 0.55 });
  const tilt: Placement = { at: [0.123, 0.372, -0.092], rot: [-0.12, -0.5, -0.1] };
  const aerial = (g: BufferGeometry, s: Surface): void => { b.add('aerials', fuse([[g, tilt]]), s, {}, true); };
  aerial(fin, S.armor);
  aerial(hull([[-0.024, 0.02], [0.021, 0.02], [0.018, 0.07], [0.008, 0.165], [-0.012, 0.165], [-0.027, 0.05]], 0.034, { bevel: 0.003, top: 0.6 }), S.armorDark);
  aerial(fuse([[block(0.017, 0.034, 0.024, { bevel: 0.004, taper: [0.7, 0.7] }), { at: [0, 0.222, -0.004] }]]), PALE);
  aerial(fuse([[cylinder(0.0035, 0.0045, 0.05, 6, 0), { at: [0, 0.255, -0.004] }]]), DARK);
  aerial(fuse([[block(0.038, 0.022, 0.012, { bevel: 0.003 }), { at: [0, 0.045, 0.004] }]]), AMBER);
}

function buildLid(b: ModelBuilder): void {
  b.add('lid', oct([[0, 0.386], [0.1, 0.386], [0.113, 0.391], [0.113, 0.4], [0.098, 0.413], [0.06, 0.422], [0, 0.424]]), MECH);
  // Four painted leaves with dark gaps between them
  const leaf = hull([[0.046, 0.418], [0.098, 0.408], [0.112, 0.396], [0.12, 0.401], [0.104, 0.42], [0.048, 0.431]], 0.052, { bevel: 0.004, front: 1.75 });
  b.add('lid', fuse(LEGS.map((i) => [leaf, { rot: [0, i * HALF_PI, 0] as Vec3 }])), S.armor);
  b.add('lid', fuse(LEGS.map((i) => [box(0.014, 0.012, 0.046), { at: [SIN[i] * 0.088, 0.416, COS[i] * 0.088], rot: [0.2, YAW[i], 0] as Vec3 }])), S.hazard);
  // Lens in its bezel; the glass stays when the light is out
  b.add('lid', lathe([[0.041, 0.42], [0.054, 0.422], [0.056, 0.43], [0.052, 0.439], [0.042, 0.441], [0.04, 0.432]], 16, true), DARK);
  b.add('lid', sphere(0.04, 12), DEAD_GLASS, { at: [0, 0.427, 0], scale: [1, 0.5, 1] });
  b.add('lamp', sphere(0.041, 16), EYE, { at: [0, 0.428, 0], scale: [1, 0.58, 1] });
  b.add('lamp', sphere(0.013, 8), PUPIL, { at: [0, 0.447, 0], scale: [1, 0.6, 1] });
  // Hinge at the back and the pins that catch the lid at the front
  b.add('lid', fuse([-0.03, 0.03].map((x) => [beam([x, 0.396, -0.118], [x, 0.41, -0.085], 0.018, 0.014, { bevel: 0.003 })] as const)), PALE);
  b.add('body', cylinder(0.009, 0.009, 0.1, 8, 0), DARK, { at: [0, 0.394, -0.12], rot: [0, 0, HALF_PI] });
  // Underside, seen while it stands open
  b.add('lid', cylinder(0.082, 0.082, 0.008, 8, 0), MECH, { at: [0, 0.383, 0] });
  b.add('lid', cylinder(0.05, 0.05, 0.004, 12, 0), WARHEAD, { at: [0, 0.378, 0] });
  b.add('lid', fuse([0, 1].map((k) => [box(0.14, 0.006, 0.014), { at: [0, 0.379, 0], rot: [0, HALF_PI * k + 0.78, 0] as Vec3 }])), PALE);

  // Missile, hidden in the drum until the lid opens
  const round = (g: BufferGeometry, s: Surface, y = 0): void => { b.add('missile', g, s, { at: [0, y + STORE[0], STORE[1]] }); };
  round(lathe([[0, 0.225], [0.03, 0.225], [0.042, 0.24], [0.042, 0.315], [0.044, 0.32], [0.044, 0.328], [0.038, 0.334]], 12, true), PALE);
  round(lathe([[0.038, 0.333], [0.036, 0.345], [0.022, 0.366], [0.008, 0.375], [0, 0.376]], 12), WARHEAD);
  round(cylinder(0.026, 0.022, 0.012, 10, 0), CORE, 0.222);
  round(fuse(LEGS.map((i) => [box(0.006, 0.05, 0.03), { at: [SIN[i] * 0.05, 0.25, COS[i] * 0.05], rot: [0, YAW[i], 0] as Vec3 }])), DARK);
  round(lathe([[0.0425, 0.285], [0.0445, 0.287], [0.0445, 0.297], [0.0425, 0.299]], 12, true), S.hazard);
}

/** Everything is drawn for a leg that points along +Z, then turned into place four times. */
function buildLegs(b: ModelBuilder): void {
  const add = (parts: readonly string[], g: BufferGeometry, s: Surface): void => {
    for (const i of LEGS) b.add(parts[i], g, s, { rot: [0, YAW[i], 0] });
  };
  const at = (j: readonly [number, number], x = 0): Vec3 => [x, j[1], j[0]];
  /** Joint drum across the leg with bolted caps. */
  const joint = (parts: readonly string[], j: readonly [number, number], r: number, w: number): void => {
    add(parts, fuse([[cylinder(r, r, w, 12, r * 0.2), { at: at(j), rot: [0, 0, HALF_PI] }]]), DARK);
    add(parts, fuse([-1, 1].map((s) => [cylinder(r * 0.6, r * 0.66, 0.008, 8, 0), { at: at(j, s * (w / 2 + 0.002)), rot: [0, 0, -HALF_PI * s] as Vec3 }] as const)), PALE);
    add(parts, fuse([-1, 1].map((s) => [box(0.004, r * 0.28, r * 0.8), { at: at(j, s * (w / 2 + 0.006)), rot: [-0.5, 0, 0] as Vec3 }] as const)), AMBER);
  };

  // Thigh: hip drum, thick beam, ridged armour on its back, ram below
  add(THIGHS, cylinder(0.034, 0.04, 0.07, 12, 0.006).translate(0, HIP[1], HIP[0]), DARK);
  add(THIGHS, beam(at(HIP), at(KNEE), 0.05, 0.05, { bevel: 0.01 }), MECH);
  const thigh = along(at(HIP), at(KNEE));
  add(THIGHS, fuse([[hull([[0.012, 0.02], [0.17, 0.018], [0.198, 0.026], [0.178, 0.05], [0.09, 0.064], [0.03, 0.05]], 0.084, { bevel: 0.008, top: 0.5 }), thigh]]), S.armor);
  add(THIGHS, fuse([[hull([[0.05, 0.05], [0.11, 0.056], [0.105, 0.069], [0.06, 0.066]], 0.03, { bevel: 0.003 }), thigh]]), S.hazard);
  add(THIGHS, fuse([-1, 1].map((s) => [box(0.006, 0.02, 0.075), { ...along(at([HIP[0] + 0.05, HIP[1] + 0.05], s * 0.027), at([KNEE[0], KNEE[1]], s * 0.027)) }] as const)), DARK);
  add(THIGHS, rod([0, HIP[1] - 0.022, HIP[0] + 0.03], [0, KNEE[1] - 0.075, KNEE[0] - 0.02], 0.013, 8), DARK);
  add(THIGHS, rod([0, KNEE[1] - 0.095, KNEE[0] - 0.045], [0, KNEE[1] - 0.036, KNEE[0] + 0.012], 0.007, 6), PALE);

  // Shin: knee drum with a guard, tapering beam, plate and hose
  joint(SHINS, KNEE, 0.034, 0.066);
  const shin = along(at(KNEE), at(ANKLE));
  add(SHINS, fuse([[block(0.042, 0.044, L2, { bevel: 0.009, taper: [0.9, 1] }), { ...shin, at: [0, (KNEE[1] + ANKLE[1]) / 2, (KNEE[0] + ANKLE[0]) / 2] }]]), MECH);
  add(SHINS, fuse([[hull([[-0.045, 0.026], [-0.02, 0.042], [0.03, 0.045], [0.12, 0.034], [0.158, 0.02], [0.15, 0.012], [0.03, 0.02], [-0.03, 0.016]], 0.07, { bevel: 0.007, top: 0.62, front: 0.72 }), shin]]), PALE);
  add(SHINS, fuse([[hull([[0.03, 0.043], [0.105, 0.034], [0.1, 0.042], [0.035, 0.051]], 0.034, { bevel: 0.003, front: 0.8 }), shin]]), S.armor);
  add(SHINS, horn([[0.02, KNEE[1] - 0.03, KNEE[0] - 0.008], [0.024, 0.262, 0.286], [0.018, 0.21, 0.35]], 0.007, 0.007, 6, 6), S.rubber);

  // Spike: ankle, socket, then a four-edged lance down to the point
  joint(SPIKES, ANKLE, 0.025, 0.052);
  const spike = along(at(ANKLE), at(FOOT));
  const length = Math.hypot(FOOT[0] - ANKLE[0], FOOT[1] - ANKLE[1]);
  const lance = (profile: ReadonlyArray<readonly [number, number]>, wide: number): BufferGeometry => {
    const g = lathe(profile, 4, true).scale(wide, 1, 1).rotateX(HALF_PI);
    g.computeVertexNormals();
    return fuse([[g, spike]]);
  };
  add(SPIKES, lance([[0, -0.014], [0.03, -0.012], [0.045, 0.03], [0.043, 0.055], [0.024, 0.062]], 0.95), DARK);
  add(SPIKES, lance([[0.024, 0.045], [0.04, 0.062], [0.037, 0.095], [0.015, length - 0.045], [0.0015, length]], 0.85), BARE);
  add(SPIKES, fuse([[hull([[0.0, 0.026], [0.03, 0.054], [0.06, 0.054], [0.108, 0.034], [0.09, 0.026], [0.05, 0.034]], 0.046, { bevel: 0.005, top: 0.6, front: 0.7 }), spike]]), S.armor);
  // Barbs that keep it from slipping
  add(SPIKES, fuse([-1, 1].map((s) => [hull([[0.075, -0.006], [0.1, -0.008], [0.135, 0.0], [0.1, 0.008], [0.075, 0.006]], 0.01, { bevel: 0.002 }), { ...spike, at: at(ANKLE, s * 0.021) }] as const)), PALE);
}

/** Thrown clods rest under the ground like the heap, so that they never shade the live pose. */
function buildEarth(b: ModelBuilder): void {
  mound(b, 0.265, 0.05);
  for (const [part, from] of [['sprayA', 0], ['sprayB', 20]] as const) {
    b.part(part, [0, -0.2, 0]);
    b.add(part, fuse(Array.from({ length: 11 }, (_, k) => {
      const n = from + k;
      const a = (k / 11) * Math.PI * 2 + noise(n) * 0.5;
      const r = 0.2 + noise(n + 3) * 0.14;
      return [gem(0.011 + noise(n + 5) * 0.02), {
        at: [Math.sin(a) * r, -0.2 + noise(n + 9) * 0.1, Math.cos(a) * r], rot: [n, n * 2, 0] as Vec3, scale: [1, 0.7, 1.3] as Vec3,
      }] as const;
    })), SOIL);
  }
}
