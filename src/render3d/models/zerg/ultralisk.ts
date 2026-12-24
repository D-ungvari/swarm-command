import {
  ball, blendAll, chain, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, mix, mound, pace, segmented, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x6e4a38);
const BELLY = tint(S.fleshPale, 0xa98560);
const SHELL = tint(S.chitin, 0x3a2730);
const RIM = tint(HORN, 0xb09070);
const CLAW = tint(S.claw, 0x2a1f22);
const IVORY = tint(BONE, 0xe6d6b0, { rough: 0.3 });
const SCAR = tint(BONE, 0x8f7450);

const LEGS = [
  ['thighFL', 'shinFL', 0.0], ['thighFR', 'shinFR', 0.5], ['thighBL', 'shinBL', 0.75], ['thighBR', 'shinBR', 0.25],
] as const;
const DOWN = -Math.PI / 2;

/** Walking siege: pillar legs, a ramped back of layered shell and a pair of reaping blades wider than its body. */
export function ultralisk(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 1.0, 0])
    .part('hips', [0, 1.0, -0.3], 'body')
    .part('tail', [0, 0.95, -0.86], 'hips')
    .part('tailTip', [0, 0.72, -1.12], 'tail')
    .part('head', [0, 1.02, 0.78], 'body')
    .part('jaw', [0, 0.84, 0.98], 'head')
    .part('armL', [0.44, 1.28, 0.52], 'body')
    .part('bladeL', [0.86, 1.36, 0.72], 'armL')
    .part('armR', [-0.44, 1.28, 0.52], 'body')
    .part('bladeR', [-0.86, 1.36, 0.72], 'armR')
    .part('tuskL', [0.24, 0.98, 1.08], 'head')
    .part('tuskR', [-0.24, 0.98, 1.08], 'head');
  mound(b, 0.95, 0.2);

  // One hide from shoulder to tail, sagging at the belly
  const hide = displace(blendAll(0.28,
    ellipsoid(0, 1.0, 0.28, 0.46, 0.44, 0.52), ellipsoid(0, 1.25, 0.26, 0.4, 0.3, 0.44), ellipsoid(0, 0.98, -0.36, 0.42, 0.4, 0.5),
    limb([0, 1.08, 0.5], [0, 1.0, 0.92], 0.33, 0.22),
    chain([[0, 0.98, -0.7], [0, 0.88, -0.98], [0, 0.62, -1.2], [0, 0.4, -1.4]], [0.27, 0.18, 0.11, 0.05], 0.12),
    mirrorX(ball(0.36, 1.1, 0.42, 0.25)), mirrorX(ball(0.34, 0.98, -0.44, 0.24))), (x, y, z) => {
    const folds = y < 0.95 && z > -0.8 ? Math.abs(Math.sin(z * 11 + noise3(x * 3, y * 3, z * 3) * 1.6)) * 0.03 * Math.min(1, (0.95 - y) * 5) : 0;
    return noise3(x * 5, y * 5, z * 5) * 0.03 + noise3(x * 13, y * 13, z * 13) * 0.009 - folds;
  });
  segmented(b, ['body', 'hips', 'tail', 'tailTip'], [0.0, -0.74, -1.06], hide, {
    min: [-0.74, 0.3, -1.52], max: [0.74, 1.66, 1.2], cell: 0.084,
    paint: (x, y, z) => {
      const mottling = noise3(x * 5 + 1, y * 5, z * 5);
      return mix(BELLY, mix(FLESH, SHELL, mottling * 0.9 + (y - 1.1) * 1.6), (y - 0.66 + mottling * 0.08) * 4.5 + (z < -0.8 ? 1 : 0));
    },
  });

  // Ramped carapace, tail to shoulder
  const plates: Array<[string, number, number, number, number, number, number]> = [
    // part, front z, rim y, half width, length, arch, pitch
    ['tail', -0.92, 0.9, 0.19, 0.32, 0.17, 0.85], ['hips', -0.72, 1.0, 0.33, 0.36, 0.28, 0.5], ['hips', -0.48, 1.06, 0.45, 0.42, 0.37, 0.26],
    ['hips', -0.2, 1.1, 0.52, 0.45, 0.44, 0.13], ['body', 0.1, 1.14, 0.56, 0.48, 0.5, 0.05], ['body', 0.42, 1.14, 0.55, 0.52, 0.52, -0.1],
  ];
  for (const [part, z, y, w, length, height, pitch] of plates) {
    b.addSculpt(part, shell({ width: [w * 0.78, w * 1.02, w * 0.84], length, height, keel: 0.07, point: 0.13, flare: z < -0.4 ? 0.02 : 0.08, serrate: 0.07, wrap: 1.3, thickness: 0.05, grid: [16, 8] }, SHELL, RIM, S.chitinTeam), { at: [0, y, z], rot: [pitch, 0, 0] });
  }
  b.addSculpt('body', shell({ width: [0.29, 0.45, 0.42], length: 0.5, height: 0.42, keel: 0.07, point: 0.1, flare: 0.1, serrate: 0.05, thickness: 0.05, grid: [16, 7] }, SHELL, RIM, S.chitinTeam), { at: [0, 1.1, 0.84], rot: [0.3, 0, 0] });
  // Twin ranks of dorsal spines
  for (const [part, x, y, z, h] of [['body', 0.2, 1.66, 0.3, 0.26], ['body', 0.24, 1.63, 0.0, 0.32], ['hips', 0.23, 1.52, -0.32, 0.3], ['hips', 0.19, 1.38, -0.62, 0.25], ['tail', 0.11, 1.1, -0.95, 0.18]] as const) {
    b.addSculpt(part, spike([[x, y - 0.12, z], [x * 1.25, y + h * 0.45, z - 0.07], [x * 1.45, y + h * 0.85, z - 0.3]], 0.075, SHELL, IVORY, 7), {}, { mirror: true });
  }
  for (const [part, x, y, z, h] of [['body', 0.5, 1.3, 0.06, 0.22], ['hips', 0.47, 1.2, -0.3, 0.2]] as const) {
    b.addSculpt(part, spike([[x, y - 0.03, z], [x + h * 0.75, y + 0.08, z - 0.06], [x + h * 1.05, y + 0.2, z - 0.25]], 0.062, SHELL, IVORY, 7), {}, { mirror: true });
  }
  for (const side of [-1, 1]) b.addSculpt('tailTip', spike([[0.03 * side, 0.46, -1.32], [0.13 * side, 0.4, -1.5], [0.16 * side, 0.52, -1.68]], 0.06, SHELL, IVORY, 7));
  b.addSculpt('tailTip', shell({ width: [0.13, 0.13, 0.07], length: 0.3, height: 0.11, keel: 0.04, point: 0.1, flare: 0.05, serrate: 0.03, thickness: 0.035, grid: [10, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.74, -1.12], rot: [0.95, 0, 0] });

  // Pillar legs
  const legs: Array<[string, string, string, string, Vec3, Vec3, Vec3, number]> = [
    ['thighFL', 'shinFL', 'thighFR', 'shinFR', [0.4, 1.04, 0.42], [0.58, 0.56, 0.54], [0.57, 0.1, 0.5], 0.255],
    ['thighBL', 'shinBL', 'thighBR', 'shinBR', [0.38, 0.96, -0.46], [0.56, 0.55, -0.4], [0.56, 0.1, -0.56], 0.27],
  ];
  for (const [upperL, lowerL, upperR, lowerR, hip, knee, foot, r] of legs) {
    const parent = hip[2] > 0 ? 'body' : 'hips';
    b.part(upperL, hip, parent).part(lowerL, knee, upperL).part(upperR, [-hip[0], hip[1], hip[2]], parent).part(lowerR, [-knee[0], knee[1], knee[2]], upperR);
    const thigh = displace(blendAll(0.12, limb(hip, knee, r, r * 0.62), ball(knee[0], knee[1], knee[2], r * 0.64)), (x, y, z) => noise3(x * 9, y * 9, z * 9) * 0.018);
    b.addSculpt(upperL, sculpt(thigh, {
      min: [hip[0] - r - 0.06, knee[1] - r * 0.8, Math.min(hip[2], knee[2]) - r - 0.06], max: [knee[0] + r + 0.06, hip[1] + r + 0.06, Math.max(hip[2], knee[2]) + r + 0.06],
      cell: 0.076, paint: (x, y, z) => mix(FLESH, SHELL, noise3(x * 6, y * 6, z * 6) * 0.8),
    }), {}, { mirror: upperR });
    const column = displace(blendAll(0.1, limb(knee, foot, r * 0.58, r * 0.52), ellipsoid(foot[0], 0.07, foot[2] + 0.04, r * 0.8, 0.1, r * 0.9)),
      (x, y, z) => Math.abs(Math.sin(y * 24)) * 0.012 + noise3(x * 10, y * 10, z * 10) * 0.014);
    b.addSculpt(lowerL, sculpt((x, y, z) => Math.max(column(x, y, z), 0.004 - y), {
      min: [foot[0] - r - 0.05, -0.02, foot[2] - r - 0.08], max: [foot[0] + r + 0.05, knee[1] + r, Math.max(knee[2], foot[2]) + r + 0.1],
      cell: 0.072, paint: (x, y, z) => mix(SHELL, FLESH, (y - 0.12) * 3 + noise3(x * 7, y * 7, z * 7) * 0.5),
    }), {}, { mirror: lowerR });
    b.addSculpt(upperL, shell({ width: [0.15, 0.22, 0.13], length: 0.5, height: 0.13, keel: 0.05, point: 0.13, flare: 0.09, serrate: 0.05, thickness: 0.04, grid: [10, 7] }, SHELL, RIM, S.chitinTeam),
      { at: [knee[0] + 0.06, hip[1] + 0.14, hip[2] + 0.06], rot: [DOWN + 0.12, DOWN - 0.45, 0] }, { mirror: upperR });
    b.addSculpt(lowerL, shell({ width: [0.1, 0.145, 0.1], length: 0.36, height: 0.09, keel: 0.04, point: 0.08, flare: 0.05, serrate: 0.03, thickness: 0.032, grid: [8, 5] }, SHELL, RIM),
      { at: [foot[0] + 0.05, knee[1] + 0.03, (knee[2] + foot[2]) / 2 + 0.09], rot: [DOWN + 0.04, DOWN - 1.05, 0] }, { mirror: lowerR });
    b.addSculpt(upperL, spike([[knee[0] + 0.06, knee[1] + 0.03, knee[2] + 0.1], [knee[0] + 0.11, knee[1] + 0.08, knee[2] + 0.23], [knee[0] + 0.13, knee[1] + 0.2, knee[2] + 0.31]], 0.06, SHELL, IVORY, 7), {}, { mirror: upperR });
    for (const a of [-0.75, 0, 0.75]) {
      const dx = Math.sin(a + 0.25);
      const dz = Math.cos(a + 0.25);
      const at = (d: number, y: number): Vec3 => [foot[0] + dx * d, y, foot[2] + 0.04 + dz * d];
      b.addSculpt(lowerL, spike([at(r * 0.55, 0.1), at(r * 0.95, 0.115), at(r * 1.45, 0.004)], 0.07, CLAW, IVORY, 7), {}, { mirror: lowerR });
    }
  }

  // Head: battering ram, slung low between the blades
  const skull = blendAll(0.14,
    ellipsoid(0, 1.02, 1.02, 0.26, 0.21, 0.24), ellipsoid(0, 0.94, 1.24, 0.17, 0.12, 0.16), mirrorX(ball(0.19, 1.0, 1.06, 0.11)), limb([0, 1.04, 0.72], [0, 1.02, 0.98], 0.23, 0.2));
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => noise3(x * 11, y * 11, z * 11) * 0.012), {
    min: [-0.36, 0.72, 0.44], max: [0.36, 1.32, 1.46], cell: 0.058, paint: (x, y, z) => mix(BELLY, mix(FLESH, SHELL, noise3(x * 7, y * 7, z * 7)), (y - 0.88) * 9),
  }));
  b.addSculpt('head', shell({ width: [0.12, 0.3, 0.38], length: 0.62, height: 0.24, keel: 0.09, point: 0.12, flare: 0.18, serrate: 0.07, thickness: 0.045, wrap: 1.25, grid: [14, 8] }, SHELL, RIM, S.chitinTeam), { at: [0, 1.02, 1.36], rot: [-0.05, 0, 0] });
  b.addSculpt('head', spike([[0, 1.14, 1.3], [0, 1.28, 1.42], [0, 1.52, 1.45]], 0.085, SHELL, IVORY, 8));
  b.addSculpt('head', spike([[0.27, 1.14, 0.9], [0.44, 1.3, 0.84], [0.5, 1.54, 0.7]], 0.085, SHELL, IVORY, 7), {}, { mirror: true });
  b.addSculpt('head', spike([[0.27, 1.05, 0.98], [0.42, 1.06, 0.97], [0.54, 1.14, 0.86]], 0.06, SHELL, IVORY, 7), {}, { mirror: true });
  for (const [x, y, z, r] of [[0.222, 1.0, 1.19, 0.032], [0.185, 0.975, 1.275, 0.025], [0.245, 0.985, 1.11, 0.02]] as const) b.add('head', sphere(r, 8), S.eyeRed, { at: [x, y, z] }, true);
  for (let i = 0; i < 4; i++) b.addSculpt('head', spike([[0.14 - i * 0.035, 0.87, 1.24 + i * 0.045], [0.145 - i * 0.035, 0.77, 1.26 + i * 0.047]], 0.026, RIM, IVORY, 6), {}, { mirror: true });
  b.addSculpt('jaw', sculpt(blendAll(0.09, limb([0, 0.82, 0.94], [0, 0.77, 1.27], 0.14, 0.07), mirrorX(limb([0.13, 0.84, 0.96], [0.07, 0.79, 1.3], 0.065, 0.04))), {
    min: [-0.25, 0.58, 0.74], max: [0.25, 1.02, 1.4], cell: 0.058, paint: (_x, y) => mix(FLESH, S.fleshDark, (y - 0.8) * 20),
  }));
  for (let i = 0; i < 3; i++) b.addSculpt('jaw', spike([[0.115 - i * 0.03, 0.82, 1.16 + i * 0.06], [0.125 - i * 0.03, 0.91, 1.19 + i * 0.06]], 0.022, RIM, IVORY, 6), {}, { mirror: true });
  for (const [side, name] of [[1, 'tuskL'], [-1, 'tuskR']] as const) {
    b.addSculpt(name, spike([[0.2 * side, 0.92, 1.06], [0.42 * side, 0.84, 1.28], [0.24 * side, 0.74, 1.6]], 0.085, SHELL, IVORY, 8));
  }

  // Reaping blades: a broad sickle, a hooked counterweight and a notched back edge
  for (const [side, arm, blade] of [[1, 'armL', 'bladeL'], [-1, 'armR', 'bladeR']] as const) {
    const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.addSculpt(arm, tube([at(0.36, 1.22, 0.48), at(0.62, 1.38, 0.54), at(0.88, 1.36, 0.73)], [0.2, 0.19, 0.13], (t) => mix(FLESH, SHELL, t * 1.4 - 0.45), { segments: 10, steps: 7 }));
    b.addSculpt(arm, shell({ width: [0.12, 0.19, 0.13], length: 0.46, height: 0.15, keel: 0.06, point: 0.12, flare: 0.1, serrate: 0.05, thickness: 0.04, grid: [10, 7] }, SHELL, RIM, S.chitinTeam),
      { at: at(0.96, 1.46, 0.75), rot: [-0.08, 1.12 * side, -0.12 * side] });
    b.addSculpt(blade, tube([at(0.82, 1.35, 0.66), at(1.16, 1.36, 0.95), at(1.22, 1.24, 1.38), at(0.94, 1.08, 1.74), at(0.46, 0.96, 1.9)], [0.13, 0.19, 0.18, 0.13, 0.002],
      (t) => mix(mix(mix(SHELL, SCAR, t * 7 - 1.1), IVORY, t * 4.5 - 1.3), SCAR, Math.max(0, noise3(t * 14, 3, 1)) * 0.55), { segments: 10, steps: 22, flat: { axis: [0.25 * side, 1, 0.2], amount: 0.36 } }));
    // Chitin sheath running along the outer edge
    b.addSculpt(blade, tube([at(0.84, 1.4, 0.6), at(1.27, 1.42, 0.88), at(1.39, 1.3, 1.36), at(1.16, 1.14, 1.76)], [0.1, 0.105, 0.075, 0.002], (t) => mix(SHELL, RIM, t * 1.5 - 0.6), { segments: 8, steps: 12, flat: { axis: [0, 1, 0], amount: 0.7 } }));
    b.addSculpt(blade, spike([at(0.92, 1.4, 0.66), at(1.18, 1.52, 0.52), at(1.24, 1.68, 0.24)], 0.11, SHELL, IVORY, 8));
    for (const [x, y, z, dx, dz] of [[1.34, 1.36, 1.05, 0.17, -0.1], [1.36, 1.28, 1.34, 0.18, -0.03], [1.22, 1.18, 1.62, 0.16, 0.07]] as const) {
      b.addSculpt(blade, spike([at(x - (z > 1.5 ? 0.14 : 0.04), y - (z > 1.5 ? 0.02 : 0), z), at(x + dx * 0.6, y + 0.03, z + dz * 0.3), at(x + dx, y + 0.05, z + dz)], 0.055, SHELL, IVORY, 6));
    }
  }

  return b.build({ height: 1.9, radius: 1.2 }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 0.72 + s.seed;
    const a = phase * Math.PI * 2;
    const breathe = Math.sin(s.time * 1.2 + s.seed * 6);
    // The blade that struck last is told apart by when it struck, so they take turns
    const left = Math.round((s.time - s.sinceAttack) / Math.max(0.1, s.attackPeriod)) % 2 === 0 ? 1 : 0;
    const swing = strike(s.sinceAttack, s.attackPeriod, 0.3, 0.45) * s.combat;
    const striking = s.sinceAttack < 0.45;
    const hit = striking ? swing : 0;
    const wind = striking ? 0 : swing / 0.6;
    const hitL = hit * left;
    const hitR = hit * (1 - left);
    const windL = wind * (1 - left);
    const windR = wind * left;
    // Each footfall drops the shoulders, then the haunches
    p.body.y = (Math.abs(Math.sin(a * 2)) * 0.05 - 0.02) * s.move + breathe * 0.012 * awake - hit * 0.05;
    p.body.rz = Math.sin(a) * 0.055 * s.move - s.turn * 0.02 + (hitL - hitR) * 0.06;
    p.body.rx = Math.cos(a * 2) * 0.03 * s.move - wind * 0.06 + hit * 0.08;
    p.body.ry = (hitR - hitL) * 0.16 + (windL - windR) * 0.12 + Math.cos(a) * 0.03 * s.move;
    p.body.z = hit * 0.12 - wind * 0.06;
    p.hips.rz = -Math.sin(a) * 0.07 * s.move;
    p.hips.ry = -Math.cos(a) * 0.05 * s.move - s.turn * 0.05;
    p.tail.ry = Math.sin(a - 0.8) * 0.14 * s.move + Math.sin(s.time * 0.9 + s.seed * 5) * 0.14;
    p.tail.rx = breathe * 0.05 - hit * 0.12;
    p.tailTip.ry = Math.sin(a - 1.8) * 0.2 * s.move + Math.sin(s.time * 0.9 + s.seed * 5 - 1) * 0.22;
    p.head.rx = Math.cos(a * 2 - 0.6) * 0.05 * s.move + breathe * 0.025 - wind * 0.12 + hit * 0.12;
    p.head.ry = Math.sin(s.time * 0.5 + s.seed * 9) * 0.18 * (1 - s.move) * (1 - s.combat) * awake - p.body.ry * 0.6 + Math.max(-0.4, Math.min(0.4, s.aim)) * s.combat;
    p.jaw.rx = 0.05 + Math.max(0, breathe) * 0.08 + s.combat * 0.1 + hit * 0.4;
    p.tuskL.ry = 0.05 + hit * 0.2 + breathe * 0.02; p.tuskR.ry = -p.tuskL.ry;
    // Blades: carried wide on the march, drawn back, then scythed across
    const carry = Math.sin(a) * 0.09 * s.move;
    p.armL.ry = 0.16 * s.move + breathe * 0.02 + windL * 0.55 - hitL * 0.6 + carry;
    p.armR.ry = -0.16 * s.move - breathe * 0.02 - windR * 0.55 + hitR * 0.6 + carry;
    p.armL.rx = -0.06 * s.combat + breathe * 0.02 - windL * 0.35 + hitL * 0.24;
    p.armR.rx = -0.06 * s.combat + breathe * 0.02 - windR * 0.35 + hitR * 0.24;
    p.armL.rz = Math.cos(a * 2) * 0.03 * s.move + windL * 0.2;
    p.armR.rz = -Math.cos(a * 2) * 0.03 * s.move - windR * 0.2;
    p.bladeL.ry = 0.08 + windL * 0.45 - hitL * 0.7;
    p.bladeR.ry = -0.08 - windR * 0.45 + hitR * 0.7;
    p.bladeL.rx = Math.sin(s.time * 1.2 + s.seed * 6 - 0.7) * 0.03 + hitL * 0.12;
    p.bladeR.rx = Math.sin(s.time * 1.2 + s.seed * 6 - 0.2) * 0.03 + hitR * 0.12;
    for (const [thigh, shin, offset] of LEGS) pace(p[thigh], p[shin], phase + offset, s.move, 0.34, 0.75, 0.68);
    if (s.alt > 0) {
      const down = smooth(s.alt);
      p.head.rx += 0.35 * down;
      p.armL.rx += 0.75 * down; p.armR.rx += 0.75 * down;
    }
    burrow(p, p.body, s.alt, s.time, 1.3);
    if (s.death > 0) {
      // Knees buckle, then the whole hulk rolls onto its flank
      const kneel = smooth(s.death * 2.6);
      const roll = smooth(s.death * 1.7 - 0.45);
      p.body.y = -0.38 * kneel - 0.12 * roll;
      p.body.rx = 0.12 * kneel * (1 - roll);
      p.body.rz = 0.75 * roll;
      p.head.rx = 0.25 * kneel; p.head.rz = 0.3 * roll; p.head.ry = -0.3 * roll;
      p.jaw.rx = 0.45 * kneel;
      p.armL.rx = 0.2 * kneel; p.armR.rx = 0.25 * kneel;
      p.armL.rz = -0.45 * roll; p.armR.rz = 0.25 * roll;
      p.tail.ry = 0.4 * roll;
      for (const [thigh, shin, offset] of LEGS) {
        const near = thigh.endsWith('R') ? 1 : 0;
        p[thigh].rx = (offset < 0.6 && offset !== 0.25 ? -0.75 : 0.6) * kneel * (1 - roll * 0.4);
        p[shin].rx = (offset < 0.6 && offset !== 0.25 ? 1.5 : 0.9) * kneel * (1 - roll * 0.5);
        p[thigh].rz = near ? 0.2 * roll : 0.35 * roll;
      }
    }
  });
}
