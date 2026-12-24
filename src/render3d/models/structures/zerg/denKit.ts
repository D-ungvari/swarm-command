import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { S, tint, type ModelBuilder, type Placement, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { mix, spikePaint, step, tusk, Z } from './shared';

/** Shapes shared by the Spire and the Ultralisk Cavern. */

export interface MantleOptions {
  /** [radius, y] points, inside or top first, winding outward and down. */
  profile: ReadonlyArray<readonly [number, number]>;
  segments: number;
  rows: number;
  /** Height above the smooth skin at a point; `a` is the bearing and `v` 0..1 runs along the profile. */
  relief?: (a: number, v: number, x: number, y: number, z: number) => number;
  /** Radius factor and drop per bearing, for squarish or scalloped outlines. */
  stretch?: (a: number, v: number) => number;
  drop?: (a: number, v: number) => number;
  paint: (a: number, v: number, x: number, y: number, z: number, height: number) => Surface;
}

/** Organic surface around the Y axis with a full relief: caps, funnels, craters. `cuts` splits it into bands that share normals. */
export function mantle(o: MantleOptions, cuts: ReadonlyArray<number> = []): Sculpt[] {
  const curve = new CatmullRomCurve3(o.profile.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  const { segments, rows } = o;
  const positions = new Float32Array((rows + 1) * segments * 3);
  const surfaces: Surface[] = [];
  const p = new Vector3();
  const t = new Vector3();
  for (let i = 0, k = 0; i <= rows; i++) {
    const v = i / rows;
    curve.getPointAt(v, p);
    curve.getTangentAt(v, t);
    for (let j = 0; j < segments; j++, k += 3) {
      const a = (j / segments) * Math.PI * 2;
      const r = p.x * (o.stretch?.(a, v) ?? 1);
      const y = p.y - (o.drop?.(a, v) ?? 0);
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      const h = o.relief?.(a, v, sin * r, y, cos * r) ?? 0;
      const q = Math.max(0, r - t.y * h);
      positions[k] = sin * q;
      positions[k + 1] = y + t.x * h;
      positions[k + 2] = cos * q;
      surfaces.push(o.paint(a, v, sin * r, y, cos * r, h));
    }
  }
  // Rows run outward and down here, the other way round from a strand
  return bands(positions, surfaces, segments, rows, true, cuts).map(insideOut);
}

/** Distances to the two nearest seeds: ridges run where they are equal, `id` names the cell. */
export function cells(seeds: ReadonlyArray<Vec3>): (x: number, y: number, z: number) => { near: number; gap: number; id: number } {
  const out = { near: 0, gap: 0, id: 0 };
  return (x, y, z) => {
    let first = Infinity;
    let second = Infinity;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const d = Math.hypot(x - s[0], y - s[1], z - s[2]);
      if (d < first) { second = first; first = d; out.id = i; } else if (d < second) second = d;
    }
    out.near = first;
    out.gap = second - first;
    return out;
  };
}

export const HORN = {
  root: tint(S.bone, 0x5d4327, { detail: Z.boneTip.detail }),
  tip: Z.boneTip,
  /** Swollen skin around the root of a horn. */
  cuff: tint(S.flesh, 0x6b2f5e, { rough: 0.36 }),
} as const;

const paintHorn = spikePaint(HORN.root, HORN.tip, 0.18);

export interface HornOptions {
  /** Sideways bend at the tip, in tiles. */
  curl?: Vec3;
  cuff?: Surface;
  segments?: number;
  steps?: number;
}

/** Horn that breaks through a swollen cuff of skin. `out` is its direction times its length. */
export function cuffedHorn(b: ModelBuilder, part: string, at: Vec3, out: Vec3, r: number, o: HornOptions = {}, placement: Placement = {}, mirror?: string | true): void {
  const curl = o.curl ?? [0, 0, 0];
  const length = Math.hypot(...out);
  const go = (t: number, bend: number): Vec3 => [at[0] + out[0] * t + curl[0] * bend, at[1] + out[1] * t + curl[1] * bend, at[2] + out[2] * t + curl[2] * bend];
  const up: Vec3 = Math.abs(out[1]) > length * 0.8 ? [0, 0, 1] : [0, 1, 0];
  const segments = o.segments ?? 8;
  b.addSculpt(part, tusk([go(-0.12, 0), go(0.35, 0.12), go(0.72, 0.5), go(1, 1)], [r, r * 0.82, r * 0.46, 0.002],
    { segments, steps: o.steps ?? 9, rings: 4, ringDepth: 0.1, up, paint: paintHorn }), placement, { mirror });
  const cuff = o.cuff ?? HORN.cuff;
  const k = r / length;
  b.addSculpt(part, tusk([go(-k * 1.2, 0), go(-k * 0.3, 0), go(k * 0.75, 0.02)], [r * 1.6, r * 1.6, r * 1.42, r * 0.95],
    { segments: segments + 1, steps: 5, up, paint: (u) => mix(S.fleshDark, cuff, step(0.1, 0.5, u) - step(0.8, 1, u) * 0.5) }), placement, { mirror });
}

export interface StrandOptions {
  segments: number;
  steps: number;
  up?: Vec3;
  radius: (u: number) => number;
  /** Factor on the radius around the section. */
  shape?: (u: number, angle: number) => number;
  paint: (u: number, angle: number, x: number, y: number, z: number) => Surface;
}

/** Limb swept along a curve and cut at the given fractions, so each piece can hang on its own pair of joints without a seam. */
export function strand(points: ReadonlyArray<Vec3>, o: StrandOptions, cuts: ReadonlyArray<number> = []): Sculpt[] {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const { segments, steps } = o;
  const positions = new Float32Array((steps + 1) * segments * 3);
  const surfaces: Surface[] = [];
  const p = new Vector3();
  const t = new Vector3();
  const n = new Vector3(...(o.up ?? [0, 0, 1]));
  const b = new Vector3();
  for (let i = 0, k = 0; i <= steps; i++) {
    const u = i / steps;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    n.addScaledVector(t, -n.dot(t)).normalize();
    b.crossVectors(t, n);
    const r = Math.max(0.001, o.radius(u));
    for (let j = 0; j < segments; j++, k += 3) {
      const a = (j / segments) * Math.PI * 2;
      const q = r * (o.shape?.(u, a) ?? 1);
      const c = Math.cos(a) * q;
      const s = Math.sin(a) * q;
      positions[k] = p.x + n.x * c + b.x * s;
      positions[k + 1] = p.y + n.y * c + b.y * s;
      positions[k + 2] = p.z + n.z * c + b.z * s;
      surfaces.push(o.paint(u, a, positions[k], positions[k + 1], positions[k + 2]));
    }
  }
  return bands(positions, surfaces, segments, steps, true, cuts);
}

/** Smooth sheet over `u`, `v` in 0..1. The outside is where `u` runs right as `v` runs up. `both` adds the other face. */
export function patch(
  nu: number, nv: number, at: (u: number, v: number) => Vec3, paint: (u: number, v: number, p: Vec3) => Surface, both = 0,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const across = nu + 1;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = at(i / nu, j / nv);
      positions.push(...p);
      surfaces.push(paint(i / nu, j / nv, p));
    }
  }
  const [front] = bands(new Float32Array(positions), surfaces, across, nv, false, []);
  if (!both) return front;
  // The back is the same skin, moved a hair inward and turned over
  const normals = front.geometry.getAttribute('normal');
  const count = surfaces.length;
  const index = Array.from(front.geometry.getIndex()!.array);
  const nm = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const n = [normals.getX(i), normals.getY(i), normals.getZ(i)];
    for (let k = 0; k < 3; k++) {
      nm[i * 3 + k] = n[k];
      nm[(count + i) * 3 + k] = -n[k];
      positions.push(positions[i * 3 + k] - n[k] * both);
    }
  }
  const faces = index.length;
  for (let i = 0; i < faces; i += 3) index.push(index[i] + count, index[i + 2] + count, index[i + 1] + count);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(nm, 3));
  geometry.setIndex(index);
  return { geometry, surfaces: [...surfaces, ...surfaces], occlusion: new Float32Array(count * 2).fill(1) };
}

/** Turn a shape inside out: only its far wall is seen, as through clear skin. */
export function insideOut(shape: Sculpt): Sculpt {
  if (skeleton.on) return stubSculpt();
  const { geometry } = shape;
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const c = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, c);
  }
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return shape;
}

/** Rows of vertices as one mesh or, cut at fractions of its length, as several that share their normals. */
function bands(positions: Float32Array, surfaces: Surface[], across: number, rows: number, closed: boolean, cuts: ReadonlyArray<number>): Sculpt[] {
  const index = (count: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < (closed ? across : across - 1); j++) {
        const a = i * across;
        const n = (j + 1) % across;
        out.push(a + j, a + n, a + across + j, a + n, a + across + n, a + across + j);
      }
    }
    return out;
  };
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(positions, 3));
  whole.setIndex(index(rows));
  whole.computeVertexNormals();
  if (cuts.length === 0) return [{ geometry: whole, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) }];
  const normals = whole.getAttribute('normal').array as Float32Array;
  const stops = [0, ...cuts.map((c) => Math.round(c * rows)), rows];
  return stops.slice(1).map((to, band) => {
    const from = stops[band];
    const geometry = new BufferGeometry();
    const slice = (data: Float32Array): BufferAttribute => new BufferAttribute(data.slice(from * across * 3, (to + 1) * across * 3), 3);
    geometry.setAttribute('position', slice(positions));
    geometry.setAttribute('normal', slice(normals));
    geometry.setIndex(index(to - from));
    return { geometry, surfaces: surfaces.slice(from * across, (to + 1) * across), occlusion: new Float32Array((to - from + 1) * across).fill(1) };
  });
}
