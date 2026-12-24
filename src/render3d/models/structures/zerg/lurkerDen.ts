import {
  blendAll, carve, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, tint, type AnimState, type Model, type Poses, type Sculpt, type Surface, type Vec3,
} from '../../../kit';
import { blend, brew, brood, bubble, during, frac, froth, thrust } from './denLife';
import { above, beside, blister, carapace, collar, cord, D, folds, heap, hornOf, merge, push, scythe, turned, wart, type Spot } from './denParts';
import { addRoots, beat, breath, glowPair, growBody, grown, mix, polar, relief, scale, step, tusk } from './shared';

// The hydralisk den's own materials, grown heavier and darker
const SHELL = tint(S.chitin, 0x2a1c1b, { rough: 0.44 });
const RIM = tint(S.chitin, 0x705642, { rough: 0.46 });
const HIDE = tint(S.flesh, 0x4c3238, { rough: 0.58 });
const WORN = tint(S.flesh, 0x80605c, { rough: 0.62 });
const QUILL = { root: tint(D.hornRoot, 0x2c2024), shaftTone: tint(D.hornShaft, 0x877060), tipTone: D.hornTip };

/**
 * A hydralisk den that has taken the lurker's shape: six stilted limbs straddle a low plated hump whose back
 * has split open, and impaling spines push up through the glowing rift and out of the ground around it.
 */
export function lurkerDen(): Model {
  const b = new ModelBuilder();
  const ember = glowPair(0x1c1a70, 0x8088ff, 0.95);
  const slime = brew(0x0c0c34, 0x6a70f4, 0.8);
  b.part('root').part('hump', [0, 0.3, -0.2], 'root').part('head', [0, 0.5, 0.55], 'root').part('jawL', [0.36, 0.3, 0.86], 'root').part('jawR', [-0.36, 0.3, 0.86], 'root')
    .part('throat', [0, 0.05, 1.05], 'root').part('froth', [0, 0.09, 1.0], 'root').part('sacs', [0, 0.1, 0], 'root');
  EMBERS.forEach((spots, i) => b.part(`ember${i}`, [0, 0.62, spots[0][2]], 'hump'));
  STABS.forEach(([x, z], i) => b.part(`stab${i}`, [x, 0, z], 'root'));
  for (let i = 0; i < SPINES.length; i++) b.part(`spine${i}`, [SPINES[i][4], 0.4, SPINES[i][0]], 'root');
  for (const [s, side] of SIDES) for (let i = 0; i < LEGS.length; i++) b.part(`leg${side}${i}`, [s * LEGS[i][2][0], 0, LEGS[i][2][2]], 'root');

  // ---- Body: low and broad, hips swelling where the limbs leave it ----
  const body = blendAll(0.26, ellipsoid(0, -0.02, 0, 1.24, 0.42, 1.27), ellipsoid(0, 0.4, -0.26, 0.64, 0.56, 0.96), limb([0, 0.4, 0.4], [0, 0.44, 0.84], 0.4, 0.28),
    mirrorX(ellipsoid(0.62, 0.26, 0.5, 0.3, 0.34, 0.27)), mirrorX(ellipsoid(0.7, 0.3, -0.1, 0.31, 0.36, 0.28)), mirrorX(ellipsoid(0.56, 0.26, -0.74, 0.3, 0.34, 0.27)),
    mirrorX(limb([0.52, 0.1, 0.7], [0.42, 0.07, 1.24], 0.22, 0.14)), mirrorX(limb([0.42, 0.05, 1.24], [0, 0.03, 1.33], 0.13, 0.09)));
  const maw = blendAll(0.12, ellipsoid(0, 0.18, 0.98, 0.33, 0.27, 0.3), ellipsoid(0, 0.24, 0.66, 0.2, 0.2, 0.34));
  const rift = blendAll(0.1, ellipsoid(0, 0.98, -0.34, 0.23, 0.5, 0.72), ellipsoid(0.03, 0.9, 0.12, 0.16, 0.4, 0.26));
  const hollow = carve(0.07, carve(0.09, body, maw), rift);
  const fold = (x: number, y: number, z: number): number => folds(z * 4.4 + Math.abs(x) * 1.6 + noise3(x * 2.2, y * 2.2, z * 2.2) * 0.55, Math.abs(x) * 4.4 + y * 3);
  const skin = relief(hollow, 0.2, (x, y, z) => (fold(x, y, z) - 0.62) * 0.09 * step(0, 0.05, Math.min(maw(x, y, z), rift(x, y, z))) + noise3(x * 6, y * 6, z * 6) * 0.022);
  // Dim, so that the light of the rift comes from the brood in it and goes out with it
  const lining: Surface = { ...ember.hot, color: 0x4a48b8, glow: 0.3 };
  b.addSculpt('root', sculpt(skin, {
    min: [-1.36, -0.05, -1.4], max: [1.36, 1.06, 1.46], cell: 0.075,
    paint: (x, y, z, _nx, ny): Surface => {
      const n = noise3(x * 5, y * 5, z * 5);
      const split = rift(x, y, z);
      if (split < 0.09 && y > 0.3) return mix(mix(lining, ember.deep, step(0.5, 0.9, y + n * 0.5)), D.lip, step(0.05, 0.09, split) * 0.9);
      const inside = maw(x, y, z);
      if (inside < 0.09 && z > 0.3) return mix(mix(mix(D.gullet, D.lip, Math.abs(Math.sin(z * 17 + y * 3)) * 0.5), ember.deep, step(0.32, 0.02, y) * 0.75), D.lip, step(0.04, 0.09, inside));
      const f = fold(x, y, z);
      const hide = mix(D.groove, mix(HIDE, WORN, step(0.3, 1, ny + n * 0.4) * step(0.72, 0.95, f)), step(0.4, 0.78, f + n * 0.08));
      return mix(hide, D.foot, step(0.26, 0.02, y + n * 0.06));
    },
  }), {}, { skin: { part: 'hump', weight: (_x, y) => step(0.3, 0.7, y) } });
  addRoots(b, 'root', 11, 1.0, 1.42, 0.08, 41, 0.34, 0.24);
  b.addSculpt('throat', brood([0, 0.09, 1.0], 0.38, slime, 8, 20, 6));
  b.addSculpt('froth', froth([0, 0.09, 1.0], 0.29, slime, 4));

  // ---- Shell plates folded back on either side of the rift ----
  for (const [s] of SIDES) {
    PLATES.forEach(([z, y, reach, w], i) => {
      b.addSculpt('hump', carapace([[s * 0.26, y + 0.14, z + 0.03], [s * (0.23 + reach * 0.4), y + 0.1, z], [s * (0.23 + reach * 0.75), y - 0.18, z - 0.04], [s * (0.23 + reach * 0.92), y - 0.42, z - 0.08]], [w * 0.7, w, w * 0.85, 0.015],
        { arch: 1.1, steps: 12, across: 7, rings: 4, keel: 0.07, thickness: 0.07, teeth: 3, toothDepth: 0.2, team: i % 2 ? 0.2 : 1, field: 0.64, base: SHELL, rim: RIM }));
      // Curled inner edge, torn where the shell gave way
      if (i < 4) b.addSculpt('hump', hornOf([[s * 0.25, y + 0.05, z - 0.07], [s * 0.27, y + 0.26, z - 0.09], [s * 0.4, y + 0.42 + (i % 2) * 0.08, z - 0.19]], [0.055, 0.04, 0.002], { segments: 6, steps: 8, rings: 4, flutes: 0, tip: 0.35, ...QUILL }));
    });
  }
  for (let i = 1; i >= 0; i--) {
    const z = -1.0 - i * 0.18;
    b.addSculpt('hump', carapace([[0, 0.66 - i * 0.22, z + 0.12], [0, 0.6 - i * 0.24, z - 0.08], [0, 0.32 - i * 0.18, z - 0.22 + i * 0.03]], [0.2, 0.27 - i * 0.05, 0.15, 0.01],
      { arch: 1.15, steps: 9, across: 10, rings: 3, keel: 0.09, teeth: 2, base: SHELL, rim: RIM }));
  }
  EMBERS.forEach((spots, i) => {
    for (const [x, y, z, size] of spots) b.addSculpt(`ember${i}`, ember3([x, y, z], size, slime, i));
  });
  for (let i = 0; i < 4; i++) {
    const z = 0.2 - i * 0.34;
    b.addSculpt('hump', tusk([[-0.23, 0.84 + (i % 2) * 0.05, z], [0.01, 0.7 - (i % 3) * 0.05, z + 0.03], [0.23, 0.86, z - 0.04 + (i % 2) * 0.09]], [0.036, 0.013, 0.034], { segments: 5, steps: 8, paint: () => D.lip }));
  }

  // ---- Impaling spines, tallest in the middle of the back ----
  const lit: Surface = { ...ember.hot, glow: 0.55 };
  SPINES.forEach(([z, height, lean, r, x, out], i) => {
    const top = 0.4 + height;
    const spine: Vec3[] = [[x * 0.6, 0.34, z], [x + out * 0.15, 0.4 + height * 0.4, z + 0.05], [x + out * 0.5, 0.4 + height * 0.75, z + 0.02 - lean * 0.4], [x + out, top, z - lean]];
    b.addSculpt(`spine${i}`, hornOf(spine, [r * 1.1, r * 1.05, r * 0.7, 0.003], { segments: 9, steps: 16, rings: 8, depth: 0.12, up: [0, 0, 1], flat: 1.35, shaft: 0.16, tip: 0.55, ...QUILL, root: lit }));
    for (const [q, side] of [[0.5, 1], [0.62, -1], [0.72, 1]] as const) {
      const y = 0.4 + height * q;
      const sway = x + out * (q - 0.25) * 0.95;
      const zz = z + 0.03 - lean * q * 0.35;
      b.addSculpt(`spine${i}`, hornOf([[sway + side * r * 0.45, y - 0.06, zz], [sway + side * r * 1.35, y - 0.05, zz - 0.02], [sway + side * r * 1.75, y - 0.17, zz - 0.04]], [r * 0.36, r * 0.24, 0.002], { segments: 5, steps: 5, rings: 0, flutes: 0, tip: 0.2, ...QUILL }));
    }
  });

  // ---- Head: low hooded brow with a hammer-ended frill, over the maw ----
  b.addSculpt('head', carapace([[0, 0.66, 0.36], [0, 0.88, 0.2], [0, 0.94, -0.02]], [0.42, 0.44, 0.32, 0.02],
    { arch: 1.1, steps: 9, across: 14, rings: 3, keel: 0.09, thickness: 0.08, teeth: 2, base: SHELL, rim: RIM, field: 0.6 }));
  b.addSculpt('head', carapace([[0, 0.4, 1.3], [0, 0.62, 1.12], [0, 0.78, 0.74], [0, 0.88, 0.3]], [0.07, 0.26, 0.39, 0.46, 0.34, 0.02],
    { arch: 1.15, steps: 18, across: 16, rings: 4, ringDepth: 0.05, keel: 0.12, thickness: 0.09, teeth: 5, toothDepth: 0.22, ribs: 0, ribDepth: 0.03, base: SHELL, rim: RIM, field: 0.62 }));
  b.addSculpt('head', tusk([[-0.42, 0.34, 0.86], [-0.33, 0.46, 1.06], [0, 0.54, 1.14], [0.33, 0.46, 1.06], [0.42, 0.34, 0.86]], [0.015, 0.055, 0.08, 0.055, 0.015], { segments: 7, steps: 14, rings: 9, ringDepth: 0.14, paint: (_u, x, y, z) => mix(D.lip, D.groove, 0.35 + noise3(x * 12, y * 12, z * 12) * 0.6) }));
  for (let i = 0; i < 7; i++) {
    const a = ((i / 6) * 2 - 1) * 1.3;
    const root: Vec3 = [Math.sin(a) * 0.36, 0.33 + Math.cos(a) * 0.17, 1.02 + Math.cos(a) * 0.12];
    const l = 0.19 - (i % 2) * 0.06;
    b.addSculpt('head', hornOf([[root[0], root[1] + 0.03, root[2]], [root[0] * 0.95, root[1] - l * 0.5, root[2] + 0.05], [root[0] * 0.8, root[1] - l, root[2] + 0.02]], [0.036, 0.026, 0.002], { segments: 6, steps: 6, rings: 3, flutes: 0, shaft: -0.1, tip: 0.2, tipTone: D.tooth }));
  }
  for (const [s, side] of SIDES) {
    b.addSculpt('head', hornOf([[s * 0.32, 0.68, 0.66], [s * 0.6, 0.8, 0.6], [s * 0.74, 0.98, 0.42], [s * 0.72, 1.14, 0.2]], [0.1, 0.08, 0.05, 0.003], { segments: 8, steps: 14, rings: 7, flutes: 2, tip: 0.5, ...QUILL }));
    b.addSculpt('head', hornOf([[s * 0.34, 0.6, 0.82], [s * 0.56, 0.66, 0.8], [s * 0.68, 0.78, 0.68]], [0.065, 0.045, 0.003], { segments: 7, steps: 9, rings: 4, flutes: 0, tip: 0.4, ...QUILL }));
    // Hooked mandibles rest on the ground in front of the maw
    const jaw = `jaw${side}`;
    b.addSculpt(jaw, tusk([[s * 0.42, 0.24, 0.7], [s * 0.6, 0.38, 0.92], [s * 0.64, 0.36, 1.08]], [0.13, 0.13, 0.1], { segments: 9, steps: 8, rings: 4, ringDepth: 0.08, paint: (u) => mix(D.hide, D.lip, step(0.6, 1, u)) }));
    b.addSculpt(jaw, scythe([[s * 0.6, 0.38, 0.98], [s * 0.7, 0.42, 1.18], [s * 0.56, 0.26, 1.4], [s * 0.2, 0.08, 1.46]], [0.08, 0.13, 0.11, 0.003], 0.5, [s * 0.6, 0.5, 0.4], 0x2a1c1b, D.tooth, 16));
    b.addSculpt(jaw, carapace([[s * 0.44, 0.42, 0.78], [s * 0.64, 0.52, 0.98], [s * 0.74, 0.44, 1.22]], [0.08, 0.13, 0.09, 0.01], { arch: 1.15, up: [s * 0.4, 1, 0], steps: 9, across: 8, rings: 3, keel: 0.05, thickness: 0.05, teeth: 2, team: 0.5, base: SHELL, rim: RIM }));
  }

  // ---- Six stilted limbs, knees above the back ----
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
        { arch: 1.2, up: [-s * 0.5, 1, 0], steps: 12, across: 8, rings: 4, keel: 0.05, thickness: 0.05, teeth: 3, team: i === 1 ? 0.4 : 1, field: 0.64, base: SHELL, rim: RIM }));
      b.addSculpt(part, hornOf([between(K, F, 0.02, 0, 0.02), [K[0] + s * 0.03, K[1] + 0.2, K[2] - 0.03], [K[0] + s * 0.02 - s * 0.06, K[1] + 0.42, K[2] - 0.14]], [t * 0.7, t * 0.5, 0.003], { segments: 7, steps: 10, rings: 5, flutes: 0, tip: 0.4, ...QUILL }));
      // The limb has taken root: creep swells round the foot and tendons tie the knee down
      b.addSculpt('root', heap([F[0] - s * 0.03, 0, F[2]], 0.17, 0.07, i * 2 + s));
      const tie: Vec3 = [s * (0.86 - i * 0.03), 0.16, F[2] * 0.82 + 0.1];
      b.addSculpt(part, tusk([between(H, K, 0.72, 0, -0.04), [(tie[0] + K[0]) / 2 - s * 0.05, 0.46, (tie[2] + K[2]) / 2], tie], [0.06, 0.022, 0.07], { segments: 6, steps: 9, paint: (u) => mix(D.lip, HIDE, Math.abs(u - 0.5) * 2) }));
    });
    b.addSculpt('sacs', blister(beside(skin, s * 0.98, 0.17), 0.12, ember, s + 5, 9));
    b.addSculpt('sacs', blister(beside(skin, s * 1.85, 0.16), 0.135, ember, s + 9, 10));
    b.addSculpt('sacs', blister(beside(skin, s * 2.75, 0.18), 0.11, ember, s + 12, 9));
  }

  // ---- The lurker's own weapon: great barbed spines driven up out of the ground all around ----
  STABS.forEach(([x, z, h, thick], i) => {
    const out = 1 / Math.hypot(x, z);
    const lean = (y: number, d: number): Vec3 => [x + x * out * d, y, z + z * out * d];
    b.addSculpt('root', heap([x, 0, z], thick * 1.75, 0.075, i * 1.9));
    b.addSculpt(`stab${i}`, hornOf([lean(-0.18, -0.03), lean(h * 0.4, 0.015), lean(h * 0.75, 0.01), lean(h, -0.05)], [thick, thick * 0.95, thick * 0.6, 0.003],
      { segments: 9, steps: 14, rings: 7, depth: 0.15, up: [0, 0, 1], shaft: 0.14, tip: 0.5, ...QUILL, shaftTone: tint(D.hornShaft, 0xa38c74), root: { ...lit, color: 0x7a80ff, glow: 1.5 } }));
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

  return b.build({ height: 1.75, radius: 1.5 }, animate);
}

/** Brood glowing in the rift: a swollen egg with a smaller one budding from it. */
function ember3(at: Vec3, r: number, b: Parameters<typeof bubble>[2], seed: number): Sculpt {
  const p = polar(seed * 2.4 + at[0] * 20, r * 0.95, at[1] - r * 0.25);
  return merge(bubble(at, r, b), bubble([at[0] + p[0], p[1], at[2] + p[2]], r * 0.55, b));
}

/** Seconds for the spines around the den to come up once each, at rest and at work, and for a stab to run along the back. */
const PROWL = 13;
const IMPALE = 2.4;
const RIPPLE = 5.2;

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const work = s.busy;
  const alive = 1 - s.death;
  const air = breath(s) * alive;
  const pulse = beat(s) * alive;
  const hurt = 1 - s.health;
  const fall = smooth(s.death * 1.6);

  // --- Body: the back heaves and the brood in the rift swells one after another
  p.hump.sy = (1 + air * 0.03 + pulse * (0.012 + 0.035 * work)) * (1 - 0.3 * fall);
  p.hump.sx = 1 + air * 0.025 + pulse * 0.02 * work + work * 0.02 + 0.08 * fall;
  p.sacs.sy = grown(s.build, 0.05, 0.5) * (1 + 0.05 * Math.sin(clock * 1.7) + pulse * (0.08 + work * 0.14)) * (1 - 0.6 * s.death);
  for (let i = 0; i < EMBERS.length; i++) {
    const swell = blend(during(frac(clock / 4.2 - i * 0.22), 0, 0.6) * 0.3, 0.35 + during(frac(clock / 1.1 - i * 0.22), 0, 0.6) * 0.45, work);
    p[EMBER_PARTS[i]].y = work * (0.07 + swell * 0.08) * alive;
    scale(p[EMBER_PARTS[i]], Math.max(0.01, grown(s.build, 0.45 + i * 0.1, 0.8 + i * 0.06) * (0.86 + swell) * (1 - 0.75 * smooth(s.death * 2 - i * 0.3))));
  }

  // --- Head: looks about, chews on what lies in the maw; gapes and tears at it while at work
  const head = grown(s.build, 0.35, 0.9);
  const chew = blend(during(frac(clock / 6.3), 0, 0.12) + during(frac(clock / 6.3), 0.14, 0.26), 0.35 + 0.65 * Math.max(0, Math.sin(clock * 3.4)), work) * alive;
  scale(p.head, head);
  p.head.rx = air * 0.03 - work * (0.07 + 0.03 * Math.sin(clock * 3.4)) * alive - (1 - head) * 0.4 + hurt * 0.06 + fall * 0.32;
  p.head.ry = (Math.sin(clock * 0.41) * 0.06 + Math.sin(clock * 0.17) * 0.04) * alive;
  p.head.rz = fall * 0.12;
  p.head.y = air * 0.01 - fall * 0.16;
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

  // --- Spines in the rift: sway like reeds, and a rehearsed stab runs along the back
  for (let i = 0; i < SPINES.length; i++) {
    const spine = p[SPINE_PARTS[i]];
    const g = grown(s.build, 0.3 + i * 0.06, 0.7 + i * 0.05);
    const calm = during(frac(clock / RIPPLE - i * 0.05), 0, 0.2) * 0.13;
    const drive = 0.05 + thrust(frac(clock / 1.7 - i * 0.09), 0.07, 0.2, 0.6) * 0.17;
    const lost = smooth(s.death * 2 - i * 0.16);
    scale(spine, g);
    spine.y = (blend(calm, drive, work) - 0.05) * alive - (1 - g) * 0.3 - lost * 0.28;
    spine.rx = Math.sin(clock * 1.1 - i * 0.7) * 0.025 * alive - lost * 0.3;
    spine.rz = Math.sin(clock * 0.8 - i * 1.1) * 0.03 * alive + lost * (i % 2 ? 0.55 : -0.45);
  }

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
  p.root.sy *= 1 - 0.42 * t;
  p.root.sx *= 1 + 0.05 * t;
  p.root.sz *= 1 + 0.05 * t;
  p.root.rz += Math.sin(s.death * 40) * 0.025 * (1 - t);
}

const SIDES = [[1, 'L'], [-1, 'R']] as const;
/** Position along the back, height, backward lean, thickness, sideways offset and splay. */
const SPINES: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [0.16, 0.86, 0.16, 0.085, 0.07, 0.16], [-0.04, 1.12, 0.22, 0.1, -0.09, -0.2], [-0.28, 1.3, 0.2, 0.112, 0.08, 0.1], [-0.5, 1.16, 0.28, 0.1, -0.1, -0.26], [-0.66, 1.0, 0.3, 0.092, 0.1, 0.32], [-0.9, 0.74, 0.3, 0.08, -0.02, -0.1],
];
/** Hip, knee, foot and thickness. */
const LEGS: ReadonlyArray<readonly [Vec3, Vec3, Vec3, number]> = [
  [[0.56, 0.36, 0.46], [0.98, 0.92, 0.72], [1.27, 0, 0.98], 0.105], [[0.62, 0.36, -0.1], [1.08, 1.02, -0.08], [1.38, 0, -0.04], 0.115], [[0.5, 0.34, -0.7], [0.94, 0.96, -0.92], [1.2, 0, -1.18], 0.105],
];
/** Position, height at the rift, reach to the side and half width. */
const PLATES: ReadonlyArray<readonly [number, number, number, number]> = [[-1.0, 0.6, 0.46, 0.17], [-0.72, 0.8, 0.54, 0.19], [-0.4, 0.9, 0.58, 0.2], [-0.07, 0.88, 0.58, 0.2], [0.24, 0.78, 0.5, 0.18]];
/** Ground position, height and thickness of the spines around the den, in the order they come up. */
const STABS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.98, 1.22, 1.0, 0.11], [1.41, 0.46, 1.16, 0.125], [1.39, -0.62, 1.26, 0.13], [0.6, -1.35, 1.42, 0.13], [-0.6, -1.35, 1.32, 0.125], [-1.39, -0.62, 1.18, 0.125], [-1.41, 0.46, 1.24, 0.13], [-0.98, 1.22, 1.0, 0.11],
];
/** Glowing brood between the spines of the rift, in three groups that swell in turn; the last number is the size. */
const EMBERS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [[-0.1, 0.72, 0.1, 0.1], [0.12, 0.78, -0.13, 0.11]], [[-0.12, 0.8, -0.33, 0.115], [0.13, 0.78, -0.5, 0.11]], [[-0.08, 0.72, -0.74, 0.1], [0.12, 0.64, -0.9, 0.085]],
];
const EMBER_PARTS = EMBERS.map((_, i) => `ember${i}`);
const STAB_PARTS = STABS.map((_, i) => `stab${i}`);
const SPINE_PARTS = SPINES.map((_, i) => `spine${i}`);
const LEG_PARTS = [LEGS.map((_, i) => `legL${i}`), LEGS.map((_, i) => `legR${i}`)];
