import {
  ball, blendAll, Detail, displace, ellipsoid, kick, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint, type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, shell, spike } from './anatomy';

const FLESH = tint(S.flesh, 0x7d7a3e);
const BELLY = tint(S.fleshPale, 0xa8a45c);
const SHELL = tint(S.chitin, 0x35331f);
const RIM = tint(HORN, 0x9c9358);
const CLAW = tint(S.claw, 0x26261a);
const SAC: Surface = { color: 0x86c81e, metal: 0, rough: 0.16, glow: 0.3, detail: Detail.Flesh };
const SAC_CORE: Surface = { color: 0xc6f030, metal: 0, rough: 0.12, glow: 0.55, detail: Detail.Flesh };
const VEIN: Surface = { color: 0x2f4a14, metal: 0, rough: 0.25, glow: 0.02, detail: Detail.Flesh };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.45], ['legBR', 'footBR', -1, 0.95],
] as const;

/** Living bomb: a squat crawler all but buried under swollen, straining acid sacs. */
export function baneling(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.14, 0])
    .part('head', [0, 0.14, 0.18], 'body')
    .part('jaw', [0, 0.11, 0.24], 'head')
    .part('sacTop', [0, 0.2, -0.04], 'body')
    .part('sacL', [0.09, 0.17, 0.04], 'body')
    .part('sacR', [-0.09, 0.17, 0.04], 'body')
    .part('sacBack', [0, 0.16, -0.17], 'body');
  mound(b, 0.27, 0.06);
  for (const [upper, lower, side, z] of [['legFL', 'footFL', 1, 0.12], ['legFR', 'footFR', -1, 0.12], ['legBL', 'footBL', 1, -0.12], ['legBR', 'footBR', -1, -0.12]] as const) {
    leg(b, upper, lower, 'body', side, {
      hip: [0.1, 0.11, z], knee: [0.235, 0.15, z * 1.5], foot: [0.3, 0.01, z * 1.95], radii: [0.045, 0.03, 0.013],
      flesh: FLESH, shell: SHELL, claw: CLAW, toes: 3, spur: 0.05,
    });
  }

  const trunk = blendAll(0.08, ellipsoid(0, 0.135, 0, 0.14, 0.085, 0.24), mirrorX(ball(0.1, 0.12, 0.12, 0.055)), mirrorX(ball(0.1, 0.12, -0.12, 0.055)));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => noise3(x * 22, y * 22, z * 22) * 0.008), {
    min: [-0.2, 0.02, -0.28], max: [0.2, 0.26, 0.28], cell: 0.026, paint: (x, y, z) => mix(BELLY, FLESH, (y - 0.07 + noise3(x * 15, y * 15, z * 15) * 0.02) * 14),
  }));

  // Sacs: stretched skin, brightest where it is thinnest, webbed with dark veins
  const sacPaint = (cx: number, cy: number, cz: number, base: number) => (x: number, y: number, z: number): Surface => {
    const web = Math.min(Math.abs(noise3(x * 10 + 4, y * 10, z * 10)), Math.abs(noise3(x * 13, y * 13 + 7, z * 13)));
    const up = (y - base) * 6.5;
    const heat = noise3(x * 7 + cx * 9, y * 7 + cy, z * 7 + cz * 9) * 1.4 + 0.25;
    return mix(mix(FLESH, VEIN, up * 1.6), mix(VEIN, mix(SAC, SAC_CORE, heat), web * 9 - 0.15), up - 0.3);
  };
  const sac = (part: string, c: Vec3, r: Vec3, base: number, mirror?: string): void => {
    const lump = displace(ellipsoid(c[0], c[1], c[2], r[0], r[1], r[2]), (x, y, z) => noise3(x * 11, y * 11, z * 11) * 0.02);
    b.addSculpt(part, sculpt(lump, {
      min: [c[0] - r[0] - 0.03, c[1] - r[1] - 0.03, c[2] - r[2] - 0.03], max: [c[0] + r[0] + 0.03, c[1] + r[1] + 0.03, c[2] + r[2] + 0.03],
      cell: 0.0275, paint: sacPaint(...c, base), occlusion: 0,
    }), {}, { mirror });
  };
  sac('sacTop', [0, 0.31, -0.03], [0.145, 0.14, 0.155], 0.2);
  sac('sacL', [0.135, 0.225, 0.07], [0.1, 0.095, 0.115], 0.15, 'sacR');
  sac('sacBack', [0, 0.215, -0.2], [0.125, 0.115, 0.115], 0.13);

  // Straps of shell that can barely hold the sacs down
  b.addSculpt('body', shell({ width: [0.07, 0.125, 0.08], length: 0.17, height: 0.075, keel: 0.03, point: 0.06, flare: 0.04, grid: [8, 5], wrap: 1.2 }, SHELL, RIM, S.chitinTeam), { at: [0, 0.2, 0.25], rot: [-0.5, 0, 0] });
  b.addSculpt('sacTop', shell({ width: [0.03, 0.055, 0.035], length: 0.25, height: 0.035, keel: 0.014, point: 0.05, grid: [6, 7], wrap: 1.2 }, SHELL, RIM, S.chitinTeam), { at: [0, 0.418, 0.085], rot: [-0.05, 0, 0] });
  b.addSculpt('body', shell({ width: [0.05, 0.075, 0.04], length: 0.2, height: 0.05, keel: 0.014, point: 0.04, flare: 0.02, serrate: 0.02, grid: [8, 6], wrap: 1.25 }, SHELL, RIM, S.chitinTeam), { at: [0.165, 0.16, -0.03], rot: [0.05, 0.12, -0.75] }, { mirror: true });
  b.addSculpt('sacBack', shell({ width: [0.05, 0.075, 0.03], length: 0.16, height: 0.04, keel: 0.014, point: 0.07, flare: 0.03, grid: [6, 5], wrap: 1.2 }, SHELL, RIM, S.chitinTeam), { at: [0, 0.31, -0.17], rot: [-0.6, 0, 0] });
  for (const [z, y] of [[0.05, 0.445], [-0.02, 0.455], [-0.09, 0.44]] as const) {
    b.addSculpt('sacTop', spike([[0, y - 0.015, z], [0, y + 0.03, z - 0.015], [0, y + 0.055, z - 0.05]], 0.014, SHELL, RIM, 5));
  }

  // Head: small, wedge-shaped, always gasping
  b.addSculpt('head', sculpt(blendAll(0.04, ellipsoid(0, 0.15, 0.23, 0.07, 0.05, 0.08), ellipsoid(0, 0.145, 0.3, 0.045, 0.032, 0.05)), {
    min: [-0.1, 0.07, 0.13], max: [0.1, 0.23, 0.38], cell: 0.02, paint: (_x, y) => mix(BELLY, FLESH, (y - 0.12) * 22),
  }));
  b.addSculpt('head', shell({ width: [0.03, 0.075, 0.07], length: 0.13, height: 0.045, keel: 0.014, point: 0.03, flare: 0.03, grid: [8, 4] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.165, 0.33], rot: [-0.15, 0, 0] });
  b.add('head', sphere(0.013, 7), S.eye, { at: [0.052, 0.163, 0.285] }, true);
  b.addSculpt('head', spike([[0.03, 0.125, 0.33], [0.034, 0.1, 0.345]], 0.008, RIM, BONE, 5), {}, { mirror: true });
  b.addSculpt('jaw', sculpt(ellipsoid(0, 0.108, 0.275, 0.042, 0.02, 0.07), { min: [-0.07, 0.07, 0.18], max: [0.07, 0.15, 0.37], cell: 0.018, paint: S.fleshDark }));
  b.addSculpt('jaw', spike([[0.038, 0.11, 0.29], [0.055, 0.115, 0.35], [0.03, 0.135, 0.385]], 0.014, SHELL, BONE), {}, { mirror: true });

  return b.build({ height: 0.5, radius: 0.36 }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 1.75 + s.seed;
    const roll = Math.sin(phase * Math.PI * 2);
    const strain = kick(s.sinceAttack, 0.5) * s.combat;
    // Two sacs breathe out of step; faster when about to blow
    const rate = 2.6 + s.combat * 7 + s.move * 3;
    const breathe = Math.sin(s.time * rate + s.seed * 6);
    const against = Math.sin(s.time * rate + s.seed * 6 + 2.2);
    p.body.y = (0.02 + Math.abs(roll) * 0.035) * s.move + breathe * 0.004;
    p.body.rz = roll * 0.17 * s.move - s.turn * 0.04;
    p.body.rx = Math.cos(phase * Math.PI * 4) * 0.09 * s.move - strain * 0.2;
    p.body.ry = Math.cos(phase * Math.PI * 2) * 0.14 * s.move;
    p.head.rx = -p.body.rx - 0.1 * s.combat;
    p.head.ry = Math.sin(s.time * 1.4 + s.seed * 9) * 0.3 * (1 - s.move) * awake - p.body.ry * 0.7;
    p.jaw.rx = 0.2 + Math.max(0, against) * 0.2 + s.combat * 0.2;
    const swell = 1 + s.combat * 0.08 + strain * 0.2;
    p.sacTop.sx = p.sacTop.sz = swell + breathe * 0.045;
    p.sacTop.sy = swell + breathe * 0.06 + roll * roll * 0.05 * s.move;
    p.sacTop.rz = -roll * 0.13 * s.move;
    p.sacL.sx = p.sacL.sy = p.sacL.sz = p.sacR.sx = p.sacR.sy = p.sacR.sz = swell + against * 0.05;
    p.sacBack.sx = p.sacBack.sy = p.sacBack.sz = swell - breathe * 0.05;
    p.sacBack.ry = -p.body.ry;
    for (const [upper, lower, side, offset] of LEGS) crawl(p[upper], p[lower], side, phase + offset, s.move, 0.5, 0.55, 0.5);
    burrow(p, p.body, s.alt, s.time, 0.27);
    if (s.death > 0) {
      // Bursts, then the empty skin settles into the ground
      const burst = Math.min(1, s.death * 7);
      const settle = smooth((s.death - 0.14) * 2);
      const size = (1 + burst * 0.45) * (1 - settle) + 0.8 * settle;
      p.sacTop.sx = p.sacTop.sz = size * 1.1;
      p.sacTop.sy = size * (1 - settle * 0.68);
      p.sacL.sx = p.sacR.sx = p.sacL.sz = p.sacR.sz = p.sacBack.sx = p.sacBack.sz = size;
      p.sacL.sy = p.sacR.sy = p.sacBack.sy = size * (1 - settle * 0.6);
      p.body.y = -0.07 * settle;
      p.body.rz = 0.25 * settle;
      p.head.rx = 0.4 * settle;
      for (const [upper, lower, side] of LEGS) { p[upper].rz += side * 0.45 * settle; p[lower].rz += side * 0.5 * settle; }
    }
  });
}
