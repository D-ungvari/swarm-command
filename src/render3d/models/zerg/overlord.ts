import {
  ball, blendAll, clamp01, Detail, displace, ellipsoid, horn, limb, mirrorX, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { bank, FlyerBuilder, membrane, mixPoint, mixSurface, onSurface, segment, SKIN, webPaint } from './flyerKit';

const SAC = {
  rim: { color: 0x54202a, metal: 0, rough: 0.4, detail: Detail.None },
  skin: { color: 0x96463c, metal: 0, rough: 0.3, detail: Detail.None },
  lit: { color: 0xd98a4c, metal: 0, rough: 0.26, glow: 0.18, detail: Detail.None },
} satisfies Record<string, Surface>;

/** Ragged net of veins over an inflated sac: 1 on a vein, 0 between. */
function veinNet(x: number, y: number, z: number): number {
  const n = Math.abs(noise3(x * 3.1 + 5, y * 3.1, z * 3.1)) * 1.5;
  return clamp01(1 - n * 5.5);
}

const LEGS: ReadonlyArray<readonly [number, number, number, number]> = [
  // x, z, length, forward lean
  [0.26, 0.34, 0.62, 0.2], [0.36, 0.02, 0.72, 0.04], [0.26, -0.34, 0.6, -0.16],
];
const LEG_NAMES = LEGS.flatMap((_, i) => (['L', 'R'] as const).map((side) => [`leg${i}${side}`, `claw${i}${side}`]));
const FEELERS = [['feelL0', 'feelL1', 'feelL2'], ['feelR0', 'feelR1', 'feelR2']] as const;

/** Drifting gas bag: swollen lobes strapped under a spined shell, a small head and idle claws below. */
export function overlord(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('bag', [0, 0.16, 0], 'body')
    .part('neck', [0, -0.12, 0.6], 'body')
    .part('head', [0, -0.26, 0.76], 'neck')
    .part('jaw', [0, -0.31, 0.8], 'head')
    .part('finL', [0.5, 0.02, -0.42], 'body')
    .part('finR', [-0.5, 0.02, -0.42], 'body');

  // The bag: many overlapping lobes, squeezed by straps, under a saddle of shell plates
  const lobes = blendAll(0.09,
    ellipsoid(0, 0.2, 0.02, 0.56, 0.5, 0.78),
    mirrorX(ellipsoid(0.36, 0.12, 0.3, 0.36, 0.36, 0.4)),
    mirrorX(ellipsoid(0.42, 0.14, -0.2, 0.36, 0.38, 0.42)),
    mirrorX(ellipsoid(0.2, 0.06, -0.66, 0.24, 0.24, 0.28)),
    ellipsoid(0, 0.12, 0.62, 0.3, 0.26, 0.28));
  const saddle = (x: number, y: number, z: number): number => {
    const width = 0.34 + 0.1 * Math.cos(z * 2) - (((z * 4 + 40) % 1) - 0.5) * 0.12;
    return clamp01((width - Math.abs(x)) * 16) * clamp01((y - 0.3) * 9);
  };
  const plateAt = (z: number): number => { const f = z * 4 + 40; return f - Math.floor(f); };
  const skin = displace(lobes, (x, y, z) => {
    const plate = saddle(x, y, z);
    return plate * (0.035 + 0.05 * (1 - plateAt(z))) + (1 - plate) * (veinNet(x, y, z) * 0.026 + noise3(x * 6, y * 6, z * 6) * 0.02);
  });
  b.addSculpt('bag', sculpt(skin, {
    min: [-0.86, -0.36, -1.02], max: [0.86, 0.86, 0.98], cell: 0.05, occlusion: 0.18,
    paint: (x, y, z, _nx, ny) => {
      if (saddle(x, y, z) > 0.4) {
        const f = plateAt(z);
        return Math.abs(x) < 0.07 ? S.chitin : f < 0.22 ? SKIN.teamEdge : f > 0.86 ? SKIN.shellDark : S.chitinTeam;
      }
      const vein = veinNet(x, y, z);
      // Light seeps through where the skin is stretched outward and low
      const lit = clamp01(0.75 - ny * 0.75 + noise3(x * 4, y * 4, z * 4) * 0.35);
      return mixSurface(mixSurface(SAC.skin, SAC.lit, lit), SAC.rim, vein * 0.95 + clamp01((y - 0.42) * 3) * 0.55);
    },
  }));
  // Spine: hooked blades along the saddle, with smaller hooks at its edge
  for (let i = 0; i < 6; i++) {
    const z = 0.62 - i * 0.25;
    const h = 0.13 + Math.sin(((i + 0.5) / 6) * Math.PI) * 0.12;
    const [, top] = onSurface(skin, [0, 0.2, z], [0, 1, 0], -0.02);
    b.add('bag', horn([[0, top, z], [0, top + h * 0.7, z - 0.05], [0, top + h, z - 0.2]], 0.045, 0.002, 6, 6), S.claw);
    const [ex, ey] = onSurface(skin, [0, 0.2, z - 0.04], [0.7, 1, 0], -0.02);
    b.add('bag', horn([[ex, ey, z - 0.04], [ex + 0.12, ey + 0.1, z - 0.08], [ex + 0.16, ey + 0.1, z - 0.2]], 0.036, 0.001, 5, 5), tint(S.bone, 0xb39c74), {}, true);
  }
  // Straps of shell biting into the sides
  for (const [z, lean] of [[0.44, 0.06], [0.02, 0], [-0.42, -0.05]] as const) {
    const path: Vec3[] = [];
    for (let k = 0; k <= 7; k++) {
      const angle = 0.75 + k * 0.29;
      path.push(onSurface(lobes, [0, 0.12, z + Math.sin(k * 0.45) * lean], [Math.sin(angle), Math.cos(angle), 0], 0.006));
    }
    b.add('bag', horn(path, 0.03, 0.036, 6, 16, 0.016), S.chitin, {}, true);
  }

  // Belly keel the limbs hang from
  const keel = blendAll(0.1,
    ellipsoid(0, -0.22, 0.02, 0.3, 0.13, 0.52),
    limb([0, -0.14, 0.44], [0, -0.2, 0.68], 0.17, 0.11),
    mirrorX(ball(0.25, -0.23, 0.34, 0.1)), mirrorX(ball(0.33, -0.2, 0.02, 0.1)), mirrorX(ball(0.25, -0.23, -0.34, 0.09)));
  b.addSculpt('body', sculpt(displace(keel, (x, y, z) => noise3(x * 10, y * 10, z * 10) * 0.016), {
    min: [-0.48, -0.42, -0.62], max: [0.48, 0.06, 0.84], cell: 0.055,
    paint: (x, y, z) => mixSurface(S.flesh, S.fleshDark, noise3(x * 8, y * 8, z * 8) * 0.9 + (Math.abs(x) - 0.1) * 2),
  }));

  // Head: small wedge, shell brow, many-eyed
  b.add('neck', horn([[0, -0.14, 0.56], [0, -0.22, 0.68], [0, -0.26, 0.8]], 0.12, 0.09, 10, 7), S.flesh);
  const skull = blendAll(0.05,
    ellipsoid(0, -0.25, 0.86, 0.12, 0.095, 0.16),
    ellipsoid(0, -0.29, 1.0, 0.065, 0.05, 0.1),
    mirrorX(limb([0.06, -0.2, 0.84], [0.17, -0.15, 0.7], 0.06, 0.03)));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.24, -0.4, 0.62], max: [0.24, -0.08, 1.14], cell: 0.029,
    paint: (x, y, z) => (y > -0.225 + noise3(x * 20, y * 20, z * 20) * 0.02 ? S.chitinTeam : S.flesh),
  }));
  b.add('head', horn([[0.15, -0.16, 0.74], [0.25, -0.08, 0.64], [0.26, 0.0, 0.5]], 0.04, 0.001, 6, 6), S.claw, {}, true);
  b.add('head', horn([[0, -0.17, 0.86], [0, -0.08, 0.84], [0, -0.03, 0.74]], 0.034, 0.001, 5, 5), S.claw);
  for (const [x, y, z, r] of [[0.093, -0.235, 0.955, 0.024], [0.066, -0.255, 1.02, 0.017], [0.118, -0.225, 0.88, 0.017]] as const) {
    b.add('head', sphere(r, 7), S.eye, { at: [x, y, z] }, true);
  }
  b.add('jaw', horn([[0.06, -0.32, 0.86], [0.13, -0.37, 0.98], [0.08, -0.38, 1.1], [0.02, -0.35, 1.15]], 0.03, 0.001, 6, 8), S.bone, {}, true);
  b.add('jaw', horn([[0, -0.32, 0.84], [0, -0.365, 0.94], [0, -0.35, 1.05]], 0.05, 0.014, 6, 5), S.fleshDark);

  // Dangling grasping legs
  LEGS.forEach(([x, z, length, lean], i) => {
    for (const side of [0, 1]) {
      const m = side ? -1 : 1;
      const [upper, lower] = LEG_NAMES[i * 2 + side];
      const hip: Vec3 = [x * m, -0.24, z];
      const knee: Vec3 = [(x + 0.17) * m, -0.24 - length * 0.42, z + lean * 0.7];
      const toe: Vec3 = [(x - 0.02) * m, -0.24 - length, z + lean * 1.5 + 0.06];
      b.part(upper, hip, 'body').part(lower, knee, upper);
      b.add(upper, horn([hip, [(x + 0.13) * m, -0.24 - length * 0.12, z + lean * 0.3], knee], 0.07, 0.034, 7, 8, 0.01), S.flesh);
      b.add(upper, horn([[(x + 0.1) * m, -0.2 - length * 0.06, z + lean * 0.2], [(x + 0.18) * m, -0.24 - length * 0.22, z + lean * 0.5], [knee[0] + 0.02 * m, knee[1], knee[2]]], 0.046, 0.022, 6, 6), S.chitin);
      b.add(lower, horn([[knee[0] + 0.015 * m, knee[1] + 0.03, knee[2]], [(x + 0.13) * m, -0.24 - length * 0.74, z + lean * 1.2], toe], 0.038, 0.002, 7, 9, 0.006), S.claw);
      b.add(lower, horn([[(x + 0.15) * m, -0.24 - length * 0.62, z + lean], [(x + 0.06) * m, -0.24 - length * 0.76, z + lean + 0.08], [(x + 0.0) * m, -0.24 - length * 0.76, z + lean + 0.14]], 0.02, 0.001, 5, 5), S.bone);
    }
  });

  // Trailing feelers and steering fins at the stern
  FEELERS.forEach((names, side) => {
    const m = side ? -1 : 1;
    b.tentacle({
      names, parent: 'body', joints: [0, 1, 2],
      points: [[0.14 * m, -0.14, -0.62], [0.2 * m, -0.24, -0.86], [0.26 * m, -0.42, -1.02], [0.24 * m, -0.6, -1.0]],
      tube: {
        steps: 18, around: 7,
        radius: (t) => (0.065 * (1 - t) + 0.008) * (1 + 0.18 * (1 - segment(t, 9))),
        paint: (t, a) => (t > 0.85 ? S.claw : a < 1.2 ? S.chitin : S.flesh),
      },
    });
  });
  const fin = (s: number, v: number): Vec3 => {
    const p = mixPoint(mixPoint([0.46, 0.08, -0.3], [0.32, 0.06, -0.78], v), mixPoint([0.98, 0.16, -0.62], [0.62, 0.08, -1.12], v), s * (1 - 0.18 * Math.abs(Math.sin(v * Math.PI * 2))));
    return [p[0], p[1] + Math.sin(s * 2.6) * 0.06, p[2]];
  };
  const web = membrane(fin, 6, 8, webPaint(4, 0.6), 0.016);
  b.addSculpt('finL', web).addSculpt('finR', web, { scale: [-1, 1, 1] });
  for (const v of [0, 0.5, 1]) {
    const ray = horn([fin(0, v), fin(0.5, v), fin(1.06, v)], 0.036, 0.002, 6, 6);
    b.add('finL', ray, v ? S.fleshDark : S.chitin).add('finR', ray, v ? S.fleshDark : S.chitin, { scale: [-1, 1, 1] });
  }

  return b.build({ height: 0.95, radius: 0.95, hover: 2.6 }, (p, s) => {
    const dying = smooth(s.death * 1.8);
    const t = s.time + s.seed * 40;
    p.body.y = Math.sin(t * 0.8) * 0.07;
    p.body.rx = 0.07 * s.move + Math.sin(t * 0.55) * 0.03;
    p.body.rz = bank(s.turn, 0.12) + Math.sin(t * 0.47) * 0.035;
    // Slow breath: swells sideways while it settles, like a lung
    const breath = Math.sin(t * 1.25);
    const gasp = Math.max(0, Math.sin(t * 1.25 * 0.5)) ** 6 * 0.03;
    p.bag.sx = 1 + breath * 0.032 + gasp - dying * 0.42;
    p.bag.sy = 1 + Math.sin(t * 1.25 + 0.7) * 0.036 - dying * 0.6;
    p.bag.sz = 1 - breath * 0.018 - dying * 0.12;
    p.neck.rx = Math.sin(t * 0.6) * 0.08 - 0.05 * s.move;
    p.head.ry = Math.sin(t * 0.43) * 0.35 * (1 - s.move * 0.6);
    p.head.rx = Math.sin(t * 0.7 + 1) * 0.08;
    p.jaw.rx = 0.05 + Math.max(0, Math.sin(t * 0.9)) * 0.22 + dying * 0.4;
    for (let i = 0; i < 6; i++) {
      const m = i % 2 ? -1 : 1;
      const upper = p[LEG_NAMES[i][0]];
      const lower = p[LEG_NAMES[i][1]];
      const phase = t * 1.1 - (i >> 1) * 0.9 + (i % 2) * 1.7;
      upper.rx = Math.sin(phase) * 0.12 + 0.3 * s.move;
      upper.rz = m * (Math.sin(phase * 0.8) * 0.07 + dying * 0.4);
      lower.rx = Math.sin(phase - 0.9) * 0.2 + 0.25 * s.move;
      lower.rz = -m * (0.1 + Math.max(0, Math.sin(phase * 0.6)) * 0.22 + dying * 0.6);
    }
    for (let k = 0; k < 2; k++) {
      for (let j = 0; j < 3; j++) {
        const joint = p[FEELERS[k][j]];
        joint.rx = Math.sin(t * 1.3 - j * 0.9 + k) * 0.18 + 0.12 * s.move;
        joint.ry = Math.cos(t * 1.0 - j * 0.9 + k * 2) * 0.16 - s.turn * 0.1;
      }
    }
    const paddle = Math.sin(t * (1.1 + s.move)) * (0.14 + 0.1 * s.move);
    p.finL.rz = paddle; p.finR.rz = -paddle;
    p.finL.rx = Math.cos(t * (1.1 + s.move)) * 0.12; p.finR.rx = p.finL.rx;
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.1;
      p.body.rx += s.death * 0.35;
      p.body.rz += Math.sin(s.death * 9) * 0.2 + s.death * 0.6;
      p.body.ry = s.death * 1.2;
    }
  });
}
