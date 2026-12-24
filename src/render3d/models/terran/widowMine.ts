import {
  block, clamp01, cylinder, Detail, footAhead, footLift, gem, horn, lathe, ModelBuilder, plate, recoil, ring, S, smooth, sphere, tint,
  type AnimState, type Model, type Placement, type Poses, type Surface, type Vec3,
} from '../../kit';
import type { BufferGeometry } from 'three';
import { mound } from '../zerg/anatomy';
import { swing } from './radial';
import { along, beam, bolts, box, DARK, fuse, HALF_PI, hide, hull, louvres, MECH, PALE, rod, stage, turned } from './parts';

/** Sensor and warhead glow. */
const EYE = tint(S.lightRed, 0xe60300, { glow: 0.42, detail: Detail.None });
const PUPIL = tint(S.lightWarm, 0xffb060, { glow: 2.4 });
const CORE = tint(S.lightWarm, 0xffa040, { glow: 2.2 });
/** Small status lamps and joint caps. */
const AMBER = tint(S.lightWarm, 0xff7a26, { glow: 0.9 });
const BLACK = tint(S.frame, 0x0d0e11, { rough: 0.8 });
const DEAD_GLASS = tint(S.glass, 0x2a0806);
const WARHEAD = tint(S.hazard, 0xc9301a, { rough: 0.4 });
/** Leg blades: bare steel, worn bright. */
const BARE = tint(S.hull, 0xc3c8cc, { metal: 0.6, rough: 0.36, wear: 0.7 });
/** The three rings of the target: warning band, pale lid; the one between carries the team colour. */
const BAND = tint(S.hazard, 0xf2ae14, { rough: 0.45, wear: 0.3 });
const LID = tint(S.hull, 0xdfe2de, { metal: 0.1, rough: 0.5, wear: 0.35 });
const SOIL: Surface = { color: 0x6b5344, metal: 0, rough: 0.95 };

const LEGS = [0, 1, 2, 3] as const;
const YAW = LEGS.map((i) => Math.PI / 4 + i * HALF_PI);
const SIN = YAW.map(Math.sin);
const COS = YAW.map(Math.cos);
const THIGHS = LEGS.map((i) => `thigh${i}`);
const SHINS = LEGS.map((i) => `shin${i}`);
const SPIKES = LEGS.map((i) => `spike${i}`);

// Leg joints in the plane of the leg: [distance from the body axis, height]
const HIP = [0.18, 0.2] as const;
const KNEE = [0.41, 0.335] as const;
const ANKLE = [0.47, 0.17] as const;
const FOOT = [0.5, 0] as const;
const L1 = Math.hypot(KNEE[0] - HIP[0], KNEE[1] - HIP[1]);
const L2 = Math.hypot(ANKLE[0] - KNEE[0], ANKLE[1] - KNEE[1]);
const REST1 = Math.atan2(HIP[1] - KNEE[1], KNEE[0] - HIP[0]);
const REST2 = Math.atan2(KNEE[1] - ANKLE[1], ANKLE[0] - KNEE[0]);

/** Ground covered in one round of steps, and the share of it a foot stands. */
const STRIDE = 1.22;
const STANCE = 0.44;
/** The renderer runs `stride` on by this much per radian while the mine turns on the spot. */
const PIVOT = 0.282;
/** How far the body sinks when it digs in: only the crown of the dome stays above the ground. */
const DEPTH = 0.36;
/** The missile is modelled this far from its tube, up and forward in the open, so that the drum does not shade it. */
const STORE = [0.1, 0.37] as const;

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
 * Walking mine: a round dome painted like a target, a yellow warning band outside, team colour, a pale lid, and one big red light in the
 * middle. Four thin high-kneed legs carry it; it scuttles like a crab. Dug in, only the crown of the dome shows, light and all.
 */
export function widowMine(): Model {
  const b = new ModelBuilder();
  b.part('chassis', [0, HIP[1], 0])
    .part('body', [0, 0.25, 0], 'chassis')
    .part('lid', [0, 0.41, -0.185], 'body')
    .part('lamp', [0, LAMP_Y, 0], 'lid')
    .part('missile', [0, 0.3 + STORE[0], STORE[1]], 'body')
    .part('eye', EYE_AT, 'body')
    .part('brow', EYE_AT, 'body');
  for (const i of LEGS) {
    const at = (j: readonly [number, number]): Vec3 => [SIN[i] * j[0], j[1], COS[i] * j[0]];
    b.part(THIGHS[i], at(HIP), 'chassis').part(SHINS[i], at(KNEE), THIGHS[i]).part(SPIKES[i], at(ANKLE), SHINS[i]);
  }
  buildBody(b);
  buildLid(b);
  buildLegs(b);
  buildEarth(b);

  return b.build({ height: 0.5, radius: 0.5, muzzles: [{ part: 'body', at: [0, 0.47, 0] }] }, animate);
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
  p.lid.rx = -2 * open - peek * 0.13;
  p.lid.ry = peek * Math.sin(time * 5) * 0.1;
  const breath = 1.04 + 0.05 * Math.sin(s.time * (3 + 9 * s.combat) + s.seed * 6);
  const glow = Math.max(0.0001, stutter * (breath + flare * 0.7));
  p.lamp.sx = p.lamp.sz = Math.min(1.2, glow);
  p.lamp.sy = Math.min(1.7, glow);
  p.lamp.y = 0.012 * flare;
  p.eye.sx = p.eye.sy = p.eye.sz = Math.max(0.0001, stutter * (breath + flare * 0.12));
  const missile = p.missile;
  hide(p, 'missile', firing ? 1 : 0);
  missile.z = -STORE[1];
  missile.y = -STORE[0] + 0.19 * stage(since / contact, 0.45, 1);
  const kickBack = recoil(s, 0.4);

  // ---- Body
  // Glances: every three seconds it turns to a new direction and freezes there
  const step = time * 0.33;
  const from = Math.floor(step);
  const dart = step - from;
  const look = noise(from - 1) + (noise(from) - noise(from - 1)) * smooth(dart * 6);
  const nod = noise(from + 40) - 0.5;
  const shiver = Math.exp(-dart * 9) * Math.sin(dart * 42);
  const sink = stage(dig, 0.12, 0.96);
  const drill = Math.sin(clamp01((dig - 0.08) / 0.88) * Math.PI);
  const crouch = stage(dig, 0, 0.16) * (1 - sink);
  const slew = s.turn * 0.05 * (go + turning);
  const { chassis, body, brow } = p;
  chassis.y = -DEPTH * sink - 0.045 * crouch + Math.cos(beat * 2 + 0.6) * 0.017 * (go + turning)
    + Math.sin(time * 2.1) * 0.004 * calm - kickBack * 0.045 * (1 - 0.6 * dig) - 0.02 * s.combat * up;
  chassis.x = Math.sin(beat) * 0.012 * go;
  chassis.rz = 0;
  // Runs a little sidelong, now over one shoulder, now over the other
  body.ry = Math.sin(s.stride * 1.1 + s.seed * 6) * 0.3 * go + Math.sin(beat) * 0.07 * (go + turning) + slew + (look - 0.5) * 0.9 * calm
    + Math.PI * 2 * sink * stage(dig, 0.1, 0.9) + Math.sin(dig * 70) * 0.06 * drill;
  body.rz = Math.sin(beat + 0.5) * 0.075 * go - s.turn * 0.02 * go + Math.sin(dig * 55) * 0.05 * drill;
  body.rx = 0.085 * go + Math.cos(beat * 2) * 0.035 * go + (nod * 0.12 + shiver * 0.012) * calm - 0.05 * s.combat * up - kickBack * 0.1 * up;
  brow.y = -(0.004 + 0.012 * s.combat + 0.01 * go) * (0.6 + 0.4 * clamp01(s.combat + go)) - (dart > 0.55 && dart < 0.62 ? 0.02 : 0) * calm;

  // ---- Legs
  // One foot drums on the ground now and then
  const wait = time * 0.08;
  const drummer = Math.floor(noise(Math.floor(wait) + 7) * 4);
  const drum = (wait - Math.floor(wait)) * 12.4;
  const taps = drum < 0.75 ? Math.abs(Math.sin(drum * 4 * Math.PI)) * Math.sin((drum / 0.75) * Math.PI) * calm : 0;
  const sideways = s.turn < 0 ? -1 : 1;
  const brace = 0.03 * s.combat * up + 0.035 * crouch;
  const give = s.death > 0 ? clamp01(s.death / 0.085) ** 2 : 0;
  const curl = s.death > 0 ? smooth((s.death - 0.2) / 0.4) : 0;
  for (let i = 0; i < 4; i++) {
    const offset = (i & 1) * 0.5 + (i === 1 || i === 2 ? 0.05 : 0);
    const ahead = footAhead(stride, STRIDE, offset, STANCE);
    const lift = footLift(stride, STRIDE, offset, STANCE) * (0.12 * go + 0.07 * turning) + (i === drummer ? taps * 0.035 : 0);
    const round = YAW[i] + (sideways * ahead * turning * 0.75) / PIVOT;
    // No two stand quite alike
    let r = FOOT[0] + brace + (noise(s.seed * 50 + i) - 0.55) * 0.07 * calm;
    let y = lift;
    // Folding up while it drills: the spikes hold the ground first, then follow the body down
    r += (0.2 - r) * stage(dig, 0.3, 0.95);
    y += (-DEPTH - 0.075 - y) * stage(dig, 0.28, 1);
    // A dead one draws its legs in like a spider
    const late = clamp01(curl * 1.3 - i * 0.09);
    r += (0.33 + 0.03 * i - r) * late + 0.05 * give;
    y += (0.03 + 0.03 * (i & 1)) * late;
    const x = Math.sin(round) * r;
    const z = Math.cos(round) * r + ahead * go;
    const far = Math.hypot(x - SIN[i] * HIP[0], z - COS[i] * HIP[0]);
    const lean = -(far - (FOOT[0] - HIP[0])) * (1.7 - dig) - lift * 2.4 + 1.45 * late;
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
    // The legs give way at once and it slams on its belly, bounces over on one side; the lid springs open over a dead tube
    const roll = clamp01((s.death - 0.085) / 0.32);
    chassis.y = -0.1 * give + 0.2 * roll * (1 - roll) - 0.06 * roll;
    chassis.rz = 0.2 * smooth(roll);
    chassis.rx = -0.12 * roll;
    body.ry = 0.5 * roll;
    body.y = -0.03 * smooth((s.death - 0.45) / 0.3);
    p.lid.rx = -2.4 * smooth((s.death - 0.14) / 0.3) + 0.2 * Math.sin(clamp01((s.death - 0.46) / 0.2) * Math.PI);
    const dying = s.death < 0.09 ? 1.2 : s.death < 0.3 && Math.sin(s.death * 130) > 0.3 ? 0.5 : 0.0001;
    p.lamp.sx = p.lamp.sy = p.lamp.sz = dying;
    p.eye.sx = p.eye.sy = p.eye.sz = dying;
  }
}

/** Middle of the watching eye on the front of the dome, and how far it is turned up. */
const EYE_AT: Vec3 = [0, 0.325, 0.268];
const EYE_TILT = -0.72;
/** Foot of the big light in the lid. */
const LAMP_Y = 0.448;

function buildBody(b: ModelBuilder): void {
  // Under the dome: drill spike, hub and hip blocks
  b.add('chassis', lathe([[0, 0.1], [0.08, 0.1], [0.14, 0.13], [0.165, 0.165], [0.165, 0.215], [0.14, 0.235], [0, 0.235]], 14, true), DARK);
  b.add('chassis', lathe([[0, 0.045], [0.012, 0.05], [0.02, 0.07], [0.034, 0.072], [0.034, 0.082], [0.046, 0.086], [0.046, 0.105], [0, 0.105]], 10, true), PALE);
  b.add('chassis', fuse(LEGS.map((i) => [block(0.085, 0.06, 0.06, { bevel: 0.01 }), { at: [SIN[i] * 0.16, 0.19, COS[i] * 0.16], rot: [0, YAW[i], 0] as Vec3 }])), MECH);

  // Dome: dark bowl, yellow band with black chevrons, team-coloured slope, dark well under the lid
  b.add('body', lathe([[0.1, 0.222], [0.24, 0.222], [0.3, 0.238], [0.312, 0.25]], 26, true), DARK);
  b.add('body', lathe([[0.3, 0.232], [0.335, 0.243], [0.343, 0.262], [0.338, 0.302], [0.316, 0.334], [0.3, 0.342]], 26, true), BAND);
  const chevron = fuse([-1, 1].map((k) => [box(0.034, 0.064, 0.01), { at: [0.011 * k, 0, 0], rot: [0, 0, 0.55] as Vec3 }] as const));
  b.add('body', fuse(Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    return [chevron, { at: [Math.sin(a) * 0.335, 0.284, Math.cos(a) * 0.335], rot: [-0.14, a, 0] as Vec3 }] as const;
  })), BLACK);
  b.add('body', lathe([[0.31, 0.33], [0.297, 0.347], [0.273, 0.369], [0.24, 0.39], [0.215, 0.4]], 26), S.armor);
  b.add('body', lathe([[0.222, 0.392], [0.222, 0.406], [0.2, 0.41], [0.19, 0.4], [0.186, 0.34], [0, 0.34]], 22, true), BLACK);
  // Clamps over the seams of the slope
  const clamp = hull([[0.2, 0.396], [0.25, 0.378], [0.29, 0.345], [0.304, 0.326], [0.316, 0.336], [0.3, 0.358], [0.254, 0.396], [0.206, 0.416]], 0.042, { bevel: 0.005 });
  b.add('body', fuse(LEGS.map((i) => [clamp, { rot: [0, YAW[i], 0] as Vec3 }])), PALE);
  b.add('body', bolts(LEGS.map((i): Vec3 => [SIN[i] * 0.258, 0.396, COS[i] * 0.258]), 0.011, 0.008), DARK);

  // Back: exhaust louvres of the power pack
  b.add('body', hull([[-0.335, 0.31], [-0.27, 0.345], [-0.225, 0.405], [-0.24, 0.415], [-0.3, 0.385], [-0.345, 0.33]], 0.15, { bevel: 0.008, top: 0.85 }), DARK);
  b.add('body', fuse([[louvres(0.11, 0.07, 4, 0.016), { at: [0, 0.373, -0.297], rot: [-0.86, 0, 0] }]]), PALE);

  // The eye sits in the front of the dome and looks up a little, so it shows from the game camera
  const eye = (g: BufferGeometry, s: Surface): void => { b.add('body', fuse([[g, { at: EYE_AT, rot: [EYE_TILT, 0, 0] }]]), s); };
  const lit = (g: BufferGeometry, s: Surface): void => { b.add('eye', fuse([[g, { at: EYE_AT, rot: [EYE_TILT, 0, 0] }]]), s); };
  eye(turned([[0, -0.03], [0.06, -0.03], [0.07, -0.01], [0.07, 0.022], [0.06, 0.036], [0.05, 0.036], [0.045, 0.026], [0, 0.026]], 16), DARK);
  eye(turned([[0.0705, 0.0], [0.076, 0.004], [0.076, 0.016], [0.0705, 0.02]], 16), PALE);
  eye(fuse([[sphere(0.044, 10), { at: [0, 0, 0.022], scale: [1, 1, 0.5] }]]), DEAD_GLASS);
  lit(fuse([[sphere(0.045, 14), { at: [0, 0, 0.023], scale: [1, 1, 0.55] }]]), EYE);
  lit(fuse([[sphere(0.012, 8), { at: [0, 0, 0.044], scale: [1, 1, 0.5] }]]), PUPIL);
  eye(fuse([0, 1, 2].map((k) => [box(0.007, 0.02, 0.006), { at: [Math.sin(k * 2.094) * 0.038, Math.cos(k * 2.094) * 0.038, 0.04], rot: [0, 0, -k * 2.094] as Vec3 }])), BLACK);
  // Scowling brow that comes down over it
  b.add('brow', fuse([[fuse([
    [plate([[0, 0.02], [0.064, 0.044], [0.06, 0.066], [0.03, 0.082], [-0.03, 0.082], [-0.06, 0.066], [-0.064, 0.044]], 0.03, 0.005), { at: [0, 0, 0.034] }],
  ]), { at: EYE_AT, rot: [EYE_TILT, 0, 0] }]]), PALE);
}

function buildLid(b: ModelBuilder): void {
  // Pale round lid, the brightest thing in a Terran army, with the red light in a dark bezel
  b.add('lid', lathe([[0, 0.398], [0.188, 0.398], [0.196, 0.406], [0.196, 0.416], [0.184, 0.424]], 24, true), DARK);
  b.add('lid', lathe([[0.19, 0.416], [0.17, 0.434], [0.135, 0.447], [0.1, 0.453], [0, 0.453]], 24), LID);
  b.add('lid', fuse(LEGS.map((i) => [box(0.012, 0.012, 0.06), { at: [Math.sin(i * HALF_PI) * 0.153, 0.439, Math.cos(i * HALF_PI) * 0.153], rot: [0.36, i * HALF_PI, 0] as Vec3 }])), BLACK);
  b.add('lid', lathe([[0.112, 0.446], [0.116, 0.458], [0.11, 0.467], [0.098, 0.469], [0.093, 0.456]], 20, true), BLACK);
  // The glass stays when the light is out
  b.add('lid', sphere(0.094, 16), DEAD_GLASS, { at: [0, LAMP_Y, 0], scale: [1, 0.42, 1] });
  b.add('lamp', lathe([[0.103, 0], [0.097, 0.018], [0.08, 0.033], [0.055, 0.044], [0.028, 0.05], [0, 0.0515]], 18), EYE, { at: [0, LAMP_Y, 0] });
  b.add('lamp', sphere(0.02, 8), PUPIL, { at: [0, LAMP_Y + 0.043, 0], scale: [1, 0.4, 1] });
  // Hinge at the back
  b.add('lid', fuse([-0.045, 0.045].map((x) => [beam([x, 0.41, -0.2], [x, 0.43, -0.15], 0.026, 0.016, { bevel: 0.003 })] as const)), MECH);
  b.add('body', cylinder(0.012, 0.012, 0.15, 8, 0), DARK, { at: [0, 0.41, -0.2], rot: [0, 0, HALF_PI] });
  // Underside, seen while it stands open
  b.add('lid', cylinder(0.17, 0.17, 0.008, 16, 0), MECH, { at: [0, 0.396, 0] });
  b.add('lid', cylinder(0.1, 0.1, 0.004, 14, 0), WARHEAD, { at: [0, 0.391, 0] });
  b.add('lid', fuse([0, 1].map((k) => [box(0.27, 0.006, 0.022), { at: [0, 0.392, 0], rot: [0, HALF_PI * k + 0.78, 0] as Vec3 }])), PALE);
  // Launch tube in the middle of the well
  b.add('body', lathe([[0.07, 0.335], [0.07, 0.37], [0.056, 0.374], [0.052, 0.34]], 14, true), MECH);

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
  add(THIGHS, fuse([[hull([[0.1, 0.02], [0.23, 0.018], [0.266, 0.026], [0.244, 0.048], [0.17, 0.058], [0.11, 0.044]], 0.078, { bevel: 0.008, top: 0.5 }), thigh]]), S.armor);
  add(THIGHS, fuse([-1, 1].map((s) => [box(0.006, 0.02, 0.09), { ...along(at([HIP[0] + 0.1, HIP[1] + 0.055], s * 0.027), at([KNEE[0], KNEE[1]], s * 0.027)) }] as const)), DARK);
  add(THIGHS, rod([0, HIP[1] - 0.022, HIP[0] + 0.03], [0, KNEE[1] - 0.075, KNEE[0] - 0.02], 0.013, 8), DARK);
  add(THIGHS, rod([0, KNEE[1] - 0.095, KNEE[0] - 0.045], [0, KNEE[1] - 0.036, KNEE[0] + 0.012], 0.007, 6), PALE);

  // Shin: knee drum with a guard, tapering beam, plate and hose
  joint(SHINS, KNEE, 0.034, 0.066);
  const shin = along(at(KNEE), at(ANKLE));
  add(SHINS, fuse([[block(0.042, 0.044, L2, { bevel: 0.009, taper: [0.9, 1] }), { ...shin, at: [0, (KNEE[1] + ANKLE[1]) / 2, (KNEE[0] + ANKLE[0]) / 2] }]]), MECH);
  add(SHINS, fuse([[hull([[-0.045, 0.026], [-0.02, 0.042], [0.03, 0.045], [0.12, 0.034], [0.158, 0.02], [0.15, 0.012], [0.03, 0.02], [-0.03, 0.016]], 0.07, { bevel: 0.007, top: 0.62, front: 0.72 }), shin]]), PALE);
  add(SHINS, fuse([[hull([[0.03, 0.043], [0.105, 0.034], [0.1, 0.042], [0.035, 0.051]], 0.034, { bevel: 0.003, front: 0.8 }), shin]]), S.armor);
  add(SHINS, horn([[0.02, KNEE[1] - 0.03, KNEE[0] - 0.014], [0.026, 0.255, 0.418], [0.018, 0.19, 0.452]], 0.007, 0.007, 6, 6), S.rubber);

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
  mound(b, 0.37, 0.05);
  for (const [part, from] of [['sprayA', 0], ['sprayB', 20]] as const) {
    b.part(part, [0, -0.2, 0]);
    b.add(part, fuse(Array.from({ length: 11 }, (_, k) => {
      const n = from + k;
      const a = (k / 11) * Math.PI * 2 + noise(n) * 0.5;
      const r = 0.26 + noise(n + 3) * 0.16;
      return [gem(0.011 + noise(n + 5) * 0.02), {
        at: [Math.sin(a) * r, -0.2 + noise(n + 9) * 0.1, Math.cos(a) * r], rot: [n, n * 2, 0] as Vec3, scale: [1, 0.7, 1.3] as Vec3,
      }] as const;
    })), SOIL);
  }
}
