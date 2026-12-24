import {
  ball, blendAll, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, mix, mound, segmented, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x8d7c46);
const BELLY = tint(S.fleshPale, 0xc9b67a);
const BRUISE = tint(S.flesh, 0x6b4560);
const SHELL = tint(S.chitin, 0x40303a);
const RIM = tint(HORN, 0xa08a64);
const CLAW = tint(S.claw, 0x2b2028);
const PUSTULE: Surface = { color: 0x8a48d8, metal: 0, rough: 0.12, glow: 0.42, detail: Detail.Flesh };
const PUSTULE_DEEP: Surface = { color: 0x4a2070, metal: 0, rough: 0.2, glow: 0.15, detail: Detail.Flesh };

const TENTACLES: ReadonlyArray<readonly [string, string, number, number]> = [
  ['tentA', 'tipA', 1, 0], ['tentB', 'tipB', -1, 1.3], ['tentC', 'tipC', 1, 2.4], ['tentD', 'tipD', -1, 3.9],
];

/** Bloated grub that carries its plague in glowing pustules and speaks through four grasping tentacles. */
export function infestor(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.28, 0.2])
    .part('mid', [0, 0.3, 0.04], 'body')
    .part('rear', [0, 0.28, -0.24], 'mid')
    .part('tail', [0, 0.18, -0.52], 'rear')
    .part('head', [0, 0.3, 0.42], 'body')
    .part('jawL', [0.07, 0.22, 0.54], 'head')
    .part('jawR', [-0.07, 0.22, 0.54], 'head')
    .part('sacsMid', [0, 0.42, -0.06], 'mid')
    .part('sacsRear', [0, 0.4, -0.32], 'rear');
  mound(b, 0.5, 0.11);

  // Soft rolls of fat, dragged along on rows of stub feet
  const grub = blendAll(0.16,
    ellipsoid(0, 0.27, 0.28, 0.23, 0.21, 0.24), ellipsoid(0, 0.31, 0.0, 0.31, 0.28, 0.26), ellipsoid(0, 0.28, -0.29, 0.27, 0.25, 0.25),
    limb([0, 0.2, -0.45], [0, 0.1, -0.72], 0.15, 0.06));
  const rolls = displace(grub, (x, y, z) => {
    const wave = Math.abs(Math.sin((z + Math.abs(x) * 0.18) * 15.5));
    return (Math.sqrt(wave) - 0.7) * 0.034 * Math.min(1, y * 6) + noise3(x * 9, y * 9, z * 9) * 0.012;
  });
  segmented(b, ['body', 'mid', 'rear', 'tail'], [0.13, -0.16, -0.48], rolls, {
    min: [-0.4, 0.0, -0.84], max: [0.4, 0.68, 0.56], cell: 0.05,
    paint: (x, y, z) => {
      const blotch = noise3(x * 6 + 2, y * 6, z * 6);
      const crease = 1 - Math.sqrt(Math.abs(Math.sin((z + Math.abs(x) * 0.18) * 15.5)));
      return mix(mix(BELLY, FLESH, (y - 0.14) * 9), BRUISE, blotch * 1.5 + (y - 0.42) * 2.2 + crease * 0.9 - 0.15);
    },
  });
  for (const [part, z, w] of [['body', 0.34, 0.2], ['body', 0.2, 0.25], ['mid', 0.05, 0.28], ['mid', -0.1, 0.28], ['rear', -0.25, 0.25], ['rear', -0.4, 0.2]] as const) {
    b.addSculpt(part, spike([[w * 0.8, 0.13, z], [w + 0.09, 0.09, z + 0.02], [w + 0.1, 0.004, z + 0.03]], 0.045, FLESH, CLAW, 6), {}, { mirror: true });
  }

  // Pustules crowd the back in two clusters that beat out of time
  const cluster = (part: string, blisters: ReadonlyArray<readonly [number, number, number, number]>): void => {
    for (const [x, y, z, r] of blisters) {
      const lump = displace(ball(x, y, z, r), (px, py, pz) => noise3(px * 22, py * 22, pz * 22) * r * 0.14);
      b.addSculpt(part, sculpt(lump, {
        min: [x - r * 1.25, y - r * 0.7, z - r * 1.25], max: [x + r * 1.25, y + r * 1.25, z + r * 1.25], cell: r / 3.4, occlusion: 0,
        paint: (px, py, pz) => mix(mix(BRUISE, PUSTULE_DEEP, (py - y + r * 0.55) / r * 1.6), PUSTULE, (py - y) / r * 1.5 + noise3(px * 14, py * 14, pz * 14) * 0.6 - 0.1),
      }));
    }
  };
  cluster('sacsMid', [[0.09, 0.56, 0.05, 0.095], [-0.12, 0.55, -0.03, 0.085], [0.2, 0.47, -0.06, 0.07], [-0.21, 0.46, 0.08, 0.06], [0.02, 0.585, -0.11, 0.07], [0.22, 0.45, 0.1, 0.045]]);
  cluster('sacsRear', [[-0.07, 0.52, -0.27, 0.095], [0.12, 0.49, -0.29, 0.075], [-0.19, 0.42, -0.31, 0.055], [0.03, 0.46, -0.42, 0.065], [0.2, 0.39, -0.35, 0.045], [-0.11, 0.4, -0.45, 0.045]]);

  // What is left of its shell: a hood, and ribs along the flanks
  b.addSculpt('body', shell({ width: [0.12, 0.27, 0.22], length: 0.4, height: 0.19, keel: 0.045, point: 0.09, flare: 0.06, serrate: 0.04, thickness: 0.028, grid: [12, 7] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.35, 0.53], rot: [0.02, 0, 0] });
  for (const [part, z, y, w] of [['mid', 0.09, 0.4, 0.13], ['mid', -0.1, 0.4, 0.13], ['rear', -0.27, 0.36, 0.115]] as const) {
    b.addSculpt(part, shell({ width: [w * 0.6, w, w * 0.6], length: 0.2, height: 0.065, keel: 0.025, point: 0.07, flare: 0.05, serrate: 0.03, thickness: 0.022, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0.265, y - 0.02, z], rot: [0.05, 0.05, -1.0] }, { mirror: true });
    b.addSculpt(part, spike([[0.28, y + 0.02, z - 0.08], [0.38, y + 0.1, z - 0.13], [0.4, y + 0.2, z - 0.24]], 0.034, SHELL, RIM), {}, { mirror: true });
  }
  b.addSculpt('tail', spike([[0, 0.12, -0.68], [0.02, 0.1, -0.82], [0.05, 0.2, -0.92]], 0.05, BRUISE, CLAW));

  // Head, almost lost in the folds
  const skull = blendAll(0.08, ellipsoid(0, 0.28, 0.5, 0.15, 0.11, 0.13), mirrorX(ball(0.09, 0.27, 0.57, 0.055)), ellipsoid(0, 0.23, 0.6, 0.075, 0.06, 0.07));
  b.addSculpt('head', sculpt(skull, { min: [-0.2, 0.13, 0.34], max: [0.2, 0.42, 0.72], cell: 0.034, paint: (_x, y, z) => (z > 0.63 && y < 0.24 ? S.fleshDark : mix(BELLY, FLESH, (y - 0.2) * 12)) }));
  b.addSculpt('head', shell({ width: [0.05, 0.13, 0.13], length: 0.2, height: 0.08, keel: 0.03, point: 0.03, flare: 0.04, thickness: 0.02, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.31, 0.68], rot: [-0.1, 0, 0] });
  for (const [x, y, z, r] of [[0.115, 0.3, 0.61, 0.02], [0.085, 0.29, 0.655, 0.015], [0.135, 0.275, 0.57, 0.013]] as const) b.add('head', sphere(r, 7), S.biolume, { at: [x, y, z] }, true);
  for (const [side, name] of [[1, 'jawL'], [-1, 'jawR']] as const) {
    b.addSculpt(name, spike([[0.065 * side, 0.22, 0.58], [0.13 * side, 0.19, 0.68], [0.03 * side, 0.15, 0.78]], 0.032, SHELL, BONE));
  }

  // Tentacles rise from behind the hood
  for (const [root, tip, side] of TENTACLES) {
    const high = root === 'tentA' || root === 'tentB';
    const x0 = (high ? 0.12 : 0.2) * side;
    const y0 = high ? 0.44 : 0.3;
    const z0 = high ? 0.36 : 0.43;
    const elbow: Vec3 = [x0 + (high ? 0.13 : 0.21) * side, y0 + (high ? 0.25 : 0.09), z0 + (high ? 0.08 : 0.15)];
    const end: Vec3 = [x0 + (high ? 0.06 : 0.13) * side, y0 + (high ? 0.33 : 0.02), z0 + (high ? 0.32 : 0.37)];
    b.part(root, [x0, y0, z0], 'body').part(tip, elbow, root);
    b.addSculpt(root, tube([[x0, y0, z0], [x0 + (elbow[0] - x0) * 0.4, y0 + (elbow[1] - y0) * 0.62, z0], elbow], [0.05, 0.042, 0.033], (t) => mix(BRUISE, FLESH, t), { segments: 7, steps: 6 }));
    b.addSculpt(tip, tube([elbow, [(elbow[0] + end[0]) / 2 + 0.02 * side, Math.max(elbow[1], end[1]) + 0.05, (elbow[2] + end[2]) / 2], end], [0.034, 0.024, 0.001], (t) => mix(FLESH, PUSTULE, t * 1.6 - 0.75), { segments: 7, steps: 7 }));
  }

  return b.build({ height: 0.78, radius: 0.7, muzzles: [{ part: 'head', at: [0, 0.24, 0.72] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 1.1 + s.seed;
    const a = phase * Math.PI * 2;
    const breathe = Math.sin(s.time * 1.5 + s.seed * 6);
    const cast = strike(s.sinceAttack, s.attackPeriod, 0.35, 0.6) * s.combat;
    // Peristalsis: a swelling that runs nose to tail
    const wave = (lag: number): number => Math.sin(a - lag) * s.move;
    p.body.y = wave(0) * 0.022 + breathe * 0.004 * awake + cast * 0.03;
    p.body.z = -wave(0.6) * 0.03;
    p.body.rx = Math.cos(a) * 0.05 * s.move - cast * 0.12;
    p.body.ry = Math.sin(a * 0.5) * 0.05 * s.move;
    p.body.sz = 1 + wave(0) * 0.05;
    p.mid.sx = 1 + breathe * 0.018 * awake - wave(1.3) * 0.045;
    p.mid.sy = 1 + breathe * 0.02 * awake + wave(1.3) * 0.06 + cast * 0.07;
    p.mid.rx = -p.body.rx * 0.8;
    p.mid.ry = -p.body.ry - s.turn * 0.06;
    p.rear.y = wave(2.4) * 0.02;
    p.rear.sy = 1 + wave(2.6) * 0.05;
    p.rear.ry = Math.sin(a * 0.5 - 1.2) * 0.08 * s.move - s.turn * 0.06 + Math.sin(s.time * 0.7) * 0.03;
    p.tail.ry = Math.sin(a * 0.5 - 2.2) * 0.2 * s.move + Math.sin(s.time * 1.1 + s.seed * 7) * 0.2;
    p.head.rx = breathe * 0.04 + Math.sin(a - 0.5) * 0.08 * s.move - cast * 0.15;
    p.head.ry = Math.sin(s.time * 0.7 + s.seed * 9) * 0.22 * (1 - s.move) * awake;
    const chew = 0.1 + Math.max(0, Math.sin(s.time * 2.1)) * 0.25 + cast * 0.4;
    p.jawL.ry = chew; p.jawR.ry = -chew;
    const beat = Math.max(0, Math.sin(s.time * 2.6 + s.seed * 6)) ** 3;
    const beat2 = Math.max(0, Math.sin(s.time * 2.6 + s.seed * 6 - 1.5)) ** 3;
    p.sacsMid.sx = p.sacsMid.sz = 1 + beat * 0.05 + cast * 0.12;
    p.sacsMid.sy = 1 + beat * 0.09 + cast * 0.2;
    p.sacsRear.sx = p.sacsRear.sz = 1 + beat2 * 0.05 + cast * 0.1;
    p.sacsRear.sy = 1 + beat2 * 0.09 + cast * 0.18;
    for (const [root, tip, side, lag] of TENTACLES) {
      p[root].rx = Math.sin(s.time * 1.4 + lag + s.seed * 5) * 0.2 - cast * 0.55 + 0.16 * s.move;
      p[root].rz = Math.sin(s.time * 1.1 + lag * 1.7) * 0.16 + side * cast * 0.2;
      p[root].ry = Math.cos(s.time * 0.9 + lag) * 0.18;
      p[tip].rx = Math.sin(s.time * 1.9 + lag * 1.4 + s.seed * 5) * 0.4 + cast * 0.8;
      p[tip].ry = Math.sin(s.time * 1.6 + lag * 0.8) * 0.4;
      if (s.death > 0) { p[root].rx = 0.7 * smooth(s.death * 2); p[root].rz = -side * 0.5 * smooth(s.death * 2); }
    }
    burrow(p, p.body, s.alt, s.time, 0.48);
    if (s.death > 0) {
      const t = smooth(s.death * 1.8);
      p.body.y = 0;
      p.mid.sx = 1 + 0.14 * t; p.mid.sy = 1 - 0.4 * t;
      p.rear.sy = 1 - 0.15 * t; p.rear.rx = 0.1 * t;
      p.body.rx = 0.12 * t; p.body.rz = 0.12 * t;
      p.head.rx = 0.2 * t; p.head.ry = 0.35 * t;
      const deflate = 1 + Math.sin(Math.min(1, s.death * 4) * Math.PI) * 0.3 - 0.45 * t;
      p.sacsMid.sy = p.sacsRear.sy = deflate;
      p.sacsMid.sx = p.sacsMid.sz = p.sacsRear.sx = p.sacsRear.sz = 1 - 0.1 * t;
      p.tail.ry = 0.5 * t;
    }
  });
}
