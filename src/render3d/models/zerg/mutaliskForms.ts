import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import type { Sculpt, Surface, Vec3 } from '../../kit';
import { skeleton, stubSculpt, stubShape } from '../../kit/skeleton';

/** Shapes only the Mutalisk needs: tubes with real overlapping plates, and torn, wrinkled wing skin. */

function finish(positions: Float32Array, indices: number[]): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** One cross-section: position along the curve, plate number and place inside the plate (0 tucked, 1 rim). */
export interface Ring { t: number; k: number; f: number }

/** Rings for `count` overlapping plates between t = from and to; `ease` above 1 makes later plates shorter. */
export function plateRings(count: number, from = 0, to = 1, ease = 1, stops: ReadonlyArray<number> = [0, 0.45, 0.88, 0.985]): Ring[] {
  const bound = (i: number): number => from + (to - from) * (1 - (1 - i / count) ** ease);
  const out: Ring[] = [];
  for (let k = 0; k < count; k++) for (const f of stops) out.push({ t: bound(k) + (bound(k + 1) - bound(k)) * f, k, f });
  return out;
}

export function plainRings(count: number, from = 0, to = 1): Ring[] {
  return Array.from({ length: count + 1 }, (_, i) => ({ t: from + ((to - from) * i) / count, k: 0, f: 0 }));
}

/** Rise of an overlapping plate: tucked under its neighbour at 0, highest just before the rim. */
export function plateRise(f: number): number {
  return f > 0.95 ? 0.82 : Math.sin(Math.min(1, f * 1.1) * Math.PI * 0.5);
}

export interface PlatedOptions {
  points: ReadonlyArray<Vec3>;
  rings: ReadonlyArray<Ring>;
  around: number;
  /** Radius for a ring at angle a: 0 = top, PI / 2 = side, PI = underneath. `side` is +1 or -1. */
  radius: (ring: Ring, a: number, side: number) => number;
  paint: (ring: Ring, a: number, side: number) => Surface;
  /** Slide a vertex along the curve, in tiles; turns straight plate rims into chevrons. */
  slant?: (ring: Ring, a: number) => number;
  /** Width relative to height. */
  wide?: (t: number) => number;
  /** Direction of angle 0 at the start of the curve. */
  up?: Vec3;
}

export interface Plated extends Sculpt { t: Float32Array; parameterOf: (p: Vec3) => number }

export function plated(o: PlatedOptions): Plated {
  const { rings, around } = o;
  const curve = new CatmullRomCurve3(o.points.map((p) => new Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 80;
  const total = rings.length * around + 2;
  const positions = new Float32Array(total * 3);
  const t = new Float32Array(total);
  const surfaces: Surface[] = new Array(total);
  const indices: number[] = [];
  const p = new Vector3();
  const forward = new Vector3();
  const side = new Vector3();
  const up = new Vector3(...(o.up ?? [0, 1, 0]));
  rings.forEach((ring, i) => {
    curve.getPointAt(ring.t, p);
    curve.getTangentAt(ring.t, forward);
    side.crossVectors(up, forward).normalize();
    up.crossVectors(forward, side).normalize();
    const w = o.wide?.(ring.t) ?? 1;
    for (let s = 0; s < around; s++) {
      const turn = (s / around) * Math.PI * 2;
      const way = turn > Math.PI ? -1 : 1;
      const a = way < 0 ? Math.PI * 2 - turn : turn;
      const r = Math.max(0.0008, o.radius(ring, a, way));
      const c = Math.cos(turn) * r;
      const d = Math.sin(turn) * r * w;
      const slide = o.slant?.(ring, a) ?? 0;
      const v = i * around + s;
      positions[v * 3] = p.x + up.x * c + side.x * d + forward.x * slide;
      positions[v * 3 + 1] = p.y + up.y * c + side.y * d + forward.y * slide;
      positions[v * 3 + 2] = p.z + up.z * c + side.z * d + forward.z * slide;
      t[v] = ring.t;
      surfaces[v] = o.paint(ring, a, way);
    }
    if (i === 0) return;
    for (let s = 0; s < around; s++) {
      const a = (i - 1) * around + s;
      const b = (i - 1) * around + ((s + 1) % around);
      indices.push(a, a + around, b, b, a + around, b + around);
    }
  });
  const cap = rings.length * around;
  for (const end of [0, 1]) {
    const ring = rings[end * (rings.length - 1)];
    curve.getPointAt(ring.t, p);
    positions.set([p.x, p.y, p.z], (cap + end) * 3);
    t[cap + end] = ring.t;
    surfaces[cap + end] = o.paint(ring, 0, 1);
    const base = end * (rings.length - 1) * around;
    for (let s = 0; s < around; s++) {
      const n = (s + 1) % around;
      if (end) indices.push(cap + 1, base + n, base + s);
      else indices.push(cap, base + s, base + n);
    }
  }
  return {
    geometry: finish(positions, indices), surfaces, t, occlusion: new Float32Array(total).fill(1),
    parameterOf: (target) => {
      let best = 0;
      let distance = Infinity;
      for (let i = 0; i <= 150; i++) {
        curve.getPointAt(i / 150, p);
        const d = (p.x - target[0]) ** 2 + (p.y - target[1]) ** 2 + (p.z - target[2]) ** 2;
        if (d < distance) { distance = d; best = i / 150; }
      }
      return best;
    },
  };
}

export interface WebOptions {
  /** Skin point: s runs from the bones to the free edge, v from one finger to the next. */
  at: (s: number, v: number) => Vec3;
  /** Grid cells along s and v. */
  grid: readonly [number, number];
  paint: (s: number, v: number) => Surface;
  /** Grid cells torn out, as [s cell, v cell]. */
  holes?: ReadonlyArray<readonly [number, number]>;
  thickness?: number;
}

/** Two-sided wing skin with folds and torn holes. */
export function wingWeb(o: WebOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [n, m] = o.grid;
  const row = m + 1;
  const half = (n + 1) * row;
  const middle = new Float32Array(half * 3);
  const surfaces: Surface[] = [];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      middle.set(o.at(i / n, j / m), (i * row + j) * 3);
      surfaces.push(o.paint(i / n, j / m));
    }
  }
  const torn = new Set((o.holes ?? []).map(([i, j]) => i * m + j));
  const all: number[] = [];
  const kept: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * row + j;
      // Alternate the diagonal so folds do not all lean one way
      const quad = (i + j) % 2 ? [a, a + 1, a + row, a + 1, a + row + 1, a + row] : [a, a + 1, a + row + 1, a, a + row + 1, a + row];
      all.push(...quad);
      if (!torn.has(i * m + j)) kept.push(...quad);
    }
  }
  const smooth = finish(middle, all).getAttribute('normal');
  let lean = 0;
  for (let i = 0; i < half; i++) lean += smooth.getY(i);
  const sign = lean < 0 ? -1 : 1;
  const positions = new Float32Array(half * 6);
  const normals = new Float32Array(half * 6);
  const lift = (o.thickness ?? 0.008) / 2;
  for (let i = 0; i < half; i++) {
    for (let k = 0; k < 3; k++) {
      const along = smooth.array[i * 3 + k] * sign;
      positions[i * 3 + k] = middle[i * 3 + k] + along * lift;
      positions[(half + i) * 3 + k] = middle[i * 3 + k] - along * lift;
      normals[i * 3 + k] = along;
      normals[(half + i) * 3 + k] = -along;
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < kept.length; i += 3) {
    const [a, b, c] = [kept[i], kept[i + 1], kept[i + 2]];
    if (sign > 0) indices.push(a, b, c, half + a, half + c, half + b);
    else indices.push(a, c, b, half + a, half + b, half + c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return { geometry, surfaces: [...surfaces, ...surfaces], occlusion: new Float32Array(half * 2).fill(1) };
}
