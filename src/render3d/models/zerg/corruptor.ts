import {
  ball, blendAll, carve, clamp01, ellipsoid, limb, mirrorX, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Sculpt, type Vec3,
} from '../../kit';
import { blow, coil, recoil } from '../../kit/anim';
import { along, bank, FlyerBuilder, mixSurface, onSurface, segment, tube } from './flyerKit';
import { blade, bump, grain, HIDE, hornPaint, patch, pulse, relief, sac, sacPaint, settle, spike, step } from './flyerParts';

/** The brain dome looks up and ahead along `AXIS`; the shell collar and its crown of horns stand around it. */
const AXIS: Vec3 = [0, 0.8, 0.6];
const REAR: Vec3 = [0, 0.6, -0.8];
const MIDDLE: Vec3 = [0, 0.03, -0.08];
const HORNS = 9;
const HORN_STEP = 0.5;
const COLLAR = 2.35;

/** Point at angle `a` round the crown (0 = top rear), `r` out from the axis and `h` along it. */
function crown(a: number, r: number, h: number): Vec3 {
  const c = Math.cos(a) * r;
  return [MIDDLE[0] + Math.sin(a) * r, MIDDLE[1] + REAR[1] * c + AXIS[1] * h, MIDDLE[2] + REAR[2] * c + AXIS[2] * h];
}

const ARMS = [['armL0', 'clawL0'], ['armR0', 'clawR0'], ['armL1', 'clawL1'], ['armR1', 'clawR1']] as const;
const TRAIL = [0, 1, 2, 3, 4].map((i) => [0, 1, 2].map((j) => `trail${i}${j}`));

/** Side each tentacle belongs to; the middle one drifts free. */
const SIDE = [1, -1, 1, -1, 0.25] as const;
/** Tiles covered by one swimming stroke. */
const STROKE = 3.6;
/** Bend of root, middle and tip of a tentacle: feeling about, folded back, whipped ahead. */
const REACH = [0.42, 0.5, 0.3] as const;
const FOLD = [0.42, 0.34, 0.3] as const;
const WHIP = [1.05, 0.8, 0.55] as const;

/** Floating brain in a horned shell: scythe arms and beak ahead, smooth tentacles behind. */
export function corruptor(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('dome', [0, 0.08, -0.02], 'body')
    .part('shell', [0, 0.02, -0.1], 'body')
    .part('mawL', [0.07, -0.08, 0.5], 'body')
    .part('mawR', [-0.07, -0.08, 0.5], 'body')
    .part('jaw', [0, -0.17, 0.46], 'body');

  // Wrinkled flesh: hull, neck, blunt head and four arm sockets
  const sockets: ReadonlyArray<readonly [number, number, number]> = [[0.2, 0.01, 0.2], [0.17, -0.14, 0.14]];
  const throat = ellipsoid(0, -0.13, 0.62, 0.07, 0.045, 0.14);
  const flesh = carve(0.03, blendAll(0.09,
    ellipsoid(0, -0.05, -0.14, 0.27, 0.2, 0.31),
    limb([0, -0.02, 0.1], [0, -0.08, 0.4], 0.2, 0.15),
    ellipsoid(0, -0.09, 0.45, 0.15, 0.115, 0.17),
    mirrorX(limb([0.08, -0.01, 0.5], [0.15, 0.03, 0.3], 0.05, 0.07)),
    mirrorX(limb([0.12, -0.02, 0.12], sockets[0], 0.1, 0.075)),
    mirrorX(limb([0.1, -0.1, 0.1], sockets[1], 0.1, 0.07)),
    ball(0, -0.03, -0.4, 0.13)), throat);
  const wrinkled = relief(flesh, (x, y, z) => {
    const ax = Math.abs(x);
    const d0 = Math.hypot(ax - sockets[0][0] - 0.04, y - sockets[0][1], z - sockets[0][2]);
    const d1 = Math.hypot(ax - sockets[1][0] - 0.04, y - sockets[1][1], z - sockets[1][2]);
    const d = Math.min(d0, d1);
    const folds = Math.sin(d * 74) * 0.007 * clamp01(1.5 - d * 6);
    const neck = z > 0.2 ? Math.sin(z * 58 + Math.abs(x) * 14) * 0.006 : 0;
    return folds + neck + noise3(x * 13, y * 13, z * 13) * 0.009;
  });
  b.addSculpt('body', sculpt(wrinkled, {
    min: [-0.36, -0.34, -0.58], max: [0.36, 0.3, 0.68], cell: 0.036, occlusion: 0,
    paint: (x, y, z) => {
      if (throat(x, y, z) < 0.012) return mixSurface(tint(HIDE.skinDeep, 0x5a1420, { rough: 0.2 }), tint(HIDE.skin, 0xff5a2a, { glow: 0.7 }), (0.6 - z) * 12);
      const n = noise3(x * 9, y * 9, z * 9) * 0.4;
      return y > -0.06 ? mixSurface(HIDE.skin, HIDE.skinDeep, 0.35 + n + (z > 0.3 ? -0.2 : 0.2)) : mixSurface(HIDE.skin, HIDE.skinPale, (-0.06 - y) * 4 + n);
    },
  }));

  // Brain dome: swollen lobes with dark seams, all in the owner's colour
  const lobes = blendAll(0.028,
    ellipsoid(0.045, 0.195, -0.06, 0.19, 0.15, 0.175), ellipsoid(-0.15, 0.155, -0.08, 0.12, 0.12, 0.135),
    ellipsoid(0.125, 0.12, 0.12, 0.115, 0.105, 0.105), ellipsoid(-0.08, 0.15, 0.1, 0.145, 0.12, 0.13),
    ellipsoid(0.23, 0.07, 0.0, 0.085, 0.09, 0.115), ellipsoid(-0.24, 0.06, 0.03, 0.075, 0.09, 0.1));
  // Folded like a brain: the seams between the coils stay dark, the crowns are stretched thin
  const coils = (x: number, y: number, z: number): number => Math.abs(noise3(x * 8 + 3, y * 8, z * 8 + 1) + noise3(x * 15, y * 15, z * 15) * 0.25);
  b.addSculpt('dome', sculpt(relief(lobes, (x, y, z) => Math.min(0.4, coils(x, y, z)) * 0.055 - 0.012), {
    min: [-0.34, 0.0, -0.28], max: [0.34, 0.38, 0.32], cell: 0.032, occlusion: 0.08,
    paint: (x, y, z, nx, ny, nz) => {
      const crease = clamp01((lobes(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) - 0.02) * 40);
      const light = 0.34 + 0.5 * Math.max(0, ny * 0.75 + nz * 0.45) ** 1.7;
      return sacPaint(light * (0.25 + 0.75 * crease) * (0.3 + 1.0 * clamp01(coils(x, y, z) * 4.5)));
    },
  }));
  // Smaller sacs swell out under the hull
  for (const [at, r] of [[[0.14, -0.2, -0.13], [0.115, 0.1, 0.13]], [[0.075, -0.22, 0.06], [0.08, 0.07, 0.085]], [[0.1, -0.16, -0.31], [0.08, 0.08, 0.09]]] as const) {
    b.addSculpt('dome', sac(r, r[0] * 9, 11), { at, rot: [Math.PI * 0.8, 0.5, 0] }, { mirror: true });
  }

  // Collar: gnarled shell lip that grips the dome and gathers into a knuckle under each horn
  const knuckle = (a: number): number => {
    const d = a / HORN_STEP - Math.round(a / HORN_STEP);
    return Math.cos(Math.PI * d) ** 2;
  };
  const collar = patch({
    grid: [82, 9], thickness: 0.03, out: [0, 0, -1], rim: HIDE.shellRim,
    point: (u, v) => {
      const a = (u * 2 - 1) * COLLAR;
      const k = knuckle(a);
      const thin = 1 - step(1.85, COLLAR, Math.abs(a)) * 0.45;
      const grooves = grain(a * 10, v * 1.3) * 0.017 * Math.sin(Math.min(1, v * 1.4 + 0.1) * Math.PI);
      const r = 0.225 + 0.135 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.72) + k * (0.105 * bump(v, 0.4, 0.2) - 0.085 * bump(v, 0, 0.16)) + grooves;
      const h = 0.15 + 0.045 * k * k * bump(v, 0, 0.2) + 0.03 * bump(v, 0.14, 0.1) - 0.36 * v ** 1.35 * thin;
      return crown(a, r * (0.86 + 0.14 * thin), h - (1 - thin) * 0.08);
    },
    paint: (u, v) => {
      const a = (u * 2 - 1) * COLLAR;
      const k = knuckle(a);
      const strands = grain(a * 10, v * 1.3);
      const base = mixSurface(HIDE.shellDeep, HIDE.shell, 0.45 + k * 0.6 + strands * 1.1 - step(0.62, 1, v) * 0.7);
      const worn = mixSurface(base, HIDE.shellRim, k * bump(v, 0.36, 0.16) * 0.55 + (v < 0.1 ? 0.45 : 0) + strands * 0.5);
      return mixSurface(worn, HIDE.skinDeep, (1 - k) * bump(v, 0.42, 0.2) * 0.6 - strands * 0.6);
    },
  });
  b.addSculpt('shell', collar);
  for (let i = 0; i < HORNS; i++) {
    const a = (i - (HORNS - 1) / 2) * HORN_STEP;
    const far = Math.abs(a) / 2;
    const size = (1 - 0.45 * far ** 1.6) * (i % 2 ? 0.92 : 1.04);
    const lean = a + Math.sign(a) * 0.1 * far;
    b.addSculpt('shell', spike([
      crown(a, 0.31, 0.03), crown(a, 0.42, 0.03), crown(lean, 0.43 + 0.12 * size, 0.022), crown(lean, 0.43 + 0.25 * size, 0.09 * size),
    ], 0.056 * (0.55 + 0.45 * size), { around: 8, steps: 10, rings: 3 }));
    if (i < HORNS - 1) {
      // Thorn in the groove between two knuckles
      const g = a + HORN_STEP / 2;
      b.addSculpt('shell', spike([crown(g, 0.31, -0.04), crown(g, 0.4, -0.07), crown(g, 0.45, -0.05)], 0.022, { around: 5, steps: 4 }));
    }
  }

  // Beak: two halves that shear past a lower blade, rows of small teeth and ember eyes
  for (const [name, m] of [['mawL', 1], ['mawR', -1]] as const) {
    const line: Vec3[] = [[0.105 * m, -0.05, 0.44], [0.12 * m, -0.05, 0.58], [0.085 * m, -0.085, 0.75], [0.012 * m, -0.16, 0.89]];
    b.addSculpt(name, blade({
      spine: line, edge: [-0.6 * m, -0.8, 0.1],
      back: (t) => 0.062 * (1 - t) ** 0.7, front: (t) => (0.07 + 0.016 * Math.max(0, Math.sin(t * 16))) * (1 - t) ** 0.6, thick: (t) => 0.046 * (1 - t) ** 0.6 + 0.001, steps: 18,
    }));
    b.addSculpt(name, spike([[0.13 * m, 0.0, 0.44], [0.15 * m, 0.035, 0.53], [0.13 * m, 0.055, 0.64]], 0.034, { steps: 7 }));
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = along(line, 0.34 + i * 0.13);
      const root = 0.042 - i * 0.007;
      b.addSculpt(name, spike([[x - 0.6 * m * root, y - 0.8 * root, z], [x - 0.75 * m * (root + 0.022), y - 0.8 * root - 0.055 + i * 0.006, z + 0.012]], 0.016, { around: 5, steps: 2, paint: () => HIDE.hornTip }));
    }
  }
  b.addSculpt('jaw', blade({
    spine: [[0, -0.18, 0.42], [0, -0.215, 0.56], [0, -0.21, 0.69], [0, -0.165, 0.79]], edge: [0, 1, 0],
    back: (t) => 0.045 * (1 - t) ** 0.8, front: (t) => 0.035 * (1 - t), thick: (t) => 0.1 * (1 - t) ** 0.7 + 0.001, steps: 12,
  }));
  for (let i = 0; i < 3; i++) {
    b.addSculpt('jaw', spike([[0.055 - i * 0.012, -0.2, 0.53 + i * 0.05], [0.06 - i * 0.012, -0.135, 0.545 + i * 0.05]], 0.012, { around: 5, steps: 2, paint: () => HIDE.hornTip }), {}, { mirror: true });
  }
  for (const [x, y, z, r] of [[1, 0.42, 0.53, 0.021], [1, 0.12, 0.49, 0.016], [1, 0.5, 0.46, 0.015]] as const) {
    b.add('body', sphere(r, 8), tint(S.eye, 0xffa52e, { glow: 1.1 }), { at: onSurface(flesh, [0, -0.07, z], [x, y, 0.2], -r * 0.25) }, true);
  }
  // Overlapping brow plates over the neck and snout
  for (let i = 0; i < 4; i++) {
    const z = 0.55 - i * 0.095;
    const w = 0.105 + i * 0.022;
    b.addSculpt('body', patch({
      grid: [14, 4], thickness: 0.018, out: [0, 1, 0],
      point: (u, v) => {
        const x = u * 2 - 1;
        const at = z + 0.07 * (1 - Math.abs(x) ** 1.3) * (1 - v) - v * 0.13 - 0.02 * Math.abs(x);
        const ridge = 0.016 * bump(x, 0, 0.16) + 0.01 * bump(Math.abs(x), 0.6, 0.14);
        return onSurface(flesh, [0, -0.08, at], [x * w * 1.1, 0.13, 0], 0.008 + ridge * (0.4 + 0.6 * v) + 0.016 * (1 - v));
      },
      paint: (u, v) => {
        const x = Math.abs(u * 2 - 1);
        const plate = mixSurface(HIDE.shellTeam, HIDE.shell, (x - 0.3) * 3.4 + grain(u * 14, v) * 0.6);
        return mixSurface(mixSurface(plate, HIDE.shellDeep, (v - 0.55) * 1.8), HIDE.shellRim, v < 0.1 ? 0.7 : bump(x, 0, 0.1) * 0.4);
      },
    }));
  }
  // Ringed spurs beside the head
  b.addSculpt('body', tube([[0.13, -0.03, 0.36], [0.2, 0.0, 0.45], [0.225, -0.02, 0.56], [0.2, -0.06, 0.66]], {
    steps: 20, around: 8,
    radius: (t) => 0.046 * (1 - t) ** 0.6 * (0.82 + 0.3 * (1 - segment(t, 7))),
    paint: (t) => mixSurface(HIDE.shellDeep, hornPaint(0.25 + t * 0.7), 1.2 - segment(t, 7) * 0.9),
  }), {}, { mirror: true });

  // Scythe arms: a string of armoured knuckles, then a stepped blade
  const cuffs = 3;
  const forearm = (points: ReadonlyArray<Vec3>, r: number): Sculpt => tube(points, {
    steps: 24, around: 9, wide: 0.88,
    // Each cuff swells quickly, flares to its rim and drops to the sinew below; the back carries a ridge
    radius: (t, a) => {
      const f = segment(t, cuffs);
      const cuff = 0.8 + 0.2 * step(0, 0.35, f) + 0.2 * f * f - 0.36 * step(0.9, 1, f);
      return r * cuff * (1 - 0.12 * t) * (a < 0.4 ? 1.26 : a < 1 ? 1.02 : a > 2.2 ? 0.86 : 1);
    },
    paint: (t, a) => {
      const f = segment(t, cuffs);
      if (f > 0.95 || f < 0.04) return HIDE.skinDeep;
      if (a > 2.3) return HIDE.skin;
      return mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, 0.4 + f), HIDE.shellRim, (f - 0.55) * 2 + (a < 0.4 ? 0.35 : 0) + grain(a * 4, t * 8) * 0.5);
    },
  });
  const claw = (spine: ReadonlyArray<Vec3>, edge: Vec3, w: number): Sculpt => {
    const stepped = (t: number): number => 1 + 0.2 * (1 - segment(Math.min(0.999, t * 1.25), 4)) * (t < 0.8 ? 1 : 0);
    return blade({
      spine, edge, steps: 24,
      back: (t) => w * (0.55 + 0.5 * bump(t, 0.1, 0.14)) * (1 - t) ** 0.75 * stepped(t),
      front: (t) => w * (0.5 + 1.1 * step(0, 0.16, t)) * (1 - t) ** 0.8,
      thick: (t) => w * 0.55 * (1 - t) ** 0.6 * stepped(t) + 0.001,
      paint: (t, k) => {
        const f = segment(Math.min(0.999, t * 1.25), 4);
        const body = mixSurface(HIDE.shell, HIDE.shellRim, t * 0.9 - 0.25 + noise3(k * 6, t * 4, 1) * 0.3 + (0.35 - f) * (t < 0.8 ? 1 : 0));
        return mixSurface(body, HIDE.hornTip, Math.max(t * 1.6 - 0.75, k > 0.9 ? 0.9 : k > 0.3 ? 0.18 : 0));
      },
    });
  };
  const limbs = [
    { arm: [[0.19, 0.02, 0.2], [0.29, 0.12, 0.23], [0.37, 0.13, 0.33], [0.395, 0.07, 0.45]] as Vec3[], claw: [[0.395, 0.075, 0.44], [0.42, 0.045, 0.57], [0.375, -0.02, 0.73], [0.23, -0.08, 0.87]] as Vec3[], edge: [-0.8, -0.6, 0] as Vec3, r: 0.058, w: 0.08 },
    { arm: [[0.17, -0.14, 0.14], [0.31, -0.18, 0.13], [0.42, -0.23, 0.2], [0.46, -0.29, 0.33]] as Vec3[], claw: [[0.46, -0.285, 0.32], [0.495, -0.32, 0.45], [0.445, -0.36, 0.61], [0.28, -0.37, 0.75]] as Vec3[], edge: [-0.85, -0.5, 0] as Vec3, r: 0.06, w: 0.084 },
  ];
  limbs.forEach((l, i) => {
    const arm = forearm(l.arm, l.r);
    const scythe = claw(l.claw, l.edge, l.w);
    // Spurs along the outside of the forearm
    const spurs = [0.3, 0.62].map((t) => {
      const q = along(l.arm, t);
      return spike([[q[0], q[1] + 0.02, q[2]], [q[0] + 0.05, q[1] + 0.065, q[2] - 0.02], [q[0] + 0.07, q[1] + 0.085, q[2] - 0.065]], 0.022, { around: 5, steps: 5 });
    });
    const heel = spike([l.claw[0], [l.claw[0][0] + 0.03, l.claw[0][1] + 0.04, l.claw[0][2] - 0.06], [l.claw[0][0] + 0.05, l.claw[0][1] + 0.05, l.claw[0][2] - 0.13]], 0.032, { steps: 6 });
    for (const side of [0, 1]) {
      const m = side ? -1 : 1;
      const [upper, hand] = ARMS[i * 2 + side];
      const place = side ? { scale: [-1, 1, 1] as Vec3 } : {};
      b.part(upper, [l.arm[0][0] * m, l.arm[0][1], l.arm[0][2]], 'body').part(hand, [l.arm[3][0] * m, l.arm[3][1], l.arm[3][2]], upper);
      for (const spur of spurs) b.addSculpt(upper, spur, place);
      b.addSculpt(upper, arm, place).addSculpt(hand, scythe, place).addSculpt(hand, heel, place);
    }
  });

  // Tentacles: smooth, wet and heavy, curling at the ends
  const roots: ReadonlyArray<readonly [number, number, number, number, number]> = [
    // x, y, splay, length, radius
    [0.14, 0.03, 0.22, 1, 0.075], [-0.14, 0.03, -0.22, 0.95, 0.075], [0.15, -0.13, 0.1, 0.84, 0.066], [-0.15, -0.13, -0.1, 0.9, 0.066], [0, -0.05, 0.03, 1.1, 0.08],
  ];
  roots.forEach(([x, y, splay, long, r], i) => {
    const curl = i % 2 ? -1 : 1;
    b.tentacle({
      names: TRAIL[i], parent: 'body', joints: [0, 1, 3],
      points: [
        [x, y, -0.3], [x + splay * 0.5, y + 0.05, -0.3 - 0.2 * long], [x + splay, y + 0.03, -0.3 - 0.4 * long], [x + splay * 1.15, y - 0.06, -0.3 - 0.58 * long],
        [x + splay * 0.9 + curl * 0.03, y - 0.07, -0.3 - 0.73 * long], [x + splay * 0.7 + curl * 0.1, y + 0.02, -0.3 - 0.78 * long], [x + splay * 0.75 + curl * 0.13, y + 0.07, -0.3 - 0.7 * long],
      ],
      tube: {
        steps: 28, around: 8,
        radius: (t, a) => (r * (1 - t) ** 0.62 + 0.007) * (1 + 0.1 * bump(segment(t, 8), 0, 0.14) + (a < 0.7 ? 0.08 * (1 - t) : 0)),
        paint: (t, a) => {
          const ring = bump(segment(t, 8), 0, 0.12);
          return mixSurface(mixSurface(HIDE.slick, HIDE.slickPale, (a - 1.9) * 0.9), HIDE.slickPale, ring * 0.3 + t * 0.3);
        },
      },
    });
  });

  return b.build({ height: 0.6, radius: 0.72, hover: 2.6, muzzles: [{ part: 'body', at: [0, -0.13, 0.74] }] }, (p, s) => {
    const dying = smooth(s.death * 1.5);
    const alive = 1 - dying;
    const t = s.time + s.seed * 30;
    const calm = (1 - s.move) * (1 - s.combat) * alive;
    const draw = coil(s, 0.3) * alive;
    const spit = blow(s, 0.42) * alive;
    const back = recoil(s, 0.3) * s.combat * alive;
    // Swims like a squid: a hard squeeze throws it ahead, then it opens again and glides
    const beat = s.stride / STROKE + t * 0.42;
    const squeeze = pulse(beat) * alive;
    const thrust = pulse(beat - 0.13) * alive;
    const drift = settle(s.move);
    p.body.z = (thrust - 0.45) * (0.05 + 0.15 * s.move) - draw * 0.13 + spit * 0.1 - back * 0.13 + drift * 0.22;
    p.body.y = thrust * 0.05 - squeeze * 0.02 + Math.sin(t * 0.8) * 0.025 + draw * 0.05;
    p.body.rx = 0.12 * s.move + (0.5 - thrust) * 0.09 - drift * 0.34 - draw * 0.24 + spit * 0.2 - back * 0.1;
    p.body.rz = bank(s.turn, 0.2) + Math.sin(t * 0.7) * 0.04;
    p.body.ry = s.turn * 0.05;
    // The dome is the bellows: it slims while it squeezes and swells before a shot
    const girth = 1.07 - squeeze * 0.075 + draw * 0.07 - spit * 0.09;
    p.dome.sx = girth; p.dome.sz = girth; p.dome.sy = 1.05 + squeeze * 0.08 + draw * 0.06 - spit * 0.1;
    p.shell.rx = (squeeze - 0.4) * 0.05 + draw * 0.06 - spit * 0.07;
    const gape = 0.03 + squeeze * 0.05 + draw * 0.06 + spit * 0.34;
    p.mawL.ry = gape; p.mawR.ry = -gape;
    p.mawL.rx = p.mawR.rx = -gape * 0.35;
    p.jaw.rx = gape * 1.4;
    // Scythes fold in on the stroke; before a shot they spread, then clap past the beak
    for (let i = 0; i < 4; i++) {
      const m = i % 2 ? -1 : 1;
      const low = i > 1 ? 1 : 0;
      const late = pulse(beat - 0.2 - low * 0.08) * alive;
      const knead = Math.sin(t * 1.3 + low * 1.7 + (i % 2) * 2.3) * calm;
      const arm = p[ARMS[i][0]];
      const hand = p[ARMS[i][1]];
      arm.rx = (0.1 + late * 0.2) * s.move + knead * 0.08 - drift * 0.4 - draw * 0.22 + spit * 0.1 + dying * 0.3;
      arm.ry = m * ((0.12 - late * 0.3) * (0.35 + 0.65 * s.move) + draw * 0.34 - spit * 0.24 - dying * 0.35) + s.turn * 0.05;
      arm.rz = m * (Math.sin(t * 0.9 + i) * 0.05 * calm + draw * 0.12 - dying * 0.6);
      hand.ry = m * (0.05 - late * 0.22 * s.move + Math.sin(t * 1.3 - 1 + i * 1.9) * 0.14 * calm + draw * 0.3 - spit * 0.42 + dying * 0.4);
      hand.rx = late * 0.14 * s.move + Math.sin(t * 1.1 - 1.3 + i) * 0.1 * calm - drift * 0.3 + dying * 0.5;
    }
    for (let i = 0; i < 5; i++) {
      const names = TRAIL[i];
      const side = SIDE[i];
      const under = i === 2 || i === 3 ? 1 : 0;
      // One tentacle after the other reaches out, feels about and taps with its tip
      const turn = t / 2.6 + i * 0.41;
      const probe = Math.floor(turn) % 5 === i ? smooth((turn - Math.floor(turn)) * 5) * smooth((1 - turn + Math.floor(turn)) * 4) * calm : 0;
      for (let j = 0; j < 3; j++) {
        const joint = p[names[j]];
        // The squeeze runs down every tentacle: gathered at the root first, at the tip last
        const wave = pulse(beat - 0.1 - j * 0.15);
        const open = (1 - wave) * (0.32 + j * 0.08) - 0.12;
        const roam = Math.sin(t * (0.9 + i * 0.13) - j * 1.2 + i * 2.1) * (0.07 + j * 0.09) * (1 - 0.65 * s.move) * alive;
        joint.ry = -side * open * alive + roam - s.turn * (0.07 + j * 0.06) - side * probe * REACH[j] + dying * side * 0.12;
        joint.rx = (under ? -open * 0.8 : open * 0.55) * alive + Math.sin(t * (1.1 + i * 0.09) - j * 1.1 + i) * (0.05 + j * 0.05) * (1 - 0.5 * s.move) * alive
          - 0.07 * (1 - s.move) - settle(s.move, j * 0.09) * (0.45 + j * 0.2) + probe * (j === 2 ? 0.35 + Math.sin(t * 9) * 0.25 : -0.12)
          // Folded up along the back, whipped down and ahead under the body, tip last to come home
          + draw * FOLD[j] - blow(s, 0.3 + j * 0.16) * alive * WHIP[j]
          + dying * (0.32 + Math.sin(t * 9 + i * 2 + j) * 0.12) * (1 - smooth((s.death - 0.8) * 5) * 1.5);
      }
    }
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.25;
      p.body.rx += s.death * 1.1;
      p.body.rz += s.death * 1.7;
      // The dome bursts and goes slack
      p.dome.sy *= 1 - dying * 0.45; p.dome.sx *= 1 + dying * 0.08; p.dome.sz *= 1 + dying * 0.08;
    }
  });
}
