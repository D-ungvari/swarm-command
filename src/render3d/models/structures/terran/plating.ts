import { BoxGeometry, CylinderGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Matrix4, Vector3 } from 'three';
import { block, cylinder, type BlockOptions, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';

/** Hull plating for the Barracks family: solids from arbitrary outlines, and panels laid onto their slanted faces. */

/** Plain box and rod that may be moved in place; those of `parts.ts` are shared and must not be. */
export const chip = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);
export const rod = (r: number, h: number, segments = 6, rTop = r): BufferGeometry => new CylinderGeometry(rTop, r, h, segments);

export type P2 = readonly [number, number];
export type Put = (geometry: BufferGeometry, surface: Surface) => void;

/** Move every edge of a convex outline inward (negative: outward). One distance for all edges or one per edge. */
export function inset(poly: ReadonlyArray<P2>, by: number | ReadonlyArray<number>): P2[] {
  const n = poly.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  const turn = area > 0 ? 1 : -1;
  const lines = poly.map(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % n];
    const length = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / length) * turn;
    const ny = ((x1 - x0) / length) * turn;
    const d = typeof by === 'number' ? by : by[i % by.length];
    return [nx, ny, nx * x0 + ny * y0 + d] as const;
  });
  return poly.map((p, i) => {
    const [a, b, c] = lines[(i + n - 1) % n];
    const [d, e, f] = lines[i];
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-6) return [p[0] + a * (c - a * p[0] - b * p[1]), p[1] + b * (c - a * p[0] - b * p[1])] as const;
    return [(c * e - b * f) / det, (a * f - c * d) / det] as const;
  });
}

class Mesher {
  private readonly position: number[] = [];
  private readonly edge: number[] = [];

  triangle(a: Vec3, b: Vec3, c: Vec3, edge = 0): void {
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-7) return;
    this.position.push(...a, ...b, ...c);
    this.edge.push(edge, edge, edge);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.computeVertexNormals();
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(this.edge), 1));
    return geometry;
  }
}

/**
 * Closed solid through a stack of rings with equal point counts, bottom to top. Rings run front left, front
 * right, then round the right side to the back. Short steps count as chamfers.
 */
export function skin(rings: ReadonlyArray<ReadonlyArray<Vec3>>): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const mesh = new Mesher();
  const n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    const low = rings[k];
    const high = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const step = Math.hypot(high[i][0] - low[i][0], high[i][1] - low[i][1], high[i][2] - low[i][2]);
      const e = step < 0.05 ? 1 : 0;
      mesh.triangle(low[i], low[j], high[j], e);
      mesh.triangle(low[i], high[j], high[i], e);
    }
  }
  const bottom = rings[0];
  const top = rings[rings.length - 1];
  for (let i = 1; i < n - 1; i++) {
    mesh.triangle(top[0], top[i], top[i + 1]);
    mesh.triangle(bottom[0], bottom[i + 1], bottom[i]);
  }
  return mesh.build();
}

/** [height, inset of the outline at that height] */
export type Course = readonly [number, number | ReadonlyArray<number>];

export function courses(outline: ReadonlyArray<P2>, layers: ReadonlyArray<Course>): Vec3[][] {
  return layers.map(([y, by]) => inset(outline, by).map(([x, z]) => [x, y, z] as const));
}

export function prism(outline: ReadonlyArray<P2>, layers: ReadonlyArray<Course>): BufferGeometry {
  return skin(courses(outline, layers));
}

/** `back` closes the underside, for panels that move away from the wall. */
export interface PanelOptions { h?: number; bevel?: number; cut?: number; sink?: number; back?: boolean }

/** A flat, possibly slanted quad to build on. Local axes: x right, y up, h away from the wall, origin in the middle. */
export class Face {
  readonly centre: Vector3;
  readonly u: Vector3;
  readonly v: Vector3;
  readonly n: Vector3;
  private readonly corners: P2[];

  /** Corners as seen from outside: bottom left, bottom right, top right, top left. */
  constructor(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
    const [va, vb, vc, vd] = [a, b, c, d].map((p) => new Vector3(...p));
    this.centre = va.clone().add(vb).add(vc).add(vd).multiplyScalar(0.25);
    this.u = vb.clone().sub(va).add(vc).sub(vd).normalize();
    this.n = this.u.clone().cross(vc.clone().sub(vb).add(vd).sub(va)).normalize();
    this.v = this.n.clone().cross(this.u);
    this.corners = [va, vb, vc, vd].map((p) => {
      p.sub(this.centre);
      return [p.dot(this.u), p.dot(this.v)] as const;
    });
  }

  /** Side `i` of the band between two rings of `courses`. */
  static between(low: ReadonlyArray<Vec3>, high: ReadonlyArray<Vec3>, i: number): Face {
    const j = (i + 1) % low.length;
    return new Face(low[i], low[j], high[j], high[i]);
  }

  /** Level rectangle, read from +Z. */
  static floor(x0: number, x1: number, z0: number, z1: number, y: number): Face {
    return new Face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
  }

  /** Fractions 0..1 across and up the face to local coordinates. */
  local(s: number, t: number): P2 {
    const [a, b, c, d] = this.corners;
    const k = (i: 0 | 1): number => (a[i] * (1 - s) + b[i] * s) * (1 - t) + (d[i] * (1 - s) + c[i] * s) * t;
    return [k(0), k(1)];
  }

  point(x: number, y: number, h = 0): Vec3 {
    const { centre: c, u, v, n } = this;
    return [c.x + u.x * x + v.x * y + n.x * h, c.y + u.y * x + v.y * y + n.y * h, c.z + u.z * x + v.z * y + n.z * h];
  }

  /** Chamfered plate with a convex local outline, counter-clockwise. */
  panel(outline: ReadonlyArray<P2>, options: PanelOptions = {}): BufferGeometry {
    const { h = 0.03, bevel = Math.min(0.012, h * 0.6), sink = 0.012 } = options;
    const low = outline.map(([x, y]) => this.point(x, y, -sink));
    const mid = outline.map(([x, y]) => this.point(x, y, h - bevel));
    const top = inset(outline, bevel).map(([x, y]) => this.point(x, y, h));
    const mesh = new Mesher();
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      mesh.triangle(low[i], low[j], mid[j]);
      mesh.triangle(low[i], mid[j], mid[i]);
      mesh.triangle(mid[i], mid[j], top[j], 1);
      mesh.triangle(mid[i], top[j], top[i], 1);
    }
    for (let i = 1; i < n - 1; i++) mesh.triangle(top[0], top[i], top[i + 1]);
    if (options.back) for (let i = 1; i < n - 1; i++) mesh.triangle(low[0], low[i + 1], low[i]);
    return mesh.build();
  }

  /** Outline between two fractions of the face, with the margin in tiles and optionally cut corners. */
  span(s0: number, t0: number, s1: number, t1: number, margin = 0, cut = 0): P2[] {
    const quad = inset([this.local(s0, t0), this.local(s1, t0), this.local(s1, t1), this.local(s0, t1)], margin);
    return cut > 0 ? chamferCorners(quad, cut) : quad;
  }

  plate(s0: number, t0: number, s1: number, t1: number, options: PanelOptions & { margin?: number } = {}): BufferGeometry {
    return this.panel(this.span(s0, t0, s1, t1, options.margin ?? 0.012, options.cut ?? 0), options);
  }

  /** Put a shape on the face: its +Z points away from the wall, +Y up. */
  seat(geometry: BufferGeometry, x: number, y: number, h = 0): BufferGeometry {
    const [px, py, pz] = this.point(x, y, h);
    return geometry.applyMatrix4(new Matrix4().makeBasis(this.u, this.v, this.n).setPosition(px, py, pz));
  }

  /** Same for a turned shape: its +Y points away from the wall. */
  stud(geometry: BufferGeometry, x: number, y: number, h = 0): BufferGeometry {
    return this.seat(geometry.rotateX(Math.PI / 2), x, y, h);
  }

  /** Framed grille: dark or glowing back, tilted slats, chamfered frame. */
  louvre(put: Put, s0: number, t0: number, s1: number, t1: number, slats: number, look: { frame: Surface; slat: Surface; back: Surface; depth?: number; bar?: number }): void {
    const outer = this.span(s0, t0, s1, t1);
    const bar = look.bar ?? 0.035;
    const depth = look.depth ?? 0.05;
    const inner = inset(outer, bar);
    put(this.panel(inner, { h: 0.006, bevel: 0.001 }), look.back);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      put(this.panel([outer[i], outer[j], inner[j], inner[i]], { h: depth }), look.frame);
    }
    for (let i = 0; i < slats; i++) {
      const t = (i + 0.5) / slats;
      const mix = (a: P2, b: P2): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const left = mix(inner[0], inner[3]);
      const right = mix(inner[1], inner[2]);
      const pitch = Math.abs(inner[3][1] - inner[0][1]) / slats;
      const slat = new BoxGeometry(right[0] - left[0], pitch * 0.72, 0.014).rotateX(-0.6);
      put(this.seat(slat, (left[0] + right[0]) / 2, (left[1] + right[1]) / 2, depth * 0.55), look.slat);
    }
  }
}

export function chamferCorners(quad: ReadonlyArray<P2>, cut: number): P2[] {
  const out: P2[] = [];
  quad.forEach((p, i) => {
    const before = quad[(i + quad.length - 1) % quad.length];
    const after = quad[(i + 1) % quad.length];
    for (const q of [before, after]) {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const k = Math.min(0.45, cut / length);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  });
  return out;
}

/** Turn a shape along +Y so that it runs from `a` to `b`, centred between them. */
export function between(geometry: BufferGeometry, a: Vec3, b: Vec3, facing: Vec3 = [0, 0, 1]): BufferGeometry {
  const from = new Vector3(...a);
  const y = new Vector3(...b).sub(from);
  const middle = from.clone().addScaledVector(y, 0.5);
  y.normalize();
  const x = y.clone().cross(new Vector3(...facing));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const z = x.clone().cross(y);
  return geometry.applyMatrix4(new Matrix4().makeBasis(x, y, z).setPosition(middle));
}

const span = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function strut(a: Vec3, b: Vec3, r: number, segments = 10, rEnd = r): BufferGeometry {
  return between(cylinder(rEnd, r, span(a, b), segments, Math.min(r, rEnd) * 0.2), a, b);
}

export function beam(a: Vec3, b: Vec3, w: number, d: number, options: BlockOptions = {}, facing?: Vec3): BufferGeometry {
  return between(block(w, span(a, b), d, options), a, b, facing);
}

/** Ribbed hose through points. */
export function hose(points: ReadonlyArray<Vec3>, r: number, ribs: number, segments = 9, groove = 0.78): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const PROFILE = [[0, 1], [0.55, 1], [0.7, groove], [0.88, groove]] as const;
  const stations: (readonly [number, number])[] = [];
  for (let i = 0; i < ribs; i++) for (const [at, k] of PROFILE) stations.push([(i + at) / ribs, r * k]);
  stations.push([1, r]);
  const tangent = new Vector3();
  const centre = new Vector3();
  const side = new Vector3();
  let up = new Vector3(0.13, 1, 0.07);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const rings = stations.map(([t, radius]) => {
    curve.getPointAt(t, centre);
    curve.getTangentAt(t, tangent);
    side.crossVectors(tangent, up).normalize();
    up = side.clone().cross(tangent).normalize();
    const dirs: Vector3[] = [];
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      dirs.push(side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)));
    }
    return { centre: centre.clone(), tangent: tangent.clone(), dirs, radius };
  });
  for (let k = 0; k < rings.length - 1; k++) {
    const low = rings[k];
    const high = rings[k + 1];
    const slope = Math.atan2(low.radius - high.radius, low.centre.distanceTo(high.centre));
    const corner = (ring: typeof low, s: number): void => {
      const d = ring.dirs[s];
      position.push(ring.centre.x + d.x * ring.radius, ring.centre.y + d.y * ring.radius, ring.centre.z + d.z * ring.radius);
      const c = Math.cos(slope);
      const w = Math.sin(slope);
      normal.push(d.x * c + ring.tangent.x * w, d.y * c + ring.tangent.y * w, d.z * c + ring.tangent.z * w);
      edge.push(slope === 0 ? 0 : 0.5);
    };
    for (let s = 0; s < segments; s++) {
      corner(low, s); corner(high, s + 1); corner(low, s + 1);
      corner(low, s); corner(high, s); corner(high, s + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  // Rings turn from `side` toward `up`; make the winding agree with the normals
  const a = new Vector3(position[0], position[1], position[2]);
  const b = new Vector3(position[3], position[4], position[5]).sub(a);
  const c = new Vector3(position[6], position[7], position[8]).sub(a);
  if (b.cross(c).dot(new Vector3(normal[0], normal[1], normal[2])) < 0) {
    const index: number[] = [];
    for (let i = 0; i < position.length / 3; i += 3) index.push(i, i + 2, i + 1);
    geometry.setIndex(index);
  }
  return geometry;
}
