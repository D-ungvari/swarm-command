import {
  ball, blendAll, carve, clamp01, Detail, ellipsoid, limb, mirrorX, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { blow, coil, recoil } from '../../kit/anim';
import { along, bank, chainCoord, FlyerBuilder, mixPoint, mixSurface, onSurface, segment, tube } from './flyerKit';
import { blade, bump, grain, HIDE, hornPaint, patch, pointing, profile, relief, sac, sacPaint, settle, spike, step } from './flyerParts';

const TAIL = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'] as const;
const ARMS = [['armL0', 'armL1', 'armL2', 'pinL0', 'pinL1'], ['armR0', 'armR1', 'armR2', 'pinR0', 'pinR1']] as const;
const WINGS = [['wingL0', 'wingR0'], ['wingL1', 'wingR1'], ['wingL2', 'wingR2']] as const;

/** Root of the tongue, and how far it lashes out, in tiles. */
const TONGUE: Vec3 = [0, -0.17, 0.56];
const REACH = 1.7;

/** Line of the hood from the brow, over the hump, to the waist: [y, z]. */
const crestY = (t: number): number => profile([-0.045, 0.015, 0.1, 0.18, 0.205, 0.155, 0.1], t);
const crestZ = (t: number): number => profile([0.67, 0.54, 0.4, 0.26, 0.1, -0.06, -0.22], t);

/** Dragonfly skin: the owner's colour, clear in the middle, ribbed and dark at the spar. */
function wingPaint(s: number, v: number): Surface {
  const web: Surface = { color: 0x8c5c76, metal: 0, rough: 0.5, team: 0.8, glow: 0.05, detail: Detail.Membrane };
  const dark: Surface = { color: 0x352030, metal: 0, rough: 0.45, team: 0.35, detail: Detail.Membrane };
  const pale: Surface = { color: 0xcfa2b6, metal: 0, rough: 0.46, team: 0.65, glow: 0.1, detail: Detail.Membrane };
  // Cross veins that slant toward the tip, as on an insect
  const ribs = Math.abs(((s * 10 + v * 1.2) % 1) - 0.5) > 0.38 ? 0.75 : 0;
  const clear = (1 - ribs) * Math.sin(Math.PI * clamp01(v * 0.85 + 0.12)) * Math.sin(Math.PI * clamp01(s));
  return mixSurface(mixSurface(web, pale, clear * 1.3 - 0.65), dark, Math.max(ribs * 0.7, (0.16 - v) * 5, (v - 0.94) * 8, (0.12 - s) * 6));
}

/** Same colours as a sac, but thin enough for the sun to shine through. */
const sail = (light: number): Surface => ({ ...sacPaint(light), detail: Detail.Membrane });

/** Hunched dragonfly with a hooded toothy head, two long hooked grasping arms and a stinger that glows. */
export function viper(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('neck', [0, 0.03, 0.24], 'body')
    .part('head', [0, -0.05, 0.42], 'neck')
    .part('jaw', [0, -0.13, 0.46], 'head');

  // Hunched trunk, thick at the shoulders and tucked in at the waist
  const trunk = blendAll(0.08,
    limb([0, -0.075, 0.46], [0, 0.03, 0.22], 0.095, 0.135),
    ellipsoid(0, 0.02, 0.07, 0.15, 0.155, 0.2),
    limb([0, 0.02, -0.02], [0, 0.03, -0.32], 0.125, 0.075),
    ellipsoid(0, -0.06, 0.04, 0.105, 0.11, 0.17),
    mirrorX(limb([0.07, 0.02, 0.19], [0.13, 0.025, 0.19], 0.09, 0.06)));
  const crest = (x: number, y: number, z: number): number => clamp01((y - 0.02 + z * 0.12) * 14);
  const chest = relief(trunk, (x, y, z) => {
    const ribs = (1 - crest(x, y, z)) * Math.sin(z * 44 + y * 22) * 0.007;
    return ribs + noise3(x * 15, y * 15, z * 15) * 0.008;
  });
  b.addChain(['body', 'neck'], sculpt(chest, {
    min: [-0.25, -0.22, -0.42], max: [0.25, 0.24, 0.58], cell: 0.036, occlusion: 0,
    paint: (x, y, z) => {
      const n = noise3(x * 11, y * 11, z * 11) * 0.5;
      const spots = noise3(x * 17 + 3, y * 17, z * 17) > 0.52 && y < 0.06 && y > -0.12;
      if (spots) return tint(HIDE.shellTeam, 0xb890a4, { rough: 0.2, team: 0.85 });
      return y < -0.08 ? mixSurface(HIDE.skin, HIDE.skinPale, (-0.08 - y) * 7 + n) : mixSurface(HIDE.skin, HIDE.skinDeep, 0.4 + n + crest(x, y, z) * 0.4);
    },
  }), (_x, _y, z) => chainCoord([0.24], z, 0.16));

  // Hood: shingles that climb from the brow to the hump, each with a pair of sail fins behind its rim
  const HOOD = 6;
  for (let i = 0; i < HOOD; i++) {
    const t0 = 0.13 + (i / HOOD) * 0.87;
    const w = [0.092, 0.118, 0.14, 0.15, 0.13, 0.102][i];
    const host = i < 1 ? 'head' : i < 3 ? 'neck' : 'body';
    b.addSculpt(host, patch({
      grid: [16, 4], thickness: 0.018, out: [0, 1, 0.2],
      point: (u, v) => {
        const x = u * 2 - 1;
        const ax = Math.abs(x);
        const t = t0 + (v * 1.3 - 0.1 * (1 - v)) * 0.87 / HOOD + 0.03 * ax * v;
        const lift = 0.014 + 0.03 * v * v + 0.016 * bump(x, 0, 0.16) + 0.013 * bump(ax, 0.55, 0.13) + grain(x * 8, v + i) * 0.006;
        const drop = 0.13 * ax ** 2.4 + 0.012 * bump(ax, 0.8, 0.08);
        return [x * w * (0.94 + 0.12 * v), crestY(t) + lift - drop, crestZ(t) + 0.02 * ax - (0.03 * (1 - ax) * v)];
      },
      paint: (u, v) => {
        const x = Math.abs(u * 2 - 1);
        const g = grain((u * 2 - 1) * 8, v + i);
        const base = mixSurface(HIDE.shellDeep, HIDE.shell, 0.3 + v * 0.9 + g * 0.7);
        return mixSurface(mixSurface(base, HIDE.shellTeam, bump(x, 0.28, 0.12) * (1 - v) * 1.1), HIDE.shellRim, step(0.78, 1, v) * 0.8 + bump(x, 0.55, 0.08) * 0.35 + g * 0.35);
      },
    }));
  }
  const finPaint = (t: number, k: number): Surface => {
    const spots = noise3(t * 9 + 2, k * 3.4, 6) > 0.42 && t < 0.6 ? 0.55 : 0;
    const web = sail(0.42 + t * 0.35 - Math.abs(k - 0.1) * 0.15 - spots * 0.4);
    return mixSurface(web, mixSurface(HIDE.shell, HIDE.shellRim, t), Math.max((-0.45 - k) * 4, (k - 0.72) * 4, (t - 0.88) * 7));
  };
  // Root position along the hood, height, width and outward lean
  const fins: ReadonlyArray<readonly [number, number, number, number]> = [[0.17, 0.07, 0.034, 0.05], [0.3, 0.115, 0.046, 0.055], [0.44, 0.175, 0.062, 0.062], [0.58, 0.27, 0.085, 0.066], [0.73, 0.32, 0.095, 0.058]];
  fins.forEach(([t, h, w, x], i) => {
    const y = crestY(t) - 0.035;
    const z = crestZ(t);
    const fin = blade({
      spine: [[x, y, z], [x + h * 0.12, y + h * 0.45, z - h * 0.12], [x + h * 0.2, y + h * 0.85, z - h * 0.42], [x + h * 0.2, y + h * 1.12, z - h * 0.8]], edge: [0, 0.15, 1], steps: 10,
      back: (s) => w * 0.55 * (1 - s) ** 0.5, front: (s) => w * 1.05 * (1 - s) ** 0.75 * (0.75 + 0.4 * Math.sin(Math.PI * Math.min(1, s + 0.15))), thick: (s) => w * 0.34 * (1 - s) ** 0.6 + 0.001, paint: finPaint,
    });
    // Shell spine that carries the back of the sail and stands clear at the top
    const spine = spike([[x, y, z - w * 0.55], [x + h * 0.12, y + h * 0.45, z - h * 0.12 - w * 0.52], [x + h * 0.2, y + h * 0.9, z - h * 0.45 - w * 0.4], [x + h * 0.18, y + h * 1.3, z - h * 0.95 - w * 0.2]], 0.016 + w * 0.08, { steps: 8, around: 5 });
    const host = i < 1 ? 'head' : i < 3 ? 'neck' : 'body';
    b.addSculpt(host, fin, {}, { mirror: true }).addSculpt(host, spine, {}, { mirror: true });
  });

  // Blunt head: mostly mouth
  const gullet = ellipsoid(0, -0.175, 0.66, 0.066, 0.045, 0.14);
  const skull = carve(0.02, blendAll(0.05,
    ellipsoid(0, -0.09, 0.53, 0.108, 0.085, 0.145), limb([0, -0.06, 0.4], [0, -0.09, 0.62], 0.085, 0.072),
    mirrorX(limb([0.06, -0.05, 0.6], [0.1, -0.03, 0.46], 0.03, 0.04)), mirrorX(ball(0.085, -0.13, 0.46, 0.05))), gullet);
  b.addSculpt('head', sculpt(relief(skull, (x, y, z) => noise3(x * 22, y * 22, z * 22) * 0.008 + Math.sin(z * 90) * 0.003), {
    min: [-0.17, -0.22, 0.32], max: [0.17, 0.05, 0.74], cell: 0.03, occlusion: 0,
    paint: (x, y, z) => (gullet(x, y, z) < 0.012 ? tint(HIDE.skinDeep, 0x5a1424, { rough: 0.2 })
      : mixSurface(mixSurface(HIDE.shell, HIDE.skin, (-0.06 - y) * 14), HIDE.shellDeep, 0.2 + noise3(x * 14, y * 14, z * 14) * 0.7)),
  }));
  const tooth = (t: number): Surface => mixSurface(HIDE.hornMid, HIDE.hornTip, t * 4);
  // Two crowded rows of needle teeth round the muzzle, meeting the row on the jaw
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14 - 0.5) * 2.9;
    const long = 0.05 + 0.016 * Math.abs(Math.sin(i * 2.3));
    const x = Math.sin(a) * 0.088;
    const z = 0.52 + Math.cos(a) * 0.135;
    b.addSculpt('head', spike([[x, -0.115, z], [x * 1.08, -0.115 - long * 0.5, z + 0.014], [x * 1.0, -0.115 - long, z + 0.012]], 0.0135, { around: 5, steps: 2, paint: tooth }));
    if (i % 2) b.addSculpt('head', spike([[x * 1.05, -0.09, z + 0.004], [x * 1.18, -0.12, z + 0.02], [x * 1.14, -0.145, z + 0.024]], 0.011, { around: 5, steps: 2, paint: tooth }));
    if (i > 0 && i < 14) {
      b.addSculpt('jaw', spike([[x * 0.9, -0.215, z - 0.008], [x * 1.0, -0.185, z + 0.006], [x * 0.92, -0.165 + long * 0.4, z + 0.002]], 0.0125, { around: 5, steps: 2, paint: tooth }));
    }
  }
  b.addSculpt('jaw', tube([[0, -0.15, 0.38], [0, -0.205, 0.5], [0, -0.228, 0.6], [0, -0.218, 0.68]], {
    steps: 14, around: 12, wide: (t) => 2.1 - t * 0.35,
    radius: (t) => 0.05 * (1 - Math.max(0, t - 0.8) * 3.6) * (1 + 0.1 * Math.sin(t * 40)),
    paint: (t, a) => (a < 1 ? tint(HIDE.skinDeep, 0x5a1424, { rough: 0.25 }) : mixSurface(HIDE.shell, HIDE.skin, (a - 2.2) * 1.6 + grain(a * 3, t * 5) * 0.6)),
  }));
  b.addSculpt('jaw', spike([[0.03, -0.24, 0.64], [0.05, -0.25, 0.72], [0.045, -0.205, 0.775]], 0.026, { steps: 7 }), {}, { mirror: true });
  b.addSculpt('jaw', spike([[0.075, -0.2, 0.46], [0.12, -0.23, 0.48], [0.14, -0.27, 0.42]], 0.026, { steps: 7 }), {}, { mirror: true });
  // Gnarled shell on the snout: three small plates, a keel of knobs and heavy brows over sunken eyes
  for (let i = 0; i < 3; i++) {
    const z = 0.665 - i * 0.062;
    b.addSculpt('head', patch({
      grid: [12, 3], thickness: 0.012, out: [0, 1, 0],
      point: (u, v) => {
        const x = u * 2 - 1;
        const at = z + 0.02 * (1 - v) * (1 - x * x) - v * 0.085 - 0.03 * Math.abs(x);
        return onSurface(skull, [0, -0.09, at], [x * (0.1 + i * 0.012), 0.085, 0], 0.003 + 0.013 * v + 0.012 * bump(x, 0, 0.2) + 0.008 * bump(Math.abs(x), 0.6, 0.15));
      },
      paint: (u, v) => mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, 0.3 + v + grain(u * 12, v + i) * 0.7), HIDE.shellRim, step(0.6, 1, v) * 0.7 + bump(u, 0.5, 0.06) * 0.4),
    }));
  }
  b.addSculpt('head', spike([[0.085, -0.045, 0.64], [0.108, -0.022, 0.575], [0.122, 0.0, 0.5], [0.125, 0.045, 0.42]], 0.024, { steps: 9, rings: 3 }), {}, { mirror: true });
  b.addSculpt('head', spike([[0.03, -0.045, 0.665], [0.045, -0.02, 0.695], [0.05, 0.02, 0.69]], 0.017, { steps: 5, around: 6 }), {}, { mirror: true });
  b.addSculpt('head', spike([[0.09, -0.12, 0.47], [0.13, -0.12, 0.42], [0.15, -0.1, 0.35]], 0.026, { steps: 6 }), {}, { mirror: true });
  for (const [y, z, r] of [[0.16, 0.625, 0.011], [0.12, 0.575, 0.014]] as const) {
    b.add('head', sphere(r, 8), tint(S.eye, 0xff8a26, { glow: 1.1 }), { at: onSurface(skull, [0, -0.08, z], [1, y, 0.1], -r * 0.5) }, true);
  }

  // Grasping arms: over the shoulder, then a long hooked forearm that hangs ahead like a mantis
  const arm: Vec3[] = [[0.13, 0.02, 0.19], [0.27, 0.13, 0.21], [0.42, 0.24, 0.33], [0.545, 0.17, 0.51], [0.575, 0.02, 0.68], [0.52, -0.13, 0.82], [0.44, -0.235, 0.9]];
  const limbShape = tube(arm, {
    steps: 36, around: 9, wide: 0.9,
    radius: (t, a) => {
      const f = segment(t, 9);
      const girth = profile([0.078, 0.05, 0.042, 0.055, 0.058, 0.064, 0.062, 0.05, 0.074, 0.05], t);
      return girth * (0.9 + 0.17 * f - 0.1 * step(0.92, 1, f)) * (a < 0.35 ? 1.18 : a > 2.4 ? 0.88 : 1);
    },
    paint: (t, a) => {
      const f = segment(t, 9);
      const g = grain(a * 5, t * 12, 2);
      if (t > 0.84 && t < 0.97 && Math.abs(a - 1.5) < 0.45 && f > 0.2) return HIDE.sacBright;
      if (a > 2.3) return mixSurface(HIDE.skinDeep, HIDE.skin, f);
      return mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, 0.3 + f + g * 0.6), HIDE.shellRim, (f - 0.6) * 1.6 + (a < 0.35 ? 0.3 : 0) + g * 0.4);
    },
  });
  const middle: Vec3 = [0.36, -0.02, 0.5];
  const hooks: Array<readonly [number, Sculpt]> = [];
  [0.335, 0.44, 0.53, 0.62, 0.7, 0.775].forEach((t, i) => {
    const p = limbShape.at(t);
    const q = limbShape.at(t + 0.06);
    const out: Vec3 = [p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]];
    const l = Math.hypot(...out);
    const fan = 0.095 - Math.abs(i - 2) * 0.009;
    // One hook on the back of the arm, one on each flank, all swept toward the claw
    for (const lean of i === 0 || i === 5 ? [0] : [0, 1, -1]) {
      const size = lean ? fan * 0.8 : fan;
      const dx = out[0] / l + lean * 0.75;
      const dy = out[1] / l;
      const dz = out[2] / l - lean * 0.3;
      const sweep: Vec3 = [(q[0] - p[0]) * 0.9, (q[1] - p[1]) * 0.9, (q[2] - p[2]) * 0.9];
      hooks.push([t, spike([
        [p[0] + dx * 0.03, p[1] + dy * 0.03, p[2] + dz * 0.03],
        [p[0] + dx * (0.035 + size * 0.6) + sweep[0] * 0.2, p[1] + dy * (0.035 + size * 0.6) + sweep[1] * 0.2, p[2] + dz * (0.035 + size * 0.6) + sweep[2] * 0.2],
        [p[0] + dx * (0.035 + size) + sweep[0], p[1] + dy * (0.035 + size) + sweep[1], p[2] + dz * (0.035 + size) + sweep[2]],
      ], lean ? 0.022 : 0.028, { around: 5, steps: 5 })]);
    }
  });
  const point = spike([[0.42, 0.26, 0.32], [0.45, 0.34, 0.29], [0.47, 0.41, 0.2]], 0.032, { steps: 8 });
  const pincer = (way: number): Sculpt => blade({
    spine: [[0.45, -0.21, 0.885], [0.42 + way * 0.055, -0.27, 0.95], [0.38 + way * 0.06, -0.34, 1.0], [0.36 + way * 0.012, -0.4, 1.01]], edge: [-way, 0, 0], steps: 12,
    back: (t) => 0.026 * (1 - t) ** 0.7, front: (t) => 0.024 * (1 - t) ** 0.6, thick: (t) => 0.024 * (1 - t) ** 0.6 + 0.001,
    paint: (t, k) => mixSurface(mixSurface(HIDE.sac, HIDE.shellDeep, t * 5), HIDE.hornTip, t * 1.4 - 0.6 + (k > 0.8 ? 0.3 : 0)),
  });
  const pincers = [pincer(1), pincer(-1)];
  const at1 = limbShape.parameterOf(arm[2]);
  const at2 = limbShape.parameterOf(arm[5]);
  ARMS.forEach((names, side) => {
    const m = side ? -1 : 1;
    const place = side ? { scale: [-1, 1, 1] as Vec3 } : {};
    const joint = (p: Vec3): Vec3 => [p[0] * m, p[1], p[2]];
    b.part(names[0], joint(arm[0]), 'body').part(names[1], joint(arm[2]), names[0]).part(names[2], joint(arm[5]), names[1])
      .part(names[3], joint([0.46, -0.21, 0.88]), names[2]).part(names[4], joint([0.43, -0.21, 0.88]), names[2]);
    const reach = [at1, at2];
    b.addChain(['body', names[0], names[1], names[2]].slice(1), limbShape, (_x, _y, _z, i) => chainCoord(reach, limbShape.t[i], 0.2), side === 1);
    for (const [t, hook] of hooks) b.addSculpt(t > at2 ? names[2] : names[1], hook, place);
    b.addSculpt(names[1], point, place);
    b.addSculpt(names[3], pincers[0], place).addSculpt(names[4], pincers[1], place);
  });

  // Three pairs of blade wings on notched spars
  const wings = [
    { root: [0.1, 0.14, 0.1], bend: [0.4, 0.35, 0.2], tip: [0.88, 0.5, 0.0], chord: 0.17, r: 0.026 },
    { root: [0.115, 0.1, -0.02], bend: [0.5, 0.2, -0.06], tip: [1.0, 0.2, -0.38], chord: 0.19, r: 0.026 },
    { root: [0.09, 0.08, -0.14], bend: [0.3, 0.16, -0.3], tip: [0.62, 0.17, -0.66], chord: 0.13, r: 0.02 },
  ] as const;
  wings.forEach((w, pair) => {
    const line: Vec3[] = [w.root, mixPoint(mixPoint(w.root, w.bend, 0.55), [w.bend[0] * 0.5, w.bend[1], w.bend[2]], 0.3), w.bend, mixPoint(mixPoint(w.bend, w.tip, 0.55), [w.tip[0], w.bend[1], w.bend[2]], 0.18), w.tip];
    const spar = tube(line, {
      steps: 24, around: 6,
      radius: (t, a) => w.r * (1.15 - 0.95 * t ** 1.3) * (1 + 0.3 * (1 - segment(t, 6)) ** 3 + (a < 0.6 ? 0.2 : 0)) + 0.001,
      paint: (t, a) => mixSurface(mixSurface(HIDE.shell, HIDE.shellDeep, a - 1.4), HIDE.shellRim, t * 0.8 + (1 - segment(t, 6)) * 0.5 - 0.3),
    });
    const membrane = patch({
      grid: [20, 4], thickness: 0.006, out: [0, 1, 0], rim: tint(HIDE.sacDeep, 0x40242f),
      point: (u, v) => {
        const s = 0.06 + u * 0.93;
        const p = along(line, s);
        const chord = w.chord * step(0, 0.55, s) ** 0.8 * (1 - step(0.72, 1.02, s)) * (1 - 0.1 * Math.abs(Math.sin(u * 15.7)) * v);
        return [p[0] - chord * v * 0.12, p[1] - 0.008 - chord * v * 0.22 + 0.02 * Math.sin(Math.PI * v) + Math.sin(u * 20 * Math.PI * 0.5) * 0.009 * v, p[2] - chord * v];
      },
      paint: wingPaint, inside: tint(HIDE.sac, 0x7a5a6c, { rough: 0.35, team: 0.7, detail: Detail.Membrane }),
    });
    const notch = [0.26, 0.5].map((s) => {
      const p = along(line, s);
      return spike([[p[0], p[1], p[2]], [p[0] + 0.01, p[1] + 0.02, p[2] + 0.04], [p[0] + 0.045, p[1] + 0.03, p[2] + 0.06]], w.r * 0.6, { around: 5, steps: 4 });
    });
    for (const side of [0, 1]) {
      const name = WINGS[pair][side];
      b.part(name, [w.root[0] * (side ? -1 : 1), w.root[1], w.root[2]], 'body');
      const place = side ? { scale: [-1, 1, 1] as Vec3 } : {};
      b.addSculpt(name, spar, place).addSculpt(name, membrane, place);
      for (const n of notch) b.addSculpt(name, n, place);
    }
  });

  // Tail: ringed, armed with stubs, spines and leaf fins, ending in a crystal-studded stinger
  const tail: Vec3[] = [[0, 0.03, -0.18], [0, 0.05, -0.4], [0, 0.07, -0.6], [0, 0.11, -0.8], [0, 0.17, -0.99], [0, 0.225, -1.16]];
  const RINGS = 9;
  const girth = (t: number): number => profile([0.102, 0.088, 0.078, 0.073, 0.066, 0.056], t);
  b.tentacle({
    names: TAIL, parent: 'body', points: tail, joints: [0, 1, 2, 3, 4], blendParent: true,
    tube: {
      steps: 45, around: 10, wide: 0.96,
      radius: (t, a) => {
        const f = segment(t, RINGS);
        return girth(t) * (a < 1.7 ? 0.82 + 0.34 * step(0, 0.7, f) - 0.1 * step(0.9, 1, f) : 0.86 + 0.18 * Math.sin(Math.PI * f));
      },
      paint: (t, a) => {
        const f = segment(t, RINGS);
        if (a > 1.7) return mixSurface(sacPaint(0.25 + t * 0.6 * Math.sin(Math.PI * f) + 0.1), HIDE.skin, 0.75 - t);
        const g = grain(a * 5, t * 9, 4);
        const shell = mixSurface(HIDE.shellDeep, HIDE.shell, 0.2 + f * 1.1 + g * 0.6);
        return mixSurface(shell, HIDE.shellRim, (f - 0.62) * 2 + g * 0.4 - (f > 0.92 ? 1.6 : 0));
      },
    },
  });
  const boneOf = (z: number): string => (z > -0.4 ? 'tail0' : z > -0.6 ? 'tail1' : z > -0.8 ? 'tail2' : z > -0.99 ? 'tail3' : 'tail4');
  const top = (t: number): Vec3 => { const p = along(tail, t); return [0, p[1] + girth(t) * 0.85, p[2]]; };
  // Blunt worn stubs first, taller jointed spines behind
  for (const [t, h] of [[0.1, 0.07], [0.22, 0.085], [0.33, 0.07]] as const) {
    const p = top(t);
    b.addSculpt(boneOf(p[2]), tube([[0, p[1] - 0.02, p[2]], [0, p[1] + h * 0.6, p[2] - 0.012], [0, p[1] + h, p[2] - 0.03]], {
      steps: 6, around: 8, wide: 0.55, radius: (v) => 0.042 * (1 - 0.22 * Math.sin(Math.PI * v)) * (v > 0.94 ? 0.72 : 1), paint: (v, a) => mixSurface(HIDE.shell, HIDE.hornTip, v * 1.3 - 0.2 + grain(a * 3, v * 4) * 0.5),
    }));
  }
  for (const [t, h] of [[0.46, 0.15], [0.6, 0.2], [0.74, 0.22]] as const) {
    const p = top(t);
    b.addSculpt(boneOf(p[2]), tube([[0, p[1] - 0.03, p[2] + 0.02], [0, p[1] + h * 0.35, p[2] + 0.015], [0, p[1] + h * 0.7, p[2] - 0.03], [0, p[1] + h, p[2] - 0.13]], {
      steps: 18, around: 6, wide: 0.85,
      radius: (v) => 0.032 * (1 - v) ** 0.62 * (0.78 + 0.34 * segment(v, 3)) + 0.001,
      paint: (v, a) => mixSurface(hornPaint(v, a), HIDE.shellDeep, segment(v, 3) < 0.12 ? 0.7 : 0),
    }));
  }
  const leafPaint = (t: number, k: number): Surface => mixSurface(sail(0.62 - Math.abs(k) * 0.3 + noise3(t * 12, k * 3, 1) * 0.15), mixSurface(HIDE.shell, HIDE.shellRim, t), Math.max((-0.3 - k) * 5, (t - 0.8) * 5, (0.1 - t) * 6));
  for (const [t, l] of [[0.3, 0.24], [0.52, 0.22], [0.72, 0.2]] as const) {
    const p = along(tail, t);
    const r = girth(t) * 0.7;
    b.addSculpt(boneOf(p[2]), blade({
      spine: [[r, p[1] + 0.02, p[2]], [r + l * 0.4, p[1] + 0.05, p[2] - l * 0.35], [r + l * 0.62, p[1] + 0.07, p[2] - l * 0.75], [r + l * 0.6, p[1] + 0.1, p[2] - l * 1.2]], edge: [-1, 0, 0], steps: 12,
      back: (v) => 0.02 * (1 - v) ** 0.6, front: (v) => 0.055 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.12)) ** 0.8, thick: (v) => 0.012 * (1 - v) + 0.001, paint: leafPaint,
    }), {}, { mirror: true });
  }
  const bulb: Vec3 = [0, 0.245, -1.21];
  b.addSculpt('tail4', sac([0.082, 0.08, 0.105], 3, 16), pointing([0, 1, 0.1], bulb));
  for (let i = 0; i < 13; i++) {
    // Crystals fan out over the upper half of the bulb
    const h = 0.96 - (i / 13) * 0.95;
    const a = i * 2.4;
    const c = Math.sqrt(1 - h * h);
    const way: Vec3 = [Math.sin(a) * c, h, Math.cos(a) * c * 0.9 - 0.12];
    const l = 0.085 + 0.06 * Math.abs(Math.sin(i * 1.7)) + h * 0.03;
    const root: Vec3 = [bulb[0] + way[0] * 0.06, bulb[1] + way[1] * 0.06, bulb[2] + way[2] * 0.08];
    b.addSculpt('tail4', spike([root, [root[0] + way[0] * l * 0.5, root[1] + way[1] * l * 0.5, root[2] + way[2] * l * 0.5], [root[0] + way[0] * l, root[1] + way[1] * l, root[2] + way[2] * l]], 0.0185, { around: 5, steps: 3, paint: (t) => sacPaint(0.45 + t * 0.6) }));
  }
  // Shell bands clasp the bulb and hook into the sting
  b.addSculpt('tail4', spike([[0, 0.3, -1.12], [0, 0.285, -1.3], [0, 0.23, -1.4], [0, 0.12, -1.42]], 0.036, { steps: 12, around: 8, rings: 3 }));
  b.addSculpt('tail4', spike([[0.05, 0.24, -1.1], [0.1, 0.225, -1.22], [0.07, 0.2, -1.35], [0.03, 0.12, -1.39]], 0.026, { steps: 11 }), {}, { mirror: true });

  // Tongue with a barbed grapple, rolled up in the gullet until it is needed
  b.part('tongue', TONGUE, 'head').part('barb', [TONGUE[0], TONGUE[1], TONGUE[2] + 0.1], 'head');
  b.addSculpt('tongue', tube([0, 1, 2, 3, 4, 5, 6].map((i): Vec3 => [Math.sin(i * 1.05) * 0.016, TONGUE[1] + Math.sin(i * 2.1) * 0.008, TONGUE[2] + i / 60]), {
    steps: 12, around: 6, radius: (t) => 0.02 - 0.006 * t + 0.003 * Math.sin(t * 38), paint: (t) => mixSurface(HIDE.skinPale, HIDE.skin, t),
  }));
  for (const [x, y] of [[0, 1], [0.87, -0.5], [-0.87, -0.5]] as const) {
    const z = TONGUE[2] + 0.1;
    b.addSculpt('barb', spike([[0, TONGUE[1], z - 0.02], [x * 0.03, TONGUE[1] + y * 0.03, z + 0.035], [x * 0.045, TONGUE[1] + y * 0.045, z], [x * 0.05, TONGUE[1] + y * 0.05, z - 0.045]], 0.015, { around: 5, steps: 4 }));
  }

  return b.build({ height: 0.6, radius: 0.78, hover: 2.6, muzzles: [{ part: 'head', at: [0, -0.16, 0.7] }] }, (p, s) => {
    const dying = smooth(s.death * 1.6);
    const alive = 1 - dying;
    const t = s.time + s.seed * 35;
    const draw = coil(s, 0.35) * alive;
    const lash = blow(s, 0.5) * alive;
    const jolt = recoil(s, 0.35) * s.combat * alive;
    const calm = (1 - s.move) * (1 - s.combat) * alive;
    const drift = settle(s.move, 0, 6);
    // One wave runs from the head through the trunk to the sting, as in a swimming eel
    const swim = t * 1.7 + s.stride * 1.45;
    const wave = (lag: number): number => Math.sin(swim - lag) * alive;
    const sway = 0.3 + 0.7 * s.move;
    p.body.x = wave(0.6) * 0.05 * sway;
    p.body.y = Math.sin(t * 1.2) * 0.04 * alive + Math.cos(swim * 2) * 0.012 * s.move;
    p.body.z = drift * 0.16 - draw * 0.1 + lash * 0.12 - jolt * 0.06;
    p.body.rx = 0.17 * s.move - 0.13 * (1 - s.move) + Math.sin(t * 1.2 - 0.8) * 0.04 * alive - drift * 0.42 - draw * 0.16 + lash * 0.18;
    p.body.ry = wave(0.9) * 0.12 * sway + s.turn * 0.04;
    p.body.rz = bank(s.turn, 0.3) + wave(1.3) * 0.13 * sway;
    // The neck leads the wave; the head keeps looking where it is going
    p.neck.ry = wave(0) * 0.2 * sway + s.turn * 0.07 + Math.sin(t * 0.55) * 0.2 * calm + s.aim * 0.25 * s.combat;
    p.neck.rx = Math.sin(t * 1.2 + 0.7) * 0.05 * alive - 0.1 * s.move + 0.1 * (1 - s.move) + drift * 0.2 - draw * 0.34 + lash * 0.26;
    p.head.ry = -(p.neck.ry + p.body.ry) * 0.75 + Math.sin(t * 0.55 - 0.6) * 0.24 * calm + s.aim * 0.6 * s.combat + s.turn * 0.08;
    p.head.rx = -0.08 * s.move + 0.04 + drift * 0.25 + draw * 0.2 - lash * 0.24 + Math.sin(t * 1.2 + 0.2) * 0.04 * alive;
    p.head.rz = -p.body.rz * 0.5;
    p.jaw.rx = 0.05 + draw * 0.18 + lash * 0.55 + Math.max(0, Math.sin(t * 0.8)) ** 6 * 0.25 * calm + dying * 0.3;
    // The tongue lashes out and reels in again; hidden while it is rolled up
    const out = lash ** 1.5;
    p.tongue.sz = 0.4 + out * REACH * 10;
    p.barb.z = -0.06 + out * REACH;
    p.tongue.sx = p.tongue.sy = p.barb.sx = p.barb.sy = p.barb.sz = 0.4 + 0.6 * smooth(out * 8);
    // Each pair trails the one ahead, dragonfly fashion; all brake by tilting back
    const beat = t * 13;
    for (let i = 0; i < 3; i++) {
      const lift = Math.sin(beat - i * 1.5) * (0.3 - i * 0.04) * alive - dying * 0.6 + drift * 0.25 + draw * 0.2 - lash * 0.25;
      const twist = Math.cos(beat - i * 1.5) * 0.2 * alive - drift * 0.5;
      const swept = 0.16 * s.move - drift * 0.25 + dying * 0.5;
      const [left, right] = WINGS[i];
      p[left].rz = lift; p[right].rz = -lift;
      p[left].rx = twist; p[right].rx = twist;
      p[left].ry = swept; p[right].ry = -swept;
    }
    // Arms trail along the flanks in flight and swing ahead when it stops; at rest the claws pick at the air one after the other
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const names = ARMS[i];
      const phase = t * 0.9 + i * 2.2;
      const pick = Math.max(0, Math.sin(phase)) ** 3 * calm;
      const late = settle(s.move, 0.1, 6);
      p[names[0]].rx = 0.3 * s.move + wave(1 + i * 0.4) * 0.09 - drift * 0.4 - draw * 0.4 + lash * 0.12 - pick * 0.14 + dying * 0.3;
      p[names[0]].ry = m * (0.05 - 0.16 * s.move + draw * 0.3 - lash * 0.34) + s.turn * 0.05;
      p[names[0]].rz = m * (Math.cos(phase) * 0.05 * alive + draw * 0.12 - dying * 0.5);
      p[names[1]].rx = 0.74 * s.move + wave(1.7 + i * 0.4) * 0.12 - late * 0.6 - draw * 0.4 - lash * 0.3 - pick * 0.24 + dying * 0.5;
      p[names[1]].ry = m * (Math.sin(phase - 0.6) * 0.06 * alive - lash * 0.2);
      p[names[2]].rx = 0.42 * s.move + wave(2.4 + i * 0.4) * 0.15 - settle(s.move, 0.2, 6) * 0.7 - draw * 0.2 - lash * 0.25 + pick * Math.sin(t * 7) * 0.3;
      const open = 0.08 + pick * (0.25 + Math.sin(t * 14) * 0.2) + draw * 0.5 - lash * 0.05;
      p[names[3]].ry = m * open; p[names[4]].ry = -m * open;
    }
    // At rest the tail winds itself into a coil, holds it, and winds up again the other way
    const wind = Math.sin(t * 0.42) * 1.5;
    const loop = Math.max(-1, Math.min(1, wind)) * calm;
    for (let i = 0; i < 5; i++) {
      const joint = p[TAIL[i]];
      joint.ry = -wave(1.5 + i * 0.75) * (0.12 + i * 0.05) * sway + loop * (0.26 + i * 0.13) - s.turn * (0.05 + i * 0.03);
      joint.rx = Math.sin(t * 1.2 - 1.2 - i * 0.7) * 0.06 * alive + (0.01 - 0.12 * (1 - s.move) * (i < 3 ? 1 : -0.7)) * alive - settle(s.move, i * 0.07, 6) * (0.2 + i * 0.08)
        + draw * 0.16 - lash * 0.1 + dying * 0.28;
    }
    if (s.death > 0) {
      // Spins down like a falling seed, the tail streaming above it
      p.body.y -= s.death * s.death * 2.3;
      p.body.rx += s.death * 1.1;
      p.body.rz += s.death * 2.6;
      p.body.ry = -s.death * 2;
    }
  });
}
