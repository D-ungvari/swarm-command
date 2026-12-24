import {
  blendAll, blow, carve, chain, coil, Detail, displace, ellipsoid, footAhead, footLift, limb, mirrorX, ModelBuilder, noise3, S, sculpt,
  smooth, sphere, tint, type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, blade, burrow, lay, mix, mound, plant, shell, spike, tube, type LegRest } from './anatomy';

const FLESH = tint(S.flesh, 0x8a5a40);
const MUSCLE = tint(S.flesh, 0x5e3230);
const BELLY = tint(S.fleshPale, 0xc79a68);
const SHELL = tint(S.chitin, 0x37323f, { rough: 0.52, metal: 0.04 });
const SHELL_TEAM = tint(S.chitinTeam, 0x8a6c84, { rough: 0.5, metal: 0.04, team: 0.88 });
const SHIELD = tint(SHELL_TEAM, 0x7c5c74, { rough: 0.62, metal: 0 });
const HIDE = tint(S.fleshDark, 0x3a2b34);
const RIM = tint(HORN, 0x94805f, { rough: 0.55 });
const CLAW = tint(S.claw, 0x27232b);
const EDGE = tint(BONE, 0xe2d2ac);
const GUM = tint(S.fleshDark, 0x6e2a2c, { rough: 0.25 });
const EYE = tint(S.eye, 0xff9a1e, { glow: 1.1 });
const PORE: Surface = { color: 0xff9a34, metal: 0, rough: 0.25, glow: 0.9, detail: Detail.None };

const BODY: Vec3 = [0, 0.26, 0];
const REAR: Vec3 = [0, 0.27, -0.06];
const legRest = (side: 1 | -1, front: boolean): LegRest => (front
  ? { hip: [0.095 * side, 0.25, 0.11], knee: [0.165 * side, 0.165, 0.065], foot: [0.19 * side, 0.018, 0.125] }
  : { hip: [0.085 * side, 0.26, -0.15], knee: [0.165 * side, 0.175, -0.085], foot: [0.198 * side, 0.018, -0.165] });

/** Ground covered by one bound, and the share of it a foot stays planted. */
const BOUND = 0.98;
const STANCE = 0.32;
// upper, lower, side, front pair, place in the bound. The haunches drive off together, then the forefeet catch one after the other
const LEGS = [
  ['legFL', 'footFL', 1, true, 0.58, legRest(1, true)], ['legFR', 'footFR', -1, true, 0.5, legRest(-1, true)],
  ['legBL', 'footBL', 1, false, 0.0, legRest(1, false)], ['legBR', 'footBR', -1, false, -0.05, legRest(-1, false)],
] as const;

/** Pack runner: wedge head shield, sideways mandibles, folded reaping arms and shell cases that flare at speed. */
export function zergling(): Model {
  const b = new ModelBuilder();
  b.part('body', BODY)
    .part('rear', REAR, 'body')
    .part('head', [0, 0.29, 0.19], 'body')
    .part('mandL', [0.04, 0.255, 0.3], 'head')
    .part('mandR', [-0.04, 0.255, 0.3], 'head')
    .part('tail', [0, 0.28, -0.24], 'rear')
    .part('tailTip', [0, 0.31, -0.41], 'tail')
    .part('scytheL', [0.095, 0.31, 0.12], 'body')
    .part('bladeL', [0.215, 0.45, 0.12], 'scytheL')
    .part('scytheR', [-0.095, 0.31, 0.12], 'body')
    .part('bladeR', [-0.215, 0.45, 0.12], 'scytheR')
    .part('caseL', [0.05, 0.36, 0.03], 'body')
    .part('caseR', [-0.05, 0.36, 0.03], 'body');
  mound(b, 0.29, 0.065);
  trunk(b);
  head(b);
  tail(b);
  for (const side of [1, -1] as const) {
    arm(b, side);
    shellCase(b, side);
  }
  for (const [upper, lower, side, front, , rest] of LEGS) runnerLeg(b, upper, lower, side, front, rest);

  return b.build({ height: 0.56, radius: 0.32, strikeReach: 0.64 }, animate);
}

const wave = (v: number): number => Math.cos(v * Math.PI * 2);

function animate(p: Poses, s: AnimState): void {
  const awake = 1 - smooth(s.alt);
  const calm = (1 - s.move) * (1 - s.combat) * awake;
  const run = smooth(s.move * 2.4);
  const t = s.time + s.seed * 40;
  const breathe = Math.sin(t * 2.4);

  // --- Bound: haunches push (0..0.3), stretched flight (0.4), forefeet catch (0.6), gathered flight (0.9)
  const at = s.stride / BOUND + s.seed;
  const gather = wave(at - 0.9);
  const trail = wave(at - 1.02);
  // Neither standing nor at full speed: it skids to a stop or springs away
  const skid = 4 * s.move * (1 - s.move) * (1 - s.combat);
  const bank = Math.max(-1, Math.min(1, s.turn * 0.3));

  // --- Attack: which of three it is follows from when it began; the wind-up before it belongs to the next one
  const early = s.sinceAttack > s.attackPeriod * 0.75 ? 1 : 0;
  const count = Math.round((s.time - s.sinceAttack) / s.attackPeriod) + early + Math.floor(s.seed * 7);
  const kind = ((count % 3) + 3) % 3;
  const draw = coil(s, 0.12);
  const hit = blow(s, 0.2);
  // Once it has landed, the blade rakes on downward instead of going back the way it came
  const rake = s.sinceAttack > s.contactAt ? Math.sin(hit * Math.PI) * s.combat : 0;
  const both = kind === 2 ? 1 : 0;
  // Share of the blow each arm takes: left, right, then both across each other
  const left = kind === 1 ? 0 : 1;
  const right = kind === 0 ? 0 : 1;
  const lean = both ? 0 : left - right;

  p.body.y = (0.012 + wave((at - 0.4) * 2) * 0.026) * run - 0.03 * skid + breathe * 0.004 * awake - 0.018 * s.combat - 0.03 * draw + 0.012 * both * draw;
  p.body.rx = Math.sin((at - 0.37) * Math.PI * 2) * 0.13 * run - 0.1 * skid + 0.05 * s.combat - draw * (0.14 + 0.2 * both) + hit * 0.16;
  p.body.z = -0.05 * draw + 0.05 * hit;
  p.body.ry = Math.sin(t * 0.9) * 0.05 * calm + lean * (0.2 * draw - 0.24 * hit);
  p.body.rz = -bank * 0.2 * run + lean * 0.08 * (draw - hit);
  // The spine folds as the feet gather and opens as it stretches out
  p.rear.rx = -gather * 0.3 * run - 0.18 * skid + breathe * 0.02 * awake - 0.1 * draw + 0.1 * hit;
  p.rear.ry = -bank * 0.22 - p.body.ry * 0.7;

  // --- Head: held level while the body rocks. At rest it looks about in quick jerks
  const beat = t * 1.1;
  const step = Math.floor(beat);
  const jerk = smooth((beat - step) * 7);
  const look = noise3(step + jerk, 3.7, s.seed * 9) * calm;
  p.head.rx = -p.body.rx * 0.85 + 0.05 * run + breathe * 0.03 * awake - 0.16 * draw + 0.14 * hit;
  p.head.ry = look * 0.7 + bank * 0.3 - p.body.ry * 0.8;
  p.head.rz = look * 0.25;
  p.head.z = 0.03 * hit - 0.015 * draw;
  // Jaws gape in the wind-up, shut on the blow, and chatter now and then
  const chatter = Math.max(0, Math.sin(t * 15)) * Math.max(0, Math.sin(t * 1.1));
  const gape = 0.08 + 0.05 * run + chatter * 0.16 * awake + 0.14 * s.combat + 0.55 * draw - 0.26 * hit;
  p.mandL.ry = gape; p.mandR.ry = -gape;

  // --- Tail and shell cases follow late
  p.tail.ry = Math.sin(t * 2) * 0.24 * (1 - run) - bank * 0.5 + Math.sin(at * Math.PI * 2) * 0.12 * run - lean * 0.3 * (draw - hit);
  p.tail.rx = 0.1 * breathe * awake * (1 - run) + trail * 0.26 * run + 0.3 * skid + 0.2 * draw - 0.12 * hit;
  p.tailTip.ry = Math.sin(t * 2 - 0.9) * 0.36 * (1 - run) - bank * 0.4 + Math.sin(at * Math.PI * 2 - 0.9) * 0.2 * run;
  p.tailTip.rx = wave(at - 1.14) * 0.32 * run + 0.25 * draw - 0.2 * hit;
  const flare = 0.2 * run + trail * 0.13 * run + 0.3 * skid + 0.16 * s.combat + 0.34 * draw - 0.12 * hit
    + Math.max(0, Math.sin(t * 0.8) - 0.8) * 0.9 * calm;
  p.caseL.rz = flare + bank * 0.2; p.caseR.rz = -flare + bank * 0.2;
  p.caseL.ry = -flare * 0.5; p.caseR.ry = flare * 0.5;

  // --- Sickles: folded beside the forelegs, raised in a fight. Now and then a waiting one whets them on each other
  const whetting = smooth((Math.sin(t * 0.47) - 0.72) * 7) * calm;
  const whet = Math.sin(t * 9) * whetting;
  arms(p.scytheL, p.bladeL, 1, s.combat, run, trail, draw * left, hit * left, rake * left, both, whetting, whet);
  arms(p.scytheR, p.bladeR, -1, s.combat, run, trail, draw * right, hit * right, rake * right, both, whetting, -whet);

  // --- Feet
  const spin = (1 - s.move) * Math.max(-1, Math.min(1, s.turn));
  const raking = Math.max(0, Math.sin(t * 0.31) - 0.86) * 7 * calm;
  for (const [upper, lower, side, front, offset, rest] of LEGS) {
    // The seed shifts the whole bound, not single feet
    const c = s.stride + s.seed * BOUND;
    const reach = footAhead(c, BOUND, offset, STANCE);
    const lift = footLift(c, BOUND, offset, STANCE);
    let ahead = reach * run;
    let up = lift * (front ? 0.075 : 0.085) * run;
    // Feet step sideways round the body while it turns on the spot
    const aside = -reach * spin * (front ? 1 : -1) * 0.5;
    if (front) {
      // Rears up before the double blow and stamps down with it
      up += 0.07 * both * draw;
      ahead += 0.035 * both * draw + 0.03 * hit * (both || side === lean ? 0 : 1);
      if (side > 0 && raking > 0) { ahead += (0.03 + 0.045 * Math.sin(t * 8)) * raking; up += Math.max(0, Math.cos(t * 8)) * 0.03 * raking; }
    } else ahead -= 0.03 * s.combat;
    ahead += (front ? 0.05 : 0.04) * skid;
    plant(p[upper], p[lower], rest, ahead, up, aside + side * 0.015 * s.combat, p.body, BODY, front ? undefined : p.rear, front ? undefined : REAR);
  }

  if (s.alt > 0) {
    // Folds everything flat so only the back shell shows
    const down = smooth(s.alt);
    p.rear.rx -= 0.4 * down; p.tail.rx -= 0.5 * down; p.head.rx += 0.3 * down;
    p.caseL.rz -= 0.3 * down; p.caseR.rz += 0.3 * down;
    p.caseL.rx = p.caseR.rx = -0.4 * down;
    p.body.z -= 0.06 * down;
  }
  burrow(p, p.body, s.alt, s.time, 0.37);
  if (s.death > 0) die(p, s.death);
}

/** One reaping arm. `draw` lifts it back over the shoulder, `hit` throws it out to full length. */
function arms(
  upper: PartPose, lower: PartPose, side: number, combat: number, run: number, trail: number, draw: number, hit: number, rake: number, both: number,
  whetting: number, whet: number,
): void {
  const rest = 1 - combat;
  upper.rx = -0.3 * rest + trail * 0.12 * run * rest - 0.35 * combat - 0.55 * draw + 1.25 * hit + 0.1 * rake + whetting * 0.3;
  upper.rz = side * (0.16 * rest + 0.12 * combat + 0.25 * draw - 0.1 * hit - 0.2 * whetting);
  upper.ry = -side * ((both ? 0.44 : 0.14) * hit + 0.45 * whetting) + side * 0.25 * draw;
  lower.rx = (0.98 + trail * 0.14 * run + 0.16 * run) * rest + 0.35 * combat - 0.75 * draw - (both ? 1.6 : 1.62) * hit + 0.42 * rake - whetting * 0.75 + whet * 0.12;
  lower.rz = side * 0.34 * rest * (1 - whetting);
  lower.ry = -side * 0.1 * hit;
}

/** Pitches over its own legs, rolls, and the limbs curl in. */
function die(p: Poses, death: number): void {
  const t = smooth(death * 2.4);
  const curl = smooth((death - 0.25) * 2.2);
  p.body.rx *= 1 - t;
  p.body.rz = 2.7 * t;
  p.body.ry = 0.5 * t;
  p.body.y = 0.15 * Math.sin(t * Math.PI) - 0.06 * t;
  p.rear.rx = -0.3 * curl;
  for (const [upper, lower, side, front] of LEGS) {
    const a = p[upper];
    const c = p[lower];
    a.ry *= 1 - t; c.ry *= 1 - t;
    a.rz = a.rz * (1 - t) + side * (0.5 * t - 0.35 * curl);
    a.rx = a.rx * (1 - t) + (front ? -0.4 : 0.5) * curl;
    c.rx = c.rx * (1 - t) + (front ? 1.1 : -1.1) * curl;
    c.rz *= 1 - t;
  }
  p.scytheL.rz = 0.5 * t; p.scytheR.rz = -0.5 * t;
  p.caseL.rz = 0.9 * t; p.caseR.rz = -0.6 * t;
  p.mandL.ry = 0.5 * t; p.mandR.ry = -0.5 * t;
  p.head.ry = 0.35 * t;
  p.tail.rx = 0.6 * t; p.tailTip.rx = 0.6 * curl;
}

/** Deep chest, pinched waist and heavy haunches, under a run of plates that each overlap the next. */
function trunk(b: ModelBuilder): void {
  const paint = (x: number, y: number, z: number): Surface => {
    const n = noise3(x * 17, y * 17, z * 17) * 0.02;
    const groove = Math.max(0, Math.sin(z * 82)) * (y < 0.235 ? 0.35 : 0);
    return mix(mix(BELLY, FLESH, (y - 0.19 + n) * 16 + groove), MUSCLE, (y - 0.26 + n) * 14);
  };
  // Rib and belly bands, plus corded muscle over the shoulders
  const relief = (x: number, y: number, z: number): number =>
    (y < 0.24 ? Math.sin(z * 82) * 0.0045 : 0) + noise3(x * 26, y * 26, z * 26) * 0.004;
  const chest = blendAll(0.06,
    ellipsoid(0, 0.265, 0.09, 0.1, 0.105, 0.135), ellipsoid(0, 0.3, 0.06, 0.09, 0.06, 0.13),
    ellipsoid(0, 0.265, -0.05, 0.062, 0.062, 0.1),
    mirrorX(ellipsoid(0.085, 0.27, 0.11, 0.045, 0.062, 0.06)),
    limb([0, 0.29, 0.14], [0, 0.3, 0.24], 0.062, 0.048));
  b.addSculpt('body', sculpt(displace(chest, relief), { min: [-0.16, 0.13, -0.16], max: [0.16, 0.4, 0.31], cell: 0.0295, paint }));
  const hips = blendAll(0.06,
    ellipsoid(0, 0.27, -0.06, 0.058, 0.058, 0.08), ellipsoid(0, 0.275, -0.16, 0.085, 0.08, 0.1),
    mirrorX(ellipsoid(0.075, 0.265, -0.155, 0.048, 0.066, 0.072)));
  b.addSculpt('rear', sculpt(displace(hips, relief), { min: [-0.15, 0.15, -0.28], max: [0.15, 0.38, 0.04], cell: 0.0295, paint }));

  // part, z of the front edge, rim height, half width, length, arch, pitch
  const plates: ReadonlyArray<readonly [string, number, number, number, number, number, number]> = [
    ['rear', -0.17, 0.3, 0.082, 0.12, 0.062, 0.24],
    ['rear', -0.085, 0.31, 0.092, 0.125, 0.066, 0.08],
    ['body', 0.0, 0.315, 0.086, 0.125, 0.068, 0.02],
    ['body', 0.09, 0.32, 0.104, 0.135, 0.078, -0.04],
    ['body', 0.2, 0.31, 0.112, 0.15, 0.086, -0.2],
  ];
  for (const [part, z, y, w, length, height, pitch] of plates) {
    b.addSculpt(part, shell({
      width: [w * 0.78, w * 1.05, w * 0.82], length, height, keel: 0.014, point: 0.035, flare: 0.016, wrap: 1.38, thickness: 0.012,
      serrate: 0.01, grid: [10, 7], growth: 0.006, lines: 2,
    }, SHELL, RIM, SHELL_TEAM), { at: [0, y, z], rot: [pitch, 0, 0] });
  }
  // Paired quills lie back along the ridge, longest over the shoulders
  for (const [part, z, y, h] of [['body', 0.12, 0.395, 0.1], ['body', 0.02, 0.385, 0.085], ['rear', -0.075, 0.375, 0.07], ['rear', -0.16, 0.36, 0.055]] as const) {
    b.addSculpt(part, spike([[0.03, y - 0.012, z], [0.042, y + h * 0.38, z - h * 0.55], [0.048, y + h * 0.55, z - h * 1.35]], 0.0125, SHELL, RIM, 5), {}, { mirror: true });
  }
  // Breathing pores along the flank, each in a raised lip
  for (const [part, x, y, z] of [['body', 0.071, 0.272, 0.012], ['body', 0.063, 0.272, -0.034], ['rear', 0.082, 0.302, -0.105]] as const) {
    b.add(part, sphere(0.0125, 7), GUM, { at: [x, y, z], scale: [0.55, 1.35, 0.8], rot: [0.3, 0, 0] }, true);
    b.add(part, sphere(0.0085, 6), PORE, { at: [x + 0.004, y, z], scale: [0.55, 1.35, 0.7], rot: [0.3, 0, 0] }, true);
  }
}

/** Wedge skull under a broad arrowhead shield, with four eyes below its brow. */
function head(b: ModelBuilder): void {
  const skull = carve(0.02, blendAll(0.035,
    ellipsoid(0, 0.293, 0.26, 0.056, 0.044, 0.07), ellipsoid(0, 0.28, 0.335, 0.034, 0.027, 0.06),
    mirrorX(ellipsoid(0.042, 0.272, 0.275, 0.026, 0.026, 0.042)), limb([0, 0.295, 0.18], [0, 0.295, 0.26], 0.042, 0.04)),
  ellipsoid(0, 0.248, 0.365, 0.024, 0.02, 0.07));
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => noise3(x * 40, y * 40, z * 40) * 0.0025), {
    min: [-0.09, 0.22, 0.12], max: [0.09, 0.36, 0.42], cell: 0.0172,
    paint: (x, y, z) => (z > 0.3 && y < 0.262 && Math.abs(x) < 0.028 ? GUM : mix(BELLY, MUSCLE, (y - 0.255 + noise3(x * 30, y * 30, z * 30) * 0.01) * 26)),
  }));
  b.addSculpt('head', shell({
    width: [0.02, 0.064, 0.098], length: 0.2, height: 0.046, keel: 0.018, point: -0.035, flare: 0.03, wrap: 1.15, thickness: 0.012, serrate: 0.012, grid: [10, 8], growth: 0.005, lines: 2,
  }, SHIELD, RIM, SHELL), { at: [0, 0.308, 0.345], rot: [0.06, 0, 0] });
  // Nose plate, tucked under the shield
  b.addSculpt('head', shell({ width: [0.01, 0.031, 0.034], length: 0.105, height: 0.026, keel: 0.01, thickness: 0.008, wrap: 1.3, grid: [8, 6] }, SHELL, RIM, SHELL), { at: [0, 0.284, 0.402], rot: [-0.14, 0, 0] });
  // The shield's rear corners run out into horns
  b.addSculpt('head', spike([[0.074, 0.322, 0.175], [0.116, 0.35, 0.115], [0.126, 0.39, 0.035]], 0.019, SHELL, RIM, 6), {}, { mirror: true });
  b.addSculpt('head', spike([[0.036, 0.342, 0.165], [0.05, 0.37, 0.11], [0.05, 0.395, 0.05]], 0.012, SHELL, RIM, 5), {}, { mirror: true });
  for (const [x, y, z, r] of [[0.056, 0.294, 0.305, 0.0135], [0.041, 0.288, 0.345, 0.0095]] as const) {
    b.add('head', sphere(r * 1.45, 7), CLAW, { at: [x - 0.004, y, z - 0.002], scale: [0.55, 0.7, 1.35], rot: [0.25, 0.3, 0] }, true);
    b.add('head', sphere(r, 7), EYE, { at: [x + 0.0005, y, z + 0.001], scale: [0.95, 0.58, 1.2], rot: [0.25, 0.3, 0] }, true);
  }
  b.addSculpt('head', spike([[0.06, 0.308, 0.275], [0.057, 0.306, 0.325], [0.034, 0.298, 0.372]], 0.0115, SHELL, RIM, 5), {}, { mirror: true });
  for (let i = 0; i < 4; i++) {
    const z = 0.32 + i * 0.019;
    const x = 0.028 - i * 0.0045;
    b.addSculpt('head', spike([[x, 0.264, z], [x * 0.85, 0.238 + (i % 2) * 0.006, z + 0.008]], 0.0062, EDGE, EDGE, 4), {}, { mirror: true });
  }
  for (const [name, side] of [['mandL', 1], ['mandR', -1]] as const) {
    const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    for (const piece of blade([at(0.036, 0.256, 0.275), at(0.082, 0.25, 0.325), at(0.076, 0.24, 0.395), at(0.012, 0.232, 0.45)], [0.017, 0.021, 0.015, 0.001], SHELL, EDGE,
      { across: [0, 1, 0.12], edge: [-side, 0, -0.3], flat: 0.55, teeth: 3, toothLength: 0.014, segments: 7, steps: 8 })) b.addSculpt(name, piece);
  }
}

/** Ringed whip that ends in a forked, leaf-shaped blade. */
function tail(b: ModelBuilder): void {
  const whip = displace(chain([[0, 0.28, -0.22], [0, 0.285, -0.32], [0, 0.312, -0.43]], [0.056, 0.036, 0.022], 0.03), (_x, y, z) => {
    const f = (z - y * 0.25) * 26;
    return 0.007 * (f - Math.floor(f)) ** 2;
  });
  b.addSculpt('tail', sculpt(whip, {
    min: [-0.07, 0.2, -0.47], max: [0.07, 0.36, -0.15], cell: 0.024,
    paint: (x, y, z) => mix(mix(BELLY, MUSCLE, (y - 0.25 - (z + 0.22) * -0.12) * 22), SHELL, (y - 0.286 + (z + 0.25) * 0.14) * 60),
  }));
  for (const [z, y, w] of [[-0.225, 0.3, 0.05], [-0.295, 0.3, 0.038], [-0.36, 0.314, 0.029]] as const) {
    b.addSculpt('tail', shell({ width: [w * 0.8, w, w * 0.6], length: 0.085, height: w * 0.66, keel: 0.01, point: 0.025, flare: 0.012, wrap: 1.3, thickness: 0.009, grid: [8, 5] }, SHELL, RIM, SHELL_TEAM),
      { at: [0, y, z], rot: [z < -0.3 ? 0.3 : 0.1, 0, 0] });
  }
  for (const side of [1, -1] as const) {
    for (const piece of blade([[0.004 * side, 0.31, -0.41], [0.026 * side, 0.332, -0.47], [0.028 * side, 0.36, -0.53], [0.01 * side, 0.4, -0.585]], [0.016, 0.022, 0.016, 0.001], SHELL, tint(BONE, 0x75604c),
      { across: [0, 1, 0.5], edge: [side, 0, 0], flat: 0.34, teeth: 2, toothLength: 0.018, segments: 7, steps: 7 })) b.addSculpt('tailTip', piece);
  }
}

/** Reaping arm: corded upper arm, plated elbow and a toothed sickle that folds down in front. */
function arm(b: ModelBuilder, side: 1 | -1): void {
  const upper = side > 0 ? 'scytheL' : 'scytheR';
  const lower = side > 0 ? 'bladeL' : 'bladeR';
  const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
  b.addSculpt(upper, tube([at(0.07, 0.305, 0.12), at(0.135, 0.355, 0.1), at(0.185, 0.415, 0.1), at(0.215, 0.452, 0.12)], [0.036, 0.037, 0.024, 0.024],
    (t, a) => mix(mix(FLESH, MUSCLE, 0.5 + Math.cos(a * 4) * 0.6), SHELL, t * 3 - 1.9),
    { segments: 10, steps: 9, relief: (t, a) => 1 + 0.12 * Math.sin(t * Math.PI) * Math.cos(a * 4) }));
  // Shoulder cap and a plate down the outside of the arm
  b.addSculpt(upper, shell({ width: [0.03, 0.046, 0.024], length: 0.12, height: 0.034, keel: 0.008, point: 0.03, flare: 0.014, thickness: 0.01, grid: [6, 5], growth: 0.004, lines: 1 }, SHELL, RIM, SHELL_TEAM),
    lay(at(0.082, 0.352, 0.135), [0.13 * side, 0.12, -0.04], [0.45 * side, 0.6, 0.65]));
  b.addSculpt(upper, spike([at(0.2, 0.438, 0.1), at(0.232, 0.482, 0.075), at(0.24, 0.515, 0.02)], 0.022, SHELL, RIM, 6));
  // Knuckle, then the sickle
  b.addSculpt(lower, tube([at(0.208, 0.442, 0.105), at(0.219, 0.468, 0.145), at(0.218, 0.468, 0.205)], [0.023, 0.03, 0.021], (t) => mix(MUSCLE, SHELL, t * 3 - 0.4), { segments: 8, steps: 5 }));
  for (const piece of blade([at(0.218, 0.462, 0.165), at(0.222, 0.488, 0.26), at(0.2, 0.445, 0.375), at(0.158, 0.345, 0.45), at(0.125, 0.235, 0.462)], [0.02, 0.032, 0.03, 0.02, 0.001], SHELL, EDGE,
    { across: [1, -0.25 * side, 0], edge: [-0.3 * side, -0.9, -0.45], flat: 0.4, teeth: 6, toothLength: 0.024, segments: 8, steps: 15 })) b.addSculpt(lower, piece);
  b.addSculpt(lower, spike([at(0.219, 0.482, 0.2), at(0.226, 0.53, 0.225), at(0.222, 0.555, 0.275)], 0.014, SHELL, RIM, 5));
}

/** Hinged shell case over the flank, with a lit vane beneath that shows when it lifts. */
function shellCase(b: ModelBuilder, side: 1 | -1): void {
  const name = side > 0 ? 'caseL' : 'caseR';
  const place = { at: [0.082 * side, 0.348, 0.075] as Vec3, rot: [0.1, side * -0.3, side * -0.62] as Vec3 };
  b.addSculpt(name, shell({
    width: [0.022, 0.05, 0.02], length: 0.25, height: 0.03, keel: 0.01, point: 0.05, flare: 0.05, wrap: 1.25, thickness: 0.011, serrate: 0.01, grid: [8, 7], growth: 0.005, lines: 2,
  }, SHELL_TEAM, RIM, SHELL_TEAM), place);
  const vane = tint(S.membrane, 0xc47a4a, { rough: 0.25, glow: 0.12 });
  b.addSculpt(name, shell({ width: [0.016, 0.042, 0.018], length: 0.23, height: 0.018, point: 0.03, flare: 0.03, thickness: 0.006, grid: [5, 4] }, vane, tint(vane, 0x7c3a34), vane),
    { at: [0.084 * side, 0.334, 0.065], rot: place.rot });
}

/** Digitigrade running leg. The front pair bends at an elbow, the rear pair at a high hock. */
function runnerLeg(b: ModelBuilder, upper: string, lower: string, side: 1 | -1, front: boolean, rest: LegRest): void {
  const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
  const { hip, knee, foot } = rest;
  const hock = front ? at(0.185, 0.07, 0.1) : at(0.19, 0.1, -0.215);
  b.part(upper, hip, front ? 'body' : 'rear').part(lower, knee, upper);
  const big = front ? 1 : 1.25;
  const mid = at((Math.abs(hip[0]) + Math.abs(knee[0])) / 2 + 0.014, (hip[1] + knee[1]) / 2 + 0.012, (hip[2] + knee[2]) / 2 + (front ? 0.008 : 0.016));
  // The two segments run past each other inside the knee, so it stays closed when it bends
  const under = at(Math.abs(knee[0]) + 0.004, knee[1] - 0.022, knee[2]);
  const above = at(Math.abs(knee[0]) - 0.002, knee[1] + 0.02, knee[2]);
  b.addSculpt(upper, tube([hip, mid, knee, under], [0.04 * big, 0.041 * big, 0.022, 0.004],
    (t, a) => mix(mix(FLESH, MUSCLE, 0.45 + Math.cos(a * 3 + 0.6) * 0.6), SHELL, t * 3.4 - 1.7),
    { segments: 9, steps: 8, relief: (t, a) => 1 + 0.12 * Math.sin(Math.min(1, t * 1.5) * Math.PI) * Math.cos(a * 3 + 0.6) }));
  // Thigh plate, knee cap and spur
  b.addSculpt(upper, shell({ width: [0.022 * big, 0.037 * big, 0.02], length: 0.1 * big, height: 0.024 * big, keel: 0.006, point: 0.028, flare: 0.01, thickness: 0.009, grid: [6, 5], growth: 0.004, lines: 1 }, SHELL, RIM, SHELL_TEAM),
    lay(front ? at(0.098, 0.292, 0.112) : at(0.095, 0.312, -0.155), [knee[0] - hip[0], (knee[1] - hip[1]) * 0.85, knee[2] - hip[2]], [side, 0.75, front ? 0.35 : -0.1]));
  b.addSculpt(upper, spike([at(0.158, 0.185, knee[2]), at(0.186, 0.196, knee[2] + (front ? -0.012 : 0.02)), at(0.205, 0.222, knee[2] + (front ? -0.035 : 0.036))], 0.0165 * big, SHELL, RIM, 5));
  b.addSculpt(lower, tube([above, knee, hock, foot], [0.004, 0.0225, 0.0135, 0.0115], (t, a) => mix(mix(MUSCLE, HIDE, Math.cos(a) * 0.5 + t * 1.8 - 0.5), CLAW, t * 3 - 2.1),
    { segments: 7, steps: 12, relief: (t) => 1 + 0.28 * Math.exp(-(((t - 0.45) / 0.08) ** 2)) + 0.36 * Math.exp(-(((t - 0.67) / 0.05) ** 2)) }));
  const back = front ? -1 : -1.5;
  b.addSculpt(lower, spike([hock, at(Math.abs(hock[0]) + 0.004, hock[1] + 0.012, hock[2] + 0.02 * back), at(Math.abs(hock[0]) + 0.006, hock[1] + 0.034, hock[2] + 0.034 * back)], 0.0095, SHELL, RIM, 4));
  // Three splayed toes with a knuckle each, and a dewclaw behind
  for (const [turn, reach] of [[-0.42, 0.058], [0.08, 0.07], [0.6, 0.058]] as const) {
    const dx = Math.sin(turn);
    const dz = Math.cos(turn);
    const x = Math.abs(foot[0]);
    b.addSculpt(lower, tube([foot, at(x + dx * reach * 0.42, 0.026, foot[2] + dz * reach * 0.42), at(x + dx * reach * 0.72, 0.02, foot[2] + dz * reach * 0.72), at(x + dx * reach, 0.002, foot[2] + dz * reach)],
      [0.0095, 0.0105, 0.008, 0.0007], (t) => mix(CLAW, RIM, t * 2.2 - 1.3), { segments: 4, steps: 4 }));
  }
  b.addSculpt(lower, spike([foot, at(Math.abs(foot[0]), 0.012, foot[2] - 0.022), at(Math.abs(foot[0]), 0.003, foot[2] - 0.036)], 0.008, CLAW, CLAW, 4));
}
