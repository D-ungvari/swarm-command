import { BufferAttribute, BufferGeometry, Matrix3, Vector3 } from 'three';
import {
  block, cylinder, lathe, placementMatrix, plate, S, tint, type BlockOptions, type Placement, type Poses, type Vec3,
} from '../../kit';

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

/** Row or cluster of bolt heads facing +Y. */
export function bolts(points: readonly Vec3[], r = 0.01, h = r): BufferGeometry {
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
