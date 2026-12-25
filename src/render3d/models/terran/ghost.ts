import {
  block, clamp01, cylinder, horn, lerp, ModelBuilder, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Placement, type Surface, type Vec3,
} from '../../kit';
import { Detail } from '../../kit/surfaces';
import { Leg, tread, turnEdge, type Gait, type Stance } from './footwork';
import { armSolver, barrel, beam, bolts, DARK, distance, fuse, HALF_PI, hull, MECH, rod, solid, turned, wrap } from './parts';
import { bellows, boot, canister, chance, chip, fist, goggle, hold, onLimb, pulse, shell, tube, type ShellRing, type TubeRing } from './suitKit';

const CYAN = tint(S.lightBlue, 0x38d8ff, { glow: 2.4 });
const CYAN_SOFT = tint(S.lightBlue, 0x46c8e8, { glow: 1.35 });
const MASK = tint(S.gunmetal, 0x2b3038, { metal: 0.5, rough: 0.45 });
/** Hood, mantle and cape: heavy matte cloth in the owner's colour. */
const CLOTH = tint(S.armor, 0xa2adba, { metal: 0, rough: 0.82, detail: Detail.Rubber, wear: 0.2 });
/** Thin limbs have to stand out from the ground, so the suit is lighter than that of the others. */
const SUIT = tint(S.rubber, 0x6b7583, { rough: 0.62, metal: 0.1 });
const SUIT_DARK = tint(S.rubber, 0x3a424d, { rough: 0.7 });
/** Rifle, hems and greaves: the light lines that draw the figure from above. */
const BONE = tint(S.hull, 0xd4d8d6, { metal: 0.12, rough: 0.5, wear: 0.3 });
const BARREL = tint(S.steel, 0xb4bbc1, { metal: 0.45, rough: 0.42 });

// Rest joints: [x (left side), y, z]
const PELVIS: Vec3 = [0, 0.585, 0];
const HIP: Vec3 = [0.052, 0.585, 0];
const KNEE: Vec3 = [0.066, 0.335, 0.03];
const ANKLE: Vec3 = [0.076, 0.08, -0.02];
const SHOULDER: Vec3 = [0.122, 0.83, 0];
const ELBOW: Vec3 = [0.2, 0.678, -0.035];
const WRIST: Vec3 = [0.12, 0.645, 0.165];
const NECK: Vec3 = [0, 0.86, -0.07];
/** Bore of the rifle at rest; the part turns about the pistol grip. */
const BORE: Vec3 = [-0.07, 0.795, -0.04];
const THICK = 1.3;
const LONG = 1.07;
const GRIP: Vec3 = [BORE[0], BORE[1] - 0.07, BORE[2] + 0.118 * LONG];
/** Wrists on the rifle, from the grip. */
const RIGHT_WRIST: Vec3 = [-0.022, 0.002, -0.036];
const LEFT_WRIST: Vec3 = [0.04, -0.004, 0.158];

/** Long low strides, 2.4 cycles a second. */
const GAIT: Gait = { length: 1.66, stance: 0.33, front: 0.215, strike: 0.2, push: 0.8, lift: 0.085 };
const SPLAY = 0.1;
const HEEL = 0.066;
const TOE = 0.108;
const mirror = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const legL = new Leg('L', PELVIS, HIP, KNEE, ANKLE, HEEL, TOE, SPLAY);
const legR = new Leg('R', PELVIS, mirror(HIP), mirror(KNEE), mirror(ANKLE), HEEL, TOE, -SPLAY);
/** Size the renderer goes by, also for the steps of a turn. */
const RADIUS = 0.34;
const stance: Stance = { walk: 0, pivot: 0, edge: turnEdge(RADIUS) };

/**
 * Hooded sniper: a pointed hood with two lit lenses, a short mantle and a split cape in the owner's colour, narrow as a blade, and a
 * pale rifle longer than the Ghost is tall. The rest pose holds the rifle level at the shoulder.
 */
export function ghost(): Model {
  const b = new ModelBuilder();
  b.part('hips', PELVIS)
    .part('torso', [0, 0.64, 0], 'hips')
    .part('head', [0, 0.885, 0], 'torso')
    .part('cape', NECK, 'torso')
    .part('rifle', GRIP, 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const m = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    b.part(`arm${n}`, m(SHOULDER), 'torso')
      .part(`fore${n}`, m(ELBOW), `arm${n}`)
      .part(`thigh${n}`, m(HIP), 'hips')
      .part(`shin${n}`, m(KNEE), `thigh${n}`)
      .part(`foot${n}`, m(ANKLE), `shin${n}`);
  }
  addBody(b);
  addHood(b);
  addCape(b);
  addRifle(b);
  addArms(b);
  addLegs(b);
  const armL = armSolver('armL', 'foreL', SHOULDER, ELBOW, WRIST);
  const armR = armSolver('armR', 'foreR', mirror(SHOULDER), mirror(ELBOW), mirror(WRIST));

  return b.build({ height: 1.08, radius: RADIUS, muzzles: [{ part: 'rifle', at: [BORE[0], BORE[1] + 0.003, BORE[2] + 0.996 * LONG] }] }, (p, s) => {
    const run = smooth(s.move / 0.35);
    const still = 1 - run;
    // Steady aim: down on one knee, rifle up, whether or not it has begun to fire
    const kneel = smooth(s.alt) * still;
    const cycle = s.stride / GAIT.length + s.seed;
    const wave = cycle * TAU;
    // Three ways to carry the rifle while waiting: low and ready, level across the chest, or hanging at arm's length. Never
    // with the muzzle up: from above the rifle would shrink to a dot
    const kind = Math.floor(s.seed * 2.999);
    const odd = (s.seed * 17) % 1 - 0.5;
    const across = kind === 1 ? 1 : 0;
    const lazy = kind === 2 ? 1 : 0;

    // One habit at a time while waiting: sweep the ground through the scope, listen to the helmet, look over a shoulder
    let scan = 0;
    let sweep = 0;
    let call = 0;
    let look = 0;
    const free = still * (1 - smooth(s.combat)) * (1 - kneel);
    if (free > 0.01) {
      const slot = s.time / 5.4 + s.seed * 13;
      const n = Math.floor(slot);
      const u = slot - n;
      const pick = chance(n, s.seed);
      if (pick < 0.3) { scan = hold(u, 0.13) * free; sweep = Math.sin((u - 0.13) * TAU * 1.05) * 0.5 * scan; }
      else if (pick < 0.5) call = hold(u, 0.12) * free;
      else if (pick < 0.8) look = Math.sin(u * TAU) * hold(u, 0.12) * free;
    }
    const ready = Math.max(smooth(s.combat) * still, kneel, scan);
    const planted = Math.max(smooth(s.combat) * still, kneel);
    const relaxed = still * (1 - ready);
    const breath = Math.sin(s.time * 1.5 + s.seed * 9) * still * (1 - planted * 0.7);

    // One heavy shot: a hard shove, a slow climb, then the muzzle sinks back onto the target
    const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
    const settle = t < 0 ? smooth(1 + t / 0.11) * s.combat : 0;
    const shove = pulse(t, 0.025, 0.34);
    const climb = pulse(t, 0.075, 0.72) - pulse(t - 0.5, 0.12, 0.3) * 0.1;

    // Runs low and level: almost no bounce, only the hips roll
    const bob = Math.cos(wave * 2 - 0.9) * 0.01;
    const hipX = 0.012 * Math.sin(s.time * 0.4 + s.seed * 30) * relaxed + (0.014 - 0.03 * lazy) * relaxed;
    p.hips.x = hipX;
    p.hips.y = lerp(-0.012, -0.092 + bob, run) - 0.05 * planted * (1 - kneel) - 0.262 * kneel - 0.02 * call + breath * 0.002 - shove * 0.008;
    p.hips.z = -shove * 0.022 + 0.012 * planted - 0.03 * kneel;
    p.hips.ry = -Math.cos(wave) * 0.13 * run - 0.2 * planted;
    p.hips.rz = -2 * hipX;
    stance.walk = run;
    stance.pivot = still * (1 - kneel) * Math.max(-1, Math.min(1, s.turn / 1.5));
    const wide = 0.034 * planted + (0.008 + 0.012 * odd) * relaxed;
    tread(p, legL, GAIT, cycle, stance, lerp(0.13 * planted + (0.02 + 0.04 * odd) * relaxed, 0.16, kneel), wide, 0.12 * still);
    tread(p, legR, GAIT, cycle + 0.5, stance, lerp(-0.14 * planted - (0.025 + 0.03 * lazy) * relaxed, -0.29, kneel), wide, -0.3 * still * (1 - kneel), 1.2 * kneel);

    // Side-on behind the rifle, everything else follows the muzzle
    const blade = 0.44 * ready;
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat - blade - p.hips.ry + Math.cos(wave) * 0.1 * run + sweep + look * 0.2 - shove * 0.07 + 0.1 * call + odd * 0.3 * relaxed;
    p.torso.rx = 0.03 + 0.42 * run + 0.13 * ready - 0.03 * kneel + breath * 0.012 + settle * 0.03 - shove * 0.1 - climb * 0.05;
    p.torso.rz = -p.hips.rz - s.turn * 0.02 + Math.sin(wave) * 0.03 * run - 0.05 * call;
    p.head.rx = -0.36 * run - 0.05 * ready + 0.05 * relaxed + 0.1 * call + settle * 0.03 + climb * 0.04;
    p.head.ry = blade * 0.92 - (p.torso.ry + p.hips.ry) * run * 0.6 + look * 0.85 + 0.3 * call * Math.sin(s.time * 1.3) - s.turn * 0.04 - odd * 0.2 * relaxed;
    p.head.rz = 0.2 * ready - 0.16 * call + shove * 0.05;
    p.head.x = -0.02 * ready;
    p.head.z = 0.012 * ready + 0.014 * run;

    // The cape hangs from the neck, whatever the back does: it streams behind a run, swings out in a turn, jumps with a shot
    const c = p.cape;
    const wind = Math.sin(s.time * 1.7 + s.seed * 21) * 0.6 + Math.sin(s.time * 2.9 + s.seed * 47) * 0.4;
    const flap = Math.sin(wave * 2 + 0.6) * 0.07 + Math.sin(s.time * 11 + s.seed * 40) * 0.035;
    c.rx = -p.torso.rx * 0.9 + (0.07 + 0.03 * wind) * still + (0.5 + flap) * run + 0.16 * kneel + shove * 0.22 + 0.05 * planted;
    c.rz = -p.torso.rz * 0.8 + 0.025 * wind * still + Math.sin(wave - 0.7) * 0.07 * run + Math.max(-0.35, Math.min(0.35, s.turn * 0.09));
    c.ry = -p.torso.ry * 0.35 * (1 - run) - p.hips.ry * 0.3 * run;
    c.sx = 1 - 0.18 * run + 0.02 * wind - 0.03 * kneel;
    c.sz = 1 + 0.1 * shove;

    // Rifle: carried in one of three ways, slanting across the chest on the run, stock in the shoulder to aim
    const g = p.rifle;
    const hangY = 0.5 + 0.5 * across + 0.35 * lazy;
    const hangX = 0.4 - 0.5 * across + 0.12 * lazy;
    g.ry = lerp(lerp(hangY - 0.15 * call, 0.8, run), blade, ready);
    g.rx = lerp(lerp(hangX + breath * 0.012 + 0.2 * call, -0.12 + bob * 2, run), -p.torso.rx - 0.004, ready) + settle * 0.02 - climb * 0.19;
    g.rz = lerp(-0.12 * still - 0.3 * run, 0, ready);
    g.x = lerp(lerp(-0.005, -0.03, run), -0.022, ready);
    g.y = lerp(lerp(-0.045 - 0.03 * lazy, 0, run), 0.056, ready) + breath * 0.003 + climb * 0.012;
    g.z = lerp(lerp(0.02 + 0.045 * across, 0.05, run), 0.03, ready) - shove * 0.075;

    const fall = s.death > 0 ? die(p, s) : 0;
    const cy = Math.cos(g.ry);
    const sy = Math.sin(g.ry);
    const cx = Math.cos(g.rx);
    const sx = Math.sin(g.rx);
    carry(RIGHT_WRIST, g, cy, sy, cx, sx);
    armR(p, hand, -0.6, -0.9, -0.35);
    carry(LEFT_WRIST, g, cy, sy, cx, sx);
    if (fall > 0) {
      hand[0] = lerp(hand[0], 0.36, fall);
      hand[1] = lerp(hand[1], 0.95, fall);
      hand[2] = lerp(hand[2], p.hips.rx > 0.2 ? 0.04 : -0.04, fall);
      armL(p, hand, 0.8, -0.5, -0.2);
    } else {
      hand[0] = lerp(hand[0], 0.105, call);
      hand[1] = lerp(hand[1], 0.92, call);
      hand[2] = lerp(hand[2], 0.05, call);
      armL(p, hand, 0.8, lerp(-0.8, -0.35, call), lerp(0.05, 0.4, call));
    }
  });
}

const hand = new Float64Array(3);

/** Where a point of the rifle, given from its grip, is now in the space of the chest. */
function carry(o: Vec3, g: PartPose, cy: number, sy: number, cx: number, sx: number): void {
  const y = o[1] * cx - o[2] * sx;
  const z = o[1] * sx + o[2] * cx;
  hand[0] = GRIP[0] + g.x + o[0] * cy + z * sy;
  hand[1] = GRIP[1] + g.y + y;
  hand[2] = GRIP[2] + g.z - o[0] * sy + z * cy;
}

/** Legs that no longer carry: from where the feet stood to where they come to lie. `w` 0..1. */
function sprawl(thigh: PartPose, shin: PartPose, foot: PartPose, w: number, hip: number, knee: number, ankle: number, apart: number): void {
  thigh.rx = lerp(thigh.rx, hip, w);
  thigh.rz = lerp(thigh.rz, apart, w);
  shin.rx = lerp(shin.rx, knee, w);
  foot.rx = lerp(foot.rx, ankle, w);
  foot.ry *= 1 - w;
  foot.rz *= 1 - w;
}

/** Knees give at once; then thrown on the back, or down over the rifle with the cape settling on top. Returns the progress of the fall. */
function die(p: Record<string, PartPose>, s: AnimState): number {
  const { hips, torso, head, cape, rifle: g } = p;
  const side = (s.seed * 3.7) % 1 < 0.5 ? 1 : -1;
  hips.x = hips.rz = 0;
  head.x = head.z = head.rz = 0;
  torso.rz = 0;
  g.rz = 0;
  if ((s.seed * 7.31) % 1 < 0.5) {
    const fall = clamp01(s.death * 2.3);
    const t = fall * fall;
    const give = (1 - (1 - clamp01(s.death / 0.14)) ** 2) * (1 - smooth(fall));
    const slam = pulse(s.death * 2.3 - 1, 0.08, 0.4);
    hips.ry = 0.35 * side * fall;
    hips.rx = -1.5 * t;
    hips.y = -0.12 * give - 0.468 * t + slam * 0.022;
    hips.z = -0.16 * fall;
    legL.place(p, hips, ANKLE[0], ANKLE[2] + 0.02, 0, 0.1, 0);
    legR.place(p, hips, -ANKLE[0], ANKLE[2] - 0.03, 0, -0.2, 0);
    const w = smooth(fall * 1.25 - 0.15);
    sprawl(p.thighL, p.shinL, p.footL, w, side > 0 ? -0.72 : -0.05, side > 0 ? 1.2 : 0.12, 0.35, 0.16);
    sprawl(p.thighR, p.shinR, p.footR, w, side > 0 ? -0.05 : -0.66, side > 0 ? 0.14 : 1.1, 0.3, -0.2);
    torso.rx = 0.3 * fall * (1 - t) + 0.25 * give - 0.03 * t;
    torso.ry = 0.2 * t * side;
    head.rx = 0.25 * fall * (1 - t) - 0.16 * t + slam * 0.2;
    head.ry = 0.45 * t * side;
    cape.rx = lerp(cape.rx, 0.03, fall);
    cape.ry = 0;
    cape.rz = -0.12 * side * fall;
    cape.sx = 1 + 0.3 * t;
    cape.sz = 1 - 0.72 * t;
    g.ry = lerp(0.5, 1.66, fall);
    g.rx = lerp(0.4, 0.05, fall);
    g.y = lerp(-0.04, 0, fall);
    g.z = 0.04;
    return fall;
  }
  const knees = 1 - (1 - clamp01(s.death / 0.26)) ** 2;
  const over = clamp01((s.death - 0.24) * 2.7) ** 2;
  const slam = pulse(s.death * 2.7 - 1.65, 0.1, 0.4);
  hips.ry = 0.25 * side * over;
  hips.rx = 1.5 * over;
  hips.y = lerp(-0.285 * knees, -0.487, over) + slam * 0.018;
  hips.z = lerp(0.2 * knees, 0.3, over);
  legL.place(p, hips, ANKLE[0] + 0.015, ANKLE[2], 0, 0.1, 1.25 * knees);
  legR.place(p, hips, -ANKLE[0] - 0.015, ANKLE[2] - 0.03, 0, -0.15, 1.25 * knees);
  const w = smooth(over * 1.3);
  sprawl(p.thighL, p.shinL, p.footL, w, 0.02, 0.06, 1.15, 0.12);
  sprawl(p.thighR, p.shinR, p.footR, w, -0.2, 0.5, 0.95, -0.2);
  torso.rx = 0.4 * knees * (1 - over) - 0.03 * over;
  torso.ry = 0.2 * knees * (1 - over);
  head.rx = 0.5 * knees * (1 - over) - 0.22 * over + slam * 0.2;
  head.ry = -0.5 * over * side;
  // Billows while he drops, then lies over him
  cape.rx = lerp(-0.2 * knees + 0.55 * knees * (1 - knees) * 2, -0.02, over);
  cape.ry = 0;
  cape.rz = 0.14 * side * over;
  cape.sx = 1 + 0.25 * over;
  cape.sz = 1 - 0.45 * over;
  g.ry = lerp(0.5, 1.45, over);
  g.rx = lerp(0.4 - 0.6 * knees, 0.02, over);
  g.x = 0;
  g.y = lerp(-0.05, 0.16, over);
  g.z = lerp(0.05, -0.07, over);
  return over;
}

/** Lean suited trunk with a narrow waist; what shows of it is the chest, the belt and the cloak generator between the shoulders. */
function addBody(b: ModelBuilder): void {
  const trunk = wrap([
    { at: 0.6, w: 0.073, d: 0.054, n: 2.2 }, { at: 0.665, w: 0.066, d: 0.05, z: 0.002, n: 2.2 }, { at: 0.735, w: 0.09, d: 0.066, z: 0.002, n: 2.3 },
    { at: 0.8, w: 0.108, d: 0.078, z: 0.002, n: 2.4 }, { at: 0.85, w: 0.1, d: 0.062, n: 2.3 }, { at: 0.905, w: 0.05, d: 0.044, z: 0.004, n: 2.1 },
  ]);
  b.add('torso', solid(trunk, 0.6, 0.905, 12, 6, 0.008), SUIT);
  const pelvis = wrap([{ at: 0.515, w: 0.048, d: 0.046, n: 2.4 }, { at: 0.55, w: 0.086, d: 0.06, n: 2.5 }, { at: 0.595, w: 0.082, d: 0.06, n: 2.4 }, { at: 0.635, w: 0.072, d: 0.053, n: 2.3 }]);
  b.add('hips', solid(pelvis, 0.515, 0.635, 10, 3, 0.008), SUIT_DARK);
  // Breastplates, breastbone with its light, ribbed belly guard
  b.add('torso', shell([[0.74, 0.096, 0.08, 0.4], [0.78, 0.118, 0.096, 0.56], [0.828, 0.12, 0.09, 0.6], [0.856, 0.104, 0.068, 0.44]],
    { turn: 0.66, thickness: 0.018, bevel: 0.0065 }), S.armorDark, {}, true);
  b.add('torso', shell([[0.738, 0.098, 0.082, 0.1], [0.79, 0.114, 0.1, 0.09], [0.85, 0.098, 0.076, 0.13]], { thickness: 0.016, across: 2 }), DARK);
  b.add('torso', block(0.016, 0.07, 0.01, { bevel: 0.003 }), CYAN, { at: [0, 0.795, 0.1], rot: [0.06, 0, 0] });
  b.add('torso', fuse([0, 1, 2].map((i) => [shell([
    [0.642 + i * 0.03, 0.071 + i * 0.005, 0.058 + i * 0.005, 0.62], [0.665 + i * 0.03, 0.076 + i * 0.006, 0.064 + i * 0.006, 0.7],
  ], { thickness: 0.012, across: 4 })])), MASK);
  // Cloak generator over the cape: a pale spine with three lit slots, seen from behind and from above
  b.add('torso', hull([[0.045, -0.052], [-0.012, -0.062], [-0.03, -0.03], [-0.026, 0.04], [0.004, 0.064], [0.045, 0.05]], 0.072, { bevel: 0.01, top: 0.82 }), BONE, { at: [0, 0.822, -0.128], rot: [0.16, 0, 0] });
  b.add('torso', fuse([-1, 0, 1].map((i) => [chip(0.038 - Math.abs(i) * 0.006, 0.014, 0.012), { at: [0, i * 0.027, 0] }])), CYAN, { at: [0, 0.824, -0.154], rot: [0.14, 0, 0] });
  b.add('torso', horn([[0.036, 0.8, -0.13], [0.07, 0.82, -0.125], [0.09, 0.862, -0.08], [0.08, 0.885, -0.02]], 0.0085, 0.0085, 6, 7), S.rubber, {}, true);

  // Belt with pouches, hip plates and a short tabard in front
  b.add('hips', shell([[0.592, 0.085, 0.066, Math.PI], [0.618, 0.082, 0.064, Math.PI]], { thickness: 0.014, across: 14, bevel: 0 }), DARK);
  b.add('hips', block(0.034, 0.032, 0.014, { bevel: 0.006 }), BONE, { at: [0, 0.605, 0.068] });
  b.add('hips', fuse([0.62, 1.05, 2.25, 2.75].map((a) => [
    block(0.03, 0.042, 0.02, { bevel: 0.005, taper: [0.92, 0.8] }), { at: [Math.sin(a) * 0.085, 0.593, Math.cos(a) * 0.067], rot: [0, a, 0] },
  ])), MASK, {}, true);
  b.add('hips', shell([[0.5, 0.086, 0.066, 0.36], [0.545, 0.096, 0.074, 0.62], [0.588, 0.092, 0.07, 0.66]], { turn: HALF_PI, thickness: 0.013 }), S.armor, {}, true);
  b.add('hips', hull([[-0.022, -0.1], [0.008, -0.1], [0.026, 0.028], [-0.022, 0.028]], 0.046, { bevel: 0.006, top: 1.25 }), CLOTH, { at: [0, 0.56, 0.055], rot: [0.12, 0, 0] });
}

const HOOD: readonly ShellRing[] = [
  [0.888, 0.083, 0.083, 1.75, -0.012], [0.926, 0.091, 0.101, 1.86, -0.01], [0.966, 0.092, 0.11, 1.98, -0.006], [1.006, 0.083, 0.113, 2.16, 0.002],
  [1.04, 0.064, 0.106, 2.5, 0.01], [1.066, 0.036, 0.078, 3.13, 0.012], [1.08, 0.006, 0.026, 3.13, 0.004],
];

/** Dark mask with two big lenses under a pointed hood with a light brim. */
function addHood(b: ModelBuilder): void {
  const skull = wrap([
    { at: 0.885, w: 0.038, d: 0.046, z: 0.01, n: 2.2 }, { at: 0.918, w: 0.053, d: 0.07, z: 0.006, n: 2.3 }, { at: 0.955, w: 0.061, d: 0.083, z: 0, n: 2.2 },
    { at: 0.99, w: 0.056, d: 0.076, z: -0.004, n: 2.2 }, { at: 1.018, w: 0.036, d: 0.052, z: -0.008, n: 2.1 },
  ]);
  b.add('head', solid(skull, 0.885, 1.018, 12, 5, 0.004), MASK);
  b.add('head', shell(HOOD, { turn: Math.PI, thickness: 0.014, across: 12, inner: true }), CLOTH);
  const brim = HOOD.slice(0, 6).map(([y, rx, rz, half, dz = 0]): Vec3 => [Math.sin(half) * (rx + 0.003), y, -Math.cos(half) * (rz + 0.003) + dz]);
  b.add('head', horn(brim, 0.0085, 0.0085, 6, 12), BONE, {}, true);
  // Seam from the peak to the nape
  b.add('head', horn([[0, 1.079, 0.03], [0, 1.076, -0.04], [0, 1.03, -0.108], [0, 0.965, -0.121]], 0.007, 0.005, 5, 9), BONE);
  const [housing, lens] = goggle(0.0275, 0.042, 11);
  b.add('head', housing, DARK, { at: [0.0315, 0.962, 0.066], rot: [-0.24, 0.26, 0] }, true);
  b.add('head', lens, CYAN, { at: [0.0315, 0.962, 0.066], rot: [-0.24, 0.26, 0] }, true);
  b.add('head', hull([[-0.03, -0.022], [0.02, -0.026], [0.034, -0.008], [0.022, 0.016], [-0.03, 0.018]], 0.042, { bevel: 0.007, top: 0.8 }), S.hull, { at: [0, 0.918, 0.078] });
  b.add('head', fuse([0, 1, 2].map((i) => [chip(0.022, 0.0045, 0.008), { at: [0, 0.909 + i * 0.0085, 0.112 - i * 0.002] }])), S.rubber);
  b.add('head', cylinder(0.013, 0.0145, 0.026, 8, 0).rotateX(HALF_PI), DARK, { at: [0.027, 0.911, 0.086], rot: [0.1, 0.5, 0] }, true);
}

/** Mantle over the shoulders, and below it the cape, cut into two points and edged with a light hem. */
function addCape(b: ModelBuilder): void {
  const mantle: readonly ShellRing[] = [
    [0.785, 0.206, 0.131, 2.05], [0.832, 0.19, 0.122, 2.25], [0.87, 0.152, 0.108, 2.4], [0.898, 0.102, 0.09, 2.48], [0.917, 0.064, 0.072, 2.5],
  ];
  b.add('torso', shell(mantle, { turn: Math.PI, thickness: 0.014, across: 14, inner: true }), CLOTH);
  b.add('torso', shell([[0.777, 0.213, 0.138, 2.05], [0.796, 0.208, 0.134, 2.1]], { turn: Math.PI, thickness: 0.018, bevel: 0.004, across: 14 }), BONE);
  // Clasps that hold it on the chest
  b.add('torso', cylinder(0.017, 0.02, 0.012, 8, 0.003), BONE, { at: [0.098, 0.862, 0.082], rot: [1.1, 0.7, 0] }, true);

  // One half, [height, half width, half depth, angle from the middle of the back at the slit and at the outer edge]
  const half: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.29, 0.2, 0.236, 0.62, 0.9], [0.32, 0.198, 0.23, 0.42, 0.92], [0.355, 0.195, 0.222, 0.2, 0.94], [0.4, 0.192, 0.212, 0.02, 0.96], [0.56, 0.182, 0.176, 0, 1.03],
    [0.73, 0.168, 0.136, 0, 1.12], [0.845, 0.15, 0.106, 0, 1.18],
  ];
  b.add('cape', shell(half.map(([y, rx, rz, from, to]) => [y, rx, rz, (to - from) / 2, 0, -(from + to) / 2] as const), { turn: Math.PI, thickness: 0.013, bevel: 0.003, across: 7, inner: true }), CLOTH, {}, true);
  const line = (share: number, lift: number, rows = half): Vec3[] => rows.map(([y, rx, rz, from, to]): Vec3 => {
    const a = from + (to - from) * share;
    return [Math.sin(a) * (rx + lift), y, -Math.cos(a) * (rz + lift)];
  });
  // Two folds, and a light hem along the lower edge only: drawn all the way round, the halves look like an insect's wings from above
  b.add('cape', horn(line(0.62, -0.003, half.slice(1)), 0.013, 0.006, 5, 9), CLOTH, {}, true);
  b.add('cape', horn(line(0.22, -0.003, half.slice(2)), 0.011, 0.005, 5, 8), CLOTH, {}, true);
  b.add('cape', horn(line(1, 0.001, half.slice(0, 4)), 0.0095, 0.006, 5, 6), BONE, {}, true);
  b.add('cape', horn(line(0, 0.001, half.slice(0, 4)), 0.0095, 0.0095, 5, 6), BONE, {}, true);
}

function addLegs(b: ModelBuilder): void {
  const quads = (a: number, row: number): number => 1 + (row > 0 && row < 5 ? 0.05 * Math.cos(a * 4 + 0.4) : 0);
  b.add('thighL', tube([[-0.01, 0.029, 0.031], [0.035, 0.032, 0.035, 0.004], [0.095, 0.04, 0.043, 0.004], [0.16, 0.047, 0.05, 0.002], [0.215, 0.05, 0.053], [0.25, 0.045, 0.05], [0.272, 0.03, 0.034]], 12, quads), SUIT, onLimb(KNEE, HIP, 0), 'thighR');
  b.add('shinL', tube([[-0.01, 0.023, 0.025], [0.045, 0.025, 0.028, -0.003], [0.1, 0.03, 0.035, -0.009], [0.155, 0.033, 0.039, -0.012], [0.205, 0.03, 0.034, -0.006], [0.255, 0.029, 0.031]], 11), SUIT, onLimb(ANKLE, KNEE, 0), 'shinR');
  b.add('thighL', shell([[-0.075, 0.039, 0.043, 0.55], [-0.052, 0.045, 0.05, 0.85], [0.035, 0.051, 0.057, 0.95], [0.072, 0.047, 0.054, 0.5]],
    { turn: 0.35, thickness: 0.014, across: 7 }), S.armor, onLimb(KNEE, HIP, 0.5), 'thighR');
  b.add('thighL', shell([[-0.007, 0.048, 0.05, Math.PI], [0.007, 0.049, 0.051, Math.PI]], { thickness: 0.008, across: 10, bevel: 0 }), S.rubber, onLimb(KNEE, HIP, 0.7), 'thighR');
  // Sidearm on the left thigh, spare canisters on the right
  b.add('thighL', hull([[-0.028, -0.05], [0.0, -0.055], [0.024, 0.02], [0.02, 0.035], [-0.034, 0.03]], 0.028, { bevel: 0.006 }), DARK, { at: [0.116, 0.49, 0.002], rot: [-0.1, 0, 0.06] });
  b.add('thighL', hull([[-0.034, 0], [-0.012, 0.004], [-0.016, 0.034], [-0.04, 0.03]], 0.018, { bevel: 0.004 }), MECH, { at: [0.116, 0.517, 0.002], rot: [-0.1, 0, 0.06] });
  b.add('thighR', fuse([-0.018, 0.018].map((z) => [canister(0.0145, 0.066, 7), { at: [-0.112, 0.495, z] }])), BONE);
  // Knee cup, long pale greave, boot
  b.add('shinL', shell([[-0.034, 0.029, 0.033, 0.6], [-0.012, 0.037, 0.044, 1.05], [0.014, 0.037, 0.045, 1.05], [0.036, 0.027, 0.033, 0.6]], { thickness: 0.013 }), DARK, { at: [KNEE[0], KNEE[1] - 0.002, KNEE[2] - 0.002] }, 'shinR');
  b.add('shinL', shell([[-0.09, 0.03, 0.034, 0.75], [-0.062, 0.034, 0.038, 1.1], [0.035, 0.04, 0.046, 1.25], [0.068, 0.038, 0.044, 0.8]], { thickness: 0.014, across: 7 }), BONE, onLimb(ANKLE, KNEE, 0.5), 'shinR');
  b.add('shinL', shell([[-0.07, 0.029, 0.036, 0.5], [-0.02, 0.036, 0.048, 0.75], [0.035, 0.04, 0.054, 0.85], [0.065, 0.037, 0.045, 0.5]], { turn: Math.PI, thickness: 0.011, across: 5 }), S.armorDark, onLimb(ANKLE, KNEE, 0.6), 'shinR');
  b.add('shinL', bellows(0.033, 0.034, 2, 9), SUIT_DARK, onLimb(ANKLE, KNEE, 0.09), 'shinR');
  const [upper, sole, cap] = boot(0.068, 0.176, ANKLE[1]);
  const at = { at: ANKLE, rot: [0, SPLAY, 0] as Vec3 };
  b.add('footL', upper, SUIT_DARK, at, 'footR');
  b.add('footL', sole, DARK, at, 'footR');
  b.add('footL', cap, BONE, at, 'footR');
}

/** Suited arms with ribbed elbows, bracers and gloves; the left glove cradles the fore-end from below. */
function addArms(b: ModelBuilder): void {
  const upperLength = distance(ELBOW, SHOULDER);
  const reach = distance(ELBOW, WRIST);
  const scaled = (rings: readonly TubeRing[], length: number): TubeRing[] => rings.map(([y, x, z, dz]) => [y * length, x, z, dz] as const);
  b.add('armL', tube(scaled([[-0.05, 0.026, 0.026], [0.2, 0.031, 0.032], [0.45, 0.036, 0.039, 0.003], [0.68, 0.034, 0.036], [0.9, 0.04, 0.042], [1.12, 0.03, 0.03]], upperLength), 10), SUIT, onLimb(ELBOW, SHOULDER, 0), 'armR');
  b.add('foreL', tube(scaled([[0, 0.022, 0.022], [0.38, 0.03, 0.031], [0.72, 0.034, 0.036], [1.04, 0.026, 0.027]], reach), 10), SUIT, onLimb(WRIST, ELBOW, 0), 'foreR');
  b.add('armL', bellows(0.031, 0.04, 2, 9), SUIT_DARK, onLimb(ELBOW, SHOULDER, 0.04), 'armR');
  b.add('foreL', shell([[-0.03, 0.032, 0.032, 0.9], [0, 0.036, 0.038, 1.2], [0.022, 0.032, 0.034, 0.8]], { turn: Math.PI, thickness: 0.01 }), MASK, onLimb(ELBOW, SHOULDER, 0.04), 'foreR');
  b.add('foreL', shell([[-0.07, 0.029, 0.029, 1.35], [-0.05, 0.033, 0.033, 1.6], [0.03, 0.042, 0.041, 1.7], [0.062, 0.039, 0.038, 1.1]], { turn: Math.PI, thickness: 0.012, across: 8 }), S.hull, onLimb(WRIST, ELBOW, 0.48), 'foreR');
  b.add('foreL', shell([[-0.045, 0.036, 0.036, 0.32], [0.03, 0.047, 0.046, 0.45]], { turn: Math.PI, thickness: 0.01, across: 3 }), S.armor, onLimb(WRIST, ELBOW, 0.48), 'foreR');
  b.add('foreL', bellows(0.029, 0.026, 2, 9), DARK, onLimb(WRIST, ELBOW, 0.04), 'foreR');
  const palm: Vec3 = [WRIST[0] - 0.016, WRIST[1] - 0.004, WRIST[2] + 0.036];
  b.add('foreR', fist(1.12), SUIT_DARK, { at: [-palm[0], palm[1], palm[2]], rot: [0.1, 0.4, 0], scale: [-1, 1, 1] });
  b.add('foreL', fist(1.18), SUIT_DARK, { at: palm, rot: [0.1, -0.5, -HALF_PI] });
}

/** The rifle, longer than its owner is tall: pale stock, shroud and barrel with one line of light along the top, a lit canister, a big scope. */
function addRifle(b: ModelBuilder): void {
  const at = (y: number, z: number): { at: Vec3 } => ({ at: [0, y, z] });
  /** Shapes are placed around the bore and then thickened together. */
  const add = (geometry: ReturnType<typeof block>, surface: Surface, placement: Placement = {}): void => {
    b.add('rifle', fuse([[geometry, placement]]), surface, { at: BORE, scale: [THICK, THICK, LONG] });
  };
  // Stock: butt plate, cheek rest and an open strut below
  add(hull([[-0.012, -0.055], [0.01, -0.055], [0.014, 0.024], [-0.008, 0.03]], 0.034, { bevel: 0.006 }), S.rubber, at(0, -0.062));
  add(hull([[-0.055, -0.004], [0.07, -0.012], [0.07, 0.022], [-0.04, 0.03], [-0.055, 0.022]], 0.034, { bevel: 0.006 }), BONE, at(0, 0));
  add(beam([0, -0.046, -0.054], [0, -0.02, 0.07], 0.018, 0.014, { bevel: 0.003 }), MECH);
  // Receiver and grips
  add(hull([[-0.06, -0.026], [0.05, -0.034], [0.15, -0.03], [0.17, -0.012], [0.17, 0.02], [0.12, 0.032], [-0.045, 0.032], [-0.06, 0.018]], 0.046, { bevel: 0.008 }), DARK, at(0, 0.12));
  add(hull([[-0.045, -0.014], [0.03, -0.016], [0.045, 0.0], [0.03, 0.018], [-0.045, 0.018]], 0.054, { bevel: 0.005 }), S.armor, at(0.006, 0.12));
  add(hull([[-0.012, 0], [0.018, 0], [0.006, -0.062], [-0.028, -0.058]], 0.024, { bevel: 0.005 }), DARK, at(-0.026, 0.118));
  add(fuse([[chip(0.008, 0.005, 0.044), { at: [0, -0.052, 0.155] }], [chip(0.008, 0.026, 0.005), { at: [0, -0.04, 0.176] }]]), MECH, at(0, 0));
  // Breech block with its handle
  add(block(0.052, 0.014, 0.05, { bevel: 0.003 }), S.brass, at(0.014, 0.17));
  add(rod([-0.024, 0.014, 0.178], [-0.05, 0.006, 0.174], 0.0055, 6), MECH, {});
  // The canister sits across the breech, glowing through its window
  add(canister(0.027, 0.088, 9), BONE, { ...at(-0.052, 0.222), rot: [0.16, 0, 0] });
  add(cylinder(0.0245, 0.0245, 0.026, 9, 0), CYAN, { ...at(-0.056, 0.222), rot: [0.16, 0, 0] });
  // Shroud: slab sides, open cooling slots, rail on top
  add(hull([[0, -0.026], [0.2, -0.022], [0.245, -0.01], [0.245, 0.012], [0.21, 0.025], [0, 0.028]], 0.056, { bevel: 0.009 }), BONE, at(0.002, 0.285));
  // One long slot on each side: a row of small ones flickers from afar
  add(chip(0.06, 0.015, 0.15), S.rubber, at(0, 0.4));
  add(block(0.024, 0.01, 0.34, { bevel: 0.002 }), DARK, at(0.036, 0.43));
  // The line of light on it is seen from above, cloaked or not
  add(block(0.013, 0.007, 0.31, { bevel: 0.002 }), CYAN_SOFT, at(0.043, 0.44));
  // Barrel with a gas tube above and a slotted brake
  add(barrel(0.018, 0.4, 9, 1.2), BARREL, at(0.002, 0.52));
  add(rod([0, 0.026, 0.5], [0, 0.026, 0.7], 0.006, 6), DARK);
  add(block(0.038, 0.05, 0.02, { bevel: 0.005 }), DARK, at(0.01, 0.7));
  add(turned([[0.017, 0], [0.03, 0.008], [0.03, 0.026], [0.022, 0.03], [0.022, 0.042], [0.03, 0.046], [0.03, 0.064], [0.022, 0.068], [0.022, 0.08], [0.03, 0.084], [0.03, 0.1], [0.025, 0.106], [0.009, 0.106], [0.008, 0.08], [0, 0.08]], 10), DARK, at(0.002, 0.89));
  // Folded bipod
  add(rod([0.017, -0.02, 0.51], [0.016, -0.022, 0.68], 0.0055, 6), MECH);
  add(rod([-0.017, -0.02, 0.51], [-0.016, -0.022, 0.68], 0.0055, 6), MECH);
  // Scope
  add(turned([[0, 0], [0.018, 0], [0.021, 0.008], [0.021, 0.024], [0.015, 0.032], [0.015, 0.096], [0.027, 0.124], [0.027, 0.166], [0.0235, 0.17], [0.021, 0.156], [0, 0.156]], 9), MASK, at(0.073, 0.085));
  add(cylinder(0.0212, 0.0212, 0.004, 14, 0).rotateX(HALF_PI), CYAN, at(0.073, 0.243));
  add(cylinder(0.013, 0.013, 0.004, 10, 0).rotateX(HALF_PI), CYAN, at(0.073, 0.084));
  add(fuse([0.13, 0.17].map((z) => [block(0.02, 0.032, 0.014, { bevel: 0.003 }), { at: [0, 0.048, z] }])), DARK, at(0, 0));
  add(cylinder(0.009, 0.01, 0.014, 8, 0.002), MECH, at(0.094, 0.15));
  add(bolts([[0, 0, 0.085], [0, 0, 0.155]], 0.006), DARK, { at: [-0.027, 0.004, 0], rot: [0, 0, HALF_PI] });
}
