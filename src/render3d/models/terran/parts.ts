import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Matrix3, Vector3 } from 'three';
import {
  block, cylinder, lathe, placementMatrix, plate, S, tint, type BlockOptions, type Placement, type Poses, type Vec3,
} from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';

/** Shared hard-surface vocabulary for the Terran ground army. */

export const HALF_PI = Math.PI / 2;

/** Light unpainted plate: the brightest value on a vehicle. */
export const PALE = tint(S.hull, 0xb7bec5, { metal: 0.4, rough: 0.5 });
/** Mid grey mechanical parts that must still read from the game camera. */
export const MECH = tint(S.steel, 0x7b838b, { metal: 0.6, rough: 0.45 });
export const DARK = tint(S.gunmetal, 0x3a3f47, { metal: 0.6 });

type Piece = readonly [BufferGeometry, Placement?];

/** Bake several placed shapes into one, so repeated detail costs one `add`. */
export function fuse(pieces: readonly Piece[]): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const v = new Vector3();
  for (const [geometry, placement] of pieces) {
    const matrix = placementMatrix(placement ?? {});
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const p = geometry.getAttribute('position');
    const n = geometry.getAttribute('normal');
    const e = geometry.getAttribute('edge');
    const index = geometry.getIndex();
    const count = index ? index.count : p.count;
    for (let i = 0; i < count; i++) {
      const j = index ? index.getX(i) : i;
      v.fromBufferAttribute(p, j).applyMatrix4(matrix);
      position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, j).applyMatrix3(normalMatrix).normalize();
      normal.push(v.x, v.y, v.z);
      edge.push(e ? e.getX(j) : 0);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  out.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return out;
}

export interface HullOptions {
  bevel?: number;
  /** Width multiplier at the top of the outline relative to the bottom. */
  top?: number;
  /** Width multiplier at the front (+Z) end relative to the back. */
  front?: number;
}

/** Side profile [z, y] extruded across X with sloped flanks: chassis, turrets, boots, fenders. */
export function hull(outline: ReadonlyArray<readonly [number, number]>, width: number, options: HullOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { bevel = 0.02, top = 1, front = 1 } = options;
  const geometry = plate(outline, width, bevel).rotateY(-HALF_PI);
  let y0 = Infinity;
  let y1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [z, y] of outline) {
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const scale = (1 + (top - 1) * ((p.getY(i) - y0) / (y1 - y0))) * (1 + (front - 1) * ((p.getZ(i) - z0) / (z1 - z0)));
    p.setX(i, p.getX(i) * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Lathe along +Z from [radius, z] points: gun barrels, tanks, nozzles. */
export function turned(profile: ReadonlyArray<readonly [number, number]>, segments = 14): BufferGeometry {
  return lathe(profile, segments, true).rotateX(HALF_PI);
}

/** Barrel with a stepped sleeve and a bored muzzle, starting at z = 0. */
export function barrel(r: number, length: number, segments = 12, muzzle = 1.35): BufferGeometry {
  const m = r * muzzle;
  const l = length;
  return turned([
    [0, 0], [r * 1.35, 0], [r * 1.35, l * 0.22], [r * 1.08, l * 0.25], [r, l - r * 3.2], [m, l - r * 2.9],
    [m, l - r * 0.3], [m * 0.88, l], [r * 0.62, l], [r * 0.55, l - r * 1.6], [0, l - r * 1.6],
  ], segments);
}

/** Armour dome opening downward, apex at y = h, with a rolled lip at y = 0. */
export function dome(r: number, h: number, segments = 16, lip = r * 0.09): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const arc: Array<[number, number]> = [];
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * HALF_PI;
    arc.push([Math.cos(a) * r, lip + Math.sin(a) * (h - lip)]);
  }
  arc[5][0] = 0;
  return fuse([
    [lathe(arc, segments)],
    [lathe([[0, lip * 0.4], [r * 0.9, -lip * 0.6], [r + lip * 0.7, -lip * 0.6], [r + lip, 0], [r + lip, lip * 0.8], [r * 0.99, lip * 1.7]], segments, true)],
  ]);
}

/** Plain box: twelve triangles, for fan blades, slats, treads and other parts too small to show a bevel. */
export function box(w: number, h: number, d: number): BufferGeometry {
  return new BoxGeometry(w, h, d);
}

/** Row or cluster of bolt heads facing +Y. */
export function bolts(points: readonly Vec3[], r = 0.01, h = r): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const head = cylinder(r * 0.8, r, h, 6, 0);
  return fuse(points.map((at) => [head, { at }] as const));
}

/** Louvred vent facing +Y: `n` tilted slats across Z. */
export function louvres(w: number, d: number, n: number, h = 0.02): BufferGeometry {
  const pitch = d / n;
  const slat = block(w, h * 0.35, pitch * 0.85, { bevel: h * 0.1 });
  return fuse(Array.from({ length: n }, (_, i) => [slat, { at: [0, 0, (i + 0.5) * pitch - d / 2], rot: [0.45, 0, 0] }] as const));
}

/** Placement of a shape whose length runs along Z so that it spans a to b. */
export function between(a: Vec3, b: Vec3, roll = 0): Placement {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return {
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    rot: [-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), roll],
  };
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** Bevelled beam from a to b. */
export function beam(a: Vec3, b: Vec3, w: number, h: number, options: BlockOptions = {}): BufferGeometry {
  return fuse([[block(w, h, distance(a, b), options), between(a, b)]]);
}

/** Round rod from a to b. */
export function rod(a: Vec3, b: Vec3, r: number, segments = 8, r1 = r): BufferGeometry {
  return fuse([[cylinder(r1, r, distance(a, b), segments, Math.min(r, r1) * 0.2).rotateX(HALF_PI), between(a, b)]]);
}

/** Hydraulic cylinder: fat sleeve for the first part, bright rod for the rest. Returns [sleeve, rod]. */
export function piston(a: Vec3, b: Vec3, r: number, split = 0.55): [BufferGeometry, BufferGeometry] {
  const m: Vec3 = [a[0] + (b[0] - a[0]) * split, a[1] + (b[1] - a[1]) * split, a[2] + (b[2] - a[2]) * split];
  return [rod(a, m, r), rod(m, b, r * 0.55)];
}

/** Off-road tyre around the X axis with staggered lugs. */
export function tyre(r: number, w: number, lugs = 14): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const body = lathe([
    [r * 0.55, -w * 0.42], [r * 0.82, -w / 2], [r * 0.95, -w * 0.4], [r * 0.95, w * 0.4], [r * 0.82, w / 2], [r * 0.55, w * 0.42],
  ], 18, true).rotateZ(HALF_PI);
  const lug = block(w * 0.5, r * 0.12, r * 0.2, { bevel: r * 0.02 });
  const pieces: Piece[] = [[body]];
  for (let i = 0; i < lugs * 2; i++) {
    const a = (i / (lugs * 2)) * Math.PI * 2;
    pieces.push([lug, { at: [(i % 2 ? 0.24 : -0.24) * w, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95], rot: [a, 0, 0] }]);
  }
  return fuse(pieces);
}

/** Dished wheel hub around the X axis, bolted face toward +X. */
export function hub(r: number, w: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const nut = cylinder(r * 0.09, r * 0.09, w * 0.12, 6, 0).rotateZ(-HALF_PI);
  const spoke = block(w * 0.12, r * 0.62, r * 0.22, { bevel: r * 0.04 });
  const pieces: Piece[] = [
    [lathe([[r, -w * 0.5], [r, w * 0.5], [r * 0.86, w * 0.5], [r * 0.8, w * 0.28], [r * 0.4, w * 0.3], [r * 0.34, w * 0.55], [0, w * 0.55]], 14, true).rotateZ(-HALF_PI)],
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    pieces.push([spoke, { at: [w * 0.34, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], rot: [a, 0, 0] }]);
    pieces.push([nut, { at: [w * 0.58, Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22] }]);
  }
  return fuse(pieces);
}

export type LegSolver = (p: Poses, lift: number, forward: number, toe?: number) => void;

/**
 * Two-bone solver in the YZ plane. Give rest joints as [y, z]; the returned function moves the ankle
 * by (lift, forward) and keeps the foot level (plus `toe` pitch). Works for forward and backward knees.
 */
export function legSolver(
  thigh: string, shin: string, foot: string,
  hip: readonly [number, number], knee: readonly [number, number], ankle: readonly [number, number],
): LegSolver {
  const l1 = Math.hypot(knee[0] - hip[0], knee[1] - hip[1]);
  const l2 = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]);
  const heading = (y: number, z: number): number => Math.atan2(z, -y);
  const rest1 = heading(knee[0] - hip[0], knee[1] - hip[1]);
  const rest2 = heading(ankle[0] - knee[0], ankle[1] - knee[1]);
  const bend = rest1 > rest2 ? 1 : -1;
  return (p, lift, forward, toe = 0) => {
    const y = ankle[0] + lift - hip[0];
    const z = ankle[1] + forward - hip[1];
    const d = Math.min(Math.hypot(y, z), (l1 + l2) * 0.999);
    const line = heading(y, z);
    const cosHip = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const a1 = line + bend * Math.acos(Math.max(-1, Math.min(1, cosHip)));
    const ky = -Math.cos(a1) * l1;
    const kz = Math.sin(a1) * l1;
    const scale = d / (Math.hypot(y, z) || 1);
    const a2 = heading(y * scale - ky, z * scale - kz);
    const r1 = rest1 - a1;
    const r2 = rest2 - a2;
    p[thigh].rx = r1;
    p[shin].rx = r2 - r1;
    p[foot].rx = toe - r2;
  };
}

/** Collapse a part so it is not drawn. */
export function hide(p: Poses, part: string, visible: number): void {
  const pose = p[part];
  pose.sx = pose.sy = pose.sz = Math.max(0.0001, visible);
}

/** Portion of a 0..1 transition between two marks, eased. */
export function stage(t: number, from: number, to: number): number {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

// ---- Curved armour -------------------------------------------------------------------------------
// Describe a body part once as a surface (`wrap`, `cap` or `globe`), then cut every plate, trim and stripe
// out of that same surface with `shell`, so layers always follow the form beneath them.

/** Smooth surface over two parameters. `inward` marks surfaces whose u x v points to the inside. */
export interface Patch {
  (u: number, v: number): Vec3;
  inward?: boolean;
}

/** Cross-section of a body at `at` along its axis: half width, half depth, centre offset and squareness (2 = round, 5 = boxy). */
export interface Section { at: number; w: number; d: number; x?: number; z?: number; n?: number }

/** Monotone cubic through the table: no overshoot between sections. */
function track(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length;
  const slope = Array.from({ length: n - 1 }, (_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = ys.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return ys[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + ys[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  };
}

/**
 * Surface through rounded-box sections. `u` counts turns around the axis, `v` is the position along it.
 * Axis 'y': u = 0 faces +Z and grows toward +X. Axis 'z': u = 0 faces +Y and grows toward +X; `z` then offsets in Y.
 */
export function wrap(sections: readonly Section[], axis: 'y' | 'z' = 'y'): Patch {
  const xs = sections.map((s) => s.at);
  const w = track(xs, sections.map((s) => s.w));
  const d = track(xs, sections.map((s) => s.d));
  const x = track(xs, sections.map((s) => s.x ?? 0));
  const z = track(xs, sections.map((s) => s.z ?? 0));
  const n = track(xs, sections.map((s) => s.n ?? 2.6));
  const patch: Patch = (u, v) => {
    const a = u * Math.PI * 2;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    const e = Math.max(1.2, n(v));
    const r = (Math.abs(sin) ** e + Math.abs(cos) ** e) ** (-1 / e);
    const side = x(v) + sin * r * w(v);
    const front = z(v) + cos * r * d(v);
    return axis === 'y' ? [side, v, front] : [side, front, v];
  };
  patch.inward = axis === 'z';
  return patch;
}

/**
 * Dome seen from its crown: u and v run -1..1 toward +X and +Z. `reach(phi)` is how far the rim comes down
 * from the crown in radians, by direction (0 = +Z, PI/2 = +X). `n` above 2 squares the dome off.
 */
export function cap(rx: number, ry: number, rz: number, reach: (phi: number) => number, n = 2.4): Patch {
  const patch: Patch = (u, v) => {
    // Pull the corners of the square in, so the rim is a rounded rectangle
    const s = u * Math.sqrt(Math.max(0, 1 - v * v * 0.36));
    const t = v * Math.sqrt(Math.max(0, 1 - u * u * 0.36));
    const phi = Math.atan2(s, t);
    const theta = Math.hypot(s, t) * reach(phi);
    const x = Math.sin(theta) * Math.sin(phi);
    const y = Math.cos(theta);
    const z = Math.sin(theta) * Math.cos(phi);
    const r = (Math.abs(x / rx) ** n + Math.abs(y / ry) ** n + Math.abs(z / rz) ** n) ** (-1 / n);
    return [x * r, y * r, z * r];
  };
  patch.inward = true;
  return patch;
}

/** Rounded ball by longitude (turns, 0 = +Z, growing toward +X) and latitude (radians): visors, canopies, jaws. */
export function globe(rx: number, ry: number, rz: number, n = 2.2): Patch {
  return (u, v) => {
    const a = u * Math.PI * 2;
    const x = Math.cos(v) * Math.sin(a);
    const y = Math.sin(v);
    const z = Math.cos(v) * Math.cos(a);
    const r = (Math.abs(x / rx) ** n + Math.abs(y / ry) ** n + Math.abs(z / rz) ** n) ** (-1 / n);
    return [x * r, y * r, z * r];
  };
}

export interface ShellOptions {
  u: readonly [number, number];
  v: readonly [number, number];
  /** Quads along u and v. */
  grid?: readonly [number, number];
  /** Plate thickness. */
  t?: number;
  /** Height of the outer face above the surface. */
  raise?: number;
  bevel?: number;
  /** 0..1: round off the corners. */
  round?: number;
  /** Reshape the outline; both coordinates run -1..1. */
  warp?: (s: number, t: number) => readonly [number, number];
  /** Extra height at (s, t), -1..1: ridges and bulges. */
  relief?: (s: number, t: number) => number;
  /** Close the inner face; needed only where it can be seen. */
  back?: boolean;
  /** False leaves only the inner face: a dark lining behind other plates. */
  front?: boolean;
}

/** Armour plate with real thickness and bevelled rims, cut from a surface. `bevel: 0` suits thin markings. */
export function shell(patch: Patch, options: ShellOptions): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const { u, v, grid = [6, 5], t = 0.014, raise = 0, round = 0, warp, relief, back = false, front = true } = options;
  const bevel = Math.min(options.bevel ?? t * 0.45, t * 0.95);
  const [nu, nv] = grid;
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const index: number[] = [];
  const flip = patch.inward ? -1 : 1;

  const surface = (s: number, q: number): Vec3 => {
    let a = s * Math.sqrt(1 - round * q * q * 0.5);
    let b = q * Math.sqrt(1 - round * s * s * 0.5);
    if (warp) [a, b] = warp(a, b);
    return patch(u[0] + (u[1] - u[0]) * (a + 1) * 0.5, v[0] + (v[1] - v[0]) * (b + 1) * 0.5);
  };
  const middle = new Vector3(...surface(0, 0));
  const insetS = Math.min(0.4, bevel / Math.max(1e-5, middle.distanceTo(new Vector3(...surface(0.05, 0))) / 0.05));
  const insetT = Math.min(0.4, bevel / Math.max(1e-5, middle.distanceTo(new Vector3(...surface(0, 0.05))) / 0.05));
  const S0 = (i: number): number => (-1 + (2 * i) / nu) * (1 - insetS);
  const T0 = (j: number): number => (-1 + (2 * j) / nv) * (1 - insetT);

  // Grid of points on the bare surface with their normals; every layer of the plate is an offset of it
  const row = nv + 1;
  const points: Vector3[] = [];
  const normals: Vector3[] = [];
  const e = 0.004;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const s = S0(i);
      const q = T0(j);
      const p = new Vector3(...surface(s, q));
      const ds = new Vector3(...surface(s + e, q)).sub(p);
      const dq = new Vector3(...surface(s, q + e)).sub(p);
      const n = ds.clone().cross(dq).multiplyScalar(flip);
      if (n.lengthSq() < 1e-22) n.set(0, 1, 0);
      n.normalize();
      points.push(p);
      normals.push(n);
    }
  }
  const lift = (i: number, j: number): number => (relief ? relief(S0(i), T0(j)) : 0);
  const put = (p: Vector3, height: number, along: Vector3, n: Vector3, isEdge: number): number => {
    position.push(p.x + along.x * height, p.y + along.y * height, p.z + along.z * height);
    normal.push(n.x, n.y, n.z);
    edge.push(isEdge);
    return edge.length - 1;
  };
  const at = (i: number, k: number): number => position[i * 3 + k];
  const triangle = (a: number, b: number, c: number): void => {
    // Wind every face to agree with its normals
    const ux = at(b, 0) - at(a, 0); const uy = at(b, 1) - at(a, 1); const uz = at(b, 2) - at(a, 2);
    const wx = at(c, 0) - at(a, 0); const wy = at(c, 1) - at(a, 1); const wz = at(c, 2) - at(a, 2);
    const facingOut = (uy * wz - uz * wy) * normal[a * 3] + (uz * wx - ux * wz) * normal[a * 3 + 1] + (ux * wy - uy * wx) * normal[a * 3 + 2];
    if (facingOut >= 0) index.push(a, b, c); else index.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number): void => { triangle(a, b, c); triangle(a, c, d); };

  const face = (height: number, side: 1 | -1): void => {
    const base = edge.length;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const k = i * row + j;
        let n = side > 0 ? normals[k] : normals[k].clone().negate();
        if (relief && side > 0) {
          const i0 = Math.max(0, i - 1); const i1 = Math.min(nu, i + 1);
          const j0 = Math.max(0, j - 1); const j1 = Math.min(nv, j + 1);
          const raised = (a: number, b: number): Vector3 => points[a * row + b].clone().addScaledVector(normals[a * row + b], lift(a, b));
          n = raised(i1, j).sub(raised(i0, j)).cross(raised(i, j1).sub(raised(i, j0))).multiplyScalar(flip).normalize();
        }
        put(points[k], height + (side > 0 ? lift(i, j) : 0), normals[k], n, 0);
      }
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = base + i * row + j;
        quad(a, a + 1, a + row + 1, a + row);
      }
    }
  };
  if (front) face(raise, 1);
  if (back) face(raise - t, -1);

  const rim = (count: number, inner: (k: number) => readonly [number, number], outer: (k: number) => readonly [number, number]): void => {
    let last: number[] | null = null;
    for (let k = 0; k <= count; k++) {
      const [i, j] = inner(k);
      const p = points[i * row + j];
      const n = normals[i * row + j];
      const up = raise + lift(i, j);
      const border = new Vector3(...surface(...outer(k)));
      // Direction out of the plate, square to the surface
      const out = bevel > 0 ? border.clone().sub(p) : p.clone().sub(middle);
      out.addScaledVector(n, -out.dot(n)).normalize();
      const slant = out.clone().add(n).normalize();
      const next = bevel > 0
        ? [put(p, up, n, slant, 1), put(border, up - bevel, n, slant, 1), put(border, up - bevel, n, out, 0), put(border, raise - t, n, out, 0)]
        : [put(border, up, n, out, 0), put(border, raise - t, n, out, 0)];
      if (last) for (let m = 0; m < next.length; m += 2) quad(last[m], last[m + 1], next[m + 1], next[m]);
      last = next;
    }
  };
  for (const side of front ? [0, 1] : []) {
    const edgeAt = side * 2 - 1;
    rim(nu, (k) => [k, side * nv], (k) => [-1 + (2 * k) / nu, edgeAt]);
    rim(nv, (k) => [side * nu, k], (k) => [edgeAt, -1 + (2 * k) / nv]);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  // Handled more in some places than in others: no rim shines evenly all the way round
  for (let i = 0; i < edge.length; i++) {
    if (edge[i]) edge[i] = 0.5 + 0.3 * Math.sin(position[i * 3] * 61 + position[i * 3 + 2] * 37) * Math.sin(position[i * 3 + 1] * 47 + 1.3);
  }
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(index);
  return geometry;
}

/** Closed solid between two positions of a `wrap` surface, with chamfered ends: limbs, torsos, gun bodies. */
export function solid(patch: Patch, from: number, to: number, segments = 16, steps = 5, bevel = 0.01): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const index: number[] = [];
  const flip = patch.inward ? -1 : 1;
  const e = (to - from) * 1e-3;
  // More vertices around the corners, where a rounded box turns
  const turn = (i: number): number => { const u = i / segments; return u + Math.sin(u * Math.PI * 8) * 0.0125; };
  const centre = (v: number): Vector3 => new Vector3(...patch(0, v)).add(new Vector3(...patch(0.5, v))).multiplyScalar(0.5);
  const row = (v: number, shrink: number, normalOf: (p: Vector3, i: number) => Vector3, isEdge: number, at = v): number => {
    const base = position.length / 3;
    const c = centre(v);
    const shift = centre(at).sub(c);
    for (let i = 0; i <= segments; i++) {
      const p = new Vector3(...patch(turn(i), v));
      const n = normalOf(p, i);
      if (shrink) { const inwards = c.clone().sub(p); p.addScaledVector(inwards, Math.min(0.9, shrink / inwards.length())); }
      p.add(shift);
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      edge.push(isEdge);
    }
    return base;
  };
  const smoothAt = (v: number) => (_: Vector3, i: number): Vector3 => {
    const u = turn(i);
    const du = new Vector3(...patch(u + 0.002, v)).sub(new Vector3(...patch(u - 0.002, v)));
    const dv = new Vector3(...patch(u, v + e)).sub(new Vector3(...patch(u, v - e)));
    return du.cross(dv).multiplyScalar(flip).normalize();
  };
  const join = (a: number, b: number): void => {
    for (let i = 0; i < segments; i++) {
      if (flip > 0) index.push(a + i, a + i + 1, b + i + 1, a + i, b + i + 1, b + i);
      else index.push(a + i, b + i + 1, a + i + 1, a + i, b + i, b + i + 1);
    }
  };
  const sign = Math.sign(to - from);
  const v0 = from + bevel * sign;
  const v1 = to - bevel * sign;
  let last = -1;
  for (let k = 0; k <= steps; k++) {
    const v = v0 + ((v1 - v0) * k) / steps;
    const next = row(v, 0, smoothAt(v), 0);
    if (last >= 0) join(last, next);
    last = next;
  }
  const axis = centre(v1).sub(centre(v0)).normalize();
  for (const [v, end, s] of [[v0, from, -1], [v1, to, 1]] as const) {
    const out = axis.clone().multiplyScalar(s);
    const slant = (p: Vector3, i: number): Vector3 => smoothAt(v)(p, i).add(out).normalize();
    const a = row(v, 0, slant, 1);
    const b = row(v, bevel, slant, 1, end);
    if (s < 0) join(b, a); else join(a, b);
    const rim = row(v, bevel, () => out, 0, end);
    const c = centre(end);
    position.push(c.x, c.y, c.z);
    normal.push(out.x, out.y, out.z);
    edge.push(0);
    const hub = position.length / 3 - 1;
    for (let i = 0; i < segments; i++) {
      if ((s > 0) === (flip > 0)) index.push(hub, rim + i, rim + i + 1);
      else index.push(hub, rim + i + 1, rim + i);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(index);
  return geometry;
}

/** Point on a surface lifted off it, with the rotation that lays +Y along the outward normal: bolts, lamps, vents. */
export function onSurface(patch: Patch, u: number, v: number, raise = 0): { at: Vec3; rot: Vec3 } {
  const e = 0.002;
  const p = new Vector3(...patch(u, v));
  const du = new Vector3(...patch(u + e, v)).sub(new Vector3(...patch(u - e, v)));
  const dv = new Vector3(...patch(u, v + e)).sub(new Vector3(...patch(u, v - e)));
  const n = du.cross(dv).multiplyScalar(patch.inward ? -1 : 1).normalize();
  p.addScaledVector(n, raise);
  return { at: [p.x, p.y, p.z], rot: [Math.acos(Math.max(-1, Math.min(1, n.y))), Math.atan2(n.x, n.z), 0] };
}

/** Bolt heads sitting on a surface. */
export function rivets(patch: Patch, points: ReadonlyArray<readonly [number, number]>, r: number, raise = 0): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const head = lathe([[r, -r * 0.2], [r * 0.78, r * 0.8], [0, r]], 5, true);
  return fuse(points.map(([u, v]) => [head, onSurface(patch, u, v, raise)] as const));
}

/** Corrugated hose through points. */
export function hose(points: readonly Vec3[], r: number, ribs = 10, segments = 7): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const steps = ribs * 2;
  const frames = curve.computeFrenetFrames(steps, false);
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const radius = i % 2 ? r : r * 0.72;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      c.toArray(position, position.length);
      const at = position.length - 3;
      for (let k = 0; k < 3; k++) {
        position[at + k] += (frames.normals[i].getComponent(k) * Math.cos(a) + frames.binormals[i].getComponent(k) * Math.sin(a)) * radius;
      }
      if (i < steps) {
        const p = i * segments + s;
        const q = i * segments + ((s + 1) % segments);
        index.push(p, q, p + segments, q, q + segments, p + segments);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Placement for a shape built along +Z from its origin, starting at a and pointing to b. */
export function along(a: Vec3, b: Vec3, roll = 0): Placement {
  return { at: a, rot: between(a, b, roll).rot };
}

export type ArmSolver = (p: Poses, hand: ArrayLike<number>, poleX: number, poleY: number, poleZ: number) => void;

/**
 * Two-bone solver in full 3D. Give the rest joints in model space; the returned function puts the wrist on
 * `hand` (rest space of the parent part) with the elbow swung toward the pole direction.
 */
export function armSolver(upper: string, fore: string, shoulder: Vec3, elbow: Vec3, wrist: Vec3): ArmSolver {
  const l1 = distance(shoulder, elbow);
  const l2 = distance(elbow, wrist);
  /** Rows of a frame: along the bone, across it, and the normal of the arm's plane. */
  const frame = (out: Float64Array, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number): void => {
    out[0] = dx; out[1] = dy; out[2] = dz;
    out[3] = ny * dz - nz * dy; out[4] = nz * dx - nx * dz; out[5] = nx * dy - ny * dx;
    out[6] = nx; out[7] = ny; out[8] = nz;
  };
  const a = [(elbow[0] - shoulder[0]) / l1, (elbow[1] - shoulder[1]) / l1, (elbow[2] - shoulder[2]) / l1];
  const c = [(wrist[0] - elbow[0]) / l2, (wrist[1] - elbow[1]) / l2, (wrist[2] - elbow[2]) / l2];
  const plane = new Vector3(a[0], a[1], a[2]).cross(new Vector3(c[0], c[1], c[2])).normalize();
  const restUpper = new Float64Array(9);
  const restFore = new Float64Array(9);
  frame(restUpper, a[0], a[1], a[2], plane.x, plane.y, plane.z);
  frame(restFore, c[0], c[1], c[2], plane.x, plane.y, plane.z);
  const posed = new Float64Array(9);
  const r1 = new Float64Array(9);
  const r2 = new Float64Array(9);
  const local = new Float64Array(9);
  /** out = transpose(m) * n, for rows stored in order. */
  const relate = (out: Float64Array, m: Float64Array, n: Float64Array): void => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] = m[i] * n[j] + m[3 + i] * n[3 + j] + m[6 + i] * n[6 + j];
  };
  const turn = (p: Poses, part: string, m: Float64Array): void => {
    const pose = p[part];
    pose.rx = -Math.asin(Math.max(-1, Math.min(1, m[5])));
    pose.ry = Math.atan2(m[2], m[8]);
    pose.rz = Math.atan2(m[3], m[4]);
  };
  return (p, hand, poleX, poleY, poleZ) => {
    let dx = hand[0] - shoulder[0];
    let dy = hand[1] - shoulder[1];
    let dz = hand[2] - shoulder[2];
    const far = Math.hypot(dx, dy, dz) || 1e-6;
    dx /= far; dy /= far; dz /= far;
    const reach = Math.max(Math.abs(l1 - l2) * 1.01, Math.min(far, (l1 + l2) * 0.998));
    const lean = poleX * dx + poleY * dy + poleZ * dz;
    let wx = poleX - lean * dx;
    let wy = poleY - lean * dy;
    let wz = poleZ - lean * dz;
    const wide = Math.hypot(wx, wy, wz) || 1;
    wx /= wide; wy /= wide; wz /= wide;
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)));
    const sin = Math.sqrt(1 - cos * cos);
    const ux = dx * cos + wx * sin;
    const uy = dy * cos + wy * sin;
    const uz = dz * cos + wz * sin;
    // Normal of the bent arm: elbow direction x hand direction
    const nx = wy * dz - wz * dy;
    const ny = wz * dx - wx * dz;
    const nz = wx * dy - wy * dx;
    frame(posed, ux, uy, uz, nx, ny, nz);
    relate(r1, posed, restUpper);
    frame(posed, (dx * reach - ux * l1) / l2, (dy * reach - uy * l1) / l2, (dz * reach - uz * l1) / l2, nx, ny, nz);
    relate(r2, posed, restFore);
    relate(local, r1, r2);
    turn(p, upper, r1);
    turn(p, fore, local);
  };
}

/** Turn a part about a tilted unit axis through its pivot: fans, drums and wheels that do not lie along X, Y or Z. */
export function spin(pose: { rx: number; ry: number; rz: number }, axis: Vec3, angle: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  const [x, y, z] = axis;
  pose.rx = -Math.asin(Math.max(-1, Math.min(1, y * z * k - x * s)));
  pose.ry = Math.atan2(x * z * k + y * s, z * z * k + c);
  pose.rz = Math.atan2(x * y * k + z * s, y * y * k + c);
}
