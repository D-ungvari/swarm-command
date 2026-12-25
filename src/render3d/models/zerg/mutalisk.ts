import {
  ball, blendAll, carve, clamp01, Detail, displace, ellipsoid, limb, mirrorX, noise3, S, sculpt, smooth, sphere, tint,
  type AnimState, type Model, type PartPose, type Poses, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { BONE as PALE_BONE, HORN, mix, tube } from './anatomy';
import { along, chainCoord, FlyerBuilder, onSurface } from './flyerKit';
import { follow, glance, Late, late, sinceHabit, wingFold, wingHeight, wingLoad } from './mutaliskFlight';
import { plainRings, plated, plateRings, plateRise, wingWeb } from './mutaliskForms';

/** Upper arm, forearm, four fingers from the wrist, and a strut from the elbow that splits the inner skin. */
const WING_L = ['armL0', 'armL1', 'fingerL0', 'fingerL1', 'fingerL2', 'fingerL3', 'strutL'] as const;
const WING_R = ['armR0', 'armR1', 'fingerR0', 'fingerR1', 'fingerR2', 'fingerR3', 'strutR'] as const;
const TAIL = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'] as const;
/** Bend of each tail joint: drawn back, thrown forward with the launcher level, streaming behind in flight, limp in death. */
const COCK = [0.42, 0.34, 0.08, -0.2, -0.22] as const;
const LASH = [-0.76, -0.42, 0.14, 0.55, 0.54] as const;
const STREAM = [0.16, 0.34, 0.36, 0.24, 0.08] as const;
const LIMP = [0.12, 0.45, 0.75, 0.7, 0.45] as const;

const BONE = tint(PALE_BONE, 0xdcc290);
const SHELL = tint(S.chitin, 0x3f2830);
const SHELL_RIM = mix(SHELL, HORN, 0.35);
/** The one light line: plates of pale bone that turn olive at their roots, from the crown to the tail. */
const LINE = tint(S.chitin, 0xc4b888, { metal: 0, rough: 0.46 });
const LINE_DEEP = tint(S.chitin, 0x5f5c2e, { metal: 0, rough: 0.54 });
/** Venom that shows between the plates, and through them toward the launcher. */
const SEAM = tint(S.chitin, 0xa4d42c, { metal: 0, rough: 0.34, glow: 0.3 });
const THORN = mix(SHELL, HORN, 0.4);
/** Arms and fingers: the owner's colour, deeper than the sail. */
const SPAR = tint(S.chitinTeam, 0x5a2c38, { team: 0.7, rough: 0.5 });
const HIDE = tint(S.flesh, 0x7d4a3c);
const HIDE_DARK = tint(S.fleshDark, 0x43262a);
const BELLY = tint(S.fleshPale, 0xc9a07a);
const GUM: Surface = { color: 0x7a2430, metal: 0, rough: 0.25, detail: Detail.Flesh };
const WEB = {
  /** The sail seen from above: the owner's colour, whole and bright. */
  sail: { color: 0xd89a92, metal: 0, rough: 0.6, team: 0.94, glow: 0.05, detail: Detail.Membrane },
  deep: { color: 0x7c4448, metal: 0, rough: 0.64, team: 0.84, detail: Detail.Membrane },
  /** Border that draws the outline. */
  hem: { color: 0x1d1016, metal: 0, rough: 0.7, team: 0.1, detail: Detail.Membrane },
  under: { color: 0x3a1c26, metal: 0, rough: 0.7, team: 0.3, detail: Detail.Membrane },
  /** Close to the body the skin is thin, and the dark flank shows through. */
  thin: { color: 0x3a1a24, metal: 0, rough: 0.5, team: 0.62, detail: Detail.Membrane },
  /** Leading edge in the light. */
  lit: { color: 0xffd8c8, metal: 0, rough: 0.5, team: 0.72, glow: 0.1, detail: Detail.Membrane },
  vein: { color: 0x2c1018, metal: 0, rough: 0.7, team: 0.3, detail: Detail.Membrane },
} satisfies Record<string, Surface>;
const VENOM: Surface = { color: 0x8ede20, metal: 0, rough: 0.25, glow: 0.75, detail: Detail.Fluid };
const EYE: Surface = { color: 0xff8c1c, metal: 0, rough: 0.12, glow: 0.95 };

const SHOULDER: Vec3 = [0.13, 0.12, 0.15];
const ELBOW: Vec3 = [0.36, 0.21, 0.24];
const WRIST: Vec3 = [0.66, 0.2, 0.44];
/** Fingers from the wrist, front to back; the last hangs from the elbow and splits the inner skin. */
const FINGERS: ReadonlyArray<ReadonlyArray<Vec3>> = [
  [WRIST, [0.88, 0.22, 0.41], [1.07, 0.19, 0.26], [1.24, 0.12, -0.02]],
  [WRIST, [0.88, 0.2, 0.2], [1.02, 0.15, -0.06], [1.07, 0.07, -0.4]],
  [WRIST, [0.78, 0.19, 0.12], [0.82, 0.13, -0.24], [0.77, 0.04, -0.66]],
  [WRIST, [0.64, 0.18, 0.1], [0.58, 0.12, -0.26], [0.49, 0.03, -0.74]],
  [ELBOW, [0.36, 0.17, 0.0], [0.31, 0.1, -0.3], [0.25, 0.03, -0.68]],
];
const ARM: ReadonlyArray<Vec3> = [[0.09, 0.09, 0.15], [0.22, 0.17, 0.17], ELBOW, [0.51, 0.23, 0.35], WRIST];
const FLANK: ReadonlyArray<Vec3> = [[0.1, 0.08, 0.14], [0.11, 0.06, -0.06], [0.1, 0.03, -0.26], [0.07, 0.0, -0.46]];
/** Skin stops short of the claws. */
const EDGE = 0.9;
/** Chord of each finger and the strut, as a direction: a turn about it twists, a turn across it flaps. */
const REACH: ReadonlyArray<Vec3> = FINGERS.map((f) => {
  const [dx, dy, dz] = [f[3][0] - f[0][0], f[3][1] - f[0][1], f[3][2] - f[0][2]];
  const l = Math.hypot(dx, dy, dz);
  return [dx / l, dy / l, dz / l] as const;
});

/** Bat-winged serpent: hunched chest, long fingers under torn skin, and a tail coiled forward to throw glaives. */
export function mutalisk(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('neck', [0, 0.1, 0.27], 'body')
    .part('head', [0, 0.17, 0.47], 'neck')
    .part('jaw', [0, 0.14, 0.53], 'head')
    .part('tusks', [0, 0.13, 0.56], 'head');
  for (const [names, side] of [[WING_L, 1], [WING_R, -1]] as const) {
    const joints = [SHOULDER, ELBOW, WRIST, WRIST, WRIST, WRIST, ELBOW];
    names.forEach((name, i) => b.part(name, [joints[i][0] * side, joints[i][1], joints[i][2]], i === 0 ? 'body' : i === 1 || i === 6 ? names[0] : names[1]));
  }
  buildBody(b);
  buildHead(b);
  buildTail(b);
  buildWings(b);

  return b.build({ height: 0.48, radius: 0.6, hover: 2.9, muzzles: [{ part: 'glaive', at: [0, -0.49, -0.1] }] }, animate);
}

/** Seconds the tail takes to whip forward. */
const WHIP = 0.11;
/** A number of its own in 0..1 for each trait `k` of an animal, so that no two of a flock fly alike. */
const trait = (seed: number, k: number): number => { const v = seed * (13.7 + k * 7.3) + k * 0.37; return v - Math.floor(v); };

function animate(p: Poses, s: AnimState): void {
  const alive = 1 - smooth(s.death * 3);
  const now = follow(s);
  const fly = late[now + Late.Move];
  const stream = late[now + Late.Tail];
  const lean = late[now + Late.Turn];
  const brake = Math.max(0, fly - s.move) * alive;
  const dash = Math.max(0, s.move - fly) * alive;
  const calm = (1 - s.move) * (1 - s.combat) * alive;
  // The glaive leaves in the very moment an attack begins, so the tail must be on its way before that: drawn back, then whipped forward
  // to stand ahead of the breast at zero
  const until = s.attackPeriod - s.sinceAttack;
  const due = until > 0 ? 1 : 1 - smooth(-until / 0.25);
  const whip = until < WHIP ? clamp01(1 - until / WHIP) ** 2 * due : 0;
  const cock = smooth((WHIP + 0.24 - until) / 0.24) * (1 - whip) * due * s.combat * alive;
  const lash = Math.max(whip, 1 - smooth((s.sinceAttack - 0.05) / 0.42)) * s.combat * alive;

  // Distance flown quickens the beat without ever jumping; 4096 tiles are a whole number of beats
  const phase = s.time * (0.82 + 0.3 * trait(s.seed, 0)) + s.seed * 3.7 + s.stride * (368 / 4096);
  // Now and then it spreads its wings and lets itself sink a little
  const soar = Math.sin(s.time * 0.83 + s.seed * 11) + 0.4 * Math.sin(s.time * 0.37 + s.seed * 5);
  const glide = (smooth((soar - 0.45) * 1.8) * (1 - fly) + smooth((Math.sin(s.time * 1.15 + s.seed * 9) - 0.6) * 4) * 0.8 * s.move * fly) * (1 - s.combat) * alive;
  const power = ((0.8 + 0.3 * trait(s.seed, 1) + 0.12 * fly) * (1 - 0.88 * glide) * (1 - 0.55 * Math.max(cock, lash)) + brake * 0.7 + dash * 0.35) * alive;
  const height = wingHeight(phase - 0.09);

  // Hangs on its wings: thrown up by the down-stroke, sinking while they rise
  p.body.y = -height * 0.075 * power - glide * 0.07 + brake * 0.1 + Math.sin(s.time * 0.8 + s.seed * 7) * 0.025 * alive;
  p.body.z = -lash * 0.09 + cock * 0.03 - brake * 0.06;
  p.body.rx = 0.17 * fly + 0.02 * calm - 0.8 * brake + 0.24 * dash + 0.06 * glide + cock * 0.2 - lash * 0.36 - wingLoad(phase) * 0.05 * power;
  p.body.rz = -Math.max(-0.65, Math.min(0.65, lean * 0.32)) * alive + Math.sin(s.time * 0.7 + s.seed * 9) * 0.05 * (0.4 + glide) * alive;

  // Head: steady against the beat, looks round, snaps at nothing, shakes itself
  const shaken = sinceHabit(s.time, 8.7, s.seed * 5.1);
  const shake = shaken < 0.75 ? Math.sin((Math.PI * shaken) / 0.75) * Math.sin(shaken * 31) * calm : 0;
  const bitten = sinceHabit(s.time, 5.3, s.seed * 2.3);
  const bite = bitten < 0.56 ? Math.sin((Math.PI * bitten) / 0.28) ** 2 * calm : 0;
  const look = glance(s.time, 1.9, s.seed);
  const peer = glance(s.time, 2.6, s.seed + 0.37);
  p.neck.rx = -p.body.rx * 0.52 + height * 0.05 * power + 0.05 + lash * 0.08 - cock * 0.12 + bite * 0.12;
  p.head.rx = -p.body.rx * 0.46 + wingHeight(phase - 0.2) * 0.05 * power + 0.1 + peer * 0.16 * calm - cock * 0.1 + lash * 0.16 - bite * 0.1;
  p.neck.ry = (look * 0.36 * calm + s.aim * 0.35 * s.combat + s.turn * 0.09) * alive;
  p.head.ry = (look * 0.42 * calm + s.aim * 0.35 * s.combat + s.turn * 0.07) * alive;
  p.neck.rz = shake * 0.16;
  p.head.rz = peer * 0.2 * calm - shake * 0.42 - p.body.rz * 0.5;
  p.neck.z = bite * 0.03;
  p.body.rz += shake * 0.07;
  p.jaw.rx = 0.05 + 0.04 * fly + cock * 0.12 + lash * 0.5 + bite * 0.42 + Math.abs(shake) * 0.15;
  p.tusks.sx = 1 + cock * 0.1 + lash * 0.28 + bite * 0.12;
  p.tusks.rx = p.jaw.rx * 0.3;

  // The tail answers late and in one long curve, root before tip
  const curl = stream * (1 - 0.9 * s.combat) * (1 - brake) * alive;
  for (let i = 0; i < 5; i++) {
    const joint = p[TAIL[i]];
    const turn = late[now + Late.Turn + Math.min(3, 1 + (i >> 1))];
    joint.rx = Math.sin(phase * Math.PI * 2 - 1.3 - i * 0.62) * 0.085 * power + STREAM[i] * curl - brake * (0.32 - i * 0.07) + COCK[i] * cock + LASH[i] * lash;
    bendTail(joint, i, (turn * 0.13 + Math.sin(s.time * 1.5 - i * 0.85 + s.seed * 6) * (0.09 + i * 0.02) * (1 - 0.7 * s.combat) + Math.sin(s.stride * 1.1 - i * 0.9) * 0.06 * fly) * alive + shake * 0.06 * (i + 1));
  }
  // A fresh glaive slides into the launcher after each throw
  const loaded = s.combat < 0.05 ? 1 : smooth((s.sinceAttack - 0.3) / 0.4);
  p.glaive.sx = p.glaive.sy = p.glaive.sz = Math.max(0.05, loaded * alive);
  p.glaive.rz = s.time * 1.5 + cock * cock * 7;

  if (s.death > 0) return die(p, s);
  const g = gust;
  g.phase = phase; g.power = power; g.glide = glide; g.brake = brake; g.cock = cock; g.lash = lash; g.fly = fly; g.move = s.move; g.lean = lean * alive; g.shake = shake;
  wing(p, WING_L, 1);
  wing(p, WING_R, -1);
}

/** Where each tail segment points at rest, as [y, z]: the coil turns the last ones forward. */
const TAIL_WAY = [[-0.21, -0.98], [-0.65, -0.76], [-0.99, -0.15], [-0.79, 0.61], [-0.1, 0.99]] as const;
/** Bend a segment sideways, toward +X, whichever way it points. */
function bendTail(joint: PartPose, i: number, angle: number): void {
  joint.ry = TAIL_WAY[i][1] * angle;
  joint.rz = -TAIL_WAY[i][0] * angle;
}

/** What moves both wings this frame; one object, because animators must not allocate. */
const gust = { phase: 0, power: 0, glide: 0, brake: 0, cock: 0, lash: 0, fly: 0, move: 0, lean: 0, shake: 0 };

function wing(p: Poses, names: typeof WING_L | typeof WING_R, side: number): void {
  const { phase, power, glide, brake, cock, lash, fly, lean, shake } = gust;
  // The inner wing of a turn is drawn in, the outer one works
  const inside = clamp01(lean * side * 0.3);
  const beat = power * (1 - inside * 0.35);
  const fold = wingFold(phase - 0.04) * 0.85 * beat + inside * 0.3 + cock * 0.22 + (1 - fly) * 0.04;
  const load = wingLoad(phase - 0.05) * beat + 0.55 * glide + brake * 0.5 + lash * 0.55;
  const [upper, lower] = [p[names[0]], p[names[1]]];
  // Broad side to the sky: the stroke stays shallow at the root and grows toward the tips
  upper.rz = side * (wingHeight(phase) * 0.33 * beat + 0.1 + glide * 0.1 + cock * 0.22 + brake * 0.16 - lash * 0.05 + shake * 0.12);
  upper.ry = side * (0.34 * fold + 0.15 * fly - 0.42 * brake - 0.24 * lash);
  upper.rx = wingLoad(phase) * (0.16 * gust.move - 0.04) * beat - brake * 0.42 - lash * 0.15 + cock * 0.1;
  lower.rz = side * (wingHeight(phase - 0.06) * 0.22 * beat + 0.02 - fold * 0.16 - glide * 0.07);
  lower.ry = side * -0.52 * fold;
  for (let i = 0; i < 5; i++) {
    const joint = p[names[2 + i]];
    const [dx, dy, dz] = REACH[i];
    // Tips bend up under load, and the wave runs from the leading edge back
    const flap = wingHeight(phase - 0.12 - i * 0.018) * (i === 4 ? 0.13 : 0.3) * beat + 0.03 - glide * 0.04 + lash * 0.1 + shake * 0.1 * (i - 2);
    const twist = TWIST[i] * load;
    joint.rx = -dz * flap + dx * twist;
    joint.rz = side * (dx * flap + dz * twist);
    joint.ry = side * (FAN[i] * fold + 0.05 * fly + dy * twist);
  }
}

/** Neighbouring fingers twist apart under load, which makes the skin between them swell upward. */
const TWIST = [0.8, 0.42, 0.04, -0.36, -0.44] as const;
/** How far each finger swings back when the wing closes like a fan. */
const FAN = [1.25, 0.95, 0.66, 0.4, -0.12] as const;

/** One wing collapses; it rolls over that side, spins down and comes to lie flat with its wings spread on the ground. */
function die(p: Poses, s: AnimState): void {
  const side = s.seed < 0.5 ? 1 : -1;
  const [broken, whole] = side > 0 ? [WING_L, WING_R] : [WING_R, WING_L];
  const d = s.death;
  const hurt = smooth(d * 3.4);
  const fall = Math.min(1, d / 0.76);
  const flat = smooth((d - 0.72) / 0.2);
  const loose = hurt * (1 - flat);
  const flutter = Math.sin(s.time * 27) * loose;
  // Nothing holds it any more: it drops from the first moment
  p.body.y = -2.5 * fall * (0.65 + 0.35 * fall);
  p.body.ry = side * 7.5 * fall * fall;
  p.body.rx = 0.75 * loose - 0.03 * flat;
  // It rolls over late: a wing swung up at once would look like a last leap
  p.body.rz = side * (-1.15 * smooth(d * 1.6) * (1 - flat) - 0.12 * flat);
  p.neck.rx = -0.5 * loose + 0.12 * flat;
  p.neck.ry = side * 0.5 * hurt;
  p.head.rx = -0.35 * loose + 0.15 * flat;
  p.head.ry = side * 0.4 * hurt;
  p.head.rz = side * 0.5 * flat;
  p.jaw.rx = 0.05 + 0.5 * hurt;
  for (let i = 0; i < 5; i++) {
    const joint = p[TAIL[i]];
    joint.rx = LIMP[i] * hurt + Math.sin(s.time * 13 - i) * 0.12 * loose;
    bendTail(joint, i, side * (0.24 * loose + (0.2 + i * 0.06) * flat));
  }
  // `up` and `down` for the two wings, as angles of upper arm, forearm and fingers
  const limp = [0.4 * loose - 0.42 * flat, 0.3 * loose - 0.12 * flat, 0.2 * loose + 0.2 * flat];
  const spread = [0.35 * loose - 0.34 * flat, 0.35 * loose - 0.14 * flat, 0.45 * loose + 0.16 * flat];
  collapse(p, broken, side, 1.15 * hurt - 0.35 * flat, limp[0], limp[1], limp[2] + flutter * 0.12);
  collapse(p, whole, -side, 0.15 * hurt + 0.2 * flat, spread[0] + flutter * 0.1, spread[1], spread[2] + flutter * 0.18);
}

function collapse(p: Poses, names: typeof WING_L | typeof WING_R, side: number, fold: number, upper: number, lower: number, tips: number): void {
  p[names[0]].rz = side * upper;
  p[names[0]].ry = side * 0.4 * fold;
  p[names[0]].rx = 0;
  p[names[1]].rz = side * lower;
  p[names[1]].ry = side * -0.6 * fold;
  for (let i = 0; i < 5; i++) {
    const joint = p[names[2 + i]];
    joint.rx = -REACH[i][2] * tips;
    joint.rz = side * REACH[i][0] * tips;
    joint.ry = side * FAN[i] * fold;
  }
}

function buildBody(b: FlyerBuilder): void {
  // Deep keel, hunched back, heavy flight muscle over the ribs
  const mass = blendAll(0.07,
    ellipsoid(0, 0.02, 0.12, 0.135, 0.145, 0.19),
    ellipsoid(0, 0.12, 0.07, 0.1, 0.075, 0.16),
    ellipsoid(0, 0, -0.1, 0.112, 0.112, 0.15),
    limb([0, 0.07, 0.22], [0, 0.155, 0.47], 0.095, 0.058),
    mirrorX(limb([0.05, 0.05, 0.16], [0.19, 0.165, 0.14], 0.092, 0.066)),
    mirrorX(ellipsoid(0.062, -0.055, 0.17, 0.062, 0.075, 0.12)));
  const ribs = (x: number, y: number, z: number): number => {
    const side = clamp01((0.09 - y) * 12) * clamp01((y + 0.13) * 14) * clamp01((0.1 - z) * 9) * clamp01((Math.abs(x) - 0.03) * 20);
    return Math.abs(Math.sin((z + y * 0.45) * 48)) ** 0.7 * 0.011 * side;
  };
  const throat = (x: number, y: number, z: number): number =>
    (z > 0.24 ? Math.abs(Math.sin((z - y * 0.6) * 62)) * 0.008 * clamp01((0.2 + (z - 0.24) * 0.3 - y) * 9) * clamp01((0.07 - Math.abs(x)) * 30) : 0);
  const shape = displace(mass, (x, y, z) => ribs(x, y, z) + throat(x, y, z) + noise3(x * 22, y * 22, z * 22) * 0.004);
  const flesh = sculpt(shape, {
    min: [-0.28, -0.17, -0.27], max: [0.28, 0.25, 0.54], cell: 0.029,
    paint: (x, y, z) => {
      const line = z > 0.24 ? 0.1 + (z - 0.24) * 0.32 : 0;
      const v = y - line + noise3(x * 14, y * 14, z * 14) * 0.03;
      const skin = mix(HIDE, HIDE_DARK, (v + 0.02) * 11);
      return mix(skin, BELLY, (-0.035 - v) * 14 - Math.max(0, Math.abs(x) - 0.07) * 9);
    },
  });
  // The shell hides the top of the back; spend no triangles there
  dropFaces(flesh, (x, y, z) => z > -0.13 && z < 0.44 && Math.abs(x) < 0.06 && y > 0.085 + Math.max(0, z - 0.2) * 0.34);
  b.addChain(['body', 'neck'], flesh, (_x, _y, z) => chainCoord([0.28], z, 0.18));

  // One run of overlapping plates from the nape to the tail, fitted to the flesh below
  const nape: Vec3[] = [[0, 0.17, 0.485], [0, 0.115, 0.3], [0, 0.06, 0.08], [0, 0.015, -0.17]];
  b.addChain(['body', 'neck'], plated({
    points: nape, rings: plateRings(10, 0, 1, 0.8), around: 16,
    radius: (ring, a) => {
      const q = frameAt(nape, ring.t);
      const c = Math.cos(a);
      const way: Vec3 = [Math.sin(a), -q.fz * c, q.fy * c];
      const [x, y, z] = onSurface(mass, [0, q.y, q.z], way);
      const skin = Math.hypot(x, y - q.y, z - q.z);
      const cover = 1.42 - ring.f * 0.16;
      if (a > cover) return Math.max(0.01, skin - 0.03);
      return skin + 0.004 + (0.011 + 0.012 * smooth(ring.t * 2.5)) * plateRise(ring.f) * (0.5 + 0.5 * clamp01((cover - a) * 3)) + (0.012 * Math.exp(-((a * 5) ** 2)) + 0.007 * keels(a)) * ring.f;
    },
    slant: (ring, a) => ring.f * (0.02 * Math.max(0, Math.cos(a * 1.4)) + 0.011 * nicks(ring.k, a)),
    paint: (ring, a) => shellPaint(ring.f, a, 0.7, 0),
  }), (_x, _y, z) => chainCoord([0.28], z, 0.18));
  for (let i = 0; i < 6; i++) {
    const z = 0.32 - i * 0.084;
    const [, top] = onSurface(mass, [0, 0.05 + z * 0.2, z], [0, 1, 0], 0.01);
    const h = [0.055, 0.085, 0.12, 0.125, 0.1, 0.075][i];
    b.addSculpt('body', thorn([[0, top - 0.012, z + 0.012], [0, top + h * 0.6, z - 0.025], [0, top + h, z - 0.11]], 0.024, LINE_DEEP, LINE, 5));
    if (i === 0) {
      const [fx, fy] = onSurface(mass, [0, 0.03, z], [1, 0.6, 0]);
      b.addSculpt('body', thorn([[fx - 0.01, fy, z], [fx + 0.03, fy + 0.03, z - 0.035], [fx + 0.045, fy + 0.035, z - 0.115]], 0.015, SHELL, THORN, 5), {}, { mirror: true });
    }
  }
  // Ribs that come out from under the shell and wrap the flank
  for (let i = 0; i < 4; i++) {
    const path: Vec3[] = [];
    for (let j = 0; j <= 4; j++) {
      const a = 1.35 + j * 0.27;
      path.push(onSurface(mass, [0, 0, 0.055 - i * 0.055 - j * 0.013], [Math.sin(a), Math.cos(a), 0], 0.003));
    }
    b.addSculpt('body', tube(path, [0.016, 0.014, 0.005], (t) => mix(SHELL, BELLY, t * 0.9), { segments: 4, steps: 4 }), {}, { mirror: true });
  }
  // Small raptorial arms folded against the keel
  b.addSculpt('body', tube([[0.07, -0.04, 0.24], [0.135, -0.11, 0.2], [0.14, -0.165, 0.21]], [0.034, 0.028, 0.018], (t) => mix(HIDE, SHELL, t * 1.8 - 0.4), { segments: 6, steps: 5 }), {}, { mirror: true });
  b.addSculpt('body', tube([[0.15, -0.135, 0.175], [0.135, -0.18, 0.25], [0.105, -0.175, 0.325]], [0.006, 0.025, 0.012], SHELL, { segments: 6, steps: 5 }), {}, { mirror: true });
  b.addSculpt('body', thorn([[0.112, -0.176, 0.31], [0.08, -0.185, 0.385], [0.06, -0.255, 0.395]], 0.013, SHELL, BONE, 5), {}, { mirror: true });
  b.addSculpt('body', thorn([[0.08, -0.085, 0.07], [0.115, -0.14, 0.06], [0.09, -0.185, 0.12]], 0.016, HIDE_DARK, HORN, 5), {}, { mirror: true });
}

function buildHead(b: FlyerBuilder): void {
  const skull = blendAll(0.035,
    ellipsoid(0, 0.195, 0.54, 0.086, 0.056, 0.11),
    ellipsoid(0, 0.177, 0.675, 0.052, 0.034, 0.095),
    ellipsoid(0, 0.166, 0.75, 0.036, 0.027, 0.036),
    mirrorX(limb([0.04, 0.214, 0.69], [0.095, 0.243, 0.54], 0.014, 0.027)),
    // Fan-shaped crest, ribbed out to its horns
    mirrorX(limb([0.05, 0.225, 0.5], [0.155, 0.262, 0.385], 0.042, 0.026)),
    mirrorX(limb([0.03, 0.25, 0.48], [0.08, 0.295, 0.35], 0.032, 0.021)),
    mirrorX(limb([0.07, 0.16, 0.59], [0.115, 0.165, 0.46], 0.034, 0.024)),
    limb([0, 0.245, 0.58], [0, 0.295, 0.36], 0.028, 0.018));
  const holes = mirrorX(blendAll(0.01, ellipsoid(0.079, 0.199, 0.63, 0.03, 0.013, 0.036), ball(0.03, 0.189, 0.768, 0.01)));
  // Two seams split the crown into a scaly centre strip and heavy brow plates
  const seam = (x: number, y: number, z: number): number => (y < 0.19 || z > 0.71 ? 0
    : Math.exp(-(((Math.abs(x) - 0.026 - Math.max(0, 0.66 - z) * 0.13) / 0.009) ** 2)));
  const scale = (x: number, y: number, z: number): number => (y < 0.19 ? 0 : clamp01((0.03 + Math.max(0, 0.66 - z) * 0.13 - Math.abs(x)) * 60) * (((z * 21) % 1 + 1) % 1));
  // Ribs that fan out over the crest to the horns
  const rib = (x: number, y: number, z: number): number => (y < 0.2 ? 0 : clamp01((0.47 - z) * 14) * (0.5 + 0.5 * Math.cos(Math.atan2(x, 0.6 - z) * 13)));
  const shape = displace(carve(0.012, skull, holes), (x, y, z) => noise3(x * 34, y * 34, z * 34) * 0.003 + rib(x, y, z) * 0.009 - seam(x, y, z) * 0.009 + (1 - scale(x, y, z)) * scale(x, y, z) * 0.03);
  b.addSculpt('head', sculpt(shape, {
    min: [-0.2, 0.11, 0.31], max: [0.2, 0.34, 0.81], cell: 0.0185,
    paint: (x, y, z) => {
      const e = Math.hypot((Math.abs(x) - 0.074) * 1.1, (y - 0.199) * 2, z - 0.63);
      if (e < 0.034) return HIDE_DARK;
      const v = y - 0.183 + noise3(x * 30, y * 30, z * 30) * 0.012;
      if (v < 0) return mix(SHELL, HIDE, -v * 45);
      const blotch = noise3(Math.abs(x) * 28, 3, z * 16) * 0.9 - 0.1;
      const crown = mix(mix(LINE, S.chitinTeam, (Math.abs(x) - 0.028 - Math.max(0, 0.66 - z) * 0.1) * 60), SHELL, Math.max(blotch * 0.5, seam(x, y, z) * 1.1));
      return mix(mix(crown, SHELL, clamp01((0.49 - z) * 12) * (1 - rib(x, y, z))), SHELL_RIM, clamp01((0.47 - z) * 9) * rib(x, y, z) * 0.8);
    },
  }));
  // Swept crown of horns
  const horns: ReadonlyArray<readonly [ReadonlyArray<Vec3>, number]> = [
    [[[0.142, 0.257, 0.405], [0.213, 0.29, 0.3], [0.225, 0.36, 0.12]], 0.024],
    [[[0.073, 0.284, 0.372], [0.096, 0.335, 0.28], [0.088, 0.395, 0.15]], 0.019],
    [[[0.103, 0.166, 0.485], [0.165, 0.163, 0.42], [0.205, 0.195, 0.3]], 0.02],
    [[[0.083, 0.142, 0.53], [0.125, 0.115, 0.48], [0.15, 0.115, 0.4]], 0.013],
  ];
  for (const [points, r] of horns) b.addSculpt('head', thorn(points, r, SHELL, THORN, 6), {}, { mirror: true });
  b.addSculpt('head', thorn([[0, 0.282, 0.395], [0, 0.34, 0.31], [0, 0.375, 0.2]], 0.017, LINE_DEEP, LINE, 5));
  // Eyes sunk under the brow: one slit and two small ones ahead of it
  b.add('head', sphere(0.0135, 8), EYE, { at: [0.0745, 0.199, 0.625], scale: [0.7, 0.72, 1.5], rot: [0.12, -0.3, 0] }, true);
  b.add('head', sphere(0.0072, 6), EYE, { at: [0.0605, 0.197, 0.672], scale: [0.8, 0.8, 1.2] }, true);
  for (let i = 0; i < 3; i++) b.addSculpt('head', thorn([[0, 0.2 + i * 0.011, 0.745 - i * 0.045], [0, 0.226 + i * 0.014, 0.735 - i * 0.045], [0, 0.238 + i * 0.018, 0.7 - i * 0.045]], 0.011, SHELL, THORN, 4));
  // Mouth: gums and uneven fangs above, a slim jaw below
  b.addSculpt('head', tube([[0, 0.152, 0.55], [0, 0.146, 0.65], [0, 0.146, 0.755]], [0.05, 0.041, 0.022], GUM, { segments: 7, steps: 5, flat: { axis: [0, 1, 0], amount: 0.45 } }));
  for (let i = 0; i < 6; i++) {
    const z = 0.61 + i * 0.03;
    const x = 0.049 - i * 0.0055;
    const length = [0.026, 0.034, 0.026, 0.04, 0.03, 0.045][i];
    b.addSculpt('head', thorn([[x, 0.155, z], [x * 1.02, 0.155 - length, z + 0.008]], 0.0075, BONE, BONE, 4), {}, { mirror: true });
  }
  const chin = displace(blendAll(0.025,
    limb([0, 0.128, 0.53], [0, 0.097, 0.67], 0.036, 0.024), limb([0, 0.097, 0.67], [0, 0.103, 0.74], 0.024, 0.014),
    mirrorX(limb([0.06, 0.14, 0.54], [0.036, 0.105, 0.66], 0.02, 0.014))), (x, y, z) => noise3(x * 36, y * 36, z * 36) * 0.003);
  b.addSculpt('jaw', sculpt(chin, {
    min: [-0.11, 0.05, 0.47], max: [0.11, 0.18, 0.78], cell: 0.0235,
    paint: (x, y, z, _nx, ny) => (ny > 0.55 && Math.abs(x) < 0.035 ? GUM : mix(HIDE_DARK, BELLY, -ny * 0.9 + noise3(x * 30, y * 30, z * 30) * 0.2)),
  }));
  for (let i = 0; i < 4; i++) {
    const z = 0.63 + i * 0.033;
    const x = 0.036 - i * 0.0055;
    b.addSculpt('jaw', thorn([[x, 0.106, z], [x * 1.1, 0.142 - (i % 2) * 0.01, z + 0.006]], 0.007, BONE, BONE, 4), {}, { mirror: true });
  }
  for (let i = 0; i < 2; i++) b.addSculpt('jaw', thorn([[0.022, 0.09, 0.62 + i * 0.07], [0.034, 0.06, 0.61 + i * 0.07], [0.032, 0.035, 0.57 + i * 0.07]], 0.009, HIDE_DARK, HORN, 4), {}, { mirror: true });
  b.addSculpt('tusks', tube([[0.08, 0.145, 0.54], [0.135, 0.108, 0.62], [0.13, 0.08, 0.73], [0.06, 0.088, 0.83]], [0.024, 0.022, 0.015, 0.001],
    (t) => mix(SHELL, BONE, t * 2 - 0.8), { segments: 6, steps: 9 }), {}, { mirror: true });
}

function buildTail(b: FlyerBuilder): void {
  const spine: Vec3[] = [[0, 0.005, -0.12], [0, -0.01, -0.28], [0, -0.065, -0.45], [0, -0.18, -0.585], [0, -0.34, -0.61], [0, -0.47, -0.51], [0, -0.51, -0.36], [0, -0.49, -0.19]];
  const at = [0, 2, 3, 4, 5];
  TAIL.forEach((name, i) => b.part(name, spine[at[i]], i ? TAIL[i - 1] : 'body'));
  const count = 13;
  const rings = plateRings(count, 0, 0.86, 1.18);
  // The launcher: a swollen gland, a pinched neck and a flared lip
  rings.push(...plainRings(6, 0.875, 1));
  const girth = (t: number): number => 0.107 * (1 - t) ** 1.2 + 0.024 * smooth(t * 3) + 0.034 * Math.exp(-(((t - 0.87) / 0.07) ** 2)) + 0.03 * smooth((t - 0.94) / 0.06);
  const shape = plated({
    points: spine, rings, around: 16,
    radius: (ring, a) => {
      const g = girth(ring.t);
      if (ring.t > 0.87) return g;
      const back = clamp01((1.5 - a) * 4);
      const belly = clamp01((a - 2.25) * 4);
      const side = 1 - Math.max(back, belly);
      return g * (0.93 + back * (0.24 * plateRise(ring.f) + 0.07 * keels(a) * ring.f) + belly * 0.11 * plateRise(ring.f) + side * 0.07 * Math.sin(Math.PI * ring.f));
    },
    slant: (ring, a) => (ring.t > 0.87 ? 0 : (1 - ring.t * 0.5) * ring.f * (0.022 * Math.max(0, Math.cos(a)) ** 2 + 0.012 * nicks(ring.k + 20, a))),
    paint: (ring, a) => {
      if (ring.t > 0.87) return mix(mix(S.flesh, tint(S.flesh, 0xb0743c), (ring.t - 0.87) * 12), GUM, (ring.t - 0.965) * 40);
      if (a < 1.5) return shellPaint(ring.f, a, 0.72, ring.t);
      if (a > 2.25) return ring.f < 0.1 ? HIDE : mix(BELLY, HIDE, ring.t * 0.5);
      return mix(HIDE, HIDE_DARK, 0.7 - ring.f);
    },
  });
  const ts = at.map((j) => shape.parameterOf(spine[j]));
  b.addChain(['body', ...TAIL], shape, (_x, _y, _z, i) => (shape.t[i] <= ts[1] ? 0.7 + 0.8 * (shape.t[i] / ts[1]) : chainCoord(ts, shape.t[i], 0.2)));

  // Barbs along the edges of the back plates, longest at mid tail
  const bones = rings.filter((r) => r.f === 0.88 && r.k % 2 === 0);
  for (const ring of bones) {
    const q = frameAt(spine, ring.t);
    const g = girth(ring.t);
    const size = 0.045 + 0.05 * Math.sin(Math.PI * Math.min(1, ring.t * 1.3 + 0.1));
    // Away from the inside of the coil
    const [uy, uz] = [-q.fz, q.fy];
    const n: Vec3 = [g * 0.95, q.y + uy * g * 0.55, q.z + uz * g * 0.55];
    const barb = thorn([n, [n[0] + size * 0.6, n[1] + uy * size * 0.35 + q.fy * size * 0.4, n[2] + uz * size * 0.35 + q.fz * size * 0.4],
      [n[0] + size * 0.75, n[1] + uy * size * 0.4 + q.fy * size * 1.4, n[2] + uz * size * 0.4 + q.fz * size * 1.4]], 0.018 * (1 - ring.t * 0.4), SHELL, THORN, 5);
    let bone = 0;
    while (bone < 4 && ring.t > ts[bone + 1] - 0.03) bone++;
    b.addSculpt(TAIL[bone], barb, {}, { mirror: true });
  }

  // Hooked fingers around the lip hold the next glaive
  const lip: Vec3 = [0, -0.49, -0.19];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const length = i === 0 ? 1.35 : 1;
    b.addSculpt('tail4', thorn([[lip[0] + cx * 0.05, lip[1] + cy * 0.05, lip[2] - 0.02], [lip[0] + cx * 0.098, lip[1] + cy * 0.098, lip[2] + 0.05 * length],
      [lip[0] + cx * 0.052, lip[1] + cy * 0.052, lip[2] + 0.135 * length]], 0.017, SHELL, BONE, 5));
  }
  b.add('tail4', sphere(0.044, 8), VENOM, { at: [lip[0], lip[1], lip[2] - 0.012], scale: [1, 1, 0.4] });
  b.part('glaive', [lip[0], lip[1], lip[2] + 0.035], 'tail4');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const point = (r: number, turn: number): Vec3 => [lip[0] + Math.cos(a + turn) * r, lip[1] + Math.sin(a + turn) * r, lip[2] + 0.035];
    b.addSculpt('glaive', tube([point(0.004, 0), point(0.034, 0.25), point(0.062, 1.15)], [0.016, 0.014, 0.001], (t) => mix(VENOM, BONE, t * 2), { segments: 5, steps: 5, flat: { axis: [0, 0, 1], amount: 0.45 } }));
  }
}

/** Tapering spine that fades from `root` to `tip`. */
function thorn(points: ReadonlyArray<Vec3>, radius: number, root: Surface, tip: Surface, segments = 5): Sculpt {
  return tube(points, [radius, radius * 0.72, radius * 0.04], (t) => mix(root, tip, t * 1.3 - 0.1), { segments, steps: points.length > 2 ? 4 : 2 });
}

/** Rows of keels along the back and a nicked rim, so that no plate is a smooth dome. */
const keels = (a: number): number => Math.exp(-(((a - 0.78) / 0.13) ** 2)) + 0.8 * Math.exp(-(((a - 0.39) / 0.12) ** 2));
const nicks = (k: number, a: number): number => noise3(a * 5.3, k * 3.7, 2.1);

/** Dark plate whose crown, `width` radians wide, belongs to the light line; venom shows in the gap below, and more of it `down` the tail. */
function shellPaint(f: number, a: number, width: number, down: number): Surface {
  if (f < 0.1) return mix(SEAM, HIDE_DARK, (a - width * 0.8) * 4);
  const plate = mix(mix(LINE, LINE_DEEP, Math.max(1.05 - f * 1.3, a * 1.5 - 0.35)), SEAM, (down - 0.3) * 1.5 - f * 0.25);
  const crown = mix(plate, SHELL, (a - width) * 6);
  return f > 0.95 ? mix(crown, SHELL, a < width ? 0.45 : 0) : crown;
}

function dropFaces(sculpt: Sculpt, hidden: (x: number, y: number, z: number) => boolean): void {
  const p = sculpt.geometry.getAttribute('position');
  const index = sculpt.geometry.getIndex()!;
  const gone = Array.from({ length: p.count }, (_, i) => hidden(p.getX(i), p.getY(i), p.getZ(i)));
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!gone[a] || !gone[b] || !gone[c]) kept.push(a, b, c);
  }
  sculpt.geometry.setIndex(kept);
}

/** Point and direction on a curve in the middle plane, by share of its length. */
function frameAt(points: ReadonlyArray<Vec3>, t: number): { y: number; z: number; fy: number; fz: number } {
  const [, y0, z0] = alongTail(points, t - 0.01);
  const [, y1, z1] = alongTail(points, t + 0.01);
  const l = Math.hypot(y1 - y0, z1 - z0);
  return { y: (y0 + y1) / 2, z: (z0 + z1) / 2, fy: (y1 - y0) / l, fz: (z1 - z0) / l };
}

function alongTail(points: ReadonlyArray<Vec3>, t: number): Vec3 {
  let total = 0;
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[1] - points[i][1], p[2] - points[i][2]));
  for (const l of lengths) total += l;
  let left = clamp01(t) * total;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  return along(points, (i + left / lengths[i]) / lengths.length);
}

function buildWings(b: FlyerBuilder): void {
  const both = (bones: (names: typeof WING_L | typeof WING_R) => string[], shape: Sculpt, coord: (x: number, y: number, z: number, vertex: number) => number): void => {
    b.addChain(bones(WING_L), shape, coord);
    b.addChain(bones(WING_R), shape, coord, true);
  };
  // The builder eases between two bones; undo that, the skin must follow both in proportion to swell evenly
  const even = (w: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * clamp01(w)) / 3);
  type Edge = (s: number) => Vec3;
  const finger = (i: number): Edge => (s) => along(FINGERS[i], s);
  const flank: Edge = (s) => along(FLANK, s);
  const wrist = (): Vec3 => WRIST;
  interface Panel { a: Edge; z: Edge; root: (v: number) => Vec3; scallop: number; swell: number; grid: readonly [number, number]; torn: number }
  const panels: Panel[] = [
    { a: finger(0), z: finger(1), root: wrist, scallop: 0.1, swell: 0.03, grid: [6, 8], torn: 0.012 },
    { a: finger(1), z: finger(2), root: wrist, scallop: 0.12, swell: 0.04, grid: [7, 8], torn: 0.015 },
    { a: finger(2), z: finger(3), root: wrist, scallop: 0.1, swell: 0.04, grid: [7, 8], torn: 0.015 },
    { a: finger(3), z: finger(4), root: (v) => along(ARM, 1 - v * 0.5), scallop: 0.1, swell: 0.05, grid: [8, 8], torn: 0.015 },
    { a: finger(4), z: flank, root: (v) => along(ARM, 0.5 - v * 0.42), scallop: 0.1, swell: 0.045, grid: [7, 8], torn: 0.012 },
  ];
  panels.forEach((panel, index) => {
    const { a, z, root, scallop, swell, torn } = panel;
    const point = (s: number, v: number): Vec3 => {
      const across = Math.sin(Math.PI * v);
      const rip = torn * clamp01(noise3(v * 9 + index * 7.3, 1.7, index * 3.1) * 1.6) * clamp01(across * 3);
      const reach = s * (EDGE - scallop * across ** 0.8 - rip);
      const p = a(reach);
      const q = z(reach);
      const r = root(v);
      const [p0, q0] = [a(0), z(0)];
      const fade = (1 - s) ** 1.5;
      const out: [number, number, number] = [0, 0, 0];
      for (let k = 0; k < 3; k++) out[k] = p[k] + (q[k] - p[k]) * v + (r[k] - p0[k] - (q0[k] - p0[k]) * v) * fade;
      const pull = Math.sin(Math.PI * Math.min(1, s * 0.85 + 0.05));
      out[1] += across * swell * pull;
      out[1] += Math.sin(v * Math.PI * 4 + index) * 0.006 * s * across;
      return out;
    };
    const [rows, columns] = panel.grid;
    const bones = (names: typeof WING_L | typeof WING_R): string[] => [names[2 + index], index < 4 ? names[3 + index] : 'body'];
    const share = (s: number, v: number): number => even(index < 4 ? v : v ** (2.4 - 1.4 * s));
    const nodes = (rows + 1) * (columns + 1);
    both(bones, wingWeb({ at: point, grid: panel.grid, paint: webPaint(index, (s, v) => point(s, v)[0]), under: webUnder }), (_x, _y, _z, vertex) => {
      const node = vertex % nodes;
      return share(Math.floor(node / (columns + 1)) / rows, (node % (columns + 1)) / columns);
    });
    // One raised vein down the middle; it steps from grid node to grid node so the skin never swallows it
    const middle = Math.round(columns / 2);
    const path: Vec3[] = [];
    for (let i = 1; i <= rows; i++) path.push(point(i / rows, middle / columns));
    both(bones, tube(path, [0.009, 0.006], WEB.vein, { segments: 4, steps: path.length - 1 }), (_x, _y, _z, vertex) =>
      share(Math.min(rows, 1 + Math.floor(vertex / 4)) / rows, middle / columns));
  });

  // Arm: flight muscle below, overlapping team plates along the top
  const armRings = plateRings(7, 0.04, 0.98, 1);
  both((names) => ['body', names[0], names[1]], plated({
    points: ARM, rings: armRings, around: 9,
    radius: (ring, a) => {
      const g = 0.061 - ring.t * 0.03 + 0.012 * Math.exp(-(((ring.t - 0.25) / 0.14) ** 2)) + 0.009 * Math.exp(-(((ring.t - 0.52) / 0.05) ** 2)) + 0.008 * smooth((ring.t - 0.9) * 10);
      // The first plate is a big shoulder cap; its root stays inside the chest
      const cap = ring.k === 0 ? 1.25 * plateRise(ring.f) - 0.25 : 0.22 * plateRise(ring.f);
      return g * (0.95 + clamp01((1.75 - a) * 3) * cap * (ring.k === 0 ? 0.62 : 1.2));
    },
    slant: (ring, a) => 0.016 * ring.f * Math.max(0, Math.cos(a)),
    paint: (ring, a) => {
      if (a > 1.75) return mix(HIDE, HIDE_DARK, (a - 1.9) * 0.9);
      if (ring.f > 0.8) return SHELL_RIM;
      return ring.f < 0.1 ? HIDE_DARK : mix(SPAR, SHELL, (a - 0.95) * 1.6);
    },
  }), (x) => chainCoord([SHOULDER[0], ELBOW[0]], x, 0.1));
  // Fingers: knuckles, dark shell bone, claws past the skin
  FINGERS.forEach((points, i) => {
    const thick = [0.03, 0.025, 0.024, 0.022, 0.02][i];
    const knuckle = (t: number, at: number): number => Math.exp(-(((t - at) / 0.035) ** 2));
    const rings = [0, 0.16, 0.27, 0.31, 0.36, 0.5, 0.59, 0.625, 0.67, 0.8, 0.87, 0.89, 0.945, 1].map((t) => ({ t, k: 0, f: 0 }));
    b.addSculpt(WING_L[2 + i], plated({
      points, rings, around: 6,
      radius: ({ t }) => (t > 0.985 ? 0.001 : thick * (1 - t * 0.68) * (1 + 0.42 * (knuckle(t, 0.31) + knuckle(t, 0.625) + knuckle(t, 0.875) * 0.8)) * (1 - smooth((t - 0.88) / 0.12) * 0.75)),
      paint: ({ t }, a) => {
        const joint = knuckle(t, 0.31) + knuckle(t, 0.625);
        return t > 0.875 ? mix(SHELL, THORN, (t - 0.875) * 12) : mix(i === 0 ? mix(WEB.lit, SPAR, a - 0.7) : mix(SPAR, SHELL, 0.6), SHELL, joint);
      },
    }), {}, { mirror: WING_R[2 + i] });
  });
  const claws: ReadonlyArray<readonly [0 | 1, Sculpt]> = [
    [1, thorn([[0.655, 0.21, 0.44], [0.7, 0.25, 0.56], [0.67, 0.22, 0.69]], 0.034, SHELL, BONE, 7)],
    [0, thorn([[0.36, 0.23, 0.25], [0.375, 0.3, 0.2], [0.39, 0.33, 0.08]], 0.026, SHELL, THORN, 6)],
  ];
  for (const [bone, claw] of claws) b.addSculpt(WING_L[bone], claw, {}, { mirror: WING_R[bone] });
}

/** The owner's colour, bright over the outer half and dark and thin toward the body (`out` tells how far off a point lies), with a dark hem along the free edge. */
function webPaint(panel: number, out: (s: number, v: number) => number): (s: number, v: number) => Surface {
  return (s, v) => {
    const middle = Math.sin(Math.PI * v);
    const blotch = noise3(s * 5 + panel * 5, v * 4, panel * 1.7);
    const sail = mix(mix(WEB.deep, WEB.sail, 0.35 + middle * 1.3 * clamp01(s * 2 + 0.3) + blotch * 0.25), WEB.thin, smooth((0.64 - out(s, v)) / 0.42 + blotch * 0.2));
    return mix(panel === 0 ? mix(sail, WEB.lit, 0.9 - v * 5) : sail, WEB.hem, (s - 0.86) * 9);
  };
}
const webUnder = (s: number, v: number): Surface => mix(WEB.under, WEB.hem, 1 - Math.sin(Math.PI * v) * 1.2 + (s - 0.8) * 4);
