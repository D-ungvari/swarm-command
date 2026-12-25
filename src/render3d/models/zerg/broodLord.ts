import {
  ball, blendAll, carve, clamp01, Detail, ellipsoid, limb, mirrorX, noise3, ring, S, sculpt, smooth, sphere, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { along, bank, chainCoord, FlyerBuilder, mixPoint, mixSurface, onSurface, segment, tube } from './flyerKit';
import { blade, bump, grain, HIDE, hornPaint, patch, pointing, profile, relief, settle, spike, step } from './flyerParts';
import { blister, EYES, SHOULDER, youngShapes } from './broodYoung';

const WING = [['wingL0', 'wingL1', 'clawL0', 'clawL1'], ['wingR0', 'wingR1', 'clawR0', 'clawR1']] as const;
const TAIL = ['tail0', 'tail1', 'tail2'] as const;
/** The rolled up young, its blades, and the skin it grows in; one of each on either wing. */
const YOUNG = [['broodL', 'bladesL', 'caulL'], ['broodR', 'bladesR', 'caulR']] as const;
/** Seconds: how long the load is taken up, how long the fling lasts, and when its force is spent. */
const LOAD = 0.62;
const WHIP = 0.09;
const THROWN = 0.85;
/** The second of the young leaves this much later; as the effects do it. */
const GAP = 0.1;
const ROOT = 0.42;
const ELBOW = 0.8;

/** Dorsal shield: height and half width from the hood (z = 0.8) to the tail root (z = -1). */
const NOSE = 0.8;
const BACK = -1;
const ridgeY = (z: number): number => profile([0.12, 0.235, 0.3, 0.29, 0.225, 0.145, 0.095], (NOSE - z) / (NOSE - BACK));
const ridgeW = (z: number): number => profile([0.21, 0.31, 0.275, 0.23, 0.18, 0.125, 0.08], (NOSE - z) / (NOSE - BACK));

/** Wing skin in the owner's colour, dark where it hangs loose and along the veins. */
const WEB: Surface = { color: 0x6e3834, metal: 0, rough: 0.52, team: 0.6, detail: Detail.Flesh };
const WEB_DARK: Surface = { color: 0x2a1418, metal: 0, rough: 0.58, team: 0.2, detail: Detail.Flesh };
const WEB_TEAM: Surface = { color: 0xc4837a, metal: 0, rough: 0.46, team: 0.93, detail: Detail.Flesh };
/** Bare flesh of the hull and the head. */
const FLESH = tint(HIDE.skin, 0x84403c, { team: 0.3 });
const FLESH_DEEP = tint(HIDE.skinDeep, 0x3c1a1e);
const FLESH_PALE = tint(HIDE.skinPale, 0xbc7c68);
/** The hood over its head. */
const HOOD = tint(S.chitinTeam, 0xc48678, { team: 0.92, rough: 0.4 });
/** Eggs and the skin round the young: warm where the light comes through. */
const EGG: Surface = { color: 0xa8482c, metal: 0, rough: 0.28, team: 0.5, glow: 0.03, detail: Detail.Flesh };
const EGG_LIT: Surface = { color: 0xff9a58, metal: 0, rough: 0.24, team: 0.15, glow: 0.2, detail: Detail.Flesh };
const EGG_DEEP: Surface = { color: 0x3a1618, metal: 0, rough: 0.4, team: 0.5, detail: Detail.Flesh };
/** Raw floor of a nest that has just been emptied. */
const RAW: Surface = { color: 0xff9464, metal: 0, rough: 0.2, team: 0.2, glow: 0.55, detail: Detail.Flesh };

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
  const n = noise3(s * 14 + v * 6, v * 9 - s * 5, 7) * 0.35;
  // Vessels fan out from the arm to the free edge and fork on the way
  const fan = s * 15 + 0.5 * Math.sin(v * 4 + s * 9);
  const vein = Math.max(bump(fan - Math.floor(fan), 0.5, 0.09), step(0.45, 0.65, v) * bump((fan + 0.5) - Math.floor(fan + 0.5), 0.5 + 0.12 * (1 - v), 0.07));
  const flush = clamp01(1.25 - s * 0.35 - Math.abs(v - 0.45) * 0.9 + n * 0.5);
  const skin = mixSurface(mixSurface(WEB, WEB_TEAM, flush), WEB_DARK, clamp01((v - 0.84) * 4 + n * 0.3) + vein * 0.5 + bump(v, 0, 0.12) * 0.6);
  return mixSurface(skin, mixSurface(HIDE.shell, HIDE.shellDeep, 0.3 - n), finger * 0.9 + (v > 0.97 ? 0.6 : 0));
}

/** Middle of the nest on the left wing, and how it is tilted. */
const NEST: Vec3 = wingPoint(0.42, 0.62);
const NEST_TILT: Vec3 = [-0.1, 0.12, 0];
/** Height of the young above the floor of its nest. */
const SITS = 0.085;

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

/** Living bomber: a manta of flesh under a shell spine, eggs along its flanks, a nest with one of its young on either wing and great claws ahead. */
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
    ellipsoid(0, 0.02, 0.2, 0.43, 0.19, 0.42), ellipsoid(0, 0.02, -0.12, 0.38, 0.16, 0.42), ellipsoid(0, 0.02, -0.5, 0.22, 0.13, 0.5), ellipsoid(0, -0.13, 0.02, 0.29, 0.2, 0.46),
    mirrorX(limb([0.2, 0.03, 0.08], [0.45, 0.08, 0.1], 0.14, 0.09)), mirrorX(limb([0.2, 0.03, 0.34], [0.4, 0.08, 0.4], 0.13, 0.09)));
  const hide = relief(hull, (x, y, z) => {
    const belly = y < 0 ? Math.sin(z * 34 + Math.abs(x) * 6) * 0.012 : 0;
    return belly + noise3(x * 8, y * 8, z * 8) * 0.018 + noise3(x * 18, y * 18, z * 18) * 0.006;
  });
  b.addSculpt('body', sculpt(hide, {
    min: [-0.56, -0.42, -1.02], max: [0.56, 0.3, 0.74], cell: 0.05, occlusion: 0,
    paint: (x, y, z) => {
      const n = noise3(x * 7, y * 7, z * 7) * 0.5;
      if (y > 0.03) return mixSurface(mixSurface(WEB, WEB_TEAM, 0.55 + n), FLESH_DEEP, 0.25 - n);
      return mixSurface(mixSurface(FLESH_DEEP, FLESH, 0.6 + n), FLESH_PALE, (-0.1 - y) * 4 + n * 0.6);
    },
  }));

  // Shell spine: broad dark shingles with pale edges, ending in a hood in the owner's colour over the head
  const PLATES = 8;
  for (let i = 0; i < PLATES; i++) {
    const f = i / PLATES;
    const front = NOSE - 0.02 - 1.72 * f ** 0.92;
    const length = 0.36 - 0.1 * f;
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
        // The hood takes the light; the plates behind it stay dark, so that the wings on both sides stand out
        if (hood) return mixSurface(mixSurface(HOOD, HIDE.shellDeep, (1 - v) * 0.25 + g * 0.5 + bump(Math.abs(x), 0.32, 0.08) * 0.5), HIDE.shellRim, step(0.88, 1, v) * 0.8 + crest * 0.2);
        const base = mixSurface(HIDE.shellDeep, HIDE.shell, -0.1 + v * 0.7 + g * 0.6);
        return mixSurface(base, HIDE.shellRim, crest * 0.3 * v + step(0.86, 0.98, v) * 0.85 + g * 0.25);
      },
    }));
    if (i > 1) {
      const z = front - length * 0.9;
      b.addSculpt('body', spike([[0, ridgeY(z) + 0.02, z + 0.06], [0, ridgeY(z) + 0.09, z + 0.01], [0, ridgeY(z) + 0.13, z - 0.1]], 0.04 - f * 0.014, { around: 6, steps: 6 }));
    }
  }

  // Eggs on their way to the nests: they swell out of fleshy sockets on both flanks, largest behind the shoulder
  const lips = tint(FLESH, 0x6a3a34, { rough: 0.34, team: 0.35 });
  const eggs: ReadonlyArray<readonly [number, number, number]> = [[0.375, 0.3, 1], [0.36, -0.02, 1.1], [0.29, -0.31, 0.85]];
  eggs.forEach(([x, z, size], i) => {
    const at = onSurface(hull, [x * 0.86, 0, z], [0.14, 1, 0], 0.012);
    const way: Vec3 = [0.34, 1, 0.1];
    const r: Vec3 = [0.1 * size, 0.09 * size, 0.13 * size];
    for (const m of [1, -1]) {
      const place = pointing([way[0] * m, way[1], way[2]], [at[0] * m, at[1], at[2]]);
      b.addSculpt('sacs', blister(r, i + (m > 0 ? 0 : 7), 13, EGG_DEEP, EGG, EGG_LIT), place);
      b.add('body', ring(1, 0.2, 16, 6), lips, { ...place, scale: [r[0] * 1.02, r[1] * 1.1, r[2] * 1.02] });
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
    paint: (t, a) => (t < 0.05 ? FLESH_DEEP : mixSurface(hornPaint(t * 1.02 + 0.08, a), HIDE.shellDeep, 0.6 - t * 7)),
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
      if (d < 0.014 && z > 0.6) return z < 0.8 ? EGG_LIT : EGG_DEEP;
      return mixSurface(mixSurface(FLESH, FLESH_DEEP, 0.35 + noise3(x * 8, y * 8, z * 8) * 0.6), FLESH_PALE, bump(z, 0.87, 0.035) * 0.7);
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
        return a < 1.6 ? mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, f * 1.5), HIDE.shellRim, (f - 0.6) * 1.8) : FLESH_DEEP;
      },
    },
  });
  for (let i = 0; i < 7; i++) {
    const p = along(tail, 0.12 + i * 0.115);
    const l = 0.27 * (1 - i * 0.09);
    const quill = spike([[0.02, p[1] - 0.01, p[2] + 0.03], [0.06 + l * 0.35, p[1] + 0.05, p[2] - 0.02], [0.06 + l * 0.8, p[1] - 0.01, p[2] - 0.1], [0.05 + l, p[1] - 0.1, p[2] - 0.2]], 0.032 * (1 - i * 0.07), { steps: 9, around: 6 });
    b.addSculpt(p[2] > -1.05 ? 'tail0' : p[2] > -1.3 ? 'tail1' : 'tail2', quill, {}, { mirror: true });
  }

  // A nest on either wing: a gum rim round a raw hollow, with one of the young rolled up in it
  const young = youngShapes();
  const caul = blister([0.17, 0.15, 0.19], 3, 16, EGG_DEEP, EGG, EGG_LIT);
  const hollow = patch({
    grid: [18, 4], thickness: 0.01, out: [0, 1, 0], rim: EGG_DEEP,
    point: (u, v) => [Math.sin(u * Math.PI * 2) * v * 0.185, 0.004 + 0.022 * v * v, Math.cos(u * Math.PI * 2) * v * 0.2],
    paint: (u, v) => mixSurface(RAW, EGG_DEEP, (v - 0.35) * 1.9 + noise3(Math.sin(u * 6.28) * 3, v * 4, Math.cos(u * 6.28) * 3) * 0.5),
  });
  YOUNG.forEach(([body, blades, skinned], side) => {
    const m = side ? -1 : 1;
    const wing = WING[side][0];
    const rot: Vec3 = [NEST_TILT[0], NEST_TILT[1] * m, 0];
    const floor: Vec3 = [NEST[0] * m, NEST[1] + 0.03, NEST[2]];
    const at: Vec3 = [floor[0], floor[1] + SITS, floor[2]];
    const hinge: Vec3 = [at[0], at[1] + SHOULDER[1], at[2] + SHOULDER[2]];
    b.part(body, at, wing).part(blades, hinge, body).part(skinned, floor, wing);
    for (const shape of young.body) b.addSculpt(body, shape, { at, rot });
    b.addSculpt(blades, young.blade, { at, rot }).addSculpt(blades, young.blade, { at, rot, scale: [-1, 1, 1] });
    for (const [x, y, z] of EYES) for (const e of [1, -1]) b.add(body, sphere(0.014, 5), young.eye, { at: [at[0] + e * x, at[1] + y, at[2] + z] });
    b.addSculpt(skinned, caul, { at: [floor[0], floor[1] + 0.05, floor[2]], rot });
    b.add(wing, ring(1, 0.17, 22, 7), HIDE.shellRim, { at: [floor[0], floor[1] + 0.012, floor[2]], rot, scale: [0.185, 0.26, 0.205] });
    b.add(wing, ring(1, 0.16, 22, 6), lips, { at: [floor[0], floor[1] - 0.004, floor[2]], rot, scale: [0.215, 0.26, 0.235] });
    b.addSculpt(wing, hollow, { at: floor, rot });
  });

  return b.build({ height: 0.6, radius: 1.12, hover: 2.3, muzzles: [{ part: 'broodL', at: [NEST[0], NEST[1] + 0.03 + SITS, NEST[2]] }, { part: 'broodR', at: [-NEST[0], NEST[1] + 0.03 + SITS, NEST[2]] }] }, (p, s) => {
    const dying = smooth(s.death * 3);
    // On the ground after this share of its death; then the wings fall open
    const flat = smooth((s.death - 0.7) / 0.14);
    const alive = 1 - dying;
    const t = s.time + s.seed * 50;
    const still = 1 - s.move;
    // Its weapon hits the moment an attack begins, so all of the windup lies before: wings and nests sink under the load, and in
    // the last tenth of a second everything is flung up. In a lull with prey in reach it waits with the wings half lowered
    const since = s.sinceAttack - s.contactAt;
    const due = s.attackPeriod - since;
    const chained = since < 0 || due > LOAD ? 0 : due > 0 ? smooth((1 - due / LOAD) * 1.5) : 1 - 0.45 * smooth(-due / 0.3);
    const whip = since < 0 ? 1 : due > 0 && due < WHIP ? 0.45 * (1 - due / WHIP) ** 2 : due <= 0 ? 0.45 * (1 - smooth(-due / 0.2)) : 0;
    const draw = (since < 0 ? 1 : chained * (1 - whip)) * s.combat * alive;
    const jerk = (Math.max(whip, since >= 0 && since < THROWN ? Math.min(1, 0.45 + since / 0.12) * (1 - smooth((since - 0.12) / (THROWN - 0.12))) : 0)) * s.combat * alive;
    // Slow beats of a great weight: it drops while the wings rise, hangs, and is heaved up by the downstroke
    const beat = t * 1.05 + s.stride * 0.85;
    const stroke = (lag: number): number => Math.sin(beat - lag + 0.55 * Math.sin(beat - lag));
    const depth = (0.6 + 0.4 * s.move) * alive * (1 - 0.6 * draw);
    const drift = settle(s.move, 0, 2.7);
    p.body.y = -stroke(0.6) * 0.17 * depth - draw * 0.11 - jerk * 0.13;
    p.body.z = stroke(1.2) * 0.05 * s.move + drift * 0.26 - jerk * 0.07;
    p.body.rx = 0.07 * s.move + stroke(1.6) * 0.06 * depth - drift * 0.32 - draw * 0.1 + jerk * 0.13;
    p.body.rz = bank(s.turn, 0.28) + Math.sin(t * 0.42) * 0.04 * still * alive;
    // The eggs hang behind the movement of the hull
    p.sacs.sx = p.sacs.sz = 1 + draw * 0.03;
    p.sacs.sy = 1 + stroke(1.3) * 0.07 * depth + Math.sin(t * 1.7) * 0.025 + draw * 0.12 - jerk * 0.14;
    p.head.rx = -p.body.rx * 0.6 + stroke(2.2) * 0.08 * depth + drift * 0.15 - draw * 0.12 + jerk * 0.2;
    p.head.ry = Math.sin(t * 0.45) * 0.16 * still * (1 - s.combat) + s.aim * 0.12 * s.combat + s.turn * 0.09;
    const gape = 0.04 + Math.sin(t * 1.1) * 0.07 + draw * 0.14 + jerk * 0.36;
    p.mandL.ry = gape; p.mandR.ry = -gape;
    const scoop = 0.03 + Math.sin(t * 1.1 - 0.9) * 0.08 + draw * 0.1 + jerk * 0.36;
    p.jawL.rx = p.jawR.rx = scoop;
    p.jawL.ry = scoop * 0.4; p.jawR.ry = -scoop * 0.4;
    // Manta wave: the hand trails the shoulder, the claws trail the hand
    const root = stroke(0) * 0.3 * depth - draw * 0.24 + jerk * 0.42 + drift * 0.3 + dying * 0.75 * (1 - flat) + 0.1 * flat;
    const tip = stroke(1.1) * 0.42 * depth - draw * 0.2 + jerk * 0.34 + settle(s.move, 0.12, 2.7) * 0.4 + dying * 0.6 * (1 - flat) + 0.12 * flat;
    const twist = stroke(-1.5) * 0.09 * depth - drift * 0.25;
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const names = WING[i];
      const inner = m * s.turn * 0.05;
      p[names[0]].rz = m * (root - inner); p[names[0]].rx = twist;
      p[names[1]].rz = m * (tip - inner * 1.5);
      p[names[2]].rx = stroke(1.7 + i * 0.3) * 0.15 * depth - drift * 0.4 - draw * 0.25 + jerk * 0.4 + dying * 0.4;
      p[names[2]].ry = m * (Math.sin(t * 0.8 + i) * 0.07 - 0.04);
      p[names[3]].rx = stroke(2.2 + i * 0.3) * 0.2 * depth - drift * 0.45 - draw * 0.3 + jerk * 0.45 + dying * 0.4;
      p[names[3]].ry = m * (Math.sin(t * 0.7 + 1 + i) * 0.08 - draw * 0.15);
    }
    for (let j = 0; j < 3; j++) {
      const joint = p[TAIL[j]];
      joint.rx = stroke(1.6 + j * 0.8) * (0.1 + j * 0.05) * depth - settle(s.move, j * 0.12, 2.7) * 0.4 + jerk * 0.14 - draw * 0.08;
      joint.ry = Math.sin(t * 0.8 - j * 0.9) * 0.13 * alive - s.turn * (0.1 + j * 0.05);
    }
    // The nests. A young one is gone in the frame in which the effects throw it, the right one a tenth of a second after the left.
    // The raw floor lies open for a moment, then a caul swells out of it, tears, and the next one sits there
    const pace = Math.min(1, s.attackPeriod / 1.6);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const [body, blades, skinned] = YOUNG[i];
      const q = p[body];
      const c = p[skinned];
      const age = (since - i * GAP) / pace;
      const empty = age > 0.004 && age < 5;
      const swell = empty ? smooth((age - 0.2) / 0.62) : 1;
      const torn = empty ? smooth((age - 0.86) / 0.16) : 1;
      const caul = Math.max(0.001, swell * (1 - torn));
      c.sx = c.sz = Math.max(0.001, swell * (1 - torn * 0.4) * (torn < 1 ? 1 : 0) * (1 + Math.sin(age * 19) * 0.04));
      c.sy = caul * (1 + Math.sin(age * 19 + 1.5) * 0.09);
      // It squirms in fits, never both at once for long, and lies flat while the parent travels
      const fit = Math.max(0, Math.sin(t * 0.9 + i * 2.4) * 1.5 - 0.5) * alive * torn;
      const wake = empty ? Math.max(0, Math.sin(Math.min(1, Math.max(0, (age - 0.86) / 0.4)) * Math.PI)) : 0;
      const wriggle = Math.sin(t * 13 + i) * fit * (1 - 0.7 * s.move) + Math.sin(t * 31 + i) * draw * 0.35;
      const size = empty && age < 0.6 ? 0.001 : Math.max(0.001, empty ? 0.7 + 0.3 * smooth((age - 0.86) / 0.3) + wake * 0.1 : 1);
      q.sx = q.sz = size;
      q.sy = size * (1 - draw * 0.16 + jerk * 0.12 + Math.sin(t * 2.6 + i) * 0.02) * (1 - 0.3 * dying);
      q.y = wake * 0.05 + fit * 0.015 - draw * 0.022 + (since < 0 ? 0 : jerk * 0.05) - (empty && age < 0.9 ? 0.03 : 0);
      q.z = -draw * 0.03;
      q.ry = wriggle * 0.2 + m * wake * 0.3;
      q.rz = -wriggle * 0.16;
      q.rx = -draw * 0.3 + jerk * 0.25 - fit * 0.08;
      // Blades clenched over the face before the throw, thrown open when it wakes
      p[blades].rx = -wake * 0.8 - fit * 0.2 * (1 + Math.sin(t * 17 + i)) + draw * 0.12;
    }
    if (s.death > 0) {
      // The wings are blown up over its back; it rolls out of the sky, strikes on its back and lies belly up with them spread flat
      const way = s.seed < 0.5 ? 1 : -1;
      const drop = Math.min(1, s.death / 0.72);
      p.body.y -= 2.46 * drop * drop * (0.7 + 0.3 * drop);
      p.body.rx += 0.5 * dying * (1 - flat);
      p.body.rz += way * (1.6 * drop + 1.25 * flat);
      p.body.ry = way * 0.9 * drop;
      p.body.sy = 1 - 0.25 * flat;
      p[WING[way > 0 ? 0 : 1][1]].ry = way * 0.7 * flat;
      p.head.rz = way * 0.5 * flat; p.head.rx = 0.2 * flat; p.head.ry = way * 0.35 * flat;
      p.sacs.sy *= 1 - dying * 0.6;
      p.tail0.rx += dying * 0.35; p.tail1.rx += dying * 0.35;
    }
  });
}
