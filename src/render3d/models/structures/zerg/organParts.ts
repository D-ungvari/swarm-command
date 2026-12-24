import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { Detail, noise3, S, TAU, tint, type Placement, type ModelBuilder, type Sculpt, type SkinBlend, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { along, mix, step, type Glow } from './shared';

/** Details shared by the Extractor, Evolution Chamber and Infestation Pit. Every shape is meshed directly, which keeps them quick to build. */

/** Surfaces come in families of one detail kind each, because a kind cannot fade into another within a shape. */
export const HIDE = {
  // Flesh
  ochre: tint(S.flesh, 0x83592f, { rough: 0.42 }),
  ochreDark: tint(S.flesh, 0x33200f, { rough: 0.46 }),
  plum: tint(S.flesh, 0x5c3044, { rough: 0.38 }),
  plumDark: tint(S.flesh, 0x25121b, { rough: 0.42 }),
  gum: tint(S.flesh, 0xa04640, { rough: 0.28 }),
  /** Wet skin in the player's colour. */
  team: { ...S.flesh, color: 0xa8628e, rough: 0.36, team: 0.84 },
  // Shell
  shell: tint(S.chitin, 0x4a2c38, { rough: 0.42 }),
  shellDark: tint(S.chitin, 0x1f1218, { rough: 0.5 }),
  shellRim: tint(S.chitin, 0xa58a62, { rough: 0.46 }),
  // Horn
  root: tint(S.bone, 0x35261c, { rough: 0.5 }),
  horn: tint(S.bone, 0x7f6a52, { rough: 0.44 }),
  tip: tint(S.bone, 0xdccfae, { rough: 0.32 }),
} satisfies Record<string, Surface>;

export const frac = (v: number): number => v - Math.floor(v);
/** 0..1..0 between two moments. */
export const during = (f: number, from: number, to: number): number => (f <= from || f >= to ? 0 : Math.sin(((f - from) / (to - from)) * Math.PI));

/** Adds several pieces to one part. */
export function put(b: ModelBuilder, part: string, pieces: ReadonlyArray<Sculpt>, placement: Placement = {}, skin?: SkinBlend): void {
  for (const piece of pieces) b.addSculpt(part, piece, placement, { skin });
}

export function meshOf(positions: number[], indices: number[], surfaces: Surface[], occlusion?: number[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: occlusion ? new Float32Array(occlusion) : new Float32Array(surfaces.length).fill(1) };
}

/** Surface over a grid of `u` (0..1 around, counter-clockwise seen from outside, or across) and `v` (0..1 along). */
export function grid(
  nu: number, nv: number, closed: boolean, at: (u: number, v: number) => Vec3,
  paint: (u: number, v: number, p: Vec3) => Surface, open?: (u: number, v: number) => number,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  const stride = closed ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i < stride; i++) {
      const p = at(i / nu, j / nv);
      positions.push(p[0], p[1], p[2]);
      surfaces.push(paint(i / nu, j / nv, p));
      occlusion.push(open ? open(i / nu, j / nv) : 1);
      if (j === nv || i === nu) continue;
      const a = j * stride + i;
      const c = j * stride + ((i + 1) % stride);
      indices.push(a, c, a + stride, c, c + stride, a + stride);
    }
  }
  return meshOf(positions, indices, surfaces, occlusion);
}

export interface Spot { at: Vec3; normal: Vec3 }

/** Point and outward direction of a `grid` surface. */
export function spotOn(surface: (u: number, v: number) => Vec3, u: number, v: number, lift = 0): Spot {
  const p = surface(u, v);
  const e = 0.02;
  const a = surface(u + e, v);
  const c = surface(u - e, v);
  const d = surface(u, v + e);
  const f = surface(u, v - e);
  const s: Vec3 = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const t: Vec3 = [d[0] - f[0], d[1] - f[1], d[2] - f[2]];
  const n: Vec3 = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
  const l = Math.hypot(...n) || 1;
  const normal: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
  return { at: [p[0] + normal[0] * lift, p[1] + normal[1] * lift, p[2] + normal[2] * lift], normal };
}

export interface TurnedOptions {
  segments: number;
  /** [radius, height along the axis], from the outer rim to the tip. */
  rows: ReadonlyArray<readonly [number, number]>;
  paint: (row: number, a: number, x: number, y: number, z: number) => Surface;
  /** Multiplies the radius. */
  warp?: (row: number, a: number) => number;
  /** Sideways lean, grows with the square of the height. */
  bend?: Vec3;
}

/** Lathe-like shape standing on a surface point and pointing along `normal`. */
export function turned({ at, normal }: Spot, o: TurnedOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const d = new Vector3(...normal).normalize();
  const u = new Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0);
  u.addScaledVector(d, -u.dot(d)).normalize();
  const v = new Vector3().crossVectors(d, u);
  const { rows, segments } = o;
  const top = Math.max(1e-6, rows[rows.length - 1][1]);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const bend = o.bend ?? [0, 0, 0];
  for (let i = 0; i < rows.length; i++) {
    const [r, h] = rows[i];
    const lean = Math.max(0, h / top) ** 2;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * TAU;
      const q = r * (o.warp ? o.warp(i, a) : 1);
      const c = Math.cos(a) * q;
      const s = Math.sin(a) * q;
      const x = at[0] + u.x * c + v.x * s + d.x * h + bend[0] * lean;
      const y = at[1] + u.y * c + v.y * s + d.y * h + bend[1] * lean;
      const z = at[2] + u.z * c + v.z * s + d.z * h + bend[2] * lean;
      positions.push(x, y, z);
      surfaces.push(o.paint(i, a, x, y, z));
      if (i === rows.length - 1) continue;
      const k = i * segments + j;
      const n = i * segments + ((j + 1) % segments);
      indices.push(k, n, k + segments);
      if (i < rows.length - 2 || rows[i + 1][0] > 0.004) indices.push(n, n + segments, k + segments);
    }
  }
  const last = (rows.length - 1) * segments;
  if (rows[rows.length - 1][0] > 0.004) for (let j = 1; j < segments - 1; j++) indices.push(last, last + j, last + j + 1);
  return meshOf(positions, indices, surfaces);
}

/** Bone thorn that breaks through a puckered collar. */
export function thorn(spot: Spot, length: number, r: number, bend: Vec3 = [0, length * 0.25, 0], segments = 8): Sculpt {
  const rows: Array<[number, number]> = [[r * 2.3, -r * 0.6], [r * 1.5, r * 0.55], [r * 1.0, r * 0.75], [r * 0.9, length * 0.35], [r * 0.55, length * 0.7], [0.002, length]];
  const tones = [HIDE.root, mix(HIDE.root, HIDE.horn, 0.2), HIDE.root, HIDE.horn, mix(HIDE.horn, HIDE.tip, 0.6), HIDE.tip];
  return turned(spot, { segments, rows, bend, paint: (i) => tones[i] });
}

const LENS = [1.02, 0.9, 0.72, 0.48, 0.2] as const;

/** Swollen gland set in a wrinkled lip: burns in the middle, dark and speckled toward the edge. Lip first, lens second. */
export function blister(spot: Spot, r: number, glow: Glow, seed = 0, bulge = 0.5, lip: Surface = HIDE.ochre, segments = 14): Sculpt[] {
  const warp = (a: number): number => 1 + Math.sin(a * 2 + seed) * 0.08 + Math.sin(a * 3 + seed * 5) * 0.05;
  const dark = mix(lip, HIDE.ochreDark, 0.75);
  const rim = turned(spot, {
    segments, rows: [[r * 1.42, -r * 0.55], [r * 1.24, r * 0.04], [r * 1.08, r * 0.13], [r * 0.94, r * 0.0]],
    warp: (i, a) => warp(a) + (i < 2 ? Math.sin(a * 5 + seed * 3) * 0.06 : 0), paint: (i) => (i === 1 ? lip : i === 2 ? mix(lip, dark, 0.35) : dark),
  });
  const hot = { ...glow.hot, detail: Detail.Fluid };
  const deep = { ...glow.deep, detail: Detail.Fluid };
  const black = { ...deep, color: mix(glow.deep, HIDE.ochreDark, 0.7).color, glow: 0.04 };
  const rows = LENS.map((q): [number, number] => [r * q, r * bulge * Math.sqrt(Math.max(0, 1.04 - q * q)) - r * 0.06]);
  const lens = turned(spot, {
    segments, rows, warp: (_i, a) => warp(a),
    paint: (i, a) => {
      const q = LENS[i];
      const fleck = step(0.3, 0.5, noise3(Math.cos(a) * q * 4.6 + seed * 7, Math.sin(a) * q * 4.6, seed * 3)) * 0.6 * step(0.2, 0.6, q);
      return mix([black, mix(black, deep, 0.75), mix(deep, hot, 0.65), hot, hot][i], black, fleck);
    },
  });
  return [rim, lens];
}

/** Curve with a twist-free frame that can be sampled at any point, for shapes whose rings are not level. */
export type Track = (u: number, along: number, side: number) => Vec3;
export function track(points: ReadonlyArray<Vec3>, up: Vec3, samples = 24): Track {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const f = new Float64Array((samples + 1) * 9);
  const n = new Vector3(...up);
  const c = new Vector3();
  const p = new Vector3();
  const t = new Vector3();
  for (let i = 0; i <= samples; i++) {
    curve.getTangentAt(i / samples, t);
    n.addScaledVector(t, -n.dot(t)).normalize();
    curve.getPointAt(i / samples, p);
    c.crossVectors(t, n);
    f.set([p.x, p.y, p.z, n.x, n.y, n.z, c.x, c.y, c.z], i * 9);
  }
  return (u, a, s) => {
    const q = Math.max(0, Math.min(1, u)) * samples;
    const i = Math.min(samples - 1, Math.floor(q));
    const k = q - i;
    const m = (o: number): number => f[i * 9 + o] + (f[i * 9 + 9 + o] - f[i * 9 + o]) * k;
    return [m(0) + m(3) * a + m(6) * s, m(1) + m(4) * a + m(7) * s, m(2) + m(5) * a + m(8) * s];
  };
}

/** Closed sleeve around a track. Each row: place along the track, radius, surface. `shape` adjusts place and radius at angle `a`. */
export function sleeve(
  at: Track, segments: number, rows: ReadonlyArray<readonly [number, number, Surface]>,
  shape?: (row: number, a: number, j: number) => readonly [number, number], flat = 1, paint?: (row: number, a: number, s: Surface, p: Vec3) => Surface,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const [u, r, surface] = rows[i];
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * TAU;
      const [du, k] = shape ? shape(i, a, j) : [0, 1];
      const q = Math.max(0.0015, r * k);
      const p = at(u + du, Math.cos(a) * q * flat, Math.sin(a) * q);
      positions.push(p[0], p[1], p[2]);
      surfaces.push(paint ? paint(i, a, surface, p) : surface);
      if (i === rows.length - 1) continue;
      const c = i * segments + j;
      const n = i * segments + ((j + 1) % segments);
      indices.push(c, n, c + segments);
      if (i < rows.length - 2 || r > 0.004) indices.push(n, n + segments, c + segments);
    }
  }
  return meshOf(positions, indices, surfaces);
}

/** Great horn grown in sleeves: each one caps the darker, slimmer one below it with a ragged, thick edge. */
export function sleevedHorn(points: ReadonlyArray<Vec3>, r0: number, breaks: ReadonlyArray<number>, seed = 0, segments = 20): Sculpt[] {
  const at = track(points, [0, 0, 1]);
  const starts = [0, ...breaks];
  return starts.map((from, k) => {
    const last = k === starts.length - 1;
    const to = last ? 1 : starts[k + 1] + 0.05;
    const count = last ? 8 : 6;
    const tone = (u: number): Surface => mix(mix(HIDE.root, HIDE.horn, step(-0.2, 0.5, u)), HIDE.tip, step(0.45, 1, u));
    const rows = Array.from({ length: count }, (_, i): [number, number, Surface] => {
      const t = Math.max(0, i - 1) / (count - 2);
      const u = from + (to - from) * t;
      const flare = k === 0 ? 1.1 - 0.1 * t : 1.15 - 0.19 * t ** 0.7;
      const grime = last ? 0 : step(0.35, 0.95, t) * 0.75;
      return [u, r0 * Math.max(0, 1 - u ** 1.7) * flare * (i === 0 ? 0.86 : 1), i === 0 ? HIDE.root : mix(k > 0 && i === 1 ? mix(tone(u), HIDE.tip, 0.4) : tone(u), HIDE.root, grime)];
    });
    return sleeve(at, segments, rows, (i, a, j) => {
      const t = Math.max(0, i - 1) / (count - 2);
      const rag = k === 0 ? 0 : (noise3(j * 0.7 + seed * 5, k * 3, seed) * 0.055 + (j % 2 ? 0.008 : -0.008)) * (1 - t) ** 2;
      return [rag, 1 + Math.cos(a * 4 + seed) * 0.03 + (j % 2 ? 0.018 : -0.018)];
    }, 1, (_i, _a, s, p) => mix(s, HIDE.root, Math.max(0, noise3(p[0] * 14, p[1] * 3, p[2] * 14)) * 0.5));
  });
}

/** Limb of hard sleeves that each overhang the next one, ending in a bare talon. `joints` mark where sleeves end along the curve. */
export function clawSleeves(
  points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, joints: ReadonlyArray<number>,
  o: { segments?: number; up?: Vec3; flat?: number; seed?: number; plate?: Surface; edge?: Surface } = {},
): Sculpt[] {
  const segments = o.segments ?? 9;
  const seed = o.seed ?? 0;
  const plate = o.plate ?? HIDE.shell;
  const edge = o.edge ?? HIDE.shellRim;
  const at = track(points, o.up ?? [0, 1, 0]);
  const r = (u: number): number => along(radii, u);
  const pieces = joints.map((to, k) => {
    const from = k === 0 ? 0 : joints[k - 1] - 0.01;
    const l = to - from;
    return sleeve(at, segments, [
      [from, r(from) * 0.8, HIDE.shellDark], [from + l * 0.3, r(from + l * 0.3), mix(HIDE.shellDark, plate, 0.7)], [from + l * 0.8, r(from + l * 0.8) * 1.12, plate],
      [to, r(to) * 1.16, edge], [to - 0.012, r(to) * 0.85, HIDE.shellDark],
    ], (i, a, j) => [i > 2 ? Math.cos(a) * 0.022 + noise3(j * 1.3, seed * 4 + to * 9, 2) * 0.014 : 0, 1 + 0.08 * Math.max(0, Math.cos(a)) ** 6], o.flat ?? 1);
  });
  const start = joints[joints.length - 1] - 0.02;
  pieces.push(sleeve(at, segments, [0, 0.15, 0.45, 0.75, 1].map((t, i): [number, number, Surface] => {
    const u = start + (1 - start) * t;
    return [u, i === 4 ? 0.001 : r(u) * [0.82, 0.95, 0.96, 0.98][i], mix(mix(HIDE.root, HIDE.horn, t * 2.5), HIDE.tip, step(0.35, 0.9, t))];
  }), undefined, o.flat ?? 1));
  return pieces;
}

/** Billowing blob of glowing matter, for gas and froth: bright swellings between dark creases. */
export function puff(at: Vec3, r: number, glow: Glow, seed = 0, segments = 12, rows = 8): Sculpt {
  const hot = { ...glow.hot, detail: Detail.Fluid };
  const deep = { ...glow.deep, detail: Detail.Fluid };
  const billow = (x: number, y: number, z: number): number => Math.min(1, Math.abs(noise3(x * 1.7 + seed * 3.1, y * 1.7, z * 1.7 + seed)) * 2.6);
  return grid(segments, rows, true, (u, v) => {
    const a = u * TAU;
    const e = (Math.max(0.03, Math.min(0.97, v)) - 0.5) * Math.PI;
    const x = Math.sin(a) * Math.cos(e);
    const y = Math.sin(e);
    const z = Math.cos(a) * Math.cos(e);
    const q = r * (0.72 + billow(x, y, z) * 0.42);
    return [at[0] + x * q, at[1] + y * q * 0.9, at[2] + z * q];
  }, (_u, v, p) => {
    const l = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) || 1;
    return mix(deep, hot, 0.2 + 0.5 * v + 0.45 * billow((p[0] - at[0]) / l, (p[1] - at[1]) / l, (p[2] - at[2]) / l));
  });
}

/** Flat puddle of spilt matter with fingers, no thicker than a skin. */
export function lake(at: Vec3, r: number, glow: Glow, seed: number): Sculpt {
  const hot = { ...glow.hot, rough: 0.14, detail: Detail.Fluid };
  const deep = { ...glow.deep, rough: 0.14, glow: 0, detail: Detail.Fluid };
  return grid(72, 5, true, (u, v) => {
    const a = u * TAU;
    const q = [1, 0.97, 0.88, 0.7, 0.4, 0.01][Math.round(v * 5)];
    const x = Math.sin(a);
    const z = Math.cos(a);
    const l = q * r * (0.86 + Math.sin(a * 5 + seed + Math.sin(a * 2 + seed) * 1.4) * 0.07 + Math.sin(a * 9 + seed * 2 + Math.sin(a * 3) * 1.2) * 0.045 + Math.sin(a * 2 - seed) * 0.05);
    return [at[0] + x * l, at[1] + [-0.012, 0.006, 0.014, 0.016, 0.016, 0.016][Math.round(v * 5)], at[2] + z * l];
  }, (_u, v, p) => mix(deep, hot, step(0.1, 0.5, v) * step(0.1, 0.5, Math.abs(noise3(p[0] * 5, seed, p[2] * 5)) * 1.8)));
}

export interface RopeOptions { segments: number; perJoint: number; radius: (u: number, a: number) => number; paint: (u: number, a: number, p: Vec3) => Surface }

/**
 * Upright tentacle over a chain of joints that bends without creases: every section is bound to its own joint at the bottom
 * and to the next one at the top. `heights` holds the joints and, last, the tip; `names` the parts, one fewer.
 */
export function rope(b: ModelBuilder, names: ReadonlyArray<string>, at: Vec3, heights: ReadonlyArray<number>, o: RopeOptions): void {
  const total = heights.length - 1;
  const top = heights[total];
  const nv = total * o.perJoint;
  const stride = o.segments;
  const levels = Array.from({ length: nv + 1 }, (_, j) => along(heights, j / nv));
  const all = grid(stride, nv, true, (u, v) => {
    const y = levels[Math.round(v * nv)];
    const a = u * TAU;
    const r = Math.max(0.002, o.radius((y - heights[0]) / (top - heights[0]), a));
    return [at[0] + Math.sin(a) * r, at[1] + y, at[2] + Math.cos(a) * r];
  }, (u, v, p) => o.paint((levels[Math.round(v * nv)] - heights[0]) / (top - heights[0]), u * TAU, p));
  const position = all.geometry.getAttribute('position').array as Float32Array;
  const normal = all.geometry.getAttribute('normal').array as Float32Array;
  const face: number[] = [];
  for (let j = 0; j < o.perJoint; j++) {
    for (let i = 0; i < stride; i++) {
      const a = j * stride + i;
      const c = j * stride + ((i + 1) % stride);
      face.push(a, c, a + stride, c, c + stride, a + stride);
    }
  }
  for (let k = 0; k < total; k++) {
    const from = k * o.perJoint * stride;
    const to = ((k + 1) * o.perJoint + 1) * stride;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position.slice(from * 3, to * 3), 3));
    geometry.setAttribute('normal', new BufferAttribute(normal.slice(from * 3, to * 3), 3));
    geometry.setIndex(face);
    const low = at[1] + heights[k];
    const high = at[1] + heights[k + 1];
    b.addSculpt(names[k], { geometry, surfaces: all.surfaces.slice(from, to), occlusion: all.occlusion.slice(from, to) }, {},
      k + 1 < total ? { skin: { part: names[k + 1], weight: (_x, y) => (y - low) / (high - low) } } : {});
  }
}
