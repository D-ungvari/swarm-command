import { Color } from 'three';
import { Detail, noise3, sculpt, type ModelBuilder, type Sdf, type Surface, type Vec3 } from '../../kit';
import { random, solid, type Facets, type Plane } from './propkit';

/** Weathered stone: bodies cut from planes with worn arrises, joined, relieved and painted by where rain, sun and soil reach. */

export interface StoneLook {
  /** Shade and light of the bare stone. */
  dark: number;
  light: number;
  /** What the foot is stained with. */
  soil: number;
  /** What lies on top: moss, dust, snow, ash. */
  cover?: number;
  coverLight?: number;
  /** 0..1: how much of the top it covers. */
  covered?: number;
  /** Which way the wind carries it, as an [x, z] lean. */
  wind?: readonly [number, number];
  coverRough?: number;
  rough?: number;
  metal?: number;
  /** Bands of another colour by height: number per tile and strength. */
  bands?: { colors: readonly number[]; per: number; tilt: number; strength: number };
  /** Lighter worn edges, 0..1. */
  wear?: number;
  detail?: Detail;
}

const a = new Color();
const b = new Color();
const top = new Color();
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
export const ramp = (from: number, to: number, v: number): number => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t); };

/** `edge` is 1 on a worn edge and 0 inside a face; `k` darkens or lightens the whole. */
export type Weather = (x: number, y: number, z: number, nx: number, ny: number, nz: number, edge: number, k?: number) => Surface;

/** Rain-washed sides, dusted or overgrown tops, stained feet and pale edges. */
export function weather(look: StoneLook, seed: number): Weather {
  const { dark, light, soil, cover, coverLight = cover, covered = 0, wind = [0, 0], bands, wear = 0.5 } = look;
  return (x, y, z, nx, ny, nz, edge, k = 1) => {
    const broad = noise3(x * 2.1 + seed, y * 2.1, z * 2.1) * 0.5 + 0.5;
    const fine = noise3(x * 7 + seed, y * 7, z * 7) * 0.5 + 0.5;
    a.setHex(dark).lerp(b.setHex(light), clamp(broad * 0.55 + fine * 0.25 + ny * 0.25));
    if (bands) {
      const n = bands.colors.length;
      const band = Math.floor((y + x * bands.tilt) * bands.per + seed);
      a.lerp(b.setHex(bands.colors[((band % n) + n) % n]), bands.strength);
    }
    a.multiplyScalar(k * (1 + edge * wear * (0.4 + fine * 0.7)));
    // Streaks where water runs down
    a.multiplyScalar(1 - ramp(0.55, 0.85, noise3(x * 9 + seed, y * 1.3, z * 9) * 0.5 + 0.5) * (1 - Math.abs(ny)) * 0.3);
    let rough = look.rough ?? 0.9;
    let metal = look.metal ?? 0.02;
    if (cover !== undefined) {
      const lie = ny + nx * wind[0] + nz * wind[1] + (broad - 0.5) * 0.9 + (fine - 0.5) * 0.5 - edge * 0.12;
      const lies = ramp(1.05 - covered, 1.25 - covered, lie);
      a.lerp(b.setHex(cover).lerp(top.setHex(coverLight!), clamp(fine * 0.8 + ny * 0.3)), lies);
      rough += ((look.coverRough ?? 0.95) - rough) * lies;
      metal *= 1 - lies;
    }
    const foot = 1 - ramp(0.0, 0.2, y + (fine - 0.5) * 0.16);
    a.lerp(b.setHex(soil), foot * 0.8);
    return { color: a.getHex(), metal: metal * (1 - foot), rough: rough + (0.95 - rough) * foot, detail: look.detail ?? Detail.Stone };
  };
}

export interface StoneOptions { min: Vec3; max: Vec3; cell?: number; relief?: number; seed?: number }

/** Mesh a round, worn or flowing shape and add it to a part. Broken rock comes from `addRock`. `relief` is the depth of its pits in tiles. */
export function addStone(builder: ModelBuilder, part: string, shape: Sdf, look: StoneLook, { min, max, cell = 0.06, relief = 0.03, seed = 1 }: StoneOptions): void {
  const rough: Sdf = (x, y, z) => {
    const d = shape(x, y, z);
    // Noise costs most of the time and only matters near the skin
    if (d > 0.14 || d < -0.2) return d;
    return d - noise3(x * 4.3 + seed, y * 4.3, z * 4.3) * relief - noise3(x * 10 + seed, y * 10, z * 10) * relief * 0.35;
  };
  const paint = weather(look, seed);
  const depth = 0.09;
  builder.addSculpt(part, sculpt(rough, {
    min, max, cell, occlusion: 0.2,
    paint: (x, y, z, nx, ny, nz) => paint(x, y, z, nx, ny, nz, ramp(0.25, 0.8, (shape(x - nx * depth, y - ny * depth, z - nz * depth) + depth) / depth)),
  }));
}

/** Nearest of several bodies, without a blend: stones that lie against each other. */
export function pile(...parts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = 1e3;
    for (let i = 0; i < parts.length; i++) { const e = parts[i](x, y, z); if (e < d) d = e; }
    return d;
  };
}

type P3 = [number, number, number];

/** Knock the corners off: extra planes across some of the edges, the way frost and falls break a stone. */
export function chip(planes: readonly Plane[], seed: number, share: number, depth: number): Plane[] {
  const rnd = random(seed);
  const edges = new Map<string, { n: Vec3; m: P3; l: number }>();
  const out = [...planes];
  solid(planes, (polygon, n) => {
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i]; const q = polygon[(i + 1) % polygon.length];
      const m: P3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      const key = m.map((v) => Math.round(v * 500)).join();
      const other = edges.get(key);
      if (!other) { edges.set(key, { n, m, l: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }); continue; }
      if (other.l < depth * 2 || rnd() > share) continue;
      const x = n[0] + other.n[0] + (rnd() - 0.5) * 0.7; const y = n[1] + other.n[1] + (rnd() - 0.5) * 0.7; const z = n[2] + other.n[2] + (rnd() - 0.5) * 0.7;
      const l = Math.hypot(x, y, z) || 1;
      out.push([x / l, y / l, z / l, (x * m[0] + y * m[1] + z * m[2]) / l - depth * (0.3 + rnd() * 0.9)]);
    }
  });
  return out;
}

export interface RockOptions { chips?: number; depth?: number; bevel?: number; grain?: number }

/** Broken rock: flat faces of many sizes with worn edges, each face painted finely enough to carry moss, dust and stains. */
export function addRock(out: Facets, planes: readonly Plane[], paint: Weather, seed: number, { chips = 0.6, depth = 0.05, bevel = 0.018, grain = 0.23 }: RockOptions = {}): void {
  let face = 0;
  solid(chip(planes, seed, chips, depth), (polygon, n) => {
    face++;
    if (polygon.every((p) => p[1] < 0.015)) return;
    let cx = 0; let cy = 0; let cz = 0;
    for (const p of polygon) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= polygon.length; cy /= polygon.length; cz /= polygon.length;
    // No two faces broke at the same time or lie the same way to the grain
    const k = 0.86 + noise3(face * 3.7 + seed, seed * 1.3, face * 1.1) * 0.2;
    const inner: P3[] = polygon.map((p) => {
      const l = Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz) || 1;
      const t = Math.min(0.4, (bevel * (1.2 + noise3(p[0] * 9, p[1] * 9, p[2] * 9 + seed) * 0.8)) / l);
      return [p[0] + (cx - p[0]) * t, p[1] + (cy - p[1]) * t, p[2] + (cz - p[2]) * t];
    });
    const flat = (p: P3, q: P3, r: P3, depthLeft: number): void => {
      const a = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); const c = Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]); const e = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
      const longest = Math.max(a, c, e);
      if (longest > grain && depthLeft > 0) {
        const half = (s: P3, t: P3): P3 => [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2, (s[2] + t[2]) / 2];
        if (longest === a) { const m = half(p, q); flat(p, m, r, depthLeft - 1); flat(m, q, r, depthLeft - 1); }
        else if (longest === c) { const m = half(q, r); flat(p, q, m, depthLeft - 1); flat(p, m, r, depthLeft - 1); }
        else { const m = half(r, p); flat(p, q, m, depthLeft - 1); flat(m, q, r, depthLeft - 1); }
        return;
      }
      out.tri(p, q, r, paint(...p, ...n, 0, k), paint(...q, ...n, 0, k), paint(...r, ...n, 0, k), n);
    };
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      const p = polygon[i]; const q = polygon[j];
      const mx = (p[0] + q[0]) / 2 - cx; const my = (p[1] + q[1]) / 2 - cy; const mz = (p[2] + q[2]) / 2 - cz;
      const ml = Math.hypot(mx, my, mz) || 1;
      const ex = n[0] + (mx / ml) * 0.6; const ey = n[1] + (my / ml) * 0.6; const ez = n[2] + (mz / ml) * 0.6;
      const el = Math.hypot(ex, ey, ez);
      const en: Vec3 = [ex / el, ey / el, ez / el];
      const a0 = paint(...p, ...en, 1, k); const b0 = paint(...q, ...en, 1, k);
      out.tri(inner[i], p, q, a0, a0, b0, en);
      out.tri(inner[i], q, inner[j], a0, b0, b0, en);
      if (i > 0 && i < polygon.length - 1) flat(inner[0], inner[i], inner[j], 5);
    }
  });
}

/** Slope a body: x moves by `sx` and z by `sz` for every tile of height, y by `up` for every tile of x. */
export function shear(planes: readonly Plane[], sx: number, sz: number, up = 0): Plane[] {
  // x = x' - sx y', z = z' - sz y', y = y' - up x'
  return planes.map(([nx, ny, nz, d]) => {
    const x = nx - ny * up; const y = ny - nx * sx - nz * sz; const z = nz;
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l, d / l] as const;
  });
}

/** Places for small stones around something, by golden angle with some disorder. */
export function scatter(n: number, from: number, to: number, seed: number): Array<readonly [number, number, number]> {
  const rnd = random(seed);
  return Array.from({ length: n }, (_, i) => {
    const angle = i * 2.4 + rnd() * 1.2;
    const r = from + (to - from) * rnd();
    return [Math.cos(angle) * r, Math.sin(angle) * r, rnd()] as const;
  });
}
