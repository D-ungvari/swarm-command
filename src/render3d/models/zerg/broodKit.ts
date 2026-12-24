import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { clamp01, noise3, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';

/** Shapes shared by the drone, larva, eggs and cocoons: free-form sweeps and thick, ridged shell plates. */

/** Shadowed underside of a plate. */
const UNDER: Surface = { color: 0x1c1014, metal: 0, rough: 0.6 };

/** Blend colour and finish but keep the micro-detail of `a`, so one mesh never mixes detail kinds. */
export function tone(a: Surface, b: Surface, t: number): Surface {
  const k = clamp01(t);
  if (k <= 0) return a;
  const channel = (shift: number): number => {
    const from = (a.color >> shift) & 255;
    return Math.round(from + (((b.color >> shift) & 255) - from) * k) << shift;
  };
  const between = (from = 0, to = 0): number => from + (to - from) * k;
  return {
    color: channel(16) | channel(8) | channel(0),
    metal: between(a.metal, b.metal), rough: between(a.rough, b.rough),
    glow: between(a.glow, b.glow), team: between(a.team, b.team), detail: a.detail,
  };
}

export function finish(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

export interface SweepOptions {
  steps?: number;
  around: number;
  /** Lengths of the rings instead of even steps; a close pair makes a crisp ledge. */
  stations?: ReadonlyArray<number>;
  /** Direction of angle 0 of the cross-section; must not run along the curve. */
  up?: Vec3;
  /** Radius at length t (0..1) and angle a (0 = up, PI/2 = side `up x forward`). */
  radius: (t: number, a: number) => number;
  /** Width across `up` relative to height. */
  wide?: number;
  paint: (t: number, a: number) => Surface;
}

/** Sweep a free cross-section along a curve: limbs, blades, ribs. */
export function sweep(points: ReadonlyArray<Vec3>, o: SweepOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 60;
  const reference = new Vector3(...(o.up ?? [0, 1, 0]));
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const stations = o.stations ?? Array.from({ length: (o.steps ?? 8) + 1 }, (_, i) => i / (o.steps ?? 8));
  const steps = stations.length - 1;
  const p = new Vector3();
  const forward = new Vector3();
  const up = new Vector3();
  const side = new Vector3();
  for (const t of stations) {
    curve.getPointAt(t, p);
    curve.getTangentAt(t, forward);
    up.copy(reference).addScaledVector(forward, -reference.dot(forward)).normalize();
    side.crossVectors(up, forward);
    for (let s = 0; s < o.around; s++) {
      const a = (s / o.around) * Math.PI * 2;
      const r = Math.max(0.0006, o.radius(t, a));
      const c = Math.cos(a) * r;
      const d = Math.sin(a) * r * (o.wide ?? 1);
      positions.push(p.x + up.x * c + side.x * d, p.y + up.y * c + side.y * d, p.z + up.z * c + side.z * d);
      surfaces.push(o.paint(t, a));
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < o.around; s++) {
      const a = i * o.around + s;
      const b = i * o.around + ((s + 1) % o.around);
      indices.push(a, a + o.around, b, b, a + o.around, b + o.around);
    }
  }
  for (const end of [0, 1]) {
    curve.getPointAt(end, p);
    const cap = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    surfaces.push(o.paint(end, 0));
    const ring = end * steps * o.around;
    for (let s = 0; s < o.around; s++) {
      const n = ring + ((s + 1) % o.around);
      if (end) indices.push(cap, n, ring + s); else indices.push(cap, ring + s, n);
    }
  }
  return finish(positions, indices, surfaces);
}

/** Give a plain geometry one surface, so that it can go through addSculpt. */
export function painted(geometry: BufferGeometry, surface: Surface): Sculpt {
  const count = geometry.getAttribute('position').count;
  return { geometry, surfaces: new Array<Surface>(count).fill(surface), occlusion: new Float32Array(count).fill(1) };
}

/** Curved horn that fades from `root` to `tip`. */
export function barb(points: ReadonlyArray<Vec3>, radius: number, root: Surface, tip: Surface, up: Vec3 = [0, 1, 0], steps = 4, around = 5): Sculpt {
  return sweep(points, { steps, around, up, radius: (t) => radius * (1 - t) ** 0.8, paint: (t) => tone(root, tip, t * 1.7 - 0.15) });
}

/** Ring lengths for a limb of sleeves: `per` rings a sleeve and a ledge at every joint. */
export function sleeveStations(stops: ReadonlyArray<number>, per: number): number[] {
  const out = [0];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, b] = [stops[i], stops[i + 1]];
    if (i > 0) out.push(a + 0.002);
    for (let k = 1; k <= per; k++) out.push(a + (b - a) * (k / per) ** 0.8);
  }
  return out;
}

/** Radius of a limb made of `joints` sleeves: each swells, then steps in under the rim of the last. */
export function sleeve(t: number, stops: ReadonlyArray<number>, flare: number): number {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1]) i++;
  const f = clamp01((t - stops[i]) / (stops[i + 1] - stops[i]));
  // Narrow at the socket, waist in the middle, flared rim
  return 1 - 0.22 * Math.exp(-f * 9) + flare * f ** 5;
}

export interface PlateOptions {
  /** Half width at the front, middle and back. */
  width: readonly [number, number, number];
  /** Rise above the rim at the front, middle and back. */
  height: readonly [number, number, number];
  length: number;
  /** Arch half-angle in radians; about 1.5 is a half pipe. */
  wrap?: number;
  /** Sharp ridge along the spine. */
  keel?: number;
  /** How far the rear edge comes to a point; negative cuts a V into it. */
  point?: number;
  /** How far the front edge comes to a point. */
  nose?: number;
  /** Upward flick of the rear edge. */
  flare?: number;
  thickness?: number;
  /** Depth of nicks along the rear edge. */
  ragged?: number;
  /** Raised growth ridges: count and height. */
  rings?: readonly [number, number];
  /** 0 = smooth arch, 1 = flat facets that meet on the spine and shoulders (default 0.4). */
  facet?: number;
  /** Height of the worn fibres that run front to back. */
  relief?: number;
  seed?: number;
  /** Subdivisions across (a multiple of 4) and along (a multiple of the ring count). */
  grid?: readonly [number, number];
}

/**
 * Thick arched shell plate with a sharp keel, growth ridges and a worn rear edge. Front edge at z = 0,
 * running toward -Z, rim at y = 0. `paint` gets u (-1..1 across), v (0..1 front to back) and the rim weight.
 */
export function plate(o: PlateOptions, paint: (u: number, v: number, rim: number) => Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid ?? [12, 6];
  const wrap = o.wrap ?? 1.35;
  const thick = o.thickness ?? 0.014;
  const seed = o.seed ?? 0;
  const bezier = ([a, b, c]: readonly [number, number, number], v: number): number => a * (1 - v) * (1 - 2 * v) + 4 * b * v * (1 - v) + c * v * (2 * v - 1);
  const [ringCount, ringHeight] = o.rings ?? [3, 0.004];
  const facet = o.facet ?? 0.4;
  const chord = (u: number, f: (a: number) => number): number => {
    const k = Math.min(3, Math.floor((u + 1) * 2));
    const from = k / 2 - 1;
    const w = (u - from) * 2;
    return f(u * wrap) * (1 - facet) + (f(from * wrap) * (1 - w) + f((from + 0.5) * wrap) * w) * facet;
  };
  const at = (u: number, v: number, stepped = false): Vector3 => {
    const ring = stepped ? 0 : v > 0.999 ? 1 : (v * ringCount) % 1 || (v > 0 ? 1 : 0);
    const swell = 1 + (ring ** 2 * ringHeight) / Math.max(0.02, o.width[1]);
    const fibre = o.relief ? 1 + (o.relief / o.width[1]) * (noise3(u * 13 + seed * 7, v * 1.8, seed) + 0.6 * noise3(u * 8, v * 7, seed + 3)) : 1;
    const half = bezier(o.width, v) * swell * fibre;
    const rise = bezier(o.height, v) * swell * fibre;
    const nick = (o.ragged ?? 0) * v ** 6 * (noise3(u * 5.5 + seed * 3.1, seed, 2) - 0.2);
    return new Vector3(
      (half * chord(u, Math.sin)) / Math.sin(Math.min(wrap, Math.PI / 2)),
      (rise * (chord(u, Math.cos) - Math.cos(wrap))) / (1 - Math.cos(wrap))
        + (o.keel ?? 0) * Math.max(0, 1 - Math.abs(u) * 2.4) * (0.35 + 0.65 * v) + (o.flare ?? 0) * v ** 3 * (1 - 0.4 * u * u),
      -o.length * v - (o.point ?? 0) * (1 - Math.abs(u) ** 1.2) * v * v + (o.nose ?? 0) * (1 - Math.abs(u) ** 1.5) * (1 - v) ** 2 - nick,
    );
  };
  // Columns repeat on the three creases, rows repeat where a growth ridge steps down
  const columns: number[] = [];
  for (let i = 0; i <= nu; i++) {
    columns.push((i / nu) * 2 - 1);
    if (i > 0 && i < nu && (i * 4) % nu === 0) columns.push((i / nu) * 2 - 1);
  }
  const rows: Array<readonly [number, boolean]> = [];
  for (let j = 0; j <= nv; j++) {
    rows.push([j / nv, false]);
    if (j > 0 && j < nv && (j * ringCount) % nv === 0) rows.push([j / nv, true]);
  }
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const row = columns.length;
  const top: Vector3[] = [];
  for (const [v, stepped] of rows) {
    for (const u of columns) {
      const p = at(u, v, stepped);
      top.push(p);
      positions.push(p.x, p.y, p.z);
      const s = paint(u, v, clamp01((Math.max(Math.abs(u) ** 1.4, v) - 0.74) * 4));
      surfaces.push(stepped ? tone(s, UNDER, 0.5) : s);
    }
  }
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < row - 1; i++) {
      if (columns[i] === columns[i + 1]) continue;
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  // Rim: rolls over the edge, then tucks underneath so the plate shows real thickness
  const loop: Array<readonly [number, number, number]> = [];
  const last = rows.length - 1;
  for (let j = 0; j < last; j++) if (!rows[j][1]) loop.push([j * row, -1, rows[j][0]]);
  for (let i = 0; i < row - 1; i++) if (columns[i] !== columns[i - 1]) loop.push([last * row + i, columns[i], 1]);
  for (let j = last; j > 0; j--) if (!rows[j][1]) loop.push([j * row + row - 1, 1, rows[j][0]]);
  for (let i = row - 1; i > 0; i--) if (columns[i] !== columns[i + 1]) loop.push([i, columns[i], 0]);
  const normals = finish([...positions], indices, surfaces).geometry.getAttribute('normal');
  const middle = at(0, 0.5).setY(o.height[1] * 0.35);
  const first = positions.length / 3;
  const n = new Vector3();
  const inward = new Vector3();
  for (const [k, u, v] of loop) {
    const p = top[k];
    n.fromBufferAttribute(normals, k);
    inward.copy(middle).sub(p).addScaledVector(n, -middle.clone().sub(p).dot(n)).normalize();
    const edge = paint(u, v, 1);
    const under = tone(edge, UNDER, 0.75);
    const ring = (inset: number, depth: number, s: Surface): void => {
      positions.push(p.x + inward.x * inset - n.x * depth, p.y + inward.y * inset - n.y * depth, p.z + inward.z * inset - n.z * depth);
      surfaces.push(s);
    };
    ring(0, 0, edge);
    ring(-thick * 0.25, thick * 0.45, edge);
    ring(thick * 0.1, thick, tone(edge, UNDER, 0.45));
    ring(thick * 4.5, thick * 1.15, under);
  }
  for (let i = 0; i < loop.length; i++) {
    const a = first + i * 4;
    const c = first + ((i + 1) % loop.length) * 4;
    for (let k = 0; k < 3; k++) indices.push(a + k, c + k, a + 1 + k, c + k, c + 1 + k, a + 1 + k);
  }
  return finish(positions, indices, surfaces);
}
