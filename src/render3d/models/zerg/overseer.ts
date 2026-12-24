import {
  ball, blendAll, clamp01, Detail, displace, ellipsoid, horn, limb, mirrorX, noise3, ridges, ring, S, sculpt, smooth, sphere, tint,
  type Model, type Vec3,
} from '../../kit';
import { bank, eyeball, FlyerBuilder, membrane, mixPoint, mixSurface, onSurface, segment, SKIN, webPaint } from './flyerKit';

const SOCKET = tint(S.chitin, 0x1d1118, { rough: 0.25, detail: Detail.None });
const STALKS = ['stalkFL', 'stalkFR', 'stalkBL', 'stalkBR'] as const;
const TRAILS = [['trailL0', 'trailL1', 'trailL2'], ['trailR0', 'trailR1', 'trailR2'], ['trailM0', 'trailM1', 'trailM2']] as const;

/** Swift watcher: a streamlined gas hull behind one huge compound eye, with listening stalks. */
export function overseer(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('eyes', [0, -0.02, 0.48], 'body')
    .part('finL', [0.38, 0.06, 0.0], 'body')
    .part('finR', [-0.38, 0.06, 0.0], 'body')
    .part('clawL', [0.2, -0.22, 0.24], 'body')
    .part('clawR', [-0.2, -0.22, 0.24], 'body');

  const hull = blendAll(0.12,
    ellipsoid(0, 0.12, 0.02, 0.4, 0.34, 0.56),
    ellipsoid(0, 0.06, -0.46, 0.24, 0.22, 0.44),
    mirrorX(ellipsoid(0.24, 0.02, 0.06, 0.26, 0.24, 0.4)),
    mirrorX(ellipsoid(0.17, -0.02, -0.4, 0.17, 0.16, 0.26)),
    ellipsoid(0, -0.1, 0.16, 0.24, 0.18, 0.4));
  const cover = (x: number, y: number, z: number): number => clamp01((0.24 + z * 0.1 + Math.max(0, 0.2 - Math.abs(z)) * 0.3 - Math.abs(x)) * 18) * clamp01((y - 0.12) * 10);
  const hullSkin = displace(hull, (x, y, z) => {
    const c = cover(x, y, z);
    return c * (0.03 + ridges(2, 4.5, 0.055)(x, y, z)) + (1 - c) * noise3(x * 9, y * 9, z * 9) * 0.014;
  });
  b.addSculpt('body', sculpt(hullSkin, {
    min: [-0.58, -0.36, -0.98], max: [0.58, 0.6, 0.66], cell: 0.047, occlusion: 0.15,
    paint: (x, y, z, _nx, ny) => {
      if (cover(x, y, z) > 0.4) {
        const f = segment(z + 5, 4.5);
        return Math.abs(x) < 0.05 ? S.chitin : f < 0.2 ? SKIN.teamEdge : f > 0.88 ? SKIN.shellDark : S.chitinTeam;
      }
      const vein = clamp01(1 - Math.abs(noise3(x * 4.5 + 3, y * 4.5, z * 4.5)) * 8);
      return mixSurface(mixSurface(tint(S.flesh, 0xa0564a), SKIN.sac, clamp01(0.5 - ny * 0.7)), S.fleshDark, vein * 0.9 + clamp01((y - 0.22) * 5) * 0.6);
    },
  }));
  for (let i = 0; i < 6; i++) {
    const z = 0.4 - i * 0.22;
    const [, top] = onSurface(hullSkin, [0, 0.08, z], [0, 1, 0]);
    b.add('body', horn([[0, top - 0.02, z], [0, top + 0.09, z - 0.05], [0, top + 0.12 + 0.03 * Math.sin(i), z - 0.2]], 0.034, 0.001, 5, 5), S.claw);
  }

  // Compound eye cluster held in a shell cowl
  const cowl = blendAll(0.06,
    ellipsoid(0, 0.02, 0.52, 0.29, 0.25, 0.17),
    mirrorX(limb([0.2, 0.18, 0.5], [0.34, 0.24, 0.34], 0.08, 0.04)),
    limb([0, 0.22, 0.52], [0, 0.32, 0.36], 0.08, 0.05),
    mirrorX(limb([0.15, -0.16, 0.5], [0.2, -0.24, 0.34], 0.07, 0.04)));
  b.addSculpt('eyes', sculpt(displace(cowl, (x, y, z) => noise3(x * 14, y * 14, z * 14) * 0.01), {
    min: [-0.42, -0.32, 0.26], max: [0.42, 0.42, 0.74], cell: 0.04,
    paint: (_x, y, z) => (z > 0.6 ? S.fleshDark : y > 0.06 ? S.chitinTeam : S.chitin),
  }));
  const eye = (x: number, y: number, z: number, r: number, mirrored: boolean): void => {
    // Aim each lens outward from the middle of the cluster
    const yaw = Math.atan2(x, 0.34);
    const pitch = -Math.atan2(y - 0.02, 0.4);
    const ball = eyeball(r, 0xff9a1e, r > 0.1 ? 14 : 9, r > 0.1 ? 22 : 14);
    const rim = ring(r * 0.98, r * 0.24, 14, 5).rotateX(Math.PI / 2);
    b.addSculpt('eyes', ball, { at: [x, y, z], rot: [pitch, yaw, 0] }, { mirror: mirrored || undefined });
    b.add('eyes', rim, SOCKET, { at: [x, y, z], rot: [pitch, yaw, 0] }, mirrored || undefined);
  };
  eye(0, 0.03, 0.66, 0.125, false);
  eye(0.165, 0.09, 0.615, 0.072, true);
  eye(0.16, -0.065, 0.615, 0.062, true);
  eye(0.075, 0.185, 0.61, 0.05, true);
  eye(0.06, -0.14, 0.62, 0.042, true);
  eye(0.25, 0.01, 0.545, 0.044, true);
  eye(0.2, 0.19, 0.545, 0.036, true);
  // Cowl horns
  b.add('eyes', horn([[0.24, 0.17, 0.42], [0.42, 0.32, 0.32], [0.47, 0.4, 0.1]], 0.07, 0.001, 7, 8), S.claw, {}, true);
  b.add('eyes', horn([[0.18, -0.2, 0.46], [0.24, -0.33, 0.54], [0.16, -0.4, 0.66]], 0.036, 0.001, 6, 7), S.bone, {}, true);

  // Sensor stalks with lit bulbs
  const roots: ReadonlyArray<readonly [Vec3, Vec3, Vec3, Vec3]> = [
    [[0.16, 0.3, 0.32], [0.28, 0.5, 0.4], [0.36, 0.62, 0.6], [0.36, 0.62, 0.78]],
    [[0.24, 0.26, 0.02], [0.44, 0.46, 0.02], [0.6, 0.58, 0.1], [0.72, 0.62, 0.22]],
  ];
  STALKS.forEach((name, i) => {
    const m = i % 2 ? -1 : 1;
    const path = roots[i >> 1].map(([x, y, z]) => [x * m, y, z] as Vec3);
    b.part(name, path[0], 'body');
    b.add(name, horn(path, 0.045, 0.014, 7, 12), S.flesh);
    for (const at of [0.35, 0.62]) {
      const p = mixPoint(path[at < 0.5 ? 1 : 2], path[at < 0.5 ? 0 : 1], 0.4);
      b.add(name, ring(at < 0.5 ? 0.034 : 0.026, 0.011, 8, 4), S.chitin, { at: p, rot: [0.5, 0, -0.5 * m] });
    }
    const tip = path[3];
    b.add(name, sphere(0.04, 9), tint(S.biolume, 0xff8a24, { glow: 0.75 }), { at: tip });
    for (const [dx, dy] of [[0.05, 0.02], [-0.05, 0.02], [0, -0.05]] as const) {
      b.add(name, horn([[tip[0] + dx * 0.5, tip[1] + dy * 0.5, tip[2] - 0.05], [tip[0] + dx, tip[1] + dy, tip[2]], [tip[0] + dx * 0.4, tip[1] + dy * 0.4, tip[2] + 0.08]], 0.014, 0.001, 4, 4), S.claw);
    }
  });

  // Long swept gliding fins
  const fin = (s: number, v: number): Vec3 => {
    const p = mixPoint(mixPoint([0.34, 0.08, 0.2], [0.18, 0.04, -0.62], v), mixPoint([0.98, 0.18, -0.24], [0.42, 0.06, -1.06], v ** 0.8), s * (1 - 0.2 * Math.abs(Math.sin(v * Math.PI * 3))));
    return [p[0], p[1] + Math.sin(s * 2.4) * 0.07, p[2]];
  };
  const web = membrane(fin, 7, 12, webPaint(6, 0.8), 0.014);
  b.addSculpt('finL', web).addSculpt('finR', web, { scale: [-1, 1, 1] });
  for (const v of [0, 1 / 3, 2 / 3, 1]) {
    const ray = horn([fin(0, v), fin(0.5, v), fin(1.05, v)], v ? 0.026 : 0.042, 0.002, 6, 7);
    b.add('finL', ray, v ? S.fleshDark : S.chitinTeam).add('finR', ray, v ? S.fleshDark : S.chitinTeam, { scale: [-1, 1, 1] });
  }

  // Folded claws and trailing cords
  for (const [name, m] of [['clawL', 1], ['clawR', -1]] as const) {
    b.add(name, horn([[0.18 * m, -0.18, 0.24], [0.3 * m, -0.32, 0.2], [0.27 * m, -0.44, 0.3]], 0.05, 0.022, 7, 8), S.flesh);
    b.add(name, horn([[0.27 * m, -0.42, 0.28], [0.22 * m, -0.52, 0.42], [0.1 * m, -0.5, 0.52]], 0.028, 0.001, 6, 7), S.claw);
  }
  TRAILS.forEach((names, i) => {
    const m = i === 0 ? 1 : i === 1 ? -1 : 0;
    b.tentacle({
      names, parent: 'body', joints: [0, 1, 2],
      points: [[0.12 * m, -0.04 - (m ? 0.04 : 0), -0.7], [0.17 * m, -0.1, -0.94], [0.2 * m, -0.2, -1.16], [0.13 * m, -0.3, -1.34 + Math.abs(m) * 0.16]],
      tube: {
        steps: 18, around: 7,
        radius: (t) => (0.075 * (1 - t) ** 1.1 + 0.008) * (1 + 0.18 * (1 - segment(t, 9))),
        paint: (t, a) => (t > 0.84 ? S.claw : a < 1.2 ? (m ? S.chitin : S.chitinTeam) : S.flesh),
      },
    });
  });

  return b.build({ height: 0.75, radius: 0.9, hover: 2.6 }, (p, s) => {
    const dying = smooth(s.death * 1.6);
    const t = s.time + s.seed * 40;
    p.body.y = Math.sin(t * 1.1) * 0.06;
    p.body.rx = 0.13 * s.move + Math.sin(t * 0.7) * 0.04;
    p.body.rz = bank(s.turn, 0.18) + Math.sin(t * 0.6) * 0.05;
    const breath = Math.sin(t * 1.7) * 0.014;
    p.body.sx = 1 + breath - dying * 0.25; p.body.sy = 1 + breath - dying * 0.35;
    // The eye looks around in quick darts, then holds
    const beat = t * 0.55;
    const hold = Math.floor(beat);
    const dart = smooth((beat - hold) * 6);
    const from = Math.sin(hold * 2.4) * 0.38;
    const to = Math.sin((hold + 1) * 2.4) * 0.38;
    p.eyes.ry = (from + (to - from) * dart) * (1 - s.move * 0.6);
    p.eyes.rx = Math.sin(hold * 1.7) * 0.1 * (1 - dart) + Math.sin((hold + 1) * 1.7) * 0.1 * dart - 0.08 * s.move;
    for (let i = 0; i < 4; i++) {
      const m = i % 2 ? -1 : 1;
      const stalk = p[STALKS[i]];
      stalk.rx = Math.sin(t * 1.4 + i * 1.9) * 0.13 - 0.35 * s.move + dying * 0.8;
      stalk.rz = m * (Math.sin(t * 1.1 + i * 2.3) * 0.1 - 0.04);
      stalk.ry = Math.sin(t * 0.8 + i) * 0.14;
    }
    const paddle = Math.sin(t * (1.8 + s.move * 2)) * (0.14 + 0.1 * s.move);
    p.finL.rz = paddle + dying * 0.7; p.finR.rz = -paddle - dying * 0.7;
    p.finL.rx = Math.cos(t * (1.8 + s.move * 2)) * 0.1; p.finR.rx = p.finL.rx;
    p.clawL.rx = Math.sin(t * 1.2) * 0.12 + 0.3 * s.move; p.clawR.rx = Math.sin(t * 1.2 + 1) * 0.12 + 0.3 * s.move;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const joint = p[TRAILS[i][j]];
        joint.rx = Math.sin(t * (1.6 + s.move * 2) - j * 0.9 + i * 1.3) * 0.17;
        joint.ry = Math.cos(t * (1.3 + s.move * 2) - j * 0.9 + i * 2) * 0.15 - s.turn * 0.1;
      }
    }
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.2;
      p.body.rx += s.death * 0.7;
      p.body.rz += s.death * 1.3;
    }
  });
}
