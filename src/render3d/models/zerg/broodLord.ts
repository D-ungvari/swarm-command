import {
  ball, blendAll, carve, clamp01, Detail, ellipsoid, limb, mirrorX, noise3, ring, S, sculpt, smooth, sphere, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { blow, coil, recoil } from '../../kit/anim';
import { along, bank, chainCoord, FlyerBuilder, mixPoint, mixSurface, onSurface, segment, tube } from './flyerKit';
import { blade, bump, grain, HIDE, hornPaint, patch, pointing, profile, relief, sac, settle, spike, step } from './flyerParts';

const WING = [['wingL0', 'wingL1', 'clawL0', 'clawL1'], ['wingR0', 'wingR1', 'clawR0', 'clawR1']] as const;
const TAIL = ['tail0', 'tail1', 'tail2'] as const;
const YOUNG = [['broodL', 'broodLwL', 'broodLwR'], ['broodR', 'broodRwL', 'broodRwR']] as const;
const ROOT = 0.42;
const ELBOW = 0.8;

/** Dorsal shield: height and half width from the hood (z = 0.8) to the tail root (z = -1). */
const NOSE = 0.8;
const BACK = -1;
const ridgeY = (z: number): number => profile([0.12, 0.225, 0.27, 0.255, 0.2, 0.135, 0.095], (NOSE - z) / (NOSE - BACK));
const ridgeW = (z: number): number => profile([0.2, 0.285, 0.235, 0.19, 0.15, 0.11, 0.075], (NOSE - z) / (NOSE - BACK));

/** Wing skin: dull red flesh, flushed with the owner's colour near the body. */
const WEB: Surface = { color: 0x6e2f3c, metal: 0, rough: 0.5, detail: Detail.Flesh };
const WEB_DARK: Surface = { color: 0x2c161d, metal: 0, rough: 0.56, detail: Detail.Flesh };
const WEB_TEAM: Surface = { color: 0x8c4a62, metal: 0, rough: 0.42, team: 0.62, detail: Detail.Flesh };

const OUTER_ARM: Vec3[] = [[0.38, 0.06, 0.06], [0.6, 0.17, 0.19], [0.87, 0.16, 0.31], [1.1, 0.02, 0.34]];
const INNER_ARM: Vec3[] = [[0.33, 0.04, 0.34], [0.46, 0.15, 0.44], [0.58, 0.17, 0.55], [0.66, 0.11, 0.64]];
/** Free edge of the wing from the tail root out to the tip; the hooks sit at the inner points. */
const TRAIL: Vec3[] = [[0.06, 0.07, -1.0], [0.3, 0.1, -0.86], [0.55, 0.05, -0.82], [0.8, 0.03, -0.52], [1.02, -0.05, -0.32], [1.12, -0.09, 0.02], [1.13, -0.04, 0.24]];
const HOOKS = [2 / 6, 4 / 6, 5.2 / 6] as const;

function wingPoint(s: number, v: number): Vec3 {
  const lead = along(OUTER_ARM, s);
  const free = along(TRAIL, s);
  // Skin is cut back between the fingers that carry the hooks
  const cut = 0.14 * Math.sin(Math.PI * clamp01(s * 3)) ** 2 * (s < 1 / 3 ? 1 : 0)
    + 0.17 * (s >= 1 / 3 && s < 2 / 3 ? Math.sin(Math.PI * (s * 3 - 1)) : 0) + 0.14 * (s >= 2 / 3 ? Math.abs(Math.sin(Math.PI * (s * 3 - 2) * 1.6)) * (s < 0.985 ? 1 : 0) : 0);
  const p = mixPoint(lead, free, v * (1 - cut));
  const finger = HOOKS.reduce((h, at) => Math.max(h, bump(s, at + (1 - v) * 0.02, 0.035)), 0);
  const folds = noise3(s * 13 + 4, v * 5, 2) * 0.022 + Math.sin(s * 60 + v * 4) * 0.004;
  // The root runs in under the spine so no gap opens beside the tail
  const tuck = 0.13 * Math.sin(Math.PI * v) * clamp01(1 - s * 5);
  return [p[0] - tuck, p[1] + 0.06 * Math.sin(Math.PI * v) * (1 - s * 0.6) + (finger * 0.045 + folds) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)), p[2]];
}

function wingPaint(s: number, v: number): Surface {
  const finger = HOOKS.reduce((h, at) => Math.max(h, bump(s, at + (1 - v) * 0.02, 0.026)), 0);
  const n = noise3(s * 9, v * 4, 7) * 0.5 + noise3(s * 22, v * 9, 3) * 0.3;
  const vein = clamp01(1 - Math.abs(noise3(s * 11 + 9, v * 4.5, 5)) * 5);
  const flush = clamp01(0.95 - s * 0.95 - Math.abs(v - 0.4) * 1.3 + n * 0.6);
  const skin = mixSurface(mixSurface(WEB, WEB_TEAM, flush * 1.1), WEB_DARK, clamp01((v - 0.72) * 2.6 + n * 0.5) + vein * 0.6);
  return mixSurface(skin, mixSurface(HIDE.shell, HIDE.shellDeep, 0.3 - n), finger * 0.9 + (v > 0.97 ? 0.6 : 0));
}

/** Where a young one hangs on the wing. */
const NEST: Vec3 = wingPoint(0.42, 0.72);

/** Overlapping cuffs of shell on a limb; the sinew shows between them. */
function platedArm(points: ReadonlyArray<Vec3>, r0: number, r1: number, cuffs: number): Sculpt {
  return tube(points, {
    steps: cuffs * 9, around: 12, wide: 1.12,
    radius: (t, a) => {
      const f = segment(t, cuffs);
      const cuff = 0.86 + 0.16 * step(0, 0.4, f) + 0.12 * f * f - 0.26 * step(0.93, 1, f);
      return (r0 + (r1 - r0) * t) * cuff * (a < 0.3 ? 1.14 : a > 2 ? 0.84 : 1);
    },
    paint: (t, a) => {
      const f = segment(t, cuffs);
      if (a > 2.2) return mixSurface(HIDE.skinDeep, HIDE.skin, f);
      const g = grain(a * 6, t * 9, 3);
      const plate = mixSurface(HIDE.shellDeep, HIDE.shell, 0.25 + f * 1.1 + g * 0.6);
      return mixSurface(plate, HIDE.shellRim, (f - 0.62) * 2.2 - (f > 0.93 ? 2 : 0) + (a < 0.3 ? 0.35 : 0) + g * 0.5);
    },
  });
}

/** Living bomber: a manta of flesh under a shell spine, egg sacs along its flanks and great claws on its wings. */
export function broodLord(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('sacs', [0, 0.12, 0.1], 'body')
    .part('head', [0, -0.03, 0.5], 'body')
    .part('mandL', [0.12, -0.08, 0.68], 'head')
    .part('mandR', [-0.12, -0.08, 0.68], 'head')
    .part('jawL', [0.09, -0.17, 0.66], 'head')
    .part('jawR', [-0.09, -0.17, 0.66], 'head');

  // Hull: broad in the shoulders, sagging belly, lean toward the tail
  const hull = blendAll(0.12,
    ellipsoid(0, 0.02, 0.2, 0.43, 0.19, 0.42), ellipsoid(0, 0.02, -0.12, 0.38, 0.16, 0.42), ellipsoid(0, 0.02, -0.5, 0.22, 0.13, 0.5), ellipsoid(0, -0.1, 0.1, 0.25, 0.17, 0.42),
    mirrorX(limb([0.2, 0.03, 0.08], [0.45, 0.08, 0.1], 0.14, 0.09)), mirrorX(limb([0.2, 0.03, 0.34], [0.4, 0.08, 0.4], 0.13, 0.09)));
  const hide = relief(hull, (x, y, z) => {
    const belly = y < 0 ? Math.sin(z * 34 + Math.abs(x) * 6) * 0.012 : 0;
    return belly + noise3(x * 8, y * 8, z * 8) * 0.018 + noise3(x * 18, y * 18, z * 18) * 0.006;
  });
  b.addSculpt('body', sculpt(hide, {
    min: [-0.56, -0.36, -1.02], max: [0.56, 0.3, 0.74], cell: 0.05, occlusion: 0,
    paint: (x, y, z) => {
      const n = noise3(x * 7, y * 7, z * 7) * 0.5;
      if (y > 0.03) return mixSurface(mixSurface(WEB, WEB_TEAM, 0.55 + n), HIDE.skinDeep, 0.25 - n);
      return mixSurface(mixSurface(HIDE.skinDeep, HIDE.skin, 0.6 + n), HIDE.skinPale, (-0.1 - y) * 4 + n * 0.6);
    },
  }));

  // Shell spine: ten shingles, each with three ridges, ending in a hood over the head
  const PLATES = 11;
  for (let i = 0; i < PLATES; i++) {
    const f = i / PLATES;
    const front = NOSE - 0.02 - 1.72 * f ** 0.92;
    const length = 0.27 - 0.08 * f;
    const hood = i === 0 ? 1 : 0;
    b.addSculpt('body', patch({
      grid: [22, hood ? 9 : 6], thickness: 0.032 - 0.01 * f, out: [0, 1, 0],
      point: (u, v) => {
        const x = u * 2 - 1;
        const ax = Math.abs(x);
        const z0 = front - v * length;
        const w = ridgeW(z0) * (1.02 + 0.06 * v);
        const ridges = 0.036 * bump(x, 0, 0.13) + 0.026 * bump(ax, 0.6, 0.12);
        // The broad hood would mirror the sun in one piece, so it carries deeper furrows and cross ribs
        const strands = grain(x * 9, v + i) * (i < 2 ? 0.017 : 0.008) + (i < 2 ? Math.abs(Math.sin(v * 9 + ax * 3)) * 0.008 : 0);
        // The hood dips to a beak in front and its corners reach forward
        const z = z0 - 0.05 * (1 - ax) * v + hood * (1 - v) * (0.1 * bump(x, 0, 0.3) + 0.08 * bump(ax, 0.75, 0.2) - 0.05);
        const y = ridgeY(z0) + (0.028 + 0.012 * hood) * v - (0.17 - 0.06 * f) * ax ** 2.1 + ridges * (0.35 + 0.65 * v) + strands - hood * (1 - v) ** 2 * 0.05;
        return [x * w, y, z];
      },
      paint: (u, v) => {
        const x = u * 2 - 1;
        const g = grain(x * 9, v + i);
        const crest = bump(x, 0, 0.12) + bump(Math.abs(x), 0.6, 0.1);
        const base = mixSurface(HIDE.shellDeep, HIDE.shell, 0.25 + v * 1.1 + g * 0.7);
        const worn = mixSurface(base, HIDE.shellRim, crest * 0.45 * (0.3 + v) + step(0.82, 1, v) * 0.75 + g * 0.45);
        return mixSurface(worn, HIDE.shellTeam, bump(Math.abs(x), 0.3, 0.12) * (1 - step(0.75, 0.95, v)) * 0.9);
      },
    }));
    if (i > 1 && i % 2 === 0) {
      const z = front - length * 0.9;
      b.addSculpt('body', spike([[0, ridgeY(z) + 0.02, z + 0.06], [0, ridgeY(z) + 0.09, z + 0.01], [0, ridgeY(z) + 0.13, z - 0.1]], 0.034 - f * 0.012, { around: 6, steps: 6 }));
    }
  }

  // Egg sacs swelling out of fleshy sockets on both flanks, largest in front
  const lips = tint(HIDE.skin, 0x54263c, { rough: 0.3 });
  const eggs: ReadonlyArray<readonly [number, number, number]> = [[0.36, 0.34, 1], [0.335, 0.08, 0.84], [0.295, -0.135, 0.7], [0.25, -0.315, 0.56], [0.205, -0.455, 0.42]];
  eggs.forEach(([x, z, size], i) => {
    const at = onSurface(hull, [x * 0.86, 0, z], [0.14, 1, 0], 0.012);
    const way: Vec3 = [0.34, 1, 0.1];
    const r: Vec3 = [0.098 * size, 0.09 * size, 0.128 * size];
    for (const m of [1, -1]) {
      const place = pointing([way[0] * m, way[1], way[2]], [at[0] * m, at[1], at[2]]);
      b.addSculpt('sacs', sac(r, i + (m > 0 ? 0 : 7), i < 2 ? 16 : 12), place);
      b.add('body', ring(1, 0.2, 18, 6), lips, { ...place, scale: [r[0] * 1.02, r[1] * 1.1, r[2] * 1.02] });
    }
  });

  // Wings: fleshy skin behind a plated arm, with a second arm ahead of it
  const span = (x: number): number => chainCoord([ROOT, ELBOW], x, 0.3);
  const hand = (x: number): number => chainCoord([ROOT], x, 0.3);
  const skin = patch({ point: wingPoint, paint: wingPaint, grid: [42, 12], thickness: 0.034, out: [0, 1, 0], rim: tint(WEB_DARK, 0x4a2a28), inside: mixSurface(WEB, WEB_DARK, 0.55) });
  const web = patch({
    grid: [14, 5], thickness: 0.03, out: [0, 1, 0], rim: WEB_DARK, inside: WEB_DARK,
    point: (u, v) => {
      const p = mixPoint(along(INNER_ARM, u * 0.9), along(OUTER_ARM, u * 0.82), v);
      return [p[0], p[1] - 0.045 * Math.sin(Math.PI * v) - 0.02 + noise3(u * 9, v * 4, 1) * 0.012, p[2] - 0.05 * Math.sin(Math.PI * v) * u];
    },
    paint: (u, v) => mixSurface(mixSurface(WEB, WEB_TEAM, 0.75 - u + noise3(u * 9, v * 4, 1) * 0.5), WEB_DARK, 0.25 + Math.abs(v - 0.5) * 0.9),
  });
  const outer = platedArm(OUTER_ARM, 0.105, 0.09, 4);
  const inner = platedArm(INNER_ARM, 0.1, 0.088, 3);
  const hooks: Sculpt[] = HOOKS.map((at, i) => {
    const p = wingPoint(at, 0.97);
    const q = wingPoint(at, 0.8);
    const out = 0.03 + i * 0.05;
    return spike([q, p, [p[0] + out, p[1] + 0.02, p[2] - 0.12 + i * 0.03], [p[0] + out * 0.4 + 0.03, p[1] + 0.1, p[2] - 0.2 + i * 0.05]], 0.046, { steps: 10, around: 7 });
  });
  // Thorns standing on the arm plates
  const thorns: Sculpt[] = [0.25, 0.49, 0.74, 0.98].map((t, i) => {
    const p = along(OUTER_ARM, t);
    return spike([[p[0], p[1] + 0.07, p[2] - 0.01], [p[0] + 0.03, p[1] + 0.13, p[2] - 0.05], [p[0] + 0.07, p[1] + 0.145 - i * 0.01, p[2] - 0.13]], 0.034, { steps: 6, around: 6 });
  });
  const talon = (points: ReadonlyArray<Vec3>, r: number): Sculpt => tube(points, {
    steps: 20, around: 11, wide: 0.82,
    radius: (t, a) => r * (t < 0.1 ? 0.8 + 2 * t : 1.12 * (1 - (t - 0.1) / 0.9) ** 0.72) * (a < 0.45 ? 1.14 : a > 2.7 ? 1.08 : 1) + 0.001,
    paint: (t, a) => (t < 0.05 ? HIDE.skinDeep : mixSurface(hornPaint(t * 1.02 + 0.08, a), HIDE.shellDeep, 0.6 - t * 7)),
  });
  const clawI = talon([[0.65, 0.12, 0.62], [0.72, 0.1, 0.78], [0.735, 0.02, 0.94], [0.68, -0.1, 1.09]], 0.105);
  const clawO = talon([[1.09, 0.03, 0.33], [1.2, 0.0, 0.48], [1.24, -0.1, 0.65], [1.19, -0.23, 0.81]], 0.112);
  const thumb = spike([[1.08, 0.0, 0.28], [1.2, 0.02, 0.28], [1.3, -0.04, 0.2]], 0.05, { steps: 8 });
  const dew = spike([[0.6, 0.06, 0.58], [0.58, -0.05, 0.7], [0.52, -0.1, 0.82]], 0.045, { steps: 8 });
  const spur = spike([[0.3, 0.02, 0.5], [0.4, -0.03, 0.62], [0.38, -0.1, 0.76]], 0.055, { steps: 8 });
  WING.forEach((names, side) => {
    const m = side ? -1 : 1;
    const mirrored = side === 1;
    const place = mirrored ? { scale: [-1, 1, 1] as Vec3 } : {};
    b.part(names[0], [ROOT * m, 0.13, 0.15], 'body').part(names[1], [ELBOW * m, 0.17, 0.22], names[0])
      .part(names[2], [0.65 * m, 0.12, 0.62], names[0]).part(names[3], [1.09 * m, 0.03, 0.33], names[1]);
    const bones = ['body', names[0], names[1]];
    for (const shape of [skin, web, outer, ...hooks, ...thorns]) b.addChain(bones, shape, span, mirrored);
    b.addChain(['body', names[0]], inner, hand, mirrored);
    b.addSculpt(names[2], clawI, place).addSculpt(names[0], dew, place).addSculpt('body', spur, place);
    b.addSculpt(names[3], clawO, place).addSculpt(names[1], thumb, place);
  });

  // Head: a lamprey mouth on a wrinkled stalk, ringed with teeth, between serrated mandibles
  const gullet = limb([0, -0.105, 0.98], [0, -0.075, 0.72], 0.105, 0.05);
  const stalk = carve(0.025, blendAll(0.06,
    limb([0, 0.0, 0.42], [0, -0.09, 0.78], 0.2, 0.135), ellipsoid(0, -0.1, 0.8, 0.165, 0.15, 0.085),
    mirrorX(ball(0.12, -0.05, 0.68, 0.07)), mirrorX(ball(0.09, -0.17, 0.66, 0.065))), gullet);
  b.addSculpt('head', sculpt(relief(stalk, (x, y, z) => Math.sin(z * 66 + noise3(x * 6, y * 6, z * 6)) * 0.007 + noise3(x * 14, y * 14, z * 14) * 0.01), {
    min: [-0.26, -0.3, 0.3], max: [0.26, 0.2, 0.94], cell: 0.037, occlusion: 0,
    paint: (x, y, z) => {
      const d = gullet(x, y, z);
      if (d < 0.014 && z > 0.6) return z < 0.8 ? HIDE.sacBright : tint(HIDE.sacDeep, 0x4a2438);
      return mixSurface(mixSurface(HIDE.skin, HIDE.skinDeep, 0.35 + noise3(x * 8, y * 8, z * 8) * 0.6), HIDE.skinPale, bump(z, 0.87, 0.035) * 0.7);
    },
  }));
  for (let row = 0; row < 2; row++) {
    const count = row ? 9 : 13;
    for (let i = 0; i < count; i++) {
      const a = ((i + row * 0.5) / count) * Math.PI * 2;
      const r = row ? 0.075 : 0.108;
      const z = row ? 0.83 : 0.885;
      const tip = r * 0.42;
      b.addSculpt('head', spike([[Math.sin(a) * r, -0.1 + Math.cos(a) * r, z - 0.02], [Math.sin(a) * r * 0.86, -0.1 + Math.cos(a) * r * 0.86, z + 0.035], [Math.sin(a) * tip, -0.1 + Math.cos(a) * tip, z + 0.045]], 0.017, { around: 5, steps: 4, paint: (t) => mixSurface(HIDE.hornMid, HIDE.hornTip, t * 3) }));
    }
  }
  for (const [x, y, z, r] of [[0.13, 0.03, 0.74, 0.02], [0.155, -0.005, 0.76, 0.015], [0.165, 0.035, 0.68, 0.015]] as const) {
    b.add('head', sphere(r, 8), tint(S.eye, 0xffa52e, { glow: 1.1 }), { at: [x, y, z] }, true);
  }
  // Mandibles: upper pair closes sideways, lower pair scoops up
  const saw = (t: number, n: number): number => 0.35 * Math.abs(Math.sin(t * Math.PI * n)) * (t > 0.3 && t < 0.92 ? 1 : 0);
  const upper = blade({
    spine: [[0.13, -0.06, 0.66], [0.27, -0.06, 0.76], [0.3, -0.08, 0.92], [0.17, -0.1, 1.08]], edge: [-1, 0, -0.35], steps: 20,
    back: (t) => 0.05 * (1 - t) ** 0.6, front: (t) => 0.055 * (1 - t) ** 0.5 * (0.7 + saw(t, 9)), thick: (t) => 0.046 * (1 - t) ** 0.6 + 0.001,
  });
  const lower = blade({
    spine: [[0.09, -0.18, 0.64], [0.18, -0.29, 0.73], [0.2, -0.33, 0.88], [0.11, -0.3, 1.02]], edge: [-0.5, 1, 0], steps: 20,
    back: (t) => 0.05 * (1 - t) ** 0.6, front: (t) => 0.05 * (1 - t) ** 0.4 * (0.6 + 1.5 * saw(t, 6)), thick: (t) => 0.045 * (1 - t) ** 0.6 + 0.001,
  });
  b.addSculpt('mandL', upper).addSculpt('mandR', upper, { scale: [-1, 1, 1] });
  b.addSculpt('jawL', lower).addSculpt('jawR', lower, { scale: [-1, 1, 1] });

  // Tail: jointed whip with rib-like quills down both sides and a barbed point
  const tail: Vec3[] = [[0, 0.05, -0.82], [0, 0.07, -1.05], [0, 0.1, -1.3], [0, 0.16, -1.5], [0, 0.25, -1.68]];
  b.tentacle({
    names: TAIL, parent: 'body', points: tail, joints: [0, 1, 2], blendParent: true,
    tube: {
      steps: 48, around: 10,
      radius: (t, a) => {
        const f = segment(t, 12);
        return (0.092 * (1 - t) ** 0.7 + 0.004) * (1 + (a < 1.6 ? 0.3 : 0.1) * f + (a < 0.4 ? 0.2 : 0));
      },
      paint: (t, a) => {
        const f = segment(t, 12);
        if (t > 0.88) return hornPaint(t * 8 - 7, a);
        return a < 1.6 ? mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, f * 1.5), HIDE.shellRim, (f - 0.6) * 1.8) : HIDE.skinDeep;
      },
    },
  });
  for (let i = 0; i < 7; i++) {
    const p = along(tail, 0.12 + i * 0.115);
    const l = 0.27 * (1 - i * 0.09);
    const quill = spike([[0.02, p[1] - 0.01, p[2] + 0.03], [0.06 + l * 0.35, p[1] + 0.05, p[2] - 0.02], [0.06 + l * 0.8, p[1] - 0.01, p[2] - 0.1], [0.05 + l, p[1] - 0.1, p[2] - 0.2]], 0.032 * (1 - i * 0.07), { steps: 9, around: 6 });
    b.addSculpt(p[2] > -1.05 ? 'tail0' : p[2] > -1.3 ? 'tail1' : 'tail2', quill, {}, { mirror: true });
  }

  // Two young cling to the trailing half of the wings, each in a cup of flesh, tail hanging over the edge
  const trunk = tube([[0, 0, 0.17], [0, 0.03, 0.08], [0, 0.02, -0.1], [0, 0.01, -0.24], [0, 0.04, -0.4]], {
    steps: 24, around: 8, wide: (t) => 1.3 - t * 0.3,
    radius: (t, a) => (0.018 + 0.055 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.9)) ** 0.8 * (1 - t * 0.35)) * (1 + (a < 1.3 ? 0.22 : 0) * segment(t, 7)) * (t > 0.97 ? 0.2 : 1),
    paint: (t, a) => (t < 0.05 ? HIDE.sacBright : a < 1.3 ? mixSurface(HIDE.shell, HIDE.shellRim, segment(t, 7) * 1.4 - 0.5) : HIDE.skin),
  });
  const pupWing = patch({
    grid: [8, 6], thickness: 0.014, out: [0.3, 1, 0], rim: HIDE.shellDeep, inside: WEB_DARK,
    point: (u, v) => {
      const p = mixPoint(along([[0.03, 0.03, 0.11], [0.16, 0.06, 0.12], [0.27, -0.01, 0.04]], u), along([[0.02, 0.02, -0.24], [0.17, 0.0, -0.17], [0.29, -0.07, -0.14]], u), v * (1 - 0.18 * Math.sin(Math.PI * u)));
      return [p[0], p[1] + 0.02 * Math.sin(Math.PI * v), p[2]];
    },
    paint: (u, v) => mixSurface(mixSurface(tint(WEB_TEAM, 0xc07c96, { team: 0.8 }), WEB_TEAM, u * 0.8), WEB_DARK, Math.max(v - 0.75, 0.2 - v, u - 0.8) * 2.5),
  });
  const pupClaw = tube([[0.06, 0, 0.1], [0.15, 0.0, 0.17], [0.15, -0.05, 0.27], [0.07, -0.08, 0.32]], {
    steps: 14, around: 6, radius: (t) => 0.034 * (1 - t) ** 0.6 * (0.8 + 0.3 * segment(t, 4)) + 0.001, paint: (t) => hornPaint(0.2 + t * 0.8),
  });
  YOUNG.forEach(([body, left, right], side) => {
    const m = side ? -1 : 1;
    const at: Vec3 = [NEST[0] * m, NEST[1] + 0.065, NEST[2]];
    const rot: Vec3 = [-0.14, 0.3 * m, 0];
    const put = { at, rot, scale: 1.12 };
    const flipped = { at, rot, scale: [-1.12, 1.12, 1.12] as Vec3 };
    const wing = WING[side][0];
    b.part(body, at, wing).part(left, [at[0] + 0.03, at[1] + 0.03, at[2]], body).part(right, [at[0] - 0.03, at[1] + 0.03, at[2]], body);
    b.addSculpt(body, trunk, put).addSculpt(body, pupClaw, put).addSculpt(body, pupClaw, flipped);
    b.addSculpt(left, pupWing, put).addSculpt(right, pupWing, flipped);
    b.add(wing, ring(1, 0.3, 16, 6), lips, { at: [at[0] + 0.01 * m, NEST[1] + 0.012, at[2] + 0.03], rot, scale: [0.1, 0.09, 0.15] });
    b.add(wing, sphere(1, 12), tint(HIDE.skin, 0x6e2a38, { rough: 0.4 }), { at: [at[0] + 0.01 * m, NEST[1] + 0.004, at[2] + 0.03], rot, scale: [0.09, 0.02, 0.135] });
    for (const e of [1, -1]) {
      for (const [z, r] of [[0.05, 0.034], [-0.035, 0.028], [-0.11, 0.02]] as const) {
        b.addSculpt(body, sac([r, r * 0.8, r * 1.2], z * 90, 7), { at: [at[0] + e * 0.1, at[1] + 0.055, at[2] + z - e * m * 0.03] });
      }
    }
  });

  return b.build({ height: 0.6, radius: 1.12, hover: 2.7, muzzles: [{ part: 'broodL', at: [NEST[0], NEST[1] + 0.07, NEST[2]] }, { part: 'broodR', at: [-NEST[0], NEST[1] + 0.07, NEST[2]] }] }, (p, s) => {
    const dying = smooth(s.death * 1.4);
    const alive = 1 - dying;
    const t = s.time + s.seed * 50;
    const still = 1 - s.move;
    const draw = coil(s, 0.45) * alive;
    const jerk = recoil(s, 0.6) * smooth((s.sinceAttack - s.contactAt) / 0.05) * 1.25 * s.combat * alive;
    const heave = blow(s, 0.7) * alive;
    // Slow beats, the downstroke quicker than the lift. The hull sinks while the wings rise and is thrown up by every stroke
    const beat = t * 1.35 + s.stride * 1.25;
    const stroke = (lag: number): number => Math.sin(beat - lag + 0.4 * Math.sin(beat - lag));
    const depth = (0.55 + 0.45 * s.move) * alive;
    const drift = settle(s.move, 0, 3.4);
    p.body.y = -stroke(0.5) * 0.12 * depth - draw * 0.05 - jerk * 0.09;
    p.body.z = stroke(1.2) * 0.04 * s.move + drift * 0.2 - jerk * 0.05;
    p.body.rx = 0.07 * s.move + stroke(1.5) * 0.05 * depth - drift * 0.3 - draw * 0.05 + heave * 0.09;
    p.body.rz = bank(s.turn, 0.24) + Math.sin(t * 0.5) * 0.035 * still * alive;
    p.sacs.sx = p.sacs.sz = 1 + Math.sin(t * 2.1) * 0.008 + draw * 0.02;
    p.sacs.sy = 1 + Math.sin(t * 2.1) * 0.03 + draw * 0.09 - heave * 0.06 + stroke(0.9) * 0.03 * depth;
    p.head.rx = -p.body.rx * 0.6 + stroke(2.1) * 0.08 * depth + drift * 0.15 - draw * 0.1 + jerk * 0.14;
    p.head.ry = Math.sin(t * 0.45) * 0.16 * still * (1 - s.combat) + s.aim * 0.12 * s.combat + s.turn * 0.09;
    const gape = 0.04 + Math.sin(t * 1.1) * 0.07 + heave * 0.32;
    p.mandL.ry = gape; p.mandR.ry = -gape;
    const scoop = 0.03 + Math.sin(t * 1.1 - 0.9) * 0.08 + heave * 0.32;
    p.jawL.rx = p.jawR.rx = scoop;
    p.jawL.ry = scoop * 0.4; p.jawR.ry = -scoop * 0.4;
    // Manta wave: the hand trails the shoulder, the claws trail the hand. Both sides dip under the strain and jerk up once the young are off
    const root = stroke(0) * 0.25 * depth - draw * 0.14 + jerk * 0.36 + drift * 0.3 + dying * 0.4;
    const tip = stroke(1) * 0.38 * depth - draw * 0.1 + blow(s, 0.95) * alive * 0.22 + settle(s.move, 0.12, 3.4) * 0.4 + dying * 0.55;
    const twist = stroke(-1.5) * 0.09 * depth - drift * 0.25;
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const names = WING[i];
      const inner = m * s.turn * 0.05;
      p[names[0]].rz = m * (root - inner); p[names[0]].rx = twist;
      p[names[1]].rz = m * (tip - inner * 1.5);
      p[names[2]].rx = stroke(1.6 + i * 0.3) * 0.13 * depth - drift * 0.4 - draw * 0.2 + jerk * 0.3 + dying * 0.4;
      p[names[2]].ry = m * (Math.sin(t * 0.9 + i) * 0.07 - 0.04);
      p[names[3]].rx = stroke(2.1 + i * 0.3) * 0.17 * depth - drift * 0.45 - draw * 0.25 + jerk * 0.35 + dying * 0.4;
      p[names[3]].ry = m * (Math.sin(t * 0.8 + 1 + i) * 0.08 - draw * 0.15);
    }
    for (let j = 0; j < 3; j++) {
      const joint = p[TAIL[j]];
      joint.rx = stroke(1.6 + j * 0.8) * (0.09 + j * 0.05) * depth - settle(s.move, j * 0.12, 3.4) * 0.4 + jerk * 0.1 - draw * 0.06;
      joint.ry = Math.sin(t * 0.9 - j * 0.9) * 0.13 * alive - s.turn * (0.1 + j * 0.05);
    }
    // The young: thrown clear at contact, then a new one swells out of the cup, folded up at first
    const since = s.sinceAttack - s.contactAt;
    const room = Math.max(0.5, s.attackPeriod - 0.55);
    const gone = since < 0 ? 0 : Math.min(1, since / 0.13);
    const grown = since < 0 || since > room ? 1 : smooth((since - 0.3) / (room - 0.3));
    const flying = since >= 0 && since < 0.13;
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const [body, left, right] = YOUNG[i];
      const q = p[body];
      // They wriggle in fits, never both at once for long, and press down flat while the parent travels
      const fit = Math.max(0, Math.sin(t * 0.9 + i * 2.4) * 1.4 - 0.4) * alive * grown;
      const wriggle = Math.sin(t * 13 + i) * fit * (1 - 0.7 * s.move) + Math.sin(t * 34 + i) * draw * 0.5;
      q.x = m * (gone * 0.12) * (flying ? 1 : 0);
      q.y = flying ? gone * 0.34 : -(1 - grown) * 0.05 + fit * 0.02;
      q.z = flying ? gone * 0.55 : -draw * 0.05 + (1 - grown) * 0.08;
      q.ry = wriggle * 0.2 + (1 - grown) * m * 0.5;
      q.rz = -wriggle * 0.16;
      q.rx = -draw * 0.35 + (flying ? -0.4 * gone : 0) - fit * 0.08 + 0.06 * s.move;
      const size = flying ? 1 - gone * gone * 0.6 : Math.max(0.001, grown + Math.sin(Math.min(1, grown) * Math.PI) * Math.sin(t * 7) * 0.05);
      q.sx = q.sy = q.sz = size;
      const flap = 0.3 - 0.12 * s.move + Math.sin(t * 24 + i * 1.7) * (0.12 * fit + 0.5 * draw) + draw * 0.5 + (flying ? 0.7 : 0) - (1 - grown) * 0.9 - 0.5 * dying;
      p[left].rz = flap; p[right].rz = -flap;
      p[left].ry = 0.45 * s.move + (1 - grown) * 0.8; p[right].ry = -p[left].ry;
    }
    if (s.death > 0) {
      // Folds its wings over its back and rolls out of the sky, tail last
      p.body.y -= s.death * s.death * 2.2;
      p.body.rx += s.death * 0.45;
      p.body.rz += s.death * 0.9;
      p.body.ry = s.death * 0.7;
      p.sacs.sy *= 1 - dying * 0.6;
      p.tail0.rx += dying * 0.35; p.tail1.rx += dying * 0.35;
    }
  });
}
