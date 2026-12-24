import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry,
  IcosahedronGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry, Euler, Vector2, Vector3, Quaternion,
} from 'three';
import { skeleton, stubShape } from './skeleton';

/**
 * Shape vocabulary for models. Everything is centred on the origin unless noted, in tile units
 * (1 = one map tile), with +Y up and +Z forward.
 */
export type Vec3 = readonly [number, number, number];

export interface Placement {
  at?: Vec3;
  /** Euler angles in radians, applied in YXZ order (yaw, pitch, roll). */
  rot?: Vec3;
  scale?: Vec3 | number;
}

export function placementMatrix(p: Placement): Matrix4 {
  const [x, y, z] = p.at ?? [0, 0, 0];
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const s = p.scale ?? 1;
  const scale = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), scale);
}

function fromTriangles(positions: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export interface BlockOptions {
  /** Chamfer width on every edge. Crisp highlights come from here, so avoid 0. */
  bevel?: number;
  /** Scale of the top face relative to the bottom, [x, z]. */
  taper?: readonly [number, number];
  /** Offset of the top face, [x, z]. */
  shear?: readonly [number, number];
}

/** Chamfered box: the workhorse of hard-surface modelling. Flat shaded. */
export function block(w: number, h: number, d: number, options: BlockOptions = {}): BufferGeometry {
  // Real even for a skeleton: it is cheap, and model files keep blocks to use them again
  const { taper = [1, 1], shear = [0, 0] } = options;
  const bevel = Math.min(options.bevel ?? Math.min(w, h, d) * 0.12, w * 0.49, h * 0.49, d * 0.49);
  const half: Vec3 = [w / 2, h / 2, d / 2];
  // For each corner, one vertex per adjacent face, pulled in along the other two axes.
  const vertex = (sx: number, sy: number, sz: number, axis: number): [number, number, number] => {
    const p: [number, number, number] = [
      sx * (half[0] - (axis === 0 ? 0 : bevel)),
      sy * (half[1] - (axis === 1 ? 0 : bevel)),
      sz * (half[2] - (axis === 2 ? 0 : bevel)),
    ];
    const t = p[1] / h + 0.5;
    p[0] = p[0] * (1 + (taper[0] - 1) * t) + shear[0] * t;
    p[2] = p[2] * (1 + (taper[1] - 1) * t) + shear[1] * t;
    return p;
  };
  const out: number[] = [];
  const centre = [shear[0] / 2, 0, shear[1] / 2];
  const triangle = (a: number[], b: number[], c: number[]): void => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const outward = nx * (a[0] - centre[0]) + ny * (a[1] - centre[1]) + nz * (a[2] - centre[2]) >= 0;
    out.push(...a, ...(outward ? b : c), ...(outward ? c : b));
  };
  const quad = (a: number[], b: number[], c: number[], e: number[]): void => { triangle(a, b, c); triangle(a, c, e); };
  const FACE_VERTICES = 36;
  const S2 = [-1, 1] as const;
  for (const s of S2) {
    quad(vertex(s, -1, -1, 0), vertex(s, 1, -1, 0), vertex(s, 1, 1, 0), vertex(s, -1, 1, 0));
    quad(vertex(-1, s, -1, 1), vertex(1, s, -1, 1), vertex(1, s, 1, 1), vertex(-1, s, 1, 1));
    quad(vertex(-1, -1, s, 2), vertex(1, -1, s, 2), vertex(1, 1, s, 2), vertex(-1, 1, s, 2));
  }
  for (const a of S2) {
    for (const b of S2) {
      quad(vertex(a, b, -1, 0), vertex(a, b, 1, 0), vertex(a, b, 1, 1), vertex(a, b, -1, 1));
      quad(vertex(a, -1, b, 0), vertex(a, 1, b, 0), vertex(a, 1, b, 2), vertex(a, -1, b, 2));
      quad(vertex(-1, a, b, 1), vertex(1, a, b, 1), vertex(1, a, b, 2), vertex(-1, a, b, 2));
      for (const c of S2) triangle(vertex(a, b, c, 0), vertex(a, b, c, 1), vertex(a, b, c, 2));
    }
  }
  const geometry = fromTriangles(out);
  // Chamfers come after the six faces; mark them so the shader can wear the paint off the edges
  const edge = new Float32Array(out.length / 3).fill(1, FACE_VERTICES);
  geometry.setAttribute('edge', new BufferAttribute(edge, 1));
  return geometry;
}

/** Extruded outline. `outline` is [x, y] going counter-clockwise; depth runs along Z, centred. */
export function plate(outline: ReadonlyArray<readonly [number, number]>, depth: number, bevel = 0.02): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel,
    bevelThickness: bevel, bevelSegments: 1, steps: 1,
  });
  geometry.translate(0, 0, -Math.max(0.001, depth - bevel * 2) / 2);
  const normals = geometry.getAttribute('normal');
  const edge = new Float32Array(normals.count);
  for (let i = 0; i < normals.count; i++) {
    const nz = Math.abs(normals.getZ(i));
    edge[i] = nz > 0.1 && nz < 0.95 ? 1 : 0;
  }
  geometry.setAttribute('edge', new BufferAttribute(edge, 1));
  return geometry;
}

/** Cylinder or cone along Y with chamfered rims. */
export function cylinder(rTop: number, rBottom: number, h: number, segments = 16, bevel = Math.min(h, rTop, rBottom) * 0.15): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  if (bevel <= 0.0005) return new CylinderGeometry(rTop, rBottom, h, segments);
  const b = Math.min(bevel, h / 2);
  return lathe([
    [0, -h / 2], [Math.max(0, rBottom - b), -h / 2], [rBottom, -h / 2 + b],
    [rTop, h / 2 - b], [Math.max(0, rTop - b), h / 2], [0, h / 2],
  ], segments, true);
}

/** Surface of revolution from [radius, y] points, bottom to top. `hard` keeps edges crisp. */
export function lathe(profile: ReadonlyArray<readonly [number, number]>, segments = 20, hard = false): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  if (!hard) return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
  const out: number[] = [];
  const normals: number[] = [];
  const edge: number[] = [];
  let longest = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    longest = Math.max(longest, Math.hypot(profile[i + 1][0] - profile[i][0], profile[i + 1][1] - profile[i][1]));
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    const slope = new Vector2(y1 - y0, r0 - r1).normalize();
    const isChamfer = Math.hypot(r1 - r0, y1 - y0) < longest * 0.3 && Math.abs(slope.x) > 0.25 && Math.abs(slope.y) > 0.25 ? 1 : 0;
    for (let s = 0; s < segments; s++) {
      const a0 = (s / segments) * Math.PI * 2;
      const a1 = ((s + 1) / segments) * Math.PI * 2;
      const corner = (r: number, y: number, a: number): void => {
        out.push(Math.sin(a) * r, y, Math.cos(a) * r);
        normals.push(Math.sin(a) * slope.x, slope.y, Math.cos(a) * slope.x);
        edge.push(isChamfer);
      };
      if (r0 > 1e-5) { corner(r0, y0, a0); corner(r0, y0, a1); corner(r1, y1, a1); }
      if (r1 > 1e-5) { corner(r0, y0, a0); corner(r1, y1, a1); corner(r1, y1, a0); }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

export function sphere(r: number, segments = 18): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  return new SphereGeometry(r, segments, Math.max(6, Math.round(segments * 0.7)));
}

/** Faceted ball; good for rocks and crystals. */
export function gem(r: number, detail = 0): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  return new IcosahedronGeometry(r, detail);
}

/** Capsule along Y; `length` excludes the caps. */
export function capsule(r: number, length: number, segments = 12): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  return new CapsuleGeometry(r, length, 5, segments);
}

/** Ring around Y. */
export function ring(r: number, thickness: number, segments = 24, tubeSegments = 8): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  return new TorusGeometry(r, thickness, tubeSegments, segments).rotateX(Math.PI / 2);
}

/**
 * Tube through points with a radius that varies along its length. Use for hoses, limbs, tails,
 * horns and tentacles: `horn([[0,0,0],[0,.3,.1]], 0.08, 0)` tapers to a spike.
 */
export function horn(points: ReadonlyArray<Vec3>, r0: number, r1: number, segments = 8, steps = Math.max(6, points.length * 4), bulge = 0): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const frames = curve.computeFrenetFrames(steps, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const point = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, point);
    const radius = Math.max(0.0008, r0 + (r1 - r0) * t + Math.sin(t * Math.PI) * bulge);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const n = frames.normals[i];
      const b = frames.binormals[i];
      const c = Math.cos(a) * radius;
      const d = Math.sin(a) * radius;
      positions.push(point.x + n.x * c + b.x * d, point.y + n.y * c + b.y * d, point.z + n.z * c + b.z * d);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * segments + s;
      const b = i * segments + ((s + 1) % segments);
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  const startCap = positions.length / 3;
  const p0 = curve.getPointAt(0);
  const p1 = curve.getPointAt(1);
  positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
  for (let s = 0; s < segments; s++) {
    const next = (s + 1) % segments;
    indices.push(startCap, next, s);
    indices.push(startCap + 1, steps * segments + s, steps * segments + next);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Thin curved sheet between two edges (wings, fins, frills). Edges need equal point counts. Two-sided. */
export function sheet(edgeA: ReadonlyArray<Vec3>, edgeB: ReadonlyArray<Vec3>, thickness = 0.012, across = 4): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const n = edgeA.length;
  const grid: Vector3[][] = [];
  for (let i = 0; i < n; i++) {
    const a = new Vector3(...edgeA[i]);
    const b = new Vector3(...edgeB[i]);
    const row: Vector3[] = [];
    for (let j = 0; j <= across; j++) row.push(a.clone().lerp(b, j / across));
    grid.push(row);
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= across; j++) {
      const du = grid[Math.min(n - 1, i + 1)][j].clone().sub(grid[Math.max(0, i - 1)][j]);
      const dv = grid[i][Math.min(across, j + 1)].clone().sub(grid[i][Math.max(0, j - 1)]);
      normals.push(du.cross(dv).normalize());
    }
  }
  const stride = across + 1;
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= across; j++) {
        const p = grid[i][j];
        const m = normals[i * stride + j];
        positions.push(p.x + m.x * thickness * 0.5 * side, p.y + m.y * thickness * 0.5 * side, p.z + m.z * thickness * 0.5 * side);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < across; j++) {
        const a = base + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
