import { BufferAttribute, BufferGeometry, Euler, Matrix4, Vector3 } from 'three';
import type { Placement } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';

/**
 * Curved hulls dressed in separate armour plates. A `Surf` describes the shape once; `shellOf` meshes it
 * as the dark inner hull and `panel` cuts plates with real thickness and chamfered rims that follow it.
 */

/** Point on a surface. The outside is where d/du x d/dv points. */
export type Surf = (u: number, v: number, out: Vector3) => Vector3;

/** Catmull-Rom through evenly spaced rows of numbers. */
function spline(rows: ReadonlyArray<readonly number[]>, u: number, out: number[]): number[] {
  const last = rows.length - 1;
  const s = Math.max(0, Math.min(1, u)) * last;
  const i = Math.min(last - 1, Math.floor(s));
  const t = s - i;
  const a = rows[Math.max(0, i - 1)];
  const b = rows[i];
  const c = rows[i + 1];
  const d = rows[Math.min(last, i + 2)];
  for (let k = 0; k < b.length; k++) {
    out[k] = b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
  }
  return out;
}

export interface Girth {
  z: number;
  /** Centre line. */
  x?: number; y: number;
  /** Half width, height above and depth below the centre line. */
  w: number; up: number; down: number;
}

/**
 * Fuselage along Z: u runs from the first (rear) to the last (front) girth, v once around from the top
 * over +X. `square` above 2 fills the corners out toward a box.
 */
export function tube(girths: readonly Girth[], square = 2): Surf {
  const rows = girths.map(({ z, x = 0, y, w, up, down }) => [z, x, y, w, up, down]);
  const row: number[] = [];
  const power = 2 / square;
  return (u, v, out) => {
    const [z, x, y, w, up, down] = spline(rows, u, row);
    const s = Math.sin(v * Math.PI * 2);
    const c = Math.cos(v * Math.PI * 2);
    return out.set(x + Math.sign(s) * Math.abs(s) ** power * w, y + (c > 0 ? up * c ** power : -down * (-c) ** power), z);
  };
}

export interface WingRib {
  x: number; y: number; front: number; back: number;
  /** Thickness, and how far the section leans over: 0 lies flat, PI/2 stands with its top facing +X. */
  t: number; lean: number;
}

/** Blunt-nosed section as [chord, height], from the leading edge over the top and back underneath. */
const SECTION: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [0.035, 0.42], [0.2, 0.6], [0.5, 0.56], [0.82, 0.32], [1, 0.03], [0.82, -0.2], [0.5, -0.38], [0.2, -0.42], [0.035, -0.3], [0, 0],
];

/** Wing on the +X side: u runs from the root to the tip, v around the section (0..0.5 is the top, front to back). */
export function wingOf(ribs: readonly WingRib[]): Surf {
  const rows = ribs.map(({ x, y, front, back, t, lean }) => [x, y, front, back, t, lean]);
  const row: number[] = [];
  return (u, v, out) => {
    const [x, y, front, back, t, lean] = spline(rows, u, row);
    const s = (v - Math.floor(v)) * (SECTION.length - 1);
    const i = Math.min(SECTION.length - 2, Math.floor(s));
    const f = s - i;
    const chord = SECTION[i][0] + (SECTION[i + 1][0] - SECTION[i][0]) * f;
    const h = (SECTION[i][1] + (SECTION[i + 1][1] - SECTION[i][1]) * f) * t;
    return out.set(x + Math.sin(lean) * h, y + Math.cos(lean) * h, front + (back - front) * chord);
  };
}

const EPS = 0.004;
const p0 = new Vector3();
const p1 = new Vector3();

function normalAt(surf: Surf, u: number, v: number, out: Vector3): Vector3 {
  surf(Math.min(1, u + EPS), v, p1);
  surf(Math.max(0, u - EPS), v, p0);
  const du = p1.clone().sub(p0);
  surf(u, v + EPS, p1);
  surf(u, v - EPS, p0);
  return out.crossVectors(du, p1.sub(p0)).normalize();
}

class Mesh {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly edge: number[] = [];
  private readonly index: number[] = [];

  private vertex(p: Vector3, n: Vector3, edge: number): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.edge.push(edge);
    return this.edge.length - 1;
  }

  /** Smooth sheet through a grid of points; vertices are shared so detail levels can thin it out. */
  sheet(points: ReadonlyArray<readonly Vector3[]>, normals: ReadonlyArray<readonly Vector3[]>): void {
    const ids = points.map((line, i) => line.map((p, j) => this.vertex(p, normals[i][j], 0)));
    const triangle = (i: number, j: number, k: number, l: number, m: number, n: number): void => {
      const a = points[i][j];
      if (p0.subVectors(points[k][l], a).cross(p1.subVectors(points[m][n], a)).lengthSq() > 1e-16) this.index.push(ids[i][j], ids[k][l], ids[m][n]);
    };
    for (let i = 0; i < points.length - 1; i++) {
      for (let j = 0; j < points[i].length - 1; j++) {
        triangle(i, j, i + 1, j, i + 1, j + 1);
        triangle(i, j, i + 1, j + 1, i, j + 1);
      }
    }
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, edge: number): void {
    const n = new Vector3().subVectors(c, a).cross(p1.subVectors(d, b)).normalize();
    const i = this.vertex(a, n, edge);
    this.vertex(b, n, edge);
    this.vertex(c, n, edge);
    this.vertex(d, n, edge);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  finish(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(this.edge), 1));
    geometry.setIndex(this.index);
    return geometry;
  }
}

/** Smooth mesh of a stretch of the surface; the default covers all of it. */
export function shellOf(surf: Surf, nu: number, nv: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const mesh = new Mesh();
  const grid: Vector3[][] = [];
  const normals: Vector3[][] = [];
  for (let i = 0; i <= nu; i++) {
    grid.push([]);
    normals.push([]);
    for (let j = 0; j <= nv; j++) {
      const u = u0 + ((u1 - u0) * i) / nu;
      const v = v0 + ((v1 - v0) * j) / nv;
      grid[i].push(surf(u, v, new Vector3()));
      normals[i].push(normalAt(surf, u, v, new Vector3()));
    }
  }
  mesh.sheet(grid, normals);
  return mesh.finish();
}

export interface PanelOptions {
  /** Height of the plate's face above the surface. */
  lift?: number;
  bevel?: number;
  /** Grid of the face; more follows tighter curves. */
  nu?: number; nv?: number;
  /** How far the rim reaches below the surface. */
  sink?: number;
}

type Span = number | readonly [number, number];

/** Plate over u0..u1 by v0..v1. A v bound may differ between the u0 and the u1 end, for slanted seams. */
export function panel(surf: Surf, u0: number, u1: number, v0: Span, v1: Span, options: PanelOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { lift = 0.014, bevel = 0.006, nu = 4, nv = 4, sink = 0.006 } = options;
  const at = (span: Span, t: number): number => (typeof span === 'number' ? span : span[0] + (span[1] - span[0]) * t);
  const n = new Vector3();
  const place = (s: number, t: number, height: number, normal?: Vector3): Vector3 => {
    const u = u0 + (u1 - u0) * s;
    const v = at(v0, s) + (at(v1, s) - at(v0, s)) * t;
    normalAt(surf, u, v, n);
    normal?.copy(n);
    return surf(u, v, new Vector3()).addScaledVector(n, height);
  };
  const middle = (s0: number, t0: number, s1: number, t1: number): number => {
    let length = 0;
    let from = place(s0, t0, 0);
    for (let i = 1; i <= 4; i++) {
      const to = place(s0 + ((s1 - s0) * i) / 4, t0 + ((t1 - t0) * i) / 4, 0);
      length += from.distanceTo(to);
      from = to;
    }
    return length;
  };
  const bs = Math.min(0.4, bevel / middle(0, 0.5, 1, 0.5));
  const bt = Math.min(0.4, bevel / middle(0.5, 0, 0.5, 1));
  const mesh = new Mesh();
  const face: Vector3[][] = [];
  const normals: Vector3[][] = [];
  for (let i = 0; i <= nu; i++) {
    face.push([]);
    normals.push([]);
    for (let j = 0; j <= nv; j++) {
      const normal = new Vector3();
      face[i].push(place(bs + (1 - 2 * bs) * (i / nu), bt + (1 - 2 * bt) * (j / nv), lift, normal));
      normals[i].push(normal);
    }
  }
  mesh.sheet(face, normals);
  // Rim: walk the outline so that the outside stays on the same hand
  const outline: Array<readonly [number, number]> = [];
  for (let i = 0; i < nu; i++) outline.push([i, 0]);
  for (let j = 0; j < nv; j++) outline.push([nu, j]);
  for (let i = nu; i > 0; i--) outline.push([i, nv]);
  for (let j = nv; j > 0; j--) outline.push([0, j]);
  const rim = outline.map(([i, j]) => place(i / nu, j / nv, lift - bevel));
  const foot = outline.map(([i, j]) => place(i / nu, j / nv, -sink));
  for (let k = 0; k < outline.length; k++) {
    const m = (k + 1) % outline.length;
    const a = face[outline[k][0]][outline[k][1]];
    const b = face[outline[m][0]][outline[m][1]];
    mesh.quad(a, rim[k], rim[m], b, 1);
    mesh.quad(rim[k], foot[k], foot[m], rim[m], 0);
  }
  return mesh.finish();
}

/**
 * Placement for a detail that sits on the surface: its +Y points outward and its +Z along `ahead`
 * (`u` for a tube, `-v` for a wing, both forward). `turn` spins it about the outward axis.
 */
export function on(surf: Surf, u: number, v: number, ahead: 'u' | '-v', lift = 0, turn = 0): Placement {
  const y = normalAt(surf, u, v, new Vector3());
  const z = ahead === 'u'
    ? surf(Math.min(1, u + EPS), v, new Vector3()).sub(surf(Math.max(0, u - EPS), v, new Vector3()))
    : surf(u, v - EPS, new Vector3()).sub(surf(u, v + EPS, new Vector3()));
  const x = new Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y);
  const matrix = new Matrix4().makeBasis(x, y, z).multiply(new Matrix4().makeRotationY(turn));
  const euler = new Euler().setFromRotationMatrix(matrix, 'YXZ');
  const at = surf(u, v, new Vector3()).addScaledVector(y, lift);
  return { at: [at.x, at.y, at.z], rot: [euler.x, euler.y, euler.z] };
}

/** Small box standing on y = 0 with a narrowed top and no underside: slats, bolts and trim at a quarter of a block's cost. */
export function chip(w: number, h: number, d: number, taper = 0.8): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const mesh = new Mesh();
  const corner = (sx: number, sz: number, top: boolean): Vector3 => {
    const k = top ? taper : 1;
    return new Vector3((sx * w * k) / 2, top ? h : 0, (sz * d * k) / 2);
  };
  mesh.quad(corner(-1, 1, true), corner(1, 1, true), corner(1, -1, true), corner(-1, -1, true), 0);
  const around = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  around.forEach(([x, z], i) => {
    const [nx, nz] = around[(i + 1) % 4];
    mesh.quad(corner(x, z, false), corner(nx, nz, false), corner(nx, nz, true), corner(x, z, true), 1);
  });
  return mesh.finish();
}

/** Evenly spaced copies along one axis, centred. */
export function repeat(shape: BufferGeometry, count: number, step: number, axis: 'x' | 'z'): Array<readonly [BufferGeometry, Placement]> {
  return Array.from({ length: count }, (_, i) => {
    const o = (i - (count - 1) / 2) * step;
    return [shape, { at: axis === 'x' ? [o, 0, 0] : [0, 0, o] }] as const;
  });
}
