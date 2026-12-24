import {
  blendAll, carve, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint, type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3,
} from '../../../kit';
import { plateOf } from '../../zerg/carapace';
import { blend, brew, brood, during, frac, froth, thrust } from './denLife';
import { above, carapace, collar, cord, D, folds, heap, hornOf, scythe, turned, wart, type Spot } from './denParts';
import { addRoots, beat, breath, glowPair, growBody, grown, mix, polar, relief, scale, step, turnAbout, tusk } from './shared';

// The hydralisk den's own materials, grown heavier and darker
const SHELL = tint(S.chitin, 0x2a1c1b, { rough: 0.44 });
const RIM = tint(S.chitin, 0x705642, { rough: 0.46 });
const HIDE = tint(S.flesh, 0x4c3238, { rough: 0.58 });
const WORN = tint(S.flesh, 0x80605c, { rough: 0.62 });
// The lurker's back: a red hood scored with dark chevrons under a fan of pale horns
const HOOD_RED = tint(S.chitinTeam, 0xcc8a7c, { team: 0.94, rough: 0.36 });
const HOOD_DARK = tint(S.chitin, 0x1e1418, { rough: 0.42 });
const PALE = { root: tint(S.chitin, 0x3a2a24, { rough: 0.44 }), shaft: tint(S.chitin, 0xd8c096, { rough: 0.42 }), tip: tint(S.chitin, 0xf6e6c0, { rough: 0.36 }) };
const EYE = tint(S.eyeRed, 0xff4a1a, { glow: 1.7 });
const QUILL = { root: tint(D.hornRoot, 0x2c2024), shaftTone: tint(D.hornShaft, 0x877060), tipTone: D.hornTip };

/** Middle line of the hood from the brow to the rear rim: height, z, half width, droop of the sides. */
const HOOD: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.42, 1.3, 0.12, 0.02], [0.68, 1.06, 0.44, 0.13], [0.94, 0.7, 0.8, 0.32], [1.13, 0.26, 1.04, 0.47], [1.2, -0.2, 1.08, 0.52], [1.09, -0.64, 0.88, 0.42], [0.84, -1.04, 0.5, 0.2],
];
/** Smooth curve through one column of the table. */
function hoodAt(t: number, column: 0 | 1 | 2 | 3): number {
  const f = Math.max(0, Math.min(0.9999, t)) * (HOOD.length - 1);
  const i = Math.floor(f);
  const m = f - i;
  const [a, b, c, d] = [HOOD[Math.max(0, i - 1)][column], HOOD[i][column], HOOD[i + 1][column], HOOD[Math.min(HOOD.length - 1, i + 2)][column]];
  return b + 0.5 * m * (c - a + m * (2 * a - 5 * b + 4 * c - d + m * (3 * (b - c) + d - a)));
}
/** Lines of equal `row` are chevrons that point at the maw. */
function hood(u: number, row: number): Vec3 {
  const t = row * 0.66 + 0.34 * Math.abs(u);
  const bend = u * 1.3;
  return [hoodAt(t, 2) * Math.sin(bend) / Math.sin(1.3), hoodAt(t, 0) - hoodAt(t, 3) * (1 - Math.cos(bend)) / (1 - Math.cos(1.3)), hoodAt(t, 1)];
}
/** Plates of the hood, front to back; the first belongs to the head. */
const PLATES = 5;
const PLATE_PARTS = ['head', 'plate1', 'plate2', 'plate3', 'plate4'] as const;
const pivotOf = (i: number): Vec3 => { const [, y, z] = hood(0, (i + 1) / PLATES); return [0, y - 0.05, z]; };

/** Horns of the fan: bearing from straight back, length, height angle, thickness; the pairs hang on two joints a side. */
const FAN: ReadonlyArray<readonly [number, number, number, number]> = [[0, 1.3, 1.0, 0.125], [0.44, 1.26, 0.9, 0.12], [0.86, 1.14, 0.74, 0.115], [1.28, 1.0, 0.56, 0.11], [1.72, 0.84, 0.4, 0.1]];
const FAN_PARTS = ['fan', 'fanL0', 'fanR0', 'fanL1', 'fanR1'] as const;
/** Bearing of the middle of each joint of the fan, from straight back. */
const FAN_BEARINGS = [0, 0.65, -0.65, 1.5, -1.5] as const;
/** Axis each joint of the fan lifts about, square to where its horns point. */
const FAN_AXES = FAN_BEARINGS.map((a) => [Math.cos(a), Math.sin(a)] as const);
const fanRoot = (a: number): Vec3 => [Math.sin(a) * 0.84, 0.78 - 0.1 * Math.abs(Math.sin(a)), -0.3 - Math.cos(a) * 0.56];

/**
 * A hydralisk den that has taken the lurker's shape: six dark stilted limbs hold up its great red hood, scored with chevrons and
 * crowned with a fan of long pale horns. While it works the dark seams glow, and impaling spines come up out of the ground around it.
 */
export function lurkerDen(): Model {
  const b = new ModelBuilder();
  const ember = glowPair(0x3a0c08, 0xff5a22, 1.1);
  const slime = brew(0x1c0605, 0xc8401c, 0.6);
  b.part('root').part('head', pivotOf(0), 'root').part('jawL', [0.36, 0.3, 0.86], 'root').part('jawR', [-0.36, 0.3, 0.86], 'root')
    .part('throat', [0, 0.05, 1.05], 'root').part('froth', [0, 0.09, 1.0], 'root').part('under', [0, 0.6, -0.1], 'root');
  for (let i = 1; i < PLATES; i++) b.part(PLATE_PARTS[i], pivotOf(i), 'root');
  FAN_PARTS.forEach((name, i) => b.part(name, [i === 0 ? 0 : Math.sin(FAN_BEARINGS[i]) * 0.7, 0.66, -0.3 - Math.cos(FAN_BEARINGS[i]) * 0.46], 'root'));
  STABS.forEach(([x, z], i) => b.part(`stab${i}`, [x, 0, z], 'root'));
  for (const [s, side] of SIDES) for (let i = 0; i < LEGS.length; i++) b.part(`leg${side}${i}`, [s * LEGS[i][2][0], 0, LEGS[i][2][2]], 'root');

  // ---- Body: low and broad, hips swelling where the limbs leave it ----
  const body = blendAll(0.26, ellipsoid(0, -0.02, 0, 1.24, 0.42, 1.27), ellipsoid(0, 0.4, -0.26, 0.64, 0.56, 0.96), limb([0, 0.4, 0.4], [0, 0.44, 0.84], 0.4, 0.28),
    mirrorX(ellipsoid(0.62, 0.26, 0.5, 0.3, 0.34, 0.27)), mirrorX(ellipsoid(0.7, 0.3, -0.1, 0.31, 0.36, 0.28)), mirrorX(ellipsoid(0.56, 0.26, -0.74, 0.3, 0.34, 0.27)),
    mirrorX(limb([0.52, 0.1, 0.7], [0.42, 0.07, 1.24], 0.22, 0.14)), mirrorX(limb([0.42, 0.05, 1.24], [0, 0.03, 1.33], 0.13, 0.09)));
  const maw = blendAll(0.12, ellipsoid(0, 0.18, 0.98, 0.33, 0.27, 0.3), ellipsoid(0, 0.24, 0.66, 0.2, 0.2, 0.34));
  const hollow = carve(0.07, body, maw);
  const fold = (x: number, y: number, z: number): number => folds(z * 4.4 + Math.abs(x) * 1.6 + noise3(x * 2.2, y * 2.2, z * 2.2) * 0.55, Math.abs(x) * 4.4 + y * 3);
  const skin = relief(hollow, 0.2, (x, y, z) => (fold(x, y, z) - 0.62) * 0.09 * step(0, 0.05, maw(x, y, z)) + noise3(x * 6, y * 6, z * 6) * 0.022);
  b.addSculpt('root', sculpt(skin, {
    min: [-1.36, -0.05, -1.4], max: [1.36, 1.06, 1.46], cell: 0.075,
    paint: (x, y, z, _nx, ny): Surface => {
      const n = noise3(x * 5, y * 5, z * 5);
      const inside = maw(x, y, z);
      if (inside < 0.09 && z > 0.3) return mix(mix(mix(D.gullet, D.lip, Math.abs(Math.sin(z * 17 + y * 3)) * 0.5), ember.deep, step(0.32, 0.02, y) * 0.75), D.lip, step(0.04, 0.09, inside));
      const f = fold(x, y, z);
      const hide = mix(D.groove, mix(HIDE, WORN, step(0.3, 1, ny + n * 0.4) * step(0.72, 0.95, f)), step(0.4, 0.78, f + n * 0.08));
      return mix(hide, D.foot, step(0.26, 0.02, y + n * 0.06));
    },
  }));
  addRoots(b, 'root', 11, 1.0, 1.42, 0.08, 41, 0.34, 0.24);
  b.addSculpt('throat', brood([0, 0.09, 1.0], 0.38, slime, 8, 20, 6));
  b.addSculpt('froth', froth([0, 0.09, 1.0], 0.29, slime, 4));

  // ---- Hood: plates like roof tiles, each with its free edge toward the maw ----
  for (let i = 0; i < PLATES; i++) {
    b.addSculpt(PLATE_PARTS[i], plateOf({
      grid: [20, 7], thickness: 0.07, rim: RIM,
      at: (u, v) => hood(u, Math.min(1.02, (i + v * 1.22) / PLATES)),
      // The free edge stands clear of the plate in front; a low keel runs down the middle
      relief: (u, v) => 0.01 + 0.075 * (1 - v) ** 1.3 + 0.035 * Math.exp(-((u / 0.09) ** 2)) + 0.022 * Math.cos(u * 15) * Math.abs(u) * (1 - v),
      paint: (u, v) => {
        const a = Math.abs(u);
        const n = noise3(u * 5 + i, v * 2, i * 3) * 0.1;
        const red = mix(HOOD_RED, HOOD_DARK, step(0.46, 0.62, v + n + (a > 0.86 ? 0.2 : 0)));
        return mix(red, RIM, Math.max(step(0.1, 0.02, v), step(0.93, 0.99, a) * 0.8));
      },
    }));
  }
  // Seams that glow up through the dark chevrons while the den works
  for (let i = 0; i < PLATES - 1; i++) {
    b.addSculpt('under', plateOf({
      grid: [16, 2], thickness: 0.03, rim: ember.deep, flush: true,
      at: (u, v) => hood(u * 0.9, (i + 0.8 + (v - 0.5) * 0.3 * (1 - Math.abs(u) ** 3 * 0.8)) / PLATES),
      relief: (_u, v) => 0.03 * Math.sin(v * Math.PI),
      paint: (u, v) => mix(ember.hot, ember.deep, Math.abs(v - 0.5) * 0.9 + Math.abs(u) ** 4 * 0.6 + Math.abs(noise3(u * 7, i, v)) * 0.6),
    }));
  }

  // ---- Fan of long pale horns round the back of the hood ----
  FAN.forEach(([bearing, length, rise, r], i) => {
    for (const s of i === 0 ? [1] : [1, -1]) {
      const part = FAN_PARTS[i === 0 ? 0 : (i > 2 ? 3 : 1) + (s > 0 ? 0 : 1)];
      const a = bearing * s;
      const root = fanRoot(a);
      const go = (d: number, lift: number): Vec3 => [root[0] + Math.sin(a) * Math.cos(rise) * d, root[1] + Math.sin(rise) * d + lift, root[2] - Math.cos(a) * Math.cos(rise) * d];
      b.addSculpt(part, hornOf([go(-0.16, 0), go(length * 0.35, -0.03), go(length * 0.72, 0), go(length, 0.1)], [r, r * 1.02, r * 0.68, 0.004],
        { segments: 9, steps: 14, rings: 7, depth: 0.1, up: [0, 1, 0], shaft: 0.1, tip: 0.45, root: PALE.root, shaftTone: PALE.shaft, tipTone: PALE.tip }));
      b.addSculpt(part, collar({ at: go(0.02, 0), n: [Math.sin(a) * Math.cos(rise), Math.sin(rise), -Math.cos(a) * Math.cos(rise)] } satisfies Spot, r * 0.95, r * 0.9, i + s, 10));
    }
  });

  // ---- Brow over the maw: lip, teeth and two pairs of eyes in the shadow of the first plate ----
  b.addSculpt('head', tusk([[-0.42, 0.34, 0.86], [-0.33, 0.44, 1.06], [0, 0.5, 1.14], [0.33, 0.44, 1.06], [0.42, 0.34, 0.86]], [0.015, 0.055, 0.08, 0.055, 0.015], { segments: 7, steps: 14, rings: 9, ringDepth: 0.14, paint: (_u, x, y, z) => mix(D.lip, D.groove, 0.35 + noise3(x * 12, y * 12, z * 12) * 0.6) }));
  for (let i = 0; i < 7; i++) {
    const a = ((i / 6) * 2 - 1) * 1.3;
    const root: Vec3 = [Math.sin(a) * 0.36, 0.33 + Math.cos(a) * 0.14, 1.02 + Math.cos(a) * 0.12];
    const l = 0.19 - (i % 2) * 0.06;
    b.addSculpt('head', hornOf([[root[0], root[1] + 0.03, root[2]], [root[0] * 0.95, root[1] - l * 0.5, root[2] + 0.05], [root[0] * 0.8, root[1] - l, root[2] + 0.02]], [0.036, 0.026, 0.002], { segments: 6, steps: 6, rings: 3, flutes: 0, shaft: -0.1, tip: 0.2, tipTone: D.tooth }));
  }
  for (const [s] of SIDES) for (const [x, y, z, r] of [[0.3, 0.5, 1.12, 0.045], [0.42, 0.55, 0.96, 0.034]] as const) b.add('head', sphere(r, 8), EYE, { at: [s * x, y, z], scale: [1.3, 0.8, 0.9], rot: [0, s * 0.6, s * -0.35] });
  for (const [s, side] of SIDES) {
    // Hooked mandibles rest on the ground in front of the maw
    const jaw = `jaw${side}`;
    b.addSculpt(jaw, tusk([[s * 0.42, 0.24, 0.7], [s * 0.6, 0.38, 0.92], [s * 0.64, 0.36, 1.08]], [0.13, 0.13, 0.1], { segments: 9, steps: 8, rings: 4, ringDepth: 0.08, paint: (u) => mix(D.hide, D.lip, step(0.6, 1, u)) }));
    b.addSculpt(jaw, scythe([[s * 0.6, 0.38, 0.98], [s * 0.74, 0.42, 1.18], [s * 0.66, 0.26, 1.38], [s * 0.42, 0.06, 1.45]], [0.08, 0.13, 0.11, 0.003], 0.5, [s * 0.6, 0.5, 0.4], 0x2a1c1b, D.hornShaft, 16));
    b.addSculpt(jaw, carapace([[s * 0.44, 0.42, 0.78], [s * 0.64, 0.52, 0.98], [s * 0.74, 0.44, 1.22]], [0.08, 0.13, 0.09, 0.01], { arch: 1.15, up: [s * 0.4, 1, 0], steps: 9, across: 8, rings: 3, keel: 0.05, thickness: 0.05, teeth: 2, team: 0, base: SHELL, rim: RIM }));
  }

  // ---- Six stilted limbs, dark, so that they stand back behind the hood ----
  for (const [s, side] of SIDES) {
    LEGS.forEach(([hip, knee, foot, t], i) => {
      const part = `leg${side}${i}`;
      const at = ([x, y, z]: Vec3): Vec3 => [s * x, y, z];
      const [H, K, F] = [at(hip), at(knee), at(foot)];
      const between = (a: Vec3, c: Vec3, u: number, out: number, up: number): Vec3 => [a[0] + (c[0] - a[0]) * u + s * out, a[1] + (c[1] - a[1]) * u + up, a[2] + (c[2] - a[2]) * u];
      b.addSculpt(part, tusk([H, between(H, K, 0.45, -0.02, 0.1), K], [t * 1.55, t * 1.15, t * 0.8], { segments: 9, steps: 10, rings: 4, ringDepth: 0.08, paint: (u, x, y, z) => mix(mix(D.groove, HIDE, step(-0.3, 0.3, noise3(x * 11, y * 6, z * 11))), D.lip, step(0.8, 1, u)) }));
      b.addSculpt(part, collar({ at: between(H, K, 0.12, 0, 0.04), n: [s * 0.5, 0.86, 0] } satisfies Spot, t * 1.5, t * 0.7, i + s, 10));
      b.addSculpt(part, scythe([between(K, H, 0.12, 0, 0.03), between(K, F, 0.1, 0.07, 0.06), between(K, F, 0.5, 0.1, 0), F], [t * 0.7, t * 1.25, t * 0.95, 0.008], 0.62, [s, 0.5, 0], 0x2a1c1b, D.tooth, 16));
      b.addSculpt(part, turned({ at: between(K, F, 0.04, 0, 0.02), n: [0, 0, 1] }, [[t * 0.5, -t * 1.05], [t * 0.95, -t * 0.8], [t * 1.1, 0], [t * 0.95, t * 0.8], [0.001, t * 1.1]], 9, (q) => mix(HIDE, D.groove, q === 2 ? 0.1 : 0.55), 0.08, i));
      b.addSculpt(part, carapace([between(H, K, 0.18, 0, 0.2), between(H, K, 0.6, 0, 0.18), between(H, K, 0.98, 0.02, 0.13), between(K, F, 0.16, 0.24, 0.12)], [t * 0.9, t * 1.6, t * 1.45, 0.012],
        { arch: 1.2, up: [-s * 0.5, 1, 0], steps: 12, across: 8, rings: 4, keel: 0.05, thickness: 0.05, teeth: 3, team: 0, field: 0.64, base: SHELL, rim: RIM }));
      // The limb has taken root: creep swells round the foot and tendons tie the knee down
      b.addSculpt('root', heap([F[0] - s * 0.03, 0, F[2]], 0.17, 0.07, i * 2 + s));
      const tie: Vec3 = [s * (0.86 - i * 0.03), 0.16, F[2] * 0.82 + 0.1];
      b.addSculpt(part, tusk([between(H, K, 0.72, 0, -0.04), [(tie[0] + K[0]) / 2 - s * 0.05, 0.46, (tie[2] + K[2]) / 2], tie], [0.06, 0.022, 0.07], { segments: 6, steps: 9, paint: (u) => mix(D.lip, HIDE, Math.abs(u - 0.5) * 2) }));
    });
  }

  // ---- The lurker's own weapon: great barbed spines driven up out of the ground all around ----
  STABS.forEach(([x, z, h, thick], i) => {
    const out = 1 / Math.hypot(x, z);
    const lean = (y: number, d: number): Vec3 => [x + x * out * d, y, z + z * out * d];
    b.addSculpt('root', heap([x, 0, z], thick * 1.75, 0.075, i * 1.9));
    b.addSculpt(`stab${i}`, hornOf([lean(-0.18, -0.03), lean(h * 0.4, 0.015), lean(h * 0.75, 0.01), lean(h, -0.05)], [thick, thick * 0.95, thick * 0.6, 0.003],
      { segments: 9, steps: 14, rings: 7, depth: 0.15, up: [0, 0, 1], shaft: 0.14, tip: 0.5, ...QUILL, root: { ...ember.hot, glow: 0.8 } }));
    for (const [q, m] of [[0.42, 1], [0.6, -1]] as const) {
      const w = thick * (1.15 - q * 0.6) * m;
      const side = (k: number, y: number): Vec3 => { const c = lean(y, 0.01); return [c[0] + z * out * k, y, c[2] - x * out * k]; };
      b.addSculpt(`stab${i}`, hornOf([side(w * 0.45, h * q + 0.07), side(w * 1.2, h * q + 0.01), side(w * 1.75, h * q - 0.13)], [thick * 0.42, thick * 0.34, 0.002], { segments: 5, steps: 5, rings: 0, flutes: 0, tip: 0.2, ...QUILL }));
    }
  });
  for (let i = 0; i < 20; i++) {
    const p = polar(i * 2.39996, 0.8 + ((i * 7) % 9) * 0.05, 0);
    if (p[2] > 0.75) continue;
    b.addSculpt('root', wart(above(skin, p[0], p[2]), 0.028 + (i % 4) * 0.01, i));
  }
  for (const [s] of SIDES) {
    for (const z of [0.2, -0.42, -0.95]) b.addSculpt('root', cord(skin, [[s * 0.6, z], [s * 0.82, z + 0.07], [s * 1.0, z - 0.04], [s * 1.14, z + 0.08]], 0.034, S.flesh, D.foot));
  }

  return b.build({ height: 1.85, radius: 1.5 }, animate);
}

/** Seconds for the spines around the den to come up once each, at rest and at work. */
const PROWL = 13;
const IMPALE = 2.4;

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const work = s.busy;
  const alive = 1 - s.death;
  const air = breath(s) * alive;
  const pulse = beat(s) * alive;
  const hurt = 1 - s.health;
  const fall = smooth(s.death * 1.6);

  // --- Hood: the plates lift one after another from the back to the brow, a breath at rest, wide open at work
  for (let i = 0; i < PLATES; i++) {
    const g = grown(s.build, 0.62 - i * 0.09, 0.92 - i * 0.07);
    const late = (PLATES - i) * 0.11;
    const calm = during(frac(clock / 5.6 - late), 0, 0.4) * 0.12 + pulse * 0.02;
    const drive = 0.3 + during(frac(clock / 1.7 - late), 0, 0.7) * 0.7;
    const lifted = blend(calm, drive, work) * alive;
    const plate = p[PLATE_PARTS[i]];
    const fallen = smooth(s.death * 2.2 - i * 0.12);
    scale(plate, g * (1 + air * 0.008));
    plate.rx = -lifted * 0.2 - fallen * 0.04 + (1 - g) * 0.4;
    plate.y = lifted * 0.05 - smooth(s.death * 9) * 0.05 - fallen * 0.04 * (i % 2) - hurt * 0.02 * (i % 2);
    plate.ry = plate.rz = fallen * (i % 2 ? 0.07 : -0.06) + hurt * 0.04 * (i % 2 ? 1 : -1);
  }
  // Out of sight in the seams until the den works
  p.under.y = -0.17 + work * (0.25 + pulse * 0.05) * alive - fall * 0.3;
  scale(p.under, grown(s.build, 0.5, 0.95) * (1 - 0.1 * fall));

  // --- Fan: spreads and closes with the breath, rattles now and then, bristles at work and falls flat at the end
  const rattle = Math.max(during(frac(clock / 7.3), 0, 0.09), work * during(frac(clock / 1.7), 0, 0.45)) * alive;
  for (let i = 0; i < FAN_PARTS.length; i++) {
    const horn = p[FAN_PARTS[i]];
    const g = grown(s.build, 0.42 + (i >> 1) * 0.09, 0.84 + (i >> 1) * 0.07);
    const [ax, az] = FAN_AXES[i];
    const open = Math.sin(clock * 0.9 - (i >> 1) * 0.7) * 0.03 + work * 0.07 + rattle * Math.sin(clock * 34 + i * 2) * 0.03 - (1 - g) * 0.9;
    scale(horn, g);
    turnAbout(horn, ax, 0, az, -(open * alive + smooth(s.death * 1.9 - (i >> 1) * 0.2) * 0.75));
    horn.y = -0.3 * fall;
  }

  // --- Head: looks about, chews on what lies in the maw; gapes and tears at it while at work
  const head = grown(s.build, 0.35, 0.9);
  const chew = blend(during(frac(clock / 6.3), 0, 0.12) + during(frac(clock / 6.3), 0.14, 0.26), 0.35 + 0.65 * Math.max(0, Math.sin(clock * 3.4)), work) * alive;
  p.head.rx -= work * 0.03 * Math.sin(clock * 3.4) * alive;
  p.head.ry += (Math.sin(clock * 0.41) * 0.05 + Math.sin(clock * 0.17) * 0.03) * alive;
  scale(p.jawL, head);
  scale(p.jawR, head);
  p.jawL.ry = -chew * 0.2 + air * 0.02 + fall * 0.55;
  p.jawR.ry = -p.jawL.ry;
  p.jawL.rx = p.jawR.rx = -chew * 0.08;

  // --- Maw: fills while the den grows, seethes at work
  const level = -0.06 * (1 - grown(s.build, 0.1, 0.6)) - 0.03 * hurt;
  p.throat.y = level + work * 0.025 - 0.05 * s.death;
  p.throat.sx = p.throat.sz = 1 + 0.45 * fall;
  p.froth.y = level + blend(-0.07, 0.03 + 0.01 * Math.sin(clock * 5.1), work) - 0.1 * s.death;
  p.froth.sy = 1 + work * 0.5 * Math.sin(clock * 3.7);
  p.froth.ry = clock * 0.35;

  // --- Spines round the den: they come up one after another, slowly at rest, a drumroll at work
  for (let i = 0; i < STABS.length; i++) {
    const stab = p[STAB_PARTS[i]];
    const place = i / STABS.length;
    const calm = 0.2 + 0.8 * thrust(frac(clock / PROWL - place), 0.022, 0.2, 0.32);
    const drive = 0.12 + 0.88 * thrust(frac(clock / IMPALE - place), 0.05, 0.24, 0.62);
    const raised = blend(calm, drive, work) * smooth(Math.min(1, Math.max(0, s.build * 7 - 6 - place * 0.3) * 1.5)) * (1 - 0.6 * smooth(s.death * 1.8 - place * 0.5)) + 0.25 * fall;
    stab.y = (raised - 1) * STABS[i][2];
    stab.rz = Math.sin(clock * 0.9 + i * 2) * 0.012 * alive - Math.sign(STABS[i][0]) * fall * 0.12;
    stab.rx = Math.sin(clock * 0.8 + i * 1.3) * 0.012 * alive;
  }

  // --- Limbs: feet stay planted, the knees rise and lean with each breath; they fold inward at the end
  for (let k = 0; k < 2; k++) {
    const m = k === 0 ? 1 : -1;
    for (let i = 0; i < LEGS.length; i++) {
      const leg = p[LEG_PARTS[k][i]];
      const g = grown(s.build, 0.1 + i * 0.1, 0.66 + i * 0.08);
      const flex = blend(Math.sin(clock * 1.3 - i * 0.7 - k * 0.5), Math.sin(clock * 2.9 - i * 0.7 - k * 0.5), work) * alive;
      const buckle = smooth(s.death * 2.1 - i * 0.22 - k * 0.12);
      scale(leg, g);
      leg.sy = g * (1 + flex * (0.022 + 0.02 * work)) * (1 - 0.25 * buckle);
      leg.rz = m * (flex * 0.014 + buckle * 0.42 - hurt * 0.03);
      leg.rx = buckle * (1 - i) * -0.22;
    }
  }

  if (s.death <= 0) return;
  const t = smooth(s.death);
  p.root.sy *= 1 - 0.1 * smooth(s.death * 9) - 0.5 * t;
  p.root.sx *= 1 + 0.05 * t;
  p.root.sz *= 1 + 0.05 * t;
  p.root.rz += Math.sin(s.death * 40) * 0.025 * (1 - t);
}

const SIDES = [[1, 'L'], [-1, 'R']] as const;
/** Hip, knee, foot and thickness. */
const LEGS: ReadonlyArray<readonly [Vec3, Vec3, Vec3, number]> = [
  [[0.56, 0.36, 0.46], [0.98, 0.92, 0.72], [1.27, 0, 0.98], 0.105], [[0.62, 0.36, -0.1], [1.08, 1.02, -0.08], [1.38, 0, -0.04], 0.115], [[0.5, 0.34, -0.7], [0.98, 0.7, -0.9], [1.22, 0, -1.14], 0.1],
];
/** Ground position, height and thickness of the spines around the den, in the order they come up. */
const STABS: ReadonlyArray<readonly [number, number, number, number]> = [[0.98, 1.24, 0.72, 0.1], [1.42, 0.46, 0.9, 0.11], [-1.42, 0.46, 0.86, 0.11], [-0.98, 1.24, 0.76, 0.1]];
const STAB_PARTS = STABS.map((_, i) => `stab${i}`);
const LEG_PARTS = [LEGS.map((_, i) => `legL${i}`), LEGS.map((_, i) => `legR${i}`)];
