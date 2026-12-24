import { Detail, noise3, TAU, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { carapace, D, hornOf, merge, turned, type Spot } from './denParts';
import { mix, polar, step, tusk } from './shared';

/** What moves in the hydralisk den and the lurker den: the brood pool, what swims in it, and the curves that drive them. */

/** Liquid of a den, darkest at the rim. Both tones are one detail kind, since a kind cannot fade into another. */
export interface Brew { deep: Surface; hot: Surface }
export function brew(deep: number, hot: number, strength: number): Brew {
  return {
    deep: { color: deep, metal: 0, rough: 0.16, glow: 0.12, detail: Detail.Fluid },
    hot: { color: hot, metal: 0, rough: 0.18, glow: strength, detail: Detail.Fluid },
  };
}

/** Surface of a brood pool: bright currents wound into a spiral that sink into dark scum at the rim. */
export function brood(at: Vec3, r: number, b: Brew, seed = 0, segments = 24, rings = 8): Sculpt {
  if (skeleton.on) return stubSculpt();
  const profile: Array<readonly [number, number]> = [];
  for (let i = 0; i <= rings; i++) profile.push([Math.max(0.001, r * (1 - i / rings)), 0.012 * Math.sin(i * 2.1) * (i > 1 ? 1 : 0)]);
  return turned({ at, n: [0, 1, 0] }, profile, segments, (i, _a, x, _y, z) => {
    const dx = x - at[0];
    const dz = z - at[2];
    const d = Math.hypot(dx, dz);
    const a = Math.atan2(dx, dz) + d * 5;
    const thread = Math.abs(noise3(Math.cos(a) * d * 7 + seed, d * 5, Math.sin(a) * d * 7));
    const middle = i / rings;
    return mix(b.deep, b.hot, step(0.34, 0.02, thread) * step(0.02, 0.5, middle) * 0.85 + step(0.55, 1, middle) * 0.3);
  });
}

export function bubble(at: Vec3, r: number, b: Brew): Sculpt {
  return turned({ at, n: [0, 1, 0] }, [[r * 1.25, -r * 0.2], [r, r * 0.35], [r * 0.66, r * 0.75], [0.001, r * 0.95]], 9, (ring) => mix(b.deep, b.hot, ring / 3));
}

/** Seething crown that breaks through the pool while the den works. */
export function froth(at: Vec3, r: number, b: Brew, seed = 0): Sculpt {
  if (skeleton.on) return stubSculpt();
  const spot: Spot = { at, n: [0, 1, 0] };
  const parts = [turned(spot, [[r, -0.03], [r * 0.9, 0.004], [r * 0.68, 0.03], [r * 0.4, 0.045], [0.001, 0.05]], 20,
    (i, _a, x, _y, z) => mix(b.deep, b.hot, i / 4 + 0.25 + noise3(x * 9, seed, z * 9) * 0.9), 0.3, seed)];
  for (let i = 0; i < 6; i++) {
    const p = polar(i * 2.39996 + seed, r * (0.2 + 0.62 * ((i * 0.618) % 1)), at[1] + 0.015);
    parts.push(bubble([p[0] + at[0], p[1], p[2] + at[2]], r * (0.1 + ((i * 7) % 4) * 0.035), b));
  }
  return merge(...parts);
}

/**
 * Coil of a tail as an open ring lying flat around `at`, plated and spined on the outside. Stood on edge in a pool and turned about
 * its own middle, it slides past like the back of something much longer.
 */
export function tailRing(at: Vec3, r: number, thick: number, skin: Surface, shell: Surface, rim: Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const REACH = TAU * 0.8;
  const lay = (u: number, d: number): Vec3 => {
    const p = polar(u * REACH, d, at[1]);
    return [at[0] + p[0], p[1], at[2] + p[2]];
  };
  const points: Vec3[] = [];
  for (let i = 0; i <= 12; i++) points.push(lay(i / 12, r));
  const parts = [tusk(points, [0.15, 0.7, 1, 1, 0.92, 0.75, 0.5, 0.25, 0.04].map((k) => k * thick), {
    segments: 8, steps: 30, up: [0, 0, 1], rings: 15, ringDepth: 0.07, paint: (u, x, _y, z) => mix(skin, D.groove, 0.2 + noise3(x * 12, 3, z * 12) * 0.6 + step(0.7, 1, u) * 0.3),
  })];
  for (let i = 0; i < 9; i++) {
    const u = 0.07 + i * 0.092;
    const k = Math.sin(Math.min(1, u * 1.9 + 0.12) * Math.PI * 0.5) * (1 - step(0.55, 1, u) * 0.75);
    const n = polar(u * REACH, 1, 0);
    parts.push(carapace([lay(u, r + thick * 0.78 * k), lay(u + 0.05, r + thick * 1.3 * k), lay(u + 0.1, r + thick * 1.08 * k)], [thick * 0.62 * k, thick * 0.85 * k, 0.006],
      { arch: 1.2, up: n, steps: 6, across: 4, rings: 2, ringDepth: 0.012, keel: 0.02, thickness: 0.03, ribs: 1, ribDepth: 0.008, team: i % 2 ? 0.2 : 0.9, base: shell, rim }));
    parts.push(hornOf([lay(u + 0.05, r + thick * 1.2 * k), lay(u + 0.13, r + thick * 2 * k)], [thick * 0.26 * k, 0.002], { segments: 5, steps: 4, rings: 0, flutes: 0, tip: 0.3 }));
  }
  return merge(...parts);
}

// ---- Motion. Busy changes how far things move or which of two clocks counts, never the speed of a clock ----

export const frac = (v: number): number => v - Math.floor(v);
export const blend = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0..1..0 between two moments. */
export const during = (f: number, from: number, to: number): number => (f <= from || f >= to ? 0 : Math.sin(((f - from) / (to - from)) * Math.PI));

/** Something driven out of its hole: shoots up a little too far by `up`, stands until `hold`, slides back by `down`. Times are shares of a cycle. */
export function thrust(f: number, up: number, hold: number, down: number): number {
  if (f < up) return 1.1 * Math.sin((f / up) * Math.PI * 0.5);
  if (f < hold) return 1 + 0.1 * Math.max(0, 1 - ((f - up) / (hold - up)) * 3);
  if (f >= down) return 0;
  const t = (f - hold) / (down - hold);
  return 1 - t * t * (3 - 2 * t);
}
