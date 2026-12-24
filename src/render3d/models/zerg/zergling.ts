import {
  blendAll, carve, chain, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere,
  strike, tint, type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, blade, burrow, lay, mix, mound, pace, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x8a5a40);
const MUSCLE = tint(S.flesh, 0x5e3230);
const BELLY = tint(S.fleshPale, 0xc79a68);
const SHELL = tint(S.chitin, 0x33303c);
const SHELL_TEAM = tint(S.chitinTeam, 0x6a5468);
const HIDE = tint(S.fleshDark, 0x3a2b34);
const RIM = tint(HORN, 0xa08c6c);
const CLAW = tint(S.claw, 0x27232b);
const EDGE = tint(BONE, 0xe2d2ac);
const GUM = tint(S.fleshDark, 0x6e2a2c, { rough: 0.25 });
const EYE = tint(S.eye, 0xff9a1e, { glow: 1.1 });
const PORE: Surface = { color: 0xff9a34, metal: 0, rough: 0.25, glow: 0.9, detail: Detail.None };

// upper, lower, side, front pair, step offset (a bounding gallop: rear pair, then front pair)
const LEGS = [
  ['legFL', 'footFL', 1, true, 0.0], ['legFR', 'footFR', -1, true, 0.14],
  ['legBL', 'footBL', 1, false, 0.5], ['legBR', 'footBR', -1, false, 0.62],
] as const;

/** Pack runner: wedge head shield, sideways mandibles, folded reaping arms and shell cases that flare at speed. */
export function zergling(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.26, 0])
    .part('rear', [0, 0.27, -0.06], 'body')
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
  for (const [upper, lower, side, front] of LEGS) runnerLeg(b, upper, lower, side, front);

  return b.build({ height: 0.56, radius: 0.32 }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const calm = (1 - s.move) * (1 - s.combat) * awake;
    const phase = s.stride * 1.1 + s.seed;
    const beat = phase * Math.PI * 2;
    const gallop = Math.sin(beat);
    const fold = Math.cos(beat);
    const breathe = Math.sin(s.time * 2.4 + s.seed * 6);
    // The arms strike in turn, the right one a moment late
    const slash = strike(s.sinceAttack, s.attackPeriod, 0.13, 0.26) * s.combat;
    const late = strike(Math.max(0, s.sinceAttack - 0.07), s.attackPeriod, 0.1, 0.26) * s.combat;
    const hit = s.sinceAttack < 0.26 ? slash : 0;
    const coil = slash - hit;
    p.body.y = (0.022 + gallop * 0.03) * s.move + breathe * 0.004 * awake - 0.012 * s.combat;
    p.body.rx = fold * 0.11 * s.move + hit * 0.12 - coil * 0.18;
    p.body.z = hit * 0.08 - coil * 0.04;
    p.body.ry = Math.sin(s.time * 0.9 + s.seed * 7) * 0.06 * calm;
    p.body.rz = -s.turn * 0.05 * s.move;
    // The spine arches and stretches against the chest
    p.rear.rx = -fold * 0.24 * s.move + breathe * 0.02 * awake - hit * 0.08;
    p.rear.ry = -s.turn * 0.06 - p.body.ry * 0.7;
    const glance = Math.sin(s.time * 1.3 + s.seed * 9);
    p.head.rx = -p.body.rx * 0.85 + breathe * 0.03 * awake + 0.06 * s.move;
    p.head.ry = glance * glance * glance * 0.42 * calm + s.turn * 0.05 * s.move;
    p.head.rz = Math.sin(s.time * 0.7 + s.seed * 4) * 0.12 * calm;
    p.head.z = hit * 0.02;
    const chatter = Math.max(0, Math.sin(s.time * 13)) * Math.max(0, Math.sin(s.time * 1.1 + s.seed * 8));
    const gape = 0.1 + chatter * 0.16 * awake + 0.12 * s.combat + coil * 0.6 - hit * 0.1;
    p.mandL.ry = gape; p.mandR.ry = -gape;
    const whip = s.time * (2 + s.move * 6) + s.seed * 6;
    p.tail.ry = Math.sin(whip) * (0.24 - 0.08 * s.move) - s.turn * 0.12;
    p.tail.rx = 0.1 * breathe * awake + fold * 0.16 * s.move + coil * 0.2;
    p.tailTip.ry = Math.sin(whip - 0.9) * 0.38;
    p.tailTip.rx = -0.12 * s.move + fold * 0.14 * s.move;
    // Folded like a mantis at rest, tucked back at a run, thrown out in a fight
    const tuck = 0.16 * s.move * (1 - s.combat);
    p.scytheL.rx = breathe * 0.03 - tuck - 0.16 * s.combat - (slash - hit) * 0.5 + hit * 0.72;
    p.scytheR.rx = breathe * 0.03 - tuck - 0.16 * s.combat + (s.sinceAttack < 0.33 ? late * 0.68 : -late * 0.45);
    p.scytheL.rz = 0.1 * s.combat; p.scytheR.rz = -0.1 * s.combat;
    p.bladeL.rx = 0.2 * (1 - s.combat) - 0.42 * s.combat + hit * 0.75;
    p.bladeR.rx = 0.2 * (1 - s.combat) - 0.42 * s.combat + (s.sinceAttack < 0.33 ? late * 0.75 : 0);
    // Shell cases lie shut, and lift to shed heat when it runs or fights
    const flare = 0.34 * s.move + 0.2 * s.combat + Math.max(0, Math.sin(s.time * 0.8 + s.seed * 9) - 0.8) * 0.9 * calm;
    const buzz = Math.sin(s.time * 36) * 0.06 * s.move;
    p.caseL.rz = flare + buzz; p.caseR.rz = -flare - buzz;
    p.caseL.ry = -flare * 0.5; p.caseR.ry = flare * 0.5;
    for (const [upper, lower, side, front, offset] of LEGS) {
      pace(p[upper], p[lower], phase + offset, s.move, front ? 0.72 : 0.8, front ? 0.95 : -0.8, 0.42);
      p[upper].rx -= p.body.rx * 0.6 + (front ? 0 : p.rear.rx);
      p[upper].rz = side * 0.07 * s.combat;
    }
    if (s.alt > 0) {
      // Folds everything flat so only the back shell shows
      const down = smooth(s.alt);
      p.scytheL.rx += 0.95 * down; p.scytheR.rx += 0.95 * down;
      p.rear.rx -= 0.4 * down; p.tail.rx -= 0.5 * down; p.head.rx += 0.3 * down;
      p.caseL.rz -= 0.3 * down; p.caseR.rz += 0.3 * down;
      p.caseL.rx = p.caseR.rx = -0.4 * down;
      p.body.z -= 0.06 * down;
    }
    burrow(p, p.body, s.alt, s.time, 0.37);
    if (s.death > 0) {
      // Pitches over its own legs, rolls, and the limbs curl in
      const t = smooth(s.death * 2.4);
      const curl = smooth((s.death - 0.25) * 2.2);
      p.body.rz = 2.7 * t;
      p.body.ry = 0.5 * t;
      p.body.y = 0.15 * Math.sin(t * Math.PI) - 0.06 * t;
      p.rear.rx = -0.3 * curl;
      for (const [upper, lower, side, front] of LEGS) {
        p[upper].rz = side * (0.5 * t - 0.35 * curl);
        p[upper].rx = (front ? -0.4 : 0.5) * curl;
        p[lower].rx = (front ? 1.1 : -1.1) * curl;
      }
      p.scytheL.rz = 0.5 * t; p.scytheR.rz = -0.5 * t;
      p.caseL.rz = 0.9 * t; p.caseR.rz = -0.6 * t;
      p.mandL.ry = 0.5 * t; p.mandR.ry = -0.5 * t;
      p.head.ry = 0.35 * t;
      p.tail.rx = 0.6 * t; p.tailTip.rx = 0.6 * curl;
    }
  });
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
  b.addSculpt('body', sculpt(displace(chest, relief), { min: [-0.16, 0.13, -0.16], max: [0.16, 0.4, 0.31], cell: 0.028, paint }));
  const hips = blendAll(0.06,
    ellipsoid(0, 0.27, -0.06, 0.058, 0.058, 0.08), ellipsoid(0, 0.275, -0.16, 0.085, 0.08, 0.1),
    mirrorX(ellipsoid(0.075, 0.265, -0.155, 0.048, 0.066, 0.072)));
  b.addSculpt('rear', sculpt(displace(hips, relief), { min: [-0.15, 0.15, -0.28], max: [0.15, 0.38, 0.04], cell: 0.028, paint }));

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
    min: [-0.09, 0.22, 0.12], max: [0.09, 0.36, 0.42], cell: 0.0165,
    paint: (x, y, z) => (z > 0.3 && y < 0.262 && Math.abs(x) < 0.028 ? GUM : mix(BELLY, MUSCLE, (y - 0.255 + noise3(x * 30, y * 30, z * 30) * 0.01) * 26)),
  }));
  b.addSculpt('head', shell({
    width: [0.02, 0.064, 0.098], length: 0.2, height: 0.046, keel: 0.018, point: -0.035, flare: 0.03, wrap: 1.15, thickness: 0.012, serrate: 0.012, grid: [10, 8], growth: 0.005, lines: 2,
  }, SHELL, RIM, SHELL_TEAM), { at: [0, 0.308, 0.345], rot: [0.06, 0, 0] });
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
    min: [-0.07, 0.2, -0.47], max: [0.07, 0.36, -0.15], cell: 0.0225,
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
    width: [0.022, 0.05, 0.02], length: 0.25, height: 0.03, keel: 0.01, point: 0.05, flare: 0.05, wrap: 1.25, thickness: 0.011, serrate: 0.01, grid: [8, 8], growth: 0.005, lines: 2,
  }, SHELL_TEAM, RIM, SHELL_TEAM), place);
  const vane = tint(S.membrane, 0xc47a4a, { rough: 0.25, glow: 0.12 });
  b.addSculpt(name, shell({ width: [0.016, 0.042, 0.018], length: 0.23, height: 0.018, point: 0.03, flare: 0.03, thickness: 0.006, grid: [6, 6] }, vane, tint(vane, 0x7c3a34), vane),
    { at: [0.084 * side, 0.334, 0.065], rot: place.rot });
}

/** Digitigrade running leg. The front pair bends at an elbow, the rear pair at a high hock. */
function runnerLeg(b: ModelBuilder, upper: string, lower: string, side: 1 | -1, front: boolean): void {
  const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
  const hip = front ? at(0.095, 0.25, 0.11) : at(0.085, 0.26, -0.15);
  const knee = front ? at(0.165, 0.165, 0.065) : at(0.165, 0.175, -0.085);
  const hock = front ? at(0.185, 0.07, 0.1) : at(0.19, 0.1, -0.215);
  const foot = front ? at(0.19, 0.018, 0.125) : at(0.198, 0.018, -0.165);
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
      [0.0095, 0.0105, 0.008, 0.0007], (t) => mix(CLAW, RIM, t * 2.2 - 1.3), { segments: 5, steps: 4 }));
  }
  b.addSculpt(lower, spike([foot, at(Math.abs(foot[0]), 0.012, foot[2] - 0.022), at(Math.abs(foot[0]), 0.003, foot[2] - 0.036)], 0.008, CLAW, CLAW, 4));
}
