import {
  ball, blendAll, carve, chain, Detail, displace, ellipsoid, kick, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Surface,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, shell, spike } from './anatomy';

const FLESH = tint(S.flesh, 0x7a3322);
const BELLY = tint(S.fleshPale, 0xa8623c);
const SHELL = tint(S.chitin, 0x2f2224);
const RIM = tint(HORN, 0x9a6a44);
const CLAW = tint(S.claw, 0x241a1a);
const BILE: Surface = { color: 0xff7a1c, metal: 0, rough: 0.2, glow: 1.5 };
const EMBER: Surface = { color: 0xd8501a, metal: 0, rough: 0.3, glow: 0.7, detail: Detail.Flesh };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.5], ['legBR', 'footBR', -1, 0.0],
] as const;

/** Artillery beast grown from the same stock as the roach: braced forelegs and a bile mortar for a spine. */
export function ravager(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.32, 0])
    .part('rear', [0, 0.32, -0.16], 'body')
    .part('head', [0, 0.32, 0.36], 'body')
    .part('jaw', [0, 0.25, 0.42], 'head')
    .part('mortar', [0, 0.44, -0.14], 'body')
    .part('petals', [0, 0.84, 0.09], 'mortar');
  mound(b, 0.5, 0.11);
  for (const [upper, lower, side] of LEGS) {
    leg(b, upper, lower, 'body', side, upper[3] === 'F'
      ? { hip: [0.24, 0.32, 0.17], knee: [0.47, 0.46, 0.3], foot: [0.57, 0.018, 0.42], radii: [0.105, 0.072, 0.03], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.15 }
      : { hip: [0.2, 0.28, -0.2], knee: [0.4, 0.34, -0.34], foot: [0.49, 0.018, -0.48], radii: [0.085, 0.06, 0.026], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.1 });
  }

  const skin = (x: number, y: number, z: number): Surface => mix(BELLY, FLESH, (y - 0.2 + noise3(x * 9, y * 9, z * 9) * 0.04) * 8);
  const front = blendAll(0.14, ellipsoid(0, 0.33, 0.1, 0.27, 0.18, 0.27), mirrorX(ball(0.22, 0.33, 0.18, 0.13)), mirrorX(ball(0.17, 0.28, -0.14, 0.11)), limb([0, 0.33, 0.24], [0, 0.32, 0.42], 0.15, 0.11));
  b.addSculpt('body', sculpt(displace(front, (x, y, z) => noise3(x * 11, y * 11, z * 11) * 0.016), { min: [-0.4, 0.1, -0.3], max: [0.4, 0.58, 0.57], cell: 0.045, paint: skin }));
  const back = blendAll(0.1, ellipsoid(0, 0.31, -0.26, 0.21, 0.14, 0.21), ellipsoid(0, 0.26, -0.48, 0.1, 0.07, 0.13));
  b.addSculpt('rear', sculpt(displace(back, (x, y, z) => noise3(x * 11, y * 11, z * 11) * 0.016), { min: [-0.28, 0.12, -0.66], max: [0.28, 0.5, -0.02], cell: 0.045, paint: skin }));

  // Flank plates leave the spine open for the mortar
  for (const [part, x, y, z, w, length, pitch, roll] of [
    ['rear', 0.12, 0.33, -0.2, 0.15, 0.25, 0.22, -0.62], ['body', 0.17, 0.37, -0.02, 0.18, 0.27, 0.1, -0.62], ['body', 0.19, 0.39, 0.18, 0.19, 0.28, -0.05, -0.55],
  ] as const) {
    b.addSculpt(part, shell({ width: [w * 0.7, w, w * 0.75], length, height: w * 0.62, keel: 0.03, point: 0.09, flare: 0.06, serrate: 0.04, wrap: 1.3, thickness: 0.028, grid: [10, 6] }, SHELL, RIM, S.chitinTeam),
      { at: [x, y, z], rot: [pitch, 0.12, roll] }, { mirror: true });
  }
  b.addSculpt('body', shell({ width: [0.15, 0.24, 0.2], length: 0.24, height: 0.14, keel: 0.03, point: 0.06, flare: 0.05, thickness: 0.028, serrate: 0.03, grid: [12, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.4, 0.35], rot: [-0.22, 0, 0] });
  b.addSculpt('rear', shell({ width: [0.12, 0.14, 0.06], length: 0.24, height: 0.09, keel: 0.02, point: 0.08, flare: 0.05, thickness: 0.024, serrate: 0.03, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.31, -0.36], rot: [0.28, 0, 0] });
  b.addSculpt('rear', spike([[0, 0.27, -0.56], [0, 0.29, -0.68], [0, 0.4, -0.75]], 0.05, SHELL, CLAW));

  // Mortar: a ribbed gullet with a molten throat
  const outer = displace(chain([[0, 0.4, -0.28], [0, 0.58, -0.17], [0, 0.78, 0.0], [0, 0.9, 0.11]], [0.15, 0.175, 0.135, 0.165], 0.08),
    (x, y, z) => { const d = (y * 0.72 + z * 0.69) * 15; const f = d - Math.floor(d); return 0.022 * f * f + noise3(x * 13, y * 13, z * 13) * 0.008; });
  const bore = limb([0, 0.7, -0.07], [0, 1.02, 0.22], 0.05, 0.135);
  const axis = (y: number, z: number): number => y * 0.72 + z * 0.69;
  b.addSculpt('mortar', sculpt(carve(0.035, outer, bore), {
    min: [-0.24, 0.24, -0.46], max: [0.24, 1.08, 0.31], cell: 0.04,
    paint: (x, y, z) => {
      const inside = -bore(x, y, z);
      if (inside > -0.022 && axis(y, z) < 0.76) return mix(FLESH, BILE, (0.74 - axis(y, z)) * 9 + 0.15);
      const crack = Math.abs(noise3(x * 8 + 3, y * 8, z * 8));
      const lit = axis(y, z) * 2.2 - 0.45;
      return mix(EMBER, mix(SHELL, FLESH, noise3(x * 6, y * 6, z * 6) * 1.2 + 0.25), crack * 9 + 0.25 - lit * 0.4);
    },
  }));
  b.add('mortar', sphere(0.085, 12), BILE, { at: [0, 0.79, 0.02] });
  for (const [t, w] of [[0, 0.11], [1, 0.1], [2, 0.085]] as const) {
    b.addSculpt('mortar', shell({ width: [w, w * 1.05, w * 0.6], length: 0.17, height: 0.06, keel: 0.03, point: 0.07, flare: 0.05, thickness: 0.02, grid: [8, 4] }, SHELL, RIM, S.chitinTeam),
      { at: [0, 0.93 - t * 0.155, -0.025 - t * 0.125], rot: [-0.76, 0, 0] });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const x = Math.sin(a);
    const u = Math.cos(a);
    // Ring frame: along the bore is (0, .69, .72), across it is (0, .72, -.69)
    const at = (r: number, d: number): [number, number, number] => [x * r, 0.89 + u * r * 0.72 + d * 0.69, 0.1 - u * r * 0.69 + d * 0.72];
    b.addSculpt('petals', spike([at(0.15, -0.04), at(0.2, 0.07), at(0.155, 0.2 + (i % 2) * 0.04)], 0.036, SHELL, RIM, 6));
  }

  // Head: frilled ram with a small, mean jaw
  const skull = blendAll(0.08, ellipsoid(0, 0.33, 0.49, 0.14, 0.09, 0.14), ellipsoid(0, 0.3, 0.61, 0.085, 0.06, 0.085), mirrorX(ball(0.105, 0.32, 0.5, 0.055)));
  b.addSculpt('head', sculpt(skull, { min: [-0.2, 0.2, 0.32], max: [0.2, 0.46, 0.73], cell: 0.032, paint: (_x, y) => mix(BELLY, FLESH, (y - 0.27) * 14) }));
  b.addSculpt('head', shell({ width: [0.07, 0.17, 0.22], length: 0.32, height: 0.11, keel: 0.04, point: 0.05, flare: 0.1, thickness: 0.026, serrate: 0.04, grid: [12, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.33, 0.68], rot: [0.02, 0, 0] });
  b.add('head', sphere(0.021, 8), S.bile, { at: [0.115, 0.33, 0.595] }, true);
  b.add('head', sphere(0.014, 7), S.bile, { at: [0.092, 0.32, 0.645] }, true);
  b.addSculpt('head', spike([[0.14, 0.36, 0.52], [0.25, 0.4, 0.5], [0.3, 0.44, 0.66]], 0.042, SHELL, RIM, 7), {}, { mirror: true });
  b.addSculpt('head', spike([[0, 0.42, 0.6], [0, 0.49, 0.64], [0, 0.55, 0.74]], 0.032, SHELL, RIM));
  b.addSculpt('jaw', sculpt(blendAll(0.05, limb([0, 0.24, 0.42], [0, 0.225, 0.62], 0.075, 0.035), mirrorX(limb([0.07, 0.245, 0.44], [0.035, 0.23, 0.64], 0.034, 0.02))), {
    min: [-0.13, 0.14, 0.32], max: [0.13, 0.34, 0.69], cell: 0.032, paint: (_x, y, z) => (y > 0.25 && z > 0.5 ? S.fleshDark : FLESH),
  }));
  b.addSculpt('jaw', spike([[0.06, 0.24, 0.57], [0.105, 0.245, 0.68], [0.05, 0.285, 0.77]], 0.028, SHELL, BONE), {}, { mirror: true });

  return b.build({ height: 1.0, radius: 0.6, muzzles: [{ part: 'mortar', at: [0, 0.98, 0.18] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 0.85 + s.seed;
    const sway = Math.sin(phase * Math.PI * 2);
    const breathe = Math.sin(s.time * 1.9 + s.seed * 6);
    const recoil = kick(s.sinceAttack, 0.55) * s.combat;
    const until = s.attackPeriod - s.sinceAttack;
    const gulp = until > 0 && until < 0.35 ? smooth(1 - until / 0.35) * s.combat : 0;
    p.body.y = Math.abs(sway) * 0.022 * s.move + breathe * 0.006 * awake - s.combat * 0.03 - recoil * 0.07;
    p.body.rz = sway * 0.05 * s.move - s.turn * 0.03;
    p.body.rx = -recoil * 0.1 - 0.04 * s.combat;
    p.body.z = -recoil * 0.05;
    p.rear.ry = -sway * 0.1 * s.move - s.turn * 0.06;
    p.rear.rx = breathe * 0.02 - recoil * 0.1;
    p.head.rx = recoil * 0.2 + s.combat * 0.08 + breathe * 0.02;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.22 * (1 - s.move) * (1 - s.combat) * awake + sway * 0.05 * s.move;
    p.jaw.rx = 0.08 + Math.max(0, breathe) * 0.1 + recoil * 0.35;
    // The gullet swells, then snaps shut as the bile leaves
    p.mortar.rx = breathe * 0.02 + sway * 0.03 * s.move - 0.06 * s.combat - recoil * 0.3;
    p.mortar.ry = Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat;
    p.mortar.sx = p.mortar.sz = 1 + breathe * 0.015 + gulp * 0.12 - recoil * 0.06;
    p.mortar.sy = 1 - gulp * 0.05 + recoil * 0.08;
    p.petals.sx = 1 + breathe * 0.03 + recoil * 0.35 - gulp * 0.2;
    p.petals.sy = p.petals.sz = 1 + recoil * 0.15;
    // Knees give under the recoil so the feet stay planted
    const brace = (s.combat * 0.03 + recoil * 0.07) * 2.6;
    for (const [upper, lower, side, offset] of LEGS) {
      crawl(p[upper], p[lower], side, phase + offset, s.move, 0.4, 0.36);
      p[upper].rz += side * (brace - 0.5 * s.alt);
    }
    burrow(p, p.body, s.alt, s.time, 0.68);
    if (s.death > 0) {
      const t = smooth(s.death * 1.8);
      p.body.y = -0.17 * t;
      p.body.rz = 0.3 * t;
      p.head.rx = 0.3 * t; p.head.ry = 0.45 * t;
      p.jaw.rx = 0.5 * t;
      p.mortar.rx = 0.35 * t; p.mortar.rz = 0.45 * t;
      p.mortar.sy = 1 - 0.15 * t;
      p.petals.sx = 1 + 0.4 * t;
      for (const [upper, lower, side] of LEGS) { p[upper].rz += side * 0.45 * t; p[upper].ry -= side * 0.3 * t; p[lower].rz += side * 0.55 * t; }
    }
  });
}
