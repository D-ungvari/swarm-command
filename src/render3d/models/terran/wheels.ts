import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Path, Shape, Vector2 } from 'three';
import { cylinder, lathe, type Placement, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { between, distance, fuse, HALF_PI } from './parts';

/** Running gear and drilled or lofted panels shared by the Hellion and the Cyclone. */

type Piece = readonly [BufferGeometry, Placement?];
type Outline = ReadonlyArray<readonly [number, number]>;

function flat(positions: number[], edge?: number[]): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('edge', new BufferAttribute(edge ? new Float32Array(edge) : new Float32Array(positions.length / 3), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Small block standing on y = 0 without a base: tread lugs, ribs, slats. `top` narrows the outer face. */
export function lug(w: number, h: number, d: number, top = 0.72): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const x = w / 2;
  const z = d / 2;
  const a: Vec3[] = [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]];
  const b: Vec3[] = a.map(([px, , pz]) => [px * (1 - (1 - top) * (d / Math.max(w, d))), h, pz * top]);
  const out: number[] = [...b[0], ...b[2], ...b[1], ...b[0], ...b[3], ...b[2]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    out.push(...a[i], ...b[j], ...a[j], ...a[i], ...b[i], ...b[j]);
  }
  return flat(out);
}

/** Fat off-road tyre around the X axis: rounded carcass, V tread and shoulder blocks on both sides. */
export function mudTyre(r: number, w: number, rows = 12): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const h = w / 2;
  const c = r * 0.9;
  const pieces: Piece[] = [[lathe([
    [r * 0.6, -h * 0.72], [r * 0.7, -h * 0.94], [c * 0.93, -h * 0.94], [c, -h * 0.62], [c, h * 0.62], [c * 0.93, h * 0.94], [r * 0.7, h * 0.94], [r * 0.6, h * 0.72],
  ], 18, true).rotateZ(HALF_PI)]];
  const bar = lug(w * 0.5, r * 0.115, r * 0.17);
  const shoulder = lug(r * 0.15, r * 0.09, r * 0.24, 0.8);
  for (let i = 0; i < rows; i++) {
    for (const side of [1, -1]) {
      const a = ((i + (side > 0 ? 0 : 0.5)) / rows) * Math.PI * 2;
      const at = (radius: number, x: number): Vec3 => [x, Math.cos(a) * radius, Math.sin(a) * radius];
      pieces.push([fuse([[bar, { rot: [0, side * 0.42, 0] }]]), { at: at(c * 0.985, side * w * 0.235), rot: [a, 0, 0] }]);
      pieces.push([fuse([[shoulder, { rot: [0, 0, -side * 1.05] }]]), { at: at(c * 0.935, side * h * 0.8), rot: [a, 0, 0] }]);
    }
  }
  return fuse(pieces);
}

/** Dished steel rim around the X axis with its face toward +X. Returns [rim, dark well behind the spokes]. */
export function rim(r: number, w: number, spokes = 6): [BufferGeometry, BufferGeometry] {
  const h = w / 2;
  const arm = lug(r * 0.66, w * 0.16, r * 0.24, 0.7).rotateZ(-HALF_PI);
  const nut = lug(r * 0.13, w * 0.04, r * 0.13, 0.8).rotateZ(-HALF_PI);
  const pieces: Piece[] = [
    [lathe([[r, h * 0.55], [r * 1.02, h * 0.96], [r * 0.93, h], [r * 0.84, h * 0.86], [r * 0.82, h * 0.4]], 16, true).rotateZ(-HALF_PI)],
    [lathe([[r * 0.36, h * 0.3], [r * 0.34, h * 0.8], [r * 0.26, h * 0.92], [r * 0.15, h * 0.92], [r * 0.13, h * 1.06], [0, h * 1.06]], 12, true).rotateZ(-HALF_PI)],
  ];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    pieces.push([arm, { at: [h * 0.44, Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56], rot: [a, 0, 0] }]);
    pieces.push([nut, { at: [h * 0.94, Math.cos(a + 0.5) * r * 0.21, Math.sin(a + 0.5) * r * 0.21] }]);
  }
  const well = lathe([[r * 1.01, -h * 0.9], [r * 1.01, h * 0.5], [r * 0.8, h * 0.34], [0, h * 0.34]], 16, true).rotateZ(-HALF_PI);
  // Inner face: drum and hub flange
  const back = lathe([[0, -h * 0.6], [r * 0.5, -h * 0.6], [r * 0.55, -h * 0.5], [r * 0.9, -h * 0.45], [r, -h * 0.85]], 16, true).rotateZ(-HALF_PI);
  // Brake disc and mounting flange, seen when the wheel is turned inside out
  pieces.push([lathe([[r * 0.24, -h * 0.62], [r * 0.24, -h * 0.72], [r * 0.52, -h * 0.72], [r * 0.52, -h * 0.62]], 14, true).rotateZ(-HALF_PI)]);
  return [fuse(pieces), fuse([[well], [back]])];
}

/** Coil spring from a to b. */
export function coilSpring(a: Vec3, b: Vec3, r: number, wire: number, turns = 4): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const SIDES = 7;
  const TUBE = 3;
  const steps = turns * SIDES;
  const point = (i: number, k: number): Vec3 => {
    const t = (i / SIDES) * Math.PI * 2;
    const q = (k / TUBE) * Math.PI * 2;
    const radius = r + Math.cos(q) * wire;
    return [Math.cos(t) * radius, Math.sin(t) * radius, (i / steps - 0.5) * length + Math.sin(q) * wire];
  };
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < TUBE; k++) {
      out.push(...point(i, k), ...point(i + 1, k), ...point(i + 1, k + 1), ...point(i, k), ...point(i + 1, k + 1), ...point(i, k + 1));
    }
  }
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return fuse([[flat(out), {
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    rot: [-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0],
  }]]);
}

/** Skin over cross-sections with equal point counts, back to front, each going counter-clockwise seen from the front. */
export function loft(rings: ReadonlyArray<ReadonlyArray<Vec3>>, caps = true): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const n = rings[0].length;
  const out: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const a = rings[i][k];
      const b = rings[i][(k + 1) % n];
      const c = rings[i + 1][(k + 1) % n];
      const d = rings[i + 1][k];
      out.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  if (caps) {
    for (let k = 1; k < n - 1; k++) {
      const f = rings[rings.length - 1];
      out.push(...f[0], ...f[k], ...f[k + 1]);
      const r = rings[0];
      out.push(...r[0], ...r[k + 1], ...r[k]);
    }
  }
  return flat(out);
}

/** Half-round section across X at depth z, from the left sill over the roof to the right sill. */
export function archRing(z: number, halfWidth: number, base: number, height: number, points = 7): Vec3[] {
  return Array.from({ length: points }, (_, k) => {
    const a = (k / (points - 1)) * Math.PI;
    return [Math.cos(a) * halfWidth, base + Math.sin(a) * height, z] as const;
  });
}

/** Thin bar without chamfers. */
function strut(a: Vec3, b: Vec3, r: number): Piece {
  return [cylinder(r, r, distance(a, b) + r * 0.8, 5, 0).rotateX(HALF_PI), between(a, b)];
}

/** Struts along chosen ridges (`along`) and hoops (`across`) of lofted rings: canopy frames. */
export function framework(rings: ReadonlyArray<ReadonlyArray<Vec3>>, along: readonly number[], across: readonly number[], r: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const pieces: Piece[] = [];
  for (const k of along) for (let i = 0; i < rings.length - 1; i++) pieces.push(strut(rings[i][k], rings[i + 1][k], r));
  for (const i of across) for (let k = 0; k < rings[i].length - 1; k++) pieces.push(strut(rings[i][k], rings[i][k + 1], r));
  return fuse(pieces);
}

/** Plate facing +Z with six-sided holes right through it. */
export function drilled(outline: Outline, holes: Outline, holeRadius: number, depth: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  for (const [x, y] of holes) {
    const path = new Path();
    path.setFromPoints(Array.from({ length: 6 }, (_, i) => {
      const a = -(i / 6) * Math.PI * 2 + Math.PI / 6;
      return new Vector2(x + Math.cos(a) * holeRadius, y + Math.sin(a) * holeRadius);
    }));
    shape.holes.push(path);
  }
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
  geometry.translate(0, 0, -depth / 2);
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1));
  return geometry;
}

/** Curved band around the X axis from angle a0 to a1 (0 = up, positive toward +Z): mudguards. */
export function guard(r0: number, r1: number, a0: number, a1: number, w: number, steps = 5): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const out: number[] = [];
  const edge: number[] = [];
  const h = w / 2;
  const e = Math.min((r1 - r0) * 0.45, w * 0.1);
  // Section: chamfered outside, flat inside
  const section: Outline = [[-h, r0], [-h, r1 - e], [-h + e, r1], [h - e, r1], [h, r1 - e], [h, r0]];
  const at = (k: number, i: number): Vec3 => {
    const [x, r] = section[k % section.length];
    const a = a0 + ((a1 - a0) * i) / steps;
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < section.length; k++) {
      out.push(...at(k, i), ...at(k + 1, i + 1), ...at(k + 1, i), ...at(k, i), ...at(k, i + 1), ...at(k + 1, i + 1));
      const chamfer = k === 1 || k === 3 ? 1 : 0;
      for (let q = 0; q < 6; q++) edge.push(chamfer);
    }
  }
  for (let k = 1; k < section.length - 1; k++) {
    out.push(...at(0, 0), ...at(k, 0), ...at(k + 1, 0), ...at(0, steps), ...at(k + 1, steps), ...at(k, steps));
    for (let q = 0; q < 6; q++) edge.push(0);
  }
  return flat(out, edge);
}

/** Raised frame facing +Z: `outer` with a matching opening `inner`, chamfered in front and behind. */
export function bezel(outer: Outline, inner: Outline, depth: number, bevel: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const n = outer.length;
  const out: number[] = [];
  const edge: number[] = [];
  const h = depth / 2;
  const mix = (k: number, t: number): readonly [number, number] => [outer[k][0] + (inner[k][0] - outer[k][0]) * t, outer[k][1] + (inner[k][1] - outer[k][1]) * t];
  const width = Math.hypot(outer[0][0] - inner[0][0], outer[0][1] - inner[0][1]);
  const e = Math.min(0.4, bevel / width);
  const section: ReadonlyArray<readonly [number, number, number]> = [[0, -h, 0], [0, h - bevel, 1], [e, h, 0], [1 - e, h, 1], [1, h - bevel, 0], [1, -h, 0]];
  const at = (k: number, i: number): Vec3 => {
    const [t, z] = section[i];
    const [x, y] = mix(k % n, t);
    return [x, y, z];
  };
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < section.length - 1; i++) {
      out.push(...at(k, i), ...at(k + 1, i), ...at(k + 1, i + 1), ...at(k, i), ...at(k + 1, i + 1), ...at(k, i + 1));
      for (let q = 0; q < 6; q++) edge.push(section[i][2]);
    }
  }
  return flat(out, edge);
}
