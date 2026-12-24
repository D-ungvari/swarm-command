import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import type { Sculpt, Surface, Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';

/** Heavy-armour shapes for the Marauder: lofted hulls, curved plates with real thickness, ribbed hoses. */

interface Face { p: readonly Vec3[]; edge: number }

/** Closed solid from faces: orients them outward and smooths normals across edges flatter than `crease` radians. */
function solid(faces: readonly Face[], crease: number, plates = true): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const normals: Vector3[] = [];
  let volume = 0;
  for (const { p } of faces) {
    const n = new Vector3();
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      n.x += (a[1] - b[1]) * (a[2] + b[2]);
      n.y += (a[2] - b[2]) * (a[0] + b[0]);
      n.z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    volume += n.x * p[0][0] + n.y * p[0][1] + n.z * p[0][2];
    normals.push(n);
  }
  const sign = volume < 0 ? -1 : 1;
  const units = normals.map((n) => { n.multiplyScalar(sign); return n.clone().normalize(); });

  const shared = new Map<string, number[]>();
  const key = (v: Vec3): string => `${Math.round(v[0] * 1e5)},${Math.round(v[1] * 1e5)},${Math.round(v[2] * 1e5)}`;
  faces.forEach((face, f) => {
    for (const v of face.p) {
      const k = key(v);
      const list = shared.get(k);
      if (list) list.push(f); else shared.set(k, [f]);
    }
  });

  const limit = Math.cos(crease);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const index: number[] = [];
  const known = new Map<string, number>();
  const sum = new Vector3();
  faces.forEach((face, f) => {
    const corner = face.p.map((v) => {
      const k = key(v);
      sum.set(0, 0, 0);
      for (const g of shared.get(k)!) if (units[g].dot(units[f]) >= limit) sum.add(normals[g]);
      sum.normalize();
      const id = `${k}|${sum.x.toFixed(3)},${sum.y.toFixed(3)},${sum.z.toFixed(3)}|${face.edge}`;
      let vertex = known.get(id);
      if (vertex === undefined) {
        vertex = edge.length;
        known.set(id, vertex);
        position.push(...v);
        normal.push(sum.x, sum.y, sum.z);
        edge.push(face.edge);
      }
      return vertex;
    });
    for (let i = 1; i < corner.length - 1; i++) {
      if (sign > 0) index.push(corner[0], corner[i], corner[i + 1]); else index.push(corner[0], corner[i + 1], corner[i]);
    }
  });
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  out.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  out.setIndex(index);
  // Without an index the shader finds the flat plates and draws seams on them; the builder merges the corners again
  return plates ? out.toNonIndexed() : out;
}

export interface Section {
  /** Position along the loft axis. */
  t: number;
  /** Size across X and across the remaining axis (Z for a `y` loft, Y for a `z` loft). */
  w: number;
  h: number;
  /** Corner cut. */
  c?: number;
  /** Centre across X and across the remaining axis. */
  x?: number;
  o?: number;
  /** Slope of the section: shifts it along the axis in proportion to the second coordinate. */
  tilt?: number;
}

export interface LoftOptions {
  /** 1 = flat corner cuts, more = rounder corners. */
  round?: number;
  /** Chamfer on both ends. */
  bevel?: number;
  crease?: number;
}

/** Rounded-box sections joined along an axis: torsos, gauntlets, shins, boots. */
export function loft(axis: 'y' | 'z', sections: readonly Section[], options: LoftOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { round = 1, bevel = 0.01, crease = 0.45 } = options;
  const list: Array<Section & { rim?: boolean }> = sections.map((s) => ({ ...s }));
  if (bevel > 0) {
    const cap = (s: Section, toward: number): Section & { rim: boolean } => ({
      ...s, w: Math.max(0.002, s.w - bevel * 2), h: Math.max(0.002, s.h - bevel * 2), t: s.t + toward * bevel, rim: true,
    });
    const last = list.length - 1;
    const d0 = Math.sign(list[1].t - list[0].t);
    const d1 = Math.sign(list[last].t - list[last - 1].t);
    list.unshift(cap(list[0], 0));
    list[1] = { ...list[1], t: list[1].t + d0 * bevel };
    list.push(cap(list[last + 1], 0));
    list[last + 1] = { ...list[last + 1], t: list[last + 1].t - d1 * bevel };
  }
  const rings = list.map((s): Vec3[] => {
    const c = Math.min(s.c ?? Math.min(s.w, s.h) * 0.2, s.w * 0.499, s.h * 0.499);
    const points: Vec3[] = [];
    for (const [k, sx, sy] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]] as const) {
      for (let i = 0; i <= round; i++) {
        const a = (k + i / round) * Math.PI * 0.5;
        const px = sx * (s.w / 2 - c) + Math.cos(a) * c;
        const py = sy * (s.h / 2 - c) + Math.sin(a) * c;
        const x = (s.x ?? 0) + px;
        const o = (s.o ?? 0) + py;
        const t = s.t + py * (s.tilt ?? 0);
        points.push(axis === 'y' ? [x, t, o] : [x, o, t]);
      }
    }
    return points;
  });
  const n = rings[0].length;
  const faces: Face[] = [{ p: rings[0], edge: 0 }, { p: [...rings[rings.length - 1]].reverse(), edge: 0 }];
  for (let r = 0; r < rings.length - 1; r++) {
    const rim = list[r].rim || list[r + 1].rim ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const corner = round === 1 && i % 2 === 0 ? 1 : 0;
      faces.push({ p: [rings[r][j], rings[r][i], rings[r + 1][i], rings[r + 1][j]], edge: Math.max(rim, corner) });
    }
  }
  return solid(faces, crease);
}

export interface ShellOptions {
  thick?: number;
  bevel?: number;
  /** Distance from the guiding surface along its normal. */
  lift?: number;
  /** Portion of the guiding surface that is covered. */
  u?: readonly [number, number];
  v?: readonly [number, number];
  steps?: readonly [number, number];
  crease?: number;
}

/** Armour plate that follows a guiding surface f(u, v), with thickness and a worn rim. */
export function shell(f: (u: number, v: number) => Vec3, options: ShellOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { thick = 0.03, bevel = 0.009, lift = 0, u: [u0, u1] = [0, 1], v: [v0, v1] = [0, 1], steps: [nu, nv] = [6, 6], crease = 0.4 } = options;
  const at = (u: number, v: number, height: number): Vec3 => {
    const e = 0.004;
    const p = f(u, v);
    const a = new Vector3(...f(u + e, v)).sub(new Vector3(...f(u - e, v)));
    const b = new Vector3(...f(u, v + e)).sub(new Vector3(...f(u, v - e)));
    const n = b.cross(a).normalize();
    return [p[0] + n.x * height, p[1] + n.y * height, p[2] + n.z * height];
  };
  const span = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  const bu = bevel * (u1 - u0) / (span(f(u0, vm), f(um, vm)) + span(f(um, vm), f(u1, vm)));
  const bv = bevel * (v1 - v0) / (span(f(um, v0), f(um, vm)) + span(f(um, vm), f(um, v1)));
  const grid = (height: number, inset: number): Vec3[][] => Array.from({ length: nu + 1 }, (_, i) =>
    Array.from({ length: nv + 1 }, (_, j) => at(
      u0 + bu * inset + (u1 - u0 - 2 * bu * inset) * (i / nu),
      v0 + bv * inset + (v1 - v0 - 2 * bv * inset) * (j / nv), height)));
  const top = grid(lift + thick / 2, 1);
  const side = grid(lift + thick / 2 - bevel, 0);
  const under = grid(lift - thick / 2, 0);
  const faces: Face[] = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      faces.push({ p: [top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]], edge: 0 });
      faces.push({ p: [under[i][j + 1], under[i + 1][j + 1], under[i + 1][j], under[i][j]], edge: 0 });
    }
  }
  const outline: Array<readonly [number, number]> = [];
  for (let i = 0; i < nu; i++) outline.push([i, 0]);
  for (let j = 0; j < nv; j++) outline.push([nu, j]);
  for (let i = nu; i > 0; i--) outline.push([i, nv]);
  for (let j = nv; j > 0; j--) outline.push([0, j]);
  outline.forEach(([i, j], k) => {
    const [m, n] = outline[(k + 1) % outline.length];
    faces.push({ p: [top[m][n], top[i][j], side[i][j], side[m][n]], edge: 1 });
    faces.push({ p: [side[m][n], side[i][j], under[i][j], under[m][n]], edge: 0 });
  });
  return solid(faces, crease);
}

/** Ribbed armoured hose through points. */
export function hose(points: readonly Vec3[], r: number, ribs: number, segments = 10): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const steps = ribs * 3;
  const frames = curve.computeFrenetFrames(steps, false);
  const rings: Vec3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const radius = i % 3 === 0 ? r * 0.74 : r;
    rings.push(Array.from({ length: segments }, (_, s): Vec3 => {
      const a = (s / segments) * Math.PI * 2;
      const n = frames.normals[i];
      const b = frames.binormals[i];
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      return [c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y];
    }));
  }
  const faces: Face[] = [{ p: rings[0], edge: 0 }, { p: [...rings[steps]].reverse(), edge: 0 }];
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segments; s++) {
      const t = (s + 1) % segments;
      faces.push({ p: [rings[i][t], rings[i][s], rings[i + 1][s], rings[i + 1][t]], edge: 0 });
    }
  }
  return solid(faces, 0.95, false);
}

/** Lets a plain shape go through `addSculpt`, which can bend it across a joint. */
export function bendable(geometry: BufferGeometry, surface: Surface): Sculpt {
  const count = geometry.getAttribute('position').count;
  return { geometry, surfaces: new Array<Surface>(count).fill(surface), occlusion: new Float32Array(count).fill(1) } as Sculpt;
}
