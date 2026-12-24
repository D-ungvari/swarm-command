import {
  ball, blendAll, chain, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, segmented, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x744553);
const BELLY = tint(S.fleshPale, 0xc49a86);
const SHELL = tint(S.chitin, 0x3a2140);
const RIM = tint(HORN, 0xb794a0);
const CLAW = tint(S.claw, 0x281a2a);
const TALON = tint(BONE, 0xe0cfb4);
const BROOD: Surface = { color: 0xc8488e, metal: 0, rough: 0.2, glow: 0.35, detail: Detail.Flesh };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.5], ['legBR', 'footBR', -1, 0.0],
] as const;

/** Matriarch: a poised torso and crown on four stilted legs, balanced by a swollen brood abdomen. */
export function queen(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.66, 0])
    .part('abdomen', [0, 0.7, -0.16], 'body')
    .part('abdomenEnd', [0, 0.72, -0.5], 'abdomen')
    .part('torso', [0, 0.72, 0.1], 'body')
    .part('head', [0, 1.3, 0.16], 'torso')
    .part('jaw', [0, 1.28, 0.27], 'head')
    .part('armL', [0.17, 1.16, 0.1], 'torso')
    .part('claspL', [0.4, 1.04, 0.24], 'armL')
    .part('armR', [-0.17, 1.16, 0.1], 'torso')
    .part('claspR', [-0.4, 1.04, 0.24], 'armR')
    .part('handL', [0.08, 0.95, 0.22], 'torso')
    .part('handR', [-0.08, 0.95, 0.22], 'torso');
  mound(b, 0.52, 0.12);
  for (const [upper, lower, side] of LEGS) {
    leg(b, upper, lower, 'body', side, upper[3] === 'F'
      ? { hip: [0.13, 0.66, 0.08], knee: [0.45, 0.94, 0.32], foot: [0.62, 0.02, 0.52], radii: [0.095, 0.055, 0.022], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.2, toes: 2 }
      : { hip: [0.13, 0.64, -0.1], knee: [0.47, 0.92, -0.3], foot: [0.66, 0.02, -0.5], radii: [0.095, 0.055, 0.022], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.2, toes: 2 });
  }

  // Abdomen, thorax and hips are one skin
  const belly = blendAll(0.12,
    ellipsoid(0, 0.66, 0.02, 0.16, 0.13, 0.17),
    chain([[0, 0.67, -0.12], [0, 0.73, -0.36], [0, 0.68, -0.62], [0, 0.5, -0.8], [0, 0.34, -0.84]], [0.11, 0.2, 0.17, 0.085, 0.035], 0.1),
    mirrorX(ball(0.12, 0.65, 0.06, 0.09)), mirrorX(ball(0.12, 0.64, -0.09, 0.09)));
  const wrinkled = displace(belly, (x, y, z) => (z < -0.15 ? Math.abs(Math.sin((z - y * 0.25) * 26)) * 0.016 : 0) + noise3(x * 11, y * 11, z * 11) * 0.01);
  segmented(b, ['body', 'abdomen', 'abdomenEnd'], [-0.14, -0.46], wrinkled, {
    min: [-0.27, 0.24, -0.95], max: [0.27, 1.0, 0.26], cell: 0.044,
    paint: (x, y, z) => {
      const low = (0.7 - y - (z < -0.6 ? 0.16 : 0)) * 6;
      const swollen = z < -0.2 ? low + noise3(x * 8, y * 8, z * 8) * 0.8 : -1;
      return mix(mix(FLESH, BELLY, low + noise3(x * 9, y * 9, z * 9) * 0.3), BROOD, swollen - 0.2);
    },
  });
  for (const [part, y, z, w, pitch] of [['abdomenEnd', 0.72, -0.68, 0.125, 0.85], ['abdomenEnd', 0.78, -0.53, 0.18, 0.5], ['abdomen', 0.825, -0.36, 0.21, 0.16], ['abdomen', 0.81, -0.18, 0.19, -0.1], ['body', 0.755, -0.02, 0.145, -0.18]] as const) {
    b.addSculpt(part, shell({ width: [w * 0.8, w * 1.08, w * 0.7], length: 0.21, height: w * 0.72, keel: 0.035, point: 0.09, flare: 0.05, serrate: 0.025, wrap: 1.3, thickness: 0.022, grid: [10, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, y, z], rot: [pitch, 0, 0] });
    b.addSculpt(part, spike([[0, y + w * 0.6, z - 0.06], [0, y + w * 0.75 + 0.1, z - 0.11], [0, y + w * 0.75 + 0.17, z - 0.24]], 0.026, SHELL, RIM));
  }

  // Torso rises like a rearing mantis
  const trunk = blendAll(0.09,
    chain([[0, 0.7, 0.08], [0, 0.88, 0.17], [0, 1.06, 0.12], [0, 1.2, 0.08], [0, 1.34, 0.16]], [0.12, 0.09, 0.115, 0.1, 0.062], 0.07),
    mirrorX(ball(0.13, 1.15, 0.09, 0.075)), ellipsoid(0, 1.1, 0.15, 0.1, 0.1, 0.075));
  b.addSculpt('torso', sculpt(displace(trunk, (x, y, z) => {
    const f = y * 15 - Math.floor(y * 15);
    return z > 0.14 && y < 1.05 ? 0.016 * f * f * Math.max(0, 1 - Math.abs(x) * 10) : noise3(x * 16, y * 16, z * 16) * 0.007;
  }), {
    min: [-0.24, 0.6, -0.06], max: [0.24, 1.42, 0.31], cell: 0.036,
    paint: (x, y, z, _nx, _ny, nz) => mix(mix(FLESH, SHELL, -nz * 1.4 + noise3(x * 8, y * 8, z * 8) * 0.5), BELLY, nz * 1.8 - Math.abs(x) * 7),
  }));
  for (const [y, z, w] of [[0.86, 0.075, 0.09], [0.99, 0.035, 0.11], [1.12, 0.0, 0.13]] as const) {
    b.addSculpt('torso', shell({ width: [w * 0.7, w, w * 0.65], length: 0.19, height: 0.075, keel: 0.03, point: 0.07, flare: 0.06, thickness: 0.02, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, y + 0.08, z + 0.03], rot: [-1.2, 0, 0] });
  }
  // Mantle: swept shoulder blades that frame the head from behind
  for (const [dx, h, lean, z] of [[0.15, 0.36, 0.16, -0.02], [0.2, 0.28, 0.26, 0.02], [0.22, 0.17, 0.3, 0.06]] as const) {
    b.addSculpt('torso', tube([[dx * 0.7, 1.14, z + 0.04], [dx + lean * 0.5, 1.2 + h * 0.55, z - 0.09], [dx + lean, 1.17 + h, z - 0.32]], [0.045, 0.038, 0.001], (t) => mix(SHELL, RIM, t * 1.5 - 0.3), { segments: 7, steps: 7, flat: { axis: [0.7, -0.5, 0.2], amount: 0.5 } }), {}, { mirror: true });
  }
  b.addSculpt('torso', shell({ width: [0.05, 0.09, 0.07], length: 0.2, height: 0.075, keel: 0.02, point: 0.06, flare: 0.05, serrate: 0.03, wrap: 1.3, thickness: 0.02, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0.15, 1.17, 0.19], rot: [-0.1, 0.2, -0.75] }, { mirror: true });

  // Head: narrow mask under a broad, horned crown
  const skull = blendAll(0.06, ellipsoid(0, 1.4, 0.24, 0.085, 0.08, 0.12), ellipsoid(0, 1.36, 0.36, 0.052, 0.045, 0.08), ellipsoid(0, 1.45, 0.1, 0.09, 0.065, 0.12), mirrorX(ball(0.066, 1.375, 0.27, 0.036)));
  b.addSculpt('head', sculpt(skull, { min: [-0.14, 1.26, -0.06], max: [0.14, 1.56, 0.48], cell: 0.029, paint: (x, y, z) => mix(BELLY, mix(FLESH, SHELL, noise3(x * 11, y * 11, z * 11) * 0.5), (y - 1.35) * 20) }));
  b.addSculpt('head', shell({ width: [0.04, 0.14, 0.2], length: 0.5, height: 0.13, keel: 0.05, point: 0.14, flare: 0.09, serrate: 0.035, thickness: 0.024, wrap: 1.2, grid: [12, 8] }, SHELL, RIM, S.chitinTeam), { at: [0, 1.405, 0.42], rot: [0.12, 0, 0] });
  b.addSculpt('head', spike([[0.1, 1.46, 0.14], [0.24, 1.53, 0.02], [0.29, 1.66, -0.2]], 0.042, SHELL, TALON, 7), {}, { mirror: true });
  b.addSculpt('head', spike([[0.1, 1.43, 0.18], [0.23, 1.42, 0.1], [0.32, 1.45, -0.07]], 0.032, SHELL, TALON), {}, { mirror: true });
  b.addSculpt('head', spike([[0.09, 1.39, 0.22], [0.18, 1.34, 0.17], [0.24, 1.32, 0.06]], 0.022, SHELL, TALON, 5), {}, { mirror: true });
  b.add('head', sphere(0.018, 8), S.eye, { at: [0.072, 1.395, 0.335], scale: [0.8, 0.8, 1.5] }, true);
  b.add('head', sphere(0.011, 6), S.eye, { at: [0.056, 1.385, 0.38] }, true);
  for (let i = 0; i < 3; i++) b.addSculpt('head', spike([[0.044 - i * 0.01, 1.335, 0.37 + i * 0.025], [0.046 - i * 0.01, 1.29, 0.38 + i * 0.025]], 0.01, RIM, BONE, 5), {}, { mirror: true });
  b.addSculpt('jaw', sculpt(blendAll(0.03, limb([0, 1.31, 0.24], [0, 1.285, 0.4], 0.045, 0.02), mirrorX(limb([0.045, 1.32, 0.25], [0.02, 1.295, 0.4], 0.022, 0.013))), {
    min: [-0.09, 1.22, 0.17], max: [0.09, 1.38, 0.44], cell: 0.026, paint: S.fleshDark,
  }));
  b.addSculpt('jaw', spike([[0.045, 1.31, 0.31], [0.09, 1.3, 0.42], [0.04, 1.32, 0.52]], 0.02, SHELL, TALON), {}, { mirror: true });

  // Long talons over a pair of small brood-tending hands
  for (const [side, arm, clasp, hand] of [[1, 'armL', 'claspL', 'handL'], [-1, 'armR', 'claspR', 'handR']] as const) {
    const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.addSculpt(arm, tube([at(0.14, 1.15, 0.09), at(0.31, 1.18, 0.12), at(0.41, 1.03, 0.25)], [0.06, 0.056, 0.038], (t) => mix(FLESH, SHELL, t * 1.5 - 0.5), { segments: 8, steps: 6 }));
    b.addSculpt(arm, tube([at(0.2, 1.22, 0.1), at(0.38, 1.13, 0.2), at(0.48, 1.13, 0.27)], [0.042, 0.036, 0.001], (t) => mix(SHELL, RIM, t * 2 - 1), { segments: 6, steps: 5 }));
    b.addSculpt(clasp, tube([at(0.4, 1.06, 0.22), at(0.43, 0.98, 0.42), at(0.36, 0.76, 0.6), at(0.24, 0.5, 0.64)], [0.04, 0.055, 0.04, 0.001], (t) => mix(SHELL, TALON, t * 2.4 - 0.5), { segments: 8, steps: 10, flat: { axis: [1, 0.05, 0.15], amount: 0.42 } }));
    b.addSculpt(clasp, spike([at(0.425, 0.99, 0.37), at(0.46, 1.02, 0.47), at(0.42, 0.98, 0.58)], 0.026, SHELL, RIM));
    b.addSculpt(clasp, spike([at(0.4, 0.88, 0.5), at(0.36, 0.8, 0.45), at(0.3, 0.72, 0.46)], 0.02, SHELL, TALON, 5));
    b.addSculpt(hand, tube([at(0.07, 0.96, 0.2), at(0.17, 0.92, 0.3), at(0.13, 0.84, 0.42)], [0.03, 0.024, 0.014], (t) => mix(FLESH, SHELL, t), { segments: 6, steps: 5 }));
    for (const d of [-1, 1]) b.addSculpt(hand, spike([at(0.13, 0.845, 0.41), at(0.125 + d * 0.03, 0.81, 0.47), at(0.1 + d * 0.012, 0.76, 0.49)], 0.012, SHELL, TALON, 5));
  }

  return b.build({ height: 1.72, radius: 0.7, muzzles: [{ part: 'head', at: [0, 1.33, 0.48] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 0.62 + s.seed;
    const sway = Math.sin(phase * Math.PI * 2);
    const breathe = Math.sin(s.time * 1.6 + s.seed * 6);
    const lash = strike(s.sinceAttack, s.attackPeriod, 0.22, 0.4) * s.combat;
    const windup = s.sinceAttack > 0.4 ? lash : 0;
    const hit = s.sinceAttack <= 0.4 ? lash : 0;
    p.body.y = Math.abs(sway) * 0.03 * s.move + breathe * 0.01 * awake;
    p.body.rz = sway * 0.03 * s.move - s.turn * 0.03;
    p.body.rx = 0.03 * s.move + hit * 0.05;
    p.abdomen.rx = breathe * 0.03 - 0.06 * s.move + Math.cos(phase * Math.PI * 4) * 0.03 * s.move;
    p.abdomen.ry = -sway * 0.08 * s.move - s.turn * 0.07 + Math.sin(s.time * 0.7) * 0.05;
    p.abdomenEnd.rx = Math.sin(s.time * 1.6 + s.seed * 6 - 0.9) * 0.05 + windup * 0.2;
    p.abdomenEnd.ry = p.abdomen.ry * 1.2;
    p.abdomenEnd.sx = 1 + breathe * 0.025;
    p.torso.rx = 0.1 * s.move + breathe * 0.02 + s.combat * 0.04 - windup * 0.25 + hit * 0.3;
    p.torso.ry = Math.sin(s.time * 0.5 + s.seed * 4) * 0.1 * (1 - s.move) * (1 - s.combat) - sway * 0.05 * s.move + hit * 0.12;
    p.head.rx = -p.torso.rx * 0.8 + hit * 0.12;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.3 * (1 - s.move) * (1 - s.combat) + Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat;
    p.head.rz = Math.sin(s.time * 0.6) * 0.05;
    p.jaw.rx = 0.1 + Math.max(0, breathe) * 0.1 + hit * 0.45;
    p.armL.rx = breathe * 0.04 + sway * 0.1 * s.move - s.combat * 0.15 - windup * 0.6 + hit * 0.25;
    p.armR.rx = breathe * 0.04 - sway * 0.1 * s.move - s.combat * 0.25 - windup * 0.2 - hit * 0.1;
    p.armL.ry = 0.1 * s.combat - hit * 0.35; p.armR.ry = -0.1 * s.combat - hit * 0.1;
    p.claspL.rx = -0.2 * s.combat - windup * 0.6 + hit * 0.3 + Math.sin(s.time * 1.1) * 0.05;
    p.claspR.rx = -0.2 * s.combat - windup * 0.3 + Math.sin(s.time * 1.1 + 1) * 0.05;
    p.handL.rx = Math.sin(s.time * 2.3) * 0.15; p.handR.rx = Math.sin(s.time * 2.3 + 1.7) * 0.15;
    for (const [upper, lower, side, offset] of LEGS) {
      crawl(p[upper], p[lower], side, phase + offset, s.move, 0.3, 0.26);
      p[upper].rz -= side * s.alt * 0.2;
    }
    if (s.alt > 0) {
      const down = smooth(s.alt);
      p.torso.rx += down * 0.55;
      p.head.rx -= down * 0.45;
      p.body.z -= down * 0.32;
    }
    burrow(p, p.body, s.alt, s.time, 1.16);
    if (s.death > 0) {
      const t = smooth(s.death * 1.6);
      const fall = smooth(s.death * 1.9 - 0.25);
      p.torso.rx = -0.4 * Math.sin(Math.min(1, s.death * 2.2) * Math.PI) + 0.75 * fall;
      p.torso.rz = 0.45 * fall;
      p.body.y = -0.45 * fall;
      p.body.rz = 0.25 * fall;
      p.head.rx = 0.3 * fall; p.head.rz = 0.3 * fall;
      p.jaw.rx = 0.6 * t;
      p.abdomen.rx = 0.12 * t;
      p.armL.rx = 0.4 * fall; p.armR.rx = -0.7 * fall;
      for (const [upper, lower, side, offset] of LEGS) { p[upper].rz += side * (0.42 + offset * 0.2) * fall; p[lower].rz += side * (0.6 - offset * 0.9) * fall; }
    }
  });
}
