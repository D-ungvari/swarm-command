import {
  ball, blendAll, carve, clamp01, displace, ellipsoid, horn, limb, mirrorX, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Vec3,
} from '../../kit';
import { bank, FlyerBuilder, membrane, mixPoint, mixSurface, segment, SKIN, tube, webPaint } from './flyerKit';

const PLATES = 5;
const BOLD: ReadonlyArray<readonly [number, number, number, number]> = [
  // x, y, z of the root and outward splay
  [0.2, -0.02, -0.26, 0.34], [0.2, -0.14, -0.2, 0.2], [0.09, -0.2, -0.24, 0.06],
];
const TENTACLES = BOLD.flatMap((_, i) => (['L', 'R'] as const).map((side) => [0, 1, 2].map((j) => `arm${i}${side}${j}`)));

/** Armoured sky-squid: an overlapping helmet of shell pulling a skirt of grasping tentacles. */
export function corruptor(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('shell', [0, 0.02, -0.05], 'body')
    .part('mawL', [0.1, -0.1, 0.48], 'body')
    .part('mawR', [-0.1, -0.1, 0.48], 'body')
    .part('finL', [0.27, 0.02, 0.08], 'body')
    .part('finR', [-0.27, 0.02, 0.08], 'body');

  // Helmet of flared plates. Each one tucks under the plate ahead of it.
  const helmet = tube([[0, 0.1, 0.5], [0, 0.1, 0.36], [0, 0.1, 0.12], [0, 0.07, -0.18], [0, 0.02, -0.46]], {
    steps: 46, around: 26,
    wide: (t) => 1.12 + Math.sin(t * Math.PI) * 0.2,
    radius: (t, a) => {
      const f = segment(t, PLATES);
      const hull = 0.04 + 0.26 * Math.sin(Math.min(1, t * 1.02 + 0.03) * Math.PI) ** 0.8 + 0.02 * t;
      const lobes = 1 + 0.045 * Math.cos(a * 6) * f;
      const keel = a < 0.24 ? 0.03 + 0.05 * f : 0;
      return (hull * (0.86 + 0.24 * f) + keel) * lobes * (a > 1.7 ? 1 - (a - 1.7) * 0.34 : 1);
    },
    paint: (t, a) => {
      const f = segment(t, PLATES);
      if (a > 2) return S.flesh;
      const plate = a < 1.15 ? S.chitinTeam : S.chitin;
      if (a < 0.1) return mixSurface(S.chitin, SKIN.boneShell, f);
      return f > 0.82 ? mixSurface(plate, a < 1.15 ? SKIN.teamEdge : SKIN.shellEdge, 0.85) : f < 0.16 ? SKIN.shellDark : plate;
    },
  });
  b.addSculpt('shell', helmet);
  // Hooks along the plate rims
  for (let i = 1; i < PLATES; i++) {
    const z = 0.5 - i * 0.2;
    const w = 0.2 + Math.sin((i / PLATES) * Math.PI) * 0.17;
    b.add('shell', horn([[w * 0.9, 0.05, z], [w + 0.09, 0.09, z - 0.06], [w + 0.13, 0.06, z - 0.2]], 0.036, 0.001, 6, 6), S.claw, {}, true);
    b.add('shell', horn([[w * 0.56, 0.2 + w * 0.32 - i * 0.012, z], [w * 0.68, 0.29 + w * 0.32 - i * 0.015, z - 0.08], [w * 0.7, 0.29 + w * 0.32 - i * 0.02, z - 0.2]], 0.026, 0.001, 5, 5), S.claw, {}, true);
  }
  b.add('shell', horn([[0, 0.08, 0.42], [0, 0.2, 0.5], [0, 0.33, 0.44], [0, 0.4, 0.28]], 0.05, 0.001, 7, 9), S.claw);

  // Soft body and brow under the helmet
  const flesh = carve(0.04, blendAll(0.08,
    ellipsoid(0, -0.06, 0.02, 0.26, 0.17, 0.36),
    ellipsoid(0, -0.04, 0.42, 0.175, 0.13, 0.19),
    mirrorX(limb([0.07, 0.07, 0.44], [0.2, 0.06, 0.36], 0.05, 0.045)),
    mirrorX(ball(0.13, -0.02, 0.5, 0.075)),
    mirrorX(limb([0.18, -0.08, 0.1], [0.2, -0.08, -0.24], 0.12, 0.09))),
  ellipsoid(0, -0.1, 0.62, 0.08, 0.06, 0.13));
  b.addSculpt('body', sculpt(displace(flesh, (x, y, z) => noise3(x * 12, y * 12, z * 12) * 0.012), {
    min: [-0.36, -0.3, -0.4], max: [0.36, 0.18, 0.68], cell: 0.037,
    paint: (x, y, z) => (Math.hypot(x, y + 0.1) < 0.085 && z > 0.48 ? tint(S.bile, 0xff6a2a, { glow: 0.9 })
      : y > 0.05 ? S.chitinTeam : y > -0.02 ? S.fleshDark : mixSurface(S.flesh, S.fleshPale, clamp01((-0.08 - y) * 8 + noise3(x * 9, y * 9, z * 9) * 0.5))),
  }));
  for (const [x, y, z, r] of [[0.13, 0.015, 0.565, 0.034], [0.185, -0.03, 0.525, 0.026], [0.07, 0.01, 0.6, 0.02], [0.2, 0.025, 0.46, 0.02]] as const) {
    b.add('body', sphere(r, 8), S.eye, { at: [x, y, z] }, true);
  }
  // Mandibles
  for (const [name, m] of [['mawL', 1], ['mawR', -1]] as const) {
    b.add(name, horn([[0.1 * m, -0.12, 0.46], [0.18 * m, -0.17, 0.60], [0.13 * m, -0.2, 0.74], [0.03 * m, -0.18, 0.82]], 0.042, 0.001, 7, 10), S.bone);
    b.add(name, horn([[0.1 * m, -0.09, 0.46], [0.19 * m, -0.13, 0.56], [0.175 * m, -0.16, 0.66]], 0.045, 0.02, 6, 6), S.chitin);
    b.add(name, horn([[0.05 * m, -0.17, 0.48], [0.07 * m, -0.25, 0.58], [0.02 * m, -0.27, 0.66]], 0.026, 0.001, 5, 6), S.claw);
  }

  // Steering fins
  const rootA: Vec3 = [0.24, 0.0, 0.2];
  const rootB: Vec3 = [0.24, 0.0, -0.16];
  const fin = (s: number, v: number): Vec3 => {
    const outer = mixPoint([0.66, 0.1, 0.02], [0.44, 0.03, -0.42], v);
    const p = mixPoint(mixPoint(rootA, rootB, v), outer, s * (1 - 0.16 * Math.abs(Math.sin(v * Math.PI * 3))));
    return [p[0], p[1] + Math.sin(s * Math.PI) * 0.05, p[2]];
  };
  const skin = membrane(fin, 6, 12, webPaint(3, 0.6), 0.016);
  b.addSculpt('finL', skin).addSculpt('finR', skin, { scale: [-1, 1, 1] });
  for (const v of [0, 1 / 3, 2 / 3, 1]) {
    const ray = horn([fin(0, v), fin(0.5, v), fin(1.08, v)], 0.028 - v * 0.008, 0.002, 5, 6);
    b.add('finL', ray, v === 0 ? S.chitinTeam : S.chitin).add('finR', ray, v === 0 ? S.chitinTeam : S.chitin, { scale: [-1, 1, 1] });
  }

  // Tentacles: six ribbed arms with pale undersides and hooked pads
  BOLD.forEach(([x, y, z, splay], i) => {
    for (const side of [0, 1]) {
      const m = side ? -1 : 1;
      const long = 1 - i * 0.1;
      const points: Vec3[] = [
        [x * m, y, z], [(x + splay * 0.3) * m, y - 0.02, z - 0.22 * long], [(x + splay * 0.62) * m, y - 0.07, z - 0.44 * long],
        [(x + splay * 0.75) * m, y - 0.13, z - 0.64 * long], [(x + splay * 0.6) * m, y - 0.13, z - 0.84 * long], [(x + splay * 0.36) * m, y - 0.06, z - 0.94 * long],
      ];
      b.tentacle({
        names: TENTACLES[i * 2 + side], parent: 'body', points, joints: [0, 1, 3],
        tube: {
          steps: 26, around: 8, wide: 1.15,
          radius: (t, a) => (0.072 * (1 - t) ** 0.75 + 0.012 + 0.02 * Math.exp(-(((t - 0.86) / 0.08) ** 2))) * (1 + 0.16 * (1 - segment(t, 13)) * (a < 2 ? 1 : 0.3)),
          paint: (t, a) => (t > 0.78 && a > 1.6 ? tint(S.biolume, 0xff7a4a, { glow: 0.9 }) : a > 2 ? S.fleshPale : a < 1.2 && t < 0.55 ? S.chitin : mixSurface(S.flesh, S.fleshDark, t)),
        },
      });
      const tip = points[5];
      b.add(TENTACLES[i * 2 + side][2], horn([[points[4][0], points[4][1], points[4][2]], [tip[0], tip[1] + 0.01, tip[2]], [tip[0] - 0.1 * m, tip[1] + 0.09, tip[2] - 0.05]], 0.02, 0.001, 5, 5), S.claw);
    }
  });

  return b.build({ height: 0.6, radius: 0.7, hover: 2.6, muzzles: [{ part: 'body', at: [0, -0.13, 0.62] }] }, (p, s) => {
    const dying = smooth(s.death * 1.5);
    const t = s.time + s.seed * 30;
    const spit = strike(s.sinceAttack, s.attackPeriod, 0.28, 0.5) * s.combat * (1 - dying);
    const surge = Math.sin(t * (1.6 + s.move * 1.4));
    p.body.y = Math.sin(t * 1.3) * 0.05;
    p.body.z = surge * 0.03 * s.move - spit * 0.1;
    p.body.rx = 0.1 * s.move + Math.sin(t * 0.9) * 0.04 - spit * 0.2;
    p.body.rz = bank(s.turn, 0.18) + Math.sin(t * 0.7) * 0.05;
    const breath = 1 + Math.sin(t * 1.6) * 0.015 + spit * 0.05;
    p.shell.sx = breath; p.shell.sy = breath;
    p.shell.rx = -0.04 - spit * 0.06;
    const gape = 0.08 + Math.sin(t * 1.9) * 0.05 + spit * 0.55;
    p.mawL.ry = gape; p.mawR.ry = -gape;
    const paddle = Math.sin(t * (2.4 + s.move * 3)) * (0.16 + 0.14 * s.move);
    p.finL.rz = paddle + 0.05; p.finR.rz = -paddle - 0.05;
    const row = Math.cos(t * (2.4 + s.move * 3)) * 0.16;
    p.finL.rx = row; p.finR.rx = row;
    for (let i = 0; i < 6; i++) {
      const m = i % 2 ? -1 : 1;
      const names = TENTACLES[i];
      const phase = t * (2 + s.move * 1.8) - (i >> 1) * 0.9 + (i % 2) * 0.5;
      for (let j = 0; j < 3; j++) {
        const joint = p[names[j]];
        const wave = 0.1 + j * 0.09;
        joint.rx = Math.sin(phase - j * 1.1) * wave - 0.12 * (1 - s.move) * (j ? 1 : 0.6) - spit * (0.2 - j * 0.24) - dying * 0.3;
        joint.ry = Math.cos(phase * 0.8 - j * 1.1) * wave * 0.8 - m * (spit * 0.26 - s.move * 0.05) - s.turn * 0.05;
      }
    }
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.25;
      p.body.rx += s.death * 1.1;
      p.body.rz += s.death * 1.7;
      p.shell.y = 0.04 * dying;
      p.finL.rz += dying * 0.8; p.finR.rz -= dying * 0.8;
    }
  });
}
