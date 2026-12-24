import {
  ball, blendAll, chain, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, mix, mound, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x6f6a45);
const BELLY = tint(S.fleshPale, 0xc2ab72);
const SHELL = tint(S.chitin, 0x3b3440);
const RIM = tint(HORN, 0x9d8f74);
const CLAW = tint(S.claw, 0x2a252b);
const BLADE = tint(BONE, 0xd2c49a);

/** Coiled tail, from under the torso to the tip, as [x, z, radius]. */
const COIL: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0.08, 0.12], [0.1, -0.05, 0.118], [0.09, -0.2, 0.1], [-0.04, -0.29, 0.082], [-0.12, -0.4, 0.062], [-0.05, -0.52, 0.042], [0.06, -0.6, 0.024], [0.13, -0.7, 0.008],
];

/** Upright serpent with a crested, blade-jawed head, scythe arms and rows of launch spines in its shoulders. */
export function hydralisk(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.1, 0.05])
    .part('tailA', [0.1, 0.1, -0.12], 'body')
    .part('tailB', [-0.04, 0.08, -0.29], 'tailA')
    .part('tailC', [-0.05, 0.04, -0.52], 'tailB')
    .part('waist', [0, 0.16, 0.06], 'body')
    .part('chest', [0, 0.5, 0.0], 'waist')
    .part('head', [0, 0.82, 0.08], 'chest')
    .part('jaw', [0, 0.8, 0.17], 'head')
    .part('crestL', [0.05, 0.93, 0.05], 'head')
    .part('crestR', [-0.05, 0.93, 0.05], 'head')
    .part('podL', [0.12, 0.76, -0.02], 'chest')
    .part('podR', [-0.12, 0.76, -0.02], 'chest')
    .part('armL', [0.17, 0.66, 0.05], 'chest')
    .part('bladeL', [0.3, 0.6, 0.14], 'armL')
    .part('armR', [-0.17, 0.66, 0.05], 'chest')
    .part('bladeR', [-0.3, 0.6, 0.14], 'armR');
  mound(b, 0.32, 0.09);

  // Tail: one skin, split between four joints that bend into each other
  const scales = (x: number, y: number, z: number): Surface => mix(BELLY, mix(FLESH, SHELL, noise3(x * 9, y * 9, z * 9) * 0.6 + (y - 0.13) * 6), (y - 0.035) * 22);
  const point = (i: number): Vec3 => [COIL[i][0], Math.max(COIL[i][2] * 0.86, 0.01), COIL[i][1]];
  const tails = ['body', 'tailA', 'tailB', 'tailC'];
  const spans: Array<[number, number, number]> = [[0, 1, 0.034], [1, 3, 0.034], [3, 5, 0.028], [5, 7, 0.02]];
  spans.forEach(([from, to, cell], i) => {
    const points: Vec3[] = [];
    const radii: number[] = [];
    for (let k = from; k <= to; k++) { points.push(point(k)); radii.push(COIL[k][2]); }
    const min: [number, number, number] = [9, 0, 9];
    const max: [number, number, number] = [-9, 0, -9];
    points.forEach((p, k) => {
      for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a] - radii[k] - 0.04); max[a] = Math.max(max[a], p[a] + radii[k] + 0.04); }
    });
    b.addSculpt(tails[i], sculpt(displace(chain(points, radii, 0.05), (x, _y, z) => Math.abs(Math.sin((z + x * 0.5) * 42)) * 0.006), { min, max, cell, paint: scales }));
  });
  for (let i = 0; i < 6; i++) {
    const at = Math.floor(i * 0.95 + 0.6);
    const [x0, z0, r0] = COIL[at];
    const [x1, z1] = COIL[at + 1];
    const part = at < 1 ? 'body' : at < 3 ? 'tailA' : at < 5 ? 'tailB' : 'tailC';
    if (at > 5) break;
    b.addSculpt(part, shell({ width: [r0 * 0.75, r0 * 0.95, r0 * 0.5], length: r0 * 1.5, height: r0 * 0.55, keel: r0 * 0.16, point: r0 * 0.6, flare: r0 * 0.25, thickness: 0.012, grid: [8, 4] }, SHELL, RIM, S.chitinTeam),
      { at: [x0, point(at)[1] + r0 * 0.5, z0], rot: [0.05, Math.atan2(x0 - x1, z0 - z1), 0] });
  }
  b.addSculpt('tailC', spike([[0.1, 0.02, -0.66], [0.16, 0.03, -0.75], [0.2, 0.09, -0.81]], 0.014, SHELL, CLAW));

  // Torso rises in an S, with pale belly scutes in front
  const spine = blendAll(0.07, chain([[0, 0.1, 0.07], [0, 0.26, 0.09], [0, 0.42, 0.03], [0, 0.54, 0]], [0.125, 0.105, 0.09, 0.1], 0.05));
  const hide = (x: number, y: number, z: number, _nx: number, _ny: number, nz: number): Surface => {
    const front = nz * 1.6 - Math.abs(x) * 5 + 0.1;
    return mix(mix(FLESH, SHELL, -nz * 1.2 + noise3(x * 10, y * 10, z * 10) * 0.5), BELLY, front * 1.5);
  };
  b.addSculpt('waist', sculpt(displace(spine, (x, y, z) => {
    const f = y * 19 - Math.floor(y * 19);
    return z > 0.02 ? 0.014 * f * f * Math.max(0, 1 - Math.abs(x) * 9) : 0;
  }), { min: [-0.16, 0.0, -0.13], max: [0.16, 0.66, 0.24], cell: 0.029, paint: hide }), {}, {
    skin: { part: 'chest', weight: (_x, y) => (y - 0.36) * 4.5 },
  });
  const thorax = blendAll(0.09, ellipsoid(0, 0.64, 0.02, 0.14, 0.13, 0.115), mirrorX(ball(0.13, 0.68, 0.03, 0.075)), limb([0, 0.7, 0.02], [0, 0.84, 0.1], 0.085, 0.07), ellipsoid(0, 0.7, -0.07, 0.11, 0.1, 0.07));
  b.addSculpt('chest', sculpt(displace(thorax, (x, y, z) => noise3(x * 20, y * 20, z * 20) * 0.007 + (z > 0.08 ? 0.012 * Math.abs(Math.sin(y * 34)) * Math.max(0, 1 - Math.abs(x) * 9) : 0)), {
    min: [-0.24, 0.48, -0.17], max: [0.24, 0.93, 0.21], cell: 0.03, paint: hide,
  }), {}, { skin: { part: 'head', weight: (_x, y) => (y - 0.76) * 9 } });
  for (const [y, z, w, pitch, part] of [[0.3, -0.005, 0.08, 1.25, 'waist'], [0.4, -0.04, 0.08, 1.35, 'waist'], [0.5, -0.075, 0.095, 1.35, 'chest'], [0.62, -0.115, 0.12, 1.35, 'chest']] as const) {
    b.addSculpt(part, shell({ width: [w * 0.7, w, w * 0.6], length: 0.13, height: 0.055, keel: 0.022, point: 0.045, flare: 0.045, thickness: 0.014, grid: [8, 4] }, SHELL, RIM, S.chitinTeam), { at: [0, y + 0.06, z + 0.03], rot: [-pitch, 0, 0] });
  }

  // Shoulder pods open to fire a volley of spines
  for (const [side, name] of [[1, 'podL'], [-1, 'podR']] as const) {
    b.addSculpt(name, shell({ width: [0.055, 0.1, 0.08], length: 0.24, height: 0.075, keel: 0.02, point: 0.06, flare: 0.05, serrate: 0.025, wrap: 1.3, thickness: 0.018, grid: [10, 6] }, SHELL, RIM, S.chitinTeam),
      { at: [0.15 * side, 0.76, 0.13], rot: [-0.18, 0.2 * side, -0.5 * side] });
    for (let i = 0; i < 4; i++) {
      const x = (0.09 + i * 0.042) * side;
      const y = 0.82 - i * 0.026;
      b.addSculpt(name, spike([[x, y - 0.02, -0.03], [x * 1.08, y + 0.045, -0.12], [x * 1.18, y + 0.115, -0.2]], 0.017, SHELL, BLADE, 5));
    }
  }

  // Head: long hatchet skull that sweeps back into the crest
  const skull = blendAll(0.06,
    ellipsoid(0, 0.9, 0.13, 0.085, 0.07, 0.12), ellipsoid(0, 0.87, 0.24, 0.055, 0.04, 0.09), ellipsoid(0, 0.96, 0.0, 0.085, 0.055, 0.13),
    mirrorX(ball(0.066, 0.875, 0.15, 0.035)));
  b.addSculpt('head', sculpt(skull, { min: [-0.13, 0.78, -0.16], max: [0.13, 1.05, 0.37], cell: 0.023, paint: (x, y, z) => mix(BELLY, mix(FLESH, SHELL, noise3(x * 12, y * 12, z * 12) * 0.5), (y - 0.845) * 24) }));
  b.addSculpt('head', shell({ width: [0.035, 0.12, 0.15], length: 0.42, height: 0.115, keel: 0.035, point: 0.1, flare: 0.05, thickness: 0.02, serrate: 0.02, wrap: 1.25, grid: [12, 8] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.9, 0.3], rot: [0.1, 0, 0] });
  b.add('head', sphere(0.017, 8), S.eye, { at: [0.073, 0.898, 0.212], scale: [0.8, 0.8, 1.4] }, true);
  for (let i = 0; i < 4; i++) b.addSculpt('head', spike([[0.05 - i * 0.008, 0.85, 0.22 + i * 0.026], [0.052 - i * 0.008, 0.808, 0.232 + i * 0.026]], 0.0095, RIM, BONE, 5), {}, { mirror: true });
  for (const [side, name] of [[1, 'crestL'], [-1, 'crestR']] as const) {
    b.addSculpt(name, spike([[0.075 * side, 0.95, 0.08], [0.17 * side, 1.02, -0.04], [0.2 * side, 1.1, -0.21]], 0.034, SHELL, RIM));
    b.addSculpt(name, spike([[0.09 * side, 0.92, 0.09], [0.19 * side, 0.93, 0.0], [0.24 * side, 0.96, -0.12]], 0.026, SHELL, RIM));
    b.addSculpt(name, spike([[0.09 * side, 0.885, 0.11], [0.165 * side, 0.86, 0.05], [0.2 * side, 0.85, -0.03]], 0.018, SHELL, RIM, 5));
  }
  b.addSculpt('jaw', sculpt(blendAll(0.03, limb([0, 0.825, 0.13], [0, 0.805, 0.29], 0.045, 0.02), mirrorX(limb([0.045, 0.835, 0.14], [0.022, 0.815, 0.29], 0.022, 0.014))), {
    min: [-0.09, 0.74, 0.06], max: [0.09, 0.89, 0.33], cell: 0.02, paint: (_x, y) => mix(FLESH, S.fleshDark, (y - 0.81) * 40),
  }));
  b.addSculpt('jaw', spike([[0.05, 0.825, 0.2], [0.09, 0.82, 0.31], [0.045, 0.845, 0.41]], 0.02, SHELL, BLADE), {}, { mirror: true });

  // Scythe arms
  for (const [side, arm, blade] of [[1, 'armL', 'bladeL'], [-1, 'armR', 'bladeR']] as const) {
    const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.addSculpt(arm, tube([at(0.14, 0.67, 0.04), at(0.25, 0.68, 0.07), at(0.3, 0.6, 0.14)], [0.055, 0.052, 0.036], (t) => mix(FLESH, SHELL, t * 1.4 - 0.5), { segments: 8, steps: 5 }));
    b.addSculpt(arm, tube([at(0.17, 0.73, 0.04), at(0.29, 0.7, 0.09), at(0.345, 0.72, 0.13)], [0.04, 0.034, 0.002], (t) => mix(SHELL, RIM, t * 2 - 1), { segments: 6, steps: 5 }));
    b.addSculpt(blade, tube([at(0.3, 0.62, 0.12), at(0.32, 0.55, 0.26), at(0.28, 0.4, 0.4), at(0.21, 0.2, 0.44)], [0.034, 0.05, 0.036, 0.001],
      (t) => mix(SHELL, BLADE, t * 2.6 - 0.55), { segments: 8, steps: 9, flat: { axis: [1, 0.05, 0.1], amount: 0.42 } }));
    b.addSculpt(blade, spike([at(0.31, 0.6, 0.18), at(0.33, 0.66, 0.24), at(0.33, 0.68, 0.33)], 0.02, SHELL, RIM, 5));
  }

  return b.build({ height: 1.12, radius: 0.45, muzzles: [{ part: 'podL', at: [0.15, 0.85, 0.05] }, { part: 'podR', at: [-0.15, 0.85, 0.05] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 1.15 + s.seed;
    const slither = phase * Math.PI * 2;
    const breathe = Math.sin(s.time * 2 + s.seed * 6);
    const hit = strike(s.sinceAttack, s.attackPeriod, 0.18, 0.4) * s.combat;
    const coil = s.sinceAttack > 0.4 ? hit : 0;
    const snap = s.sinceAttack <= 0.4 ? hit : 0;
    const idle = Math.sin(s.time * 0.9 + s.seed * 5) * (1 - s.move);
    p.body.ry = Math.sin(slither) * 0.1 * s.move;
    p.body.x = Math.sin(slither) * 0.025 * s.move;
    p.tailA.ry = Math.sin(slither - 1.1) * 0.3 * s.move + idle * 0.05 - s.turn * 0.07;
    p.tailB.ry = Math.sin(slither - 2.3) * 0.5 * s.move + Math.sin(s.time * 1.1 + 1) * 0.1 * (1 - s.move) - s.turn * 0.07;
    p.tailC.ry = Math.sin(slither - 3.6) * 0.7 * s.move + Math.sin(s.time * 1.7) * 0.25 * (1 - s.move);
    p.waist.rx = 0.22 * s.move + breathe * 0.012 + s.combat * 0.08 - coil * 0.3 + snap * 0.22;
    p.waist.rz = Math.sin(slither + 0.6) * 0.07 * s.move + idle * 0.03 - s.turn * 0.04;
    p.chest.rx = -0.08 * s.move + breathe * 0.018 - coil * 0.2 + snap * 0.18;
    p.chest.ry = -p.body.ry * 1.2 + idle * 0.07 * awake;
    p.chest.rz = -p.waist.rz * 0.8;
    p.head.rx = -p.waist.rx * 0.7 - p.chest.rx * 0.5 + snap * 0.16;
    p.head.z = snap * 0.05;
    p.head.ry = Math.sin(s.time * 0.7 + s.seed * 9) * 0.28 * (1 - s.move) * (1 - s.combat) + Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat;
    p.jaw.rx = 0.12 + Math.max(0, breathe) * 0.08 + s.combat * 0.12 + snap * 0.45;
    const flare = s.combat * 0.2 + coil * 0.25 + snap * 0.5;
    p.crestL.ry = flare; p.crestR.ry = -flare;
    p.crestL.rz = -flare * 0.4; p.crestR.rz = flare * 0.4;
    const open = s.combat * 0.14 + coil * 0.3 + snap * 0.45;
    p.podL.rx = p.podR.rx = -open * 0.4 + snap * 0.5;
    p.podL.rz = open * 0.7; p.podR.rz = -open * 0.7;
    const arm = Math.sin(slither + 0.4) * 0.16 * s.move;
    p.armL.rx = -0.05 + arm + breathe * 0.03 - coil * 0.5 - snap * 0.3;
    p.armR.rx = -0.05 - arm + breathe * 0.03 - coil * 0.5 - snap * 0.3;
    p.armL.ry = (s.combat * 0.15 + snap * 0.35); p.armR.ry = -p.armL.ry;
    p.bladeL.rx = -0.3 * s.move - 0.25 * s.combat - coil * 0.3 + Math.sin(s.time * 1.3) * 0.05;
    p.bladeR.rx = -0.3 * s.move - 0.25 * s.combat - coil * 0.3 + Math.sin(s.time * 1.3 + 1) * 0.05;
    if (s.alt > 0) {
      // Folds its torso down before it sinks
      const down = smooth(s.alt);
      p.body.z -= down * 0.22;
      p.waist.rx += down * 0.45;
      p.chest.rx -= down * 0.2;
      p.head.rx -= down * 0.45;
      p.armL.rx += down * 0.9; p.armR.rx += down * 0.9;
    }
    burrow(p, p.body, s.alt, s.time, 0.68);
    if (s.death > 0) {
      const t = smooth(s.death * 1.7);
      p.waist.rx = -0.35 * Math.sin(Math.min(1, s.death * 2.4) * Math.PI) + 0.35 * t;
      p.waist.rz = 1.25 * t;
      p.body.y = -0.02 * t;
      p.chest.rz = 0.35 * t; p.chest.rx = 0.2 * t;
      p.head.rz = 0.25 * t; p.head.rx = -0.4 * t;
      p.jaw.rx = 0.55 * t;
      p.armL.rx = 0.9 * t; p.armR.rx = -0.8 * t;
      p.armR.rz = -0.6 * t;
      p.bladeL.rx = -0.9 * t;
      p.tailB.ry = 0.5 * t; p.tailC.ry = -0.6 * t;
    }
  });
}
