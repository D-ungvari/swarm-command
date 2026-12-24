import { BufferAttribute, BufferGeometry } from 'three';
import { skeleton, stubShape } from './skeleton';
import { S, type Surface } from './surfaces';
import type { Vec3 } from './geometry';

/**
 * Organic modelling with signed distance fields. Describe a body as blended primitives, then mesh it
 * once at load. Smooth unions give muscle and shell shapes that boxes and cylinders cannot.
 */
export type Sdf = (x: number, y: number, z: number) => number;

export function ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Sdf {
  return (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / rx;
    const qy = py / ry;
    const qz = pz / rz;
    const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
}

export function ball(cx: number, cy: number, cz: number, r: number): Sdf {
  return (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;
}

/** Tapered limb from a (radius ra) to b (radius rb). */
export function limb(a: Vec3, b: Vec3, ra: number, rb: number): Sdf {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const len2 = bx * bx + by * by + bz * bz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2));
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
}

/** Chain of limbs through points with matching radii (spines, tails, tentacles). */
export function chain(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, blend = 0.04): Sdf {
  const parts: Sdf[] = [];
  for (let i = 0; i < points.length - 1; i++) parts.push(limb(points[i], points[i + 1], radii[i], radii[i + 1]));
  return blendAll(blend, ...parts);
}

/** Polynomial smooth union: `k` is the blend width in tiles. */
export function blend(k: number, a: Sdf, b: Sdf): Sdf {
  return (x, y, z) => {
    const da = a(x, y, z);
    const db = b(x, y, z);
    const h = Math.max(k - Math.abs(da - db), 0) / k;
    return Math.min(da, db) - h * h * k * 0.25;
  };
}

export function blendAll(k: number, ...parts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) {
      const e = parts[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

export function union(...parts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = Infinity;
    for (const part of parts) d = Math.min(d, part(x, y, z));
    return d;
  };
}

/** Carve `b` out of `a` with a smooth lip. */
export function carve(k: number, a: Sdf, b: Sdf): Sdf {
  return (x, y, z) => {
    const da = a(x, y, z);
    const db = -b(x, y, z);
    const h = Math.max(k - Math.abs(da - db), 0) / k;
    return Math.max(da, db) + h * h * k * 0.25;
  };
}

/** Mirror across X: model the +X side only. */
export function mirrorX(sdf: Sdf): Sdf {
  return (x, y, z) => sdf(Math.abs(x), y, z);
}

/** Add surface relief; `f` returns a height in tiles (positive pushes outward). */
export function displace(sdf: Sdf, f: Sdf): Sdf {
  return (x, y, z) => sdf(x, y, z) - f(x, y, z);
}

/** Segmented shell ridges along an axis (0=x, 1=y, 2=z). */
export function ridges(axis: 0 | 1 | 2, frequency: number, height: number): Sdf {
  return (x, y, z) => {
    const v = (axis === 0 ? x : axis === 1 ? y : z) * frequency;
    const f = v - Math.floor(v);
    return height * (1 - f) * (1 - f);
  };
}

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 3D value noise in [-1, 1]. */
export function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const plane = (dz: number): number => mix(
    mix(hash3(xi, yi, zi + dz), hash3(xi + 1, yi, zi + dz), u),
    mix(hash3(xi, yi + 1, zi + dz), hash3(xi + 1, yi + 1, zi + dz), u), v);
  return mix(plane(0), plane(1), w) * 2 - 1;
}

export interface SculptOptions {
  /** Bounding box of the shape; must fully contain it. */
  min: Vec3;
  max: Vec3;
  /** Grid cell size in tiles. 0.035 suits a small unit, 0.06 a large one. */
  cell: number;
  /** Surface per vertex; receives position and outward normal. */
  paint: Surface | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => Surface);
  /** Ambient-occlusion reach in tiles; 0 disables. */
  occlusion?: number;
}

export interface Sculpt {
  geometry: BufferGeometry;
  surfaces: Surface[];
  /** 1 = open, 0 = fully occluded */
  occlusion: Float32Array;
}

/** Mesh a distance field with surface nets (smooth, evenly sized quads). */
export function sculpt(sdf: Sdf, options: SculptOptions): Sculpt {
  if (skeleton.on) return { geometry: stubShape(true), surfaces: [S.chitin, S.chitin, S.chitin], occlusion: new Float32Array(3).fill(1) };
  const { min, max, cell } = options;
  const nx = Math.ceil((max[0] - min[0]) / cell) + 2;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 2;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 2;
  const field = new Float32Array(nx * ny * nz);
  const ox = min[0] - cell / 2;
  const oy = min[1] - cell / 2;
  const oz = min[2] - cell / 2;
  for (let k = 0, i = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let h = 0; h < nx; h++, i++) field[i] = sdf(ox + h * cell, oy + j * cell, oz + k * cell);
    }
  }
  const index = new Int32Array(field.length).fill(-1);
  const positions: number[] = [];
  const sy = nx;
  const sz = nx * ny;
  const cornerOffsets = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let h = 0; h < nx - 1; h++) {
        const base = h + j * sy + k * sz;
        let mask = 0;
        for (let c = 0; c < 8; c++) if (field[base + cornerOffsets[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let x = 0;
        let y = 0;
        let z = 0;
        let count = 0;
        for (const [a, b] of edges) {
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const da = field[base + cornerOffsets[a]];
          const db = field[base + cornerOffsets[b]];
          const t = da / (da - db);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          count++;
        }
        index[base] = positions.length / 3;
        positions.push(ox + (h + x / count) * cell, oy + (j + y / count) * cell, oz + (k + z / count) * cell);
      }
    }
  }
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, b, c, d);
    else indices.push(a, b, c, b, d, c);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let h = 1; h < nx - 1; h++) {
        const i = h + j * sy + k * sz;
        const inside = field[i] < 0;
        if (inside !== field[i + 1] < 0) quad(index[i - sy - sz], index[i - sz], index[i - sy], index[i], !inside);
        if (inside !== field[i + sy] < 0) quad(index[i - 1 - sz], index[i - 1], index[i - sz], index[i], !inside);
        if (inside !== field[i + sz] < 0) quad(index[i - 1 - sy], index[i - sy], index[i - 1], index[i], !inside);
      }
    }
  }
  const count = positions.length / 3;
  const normals = new Float32Array(count * 3);
  const surfaces: Surface[] = new Array(count);
  const occlusion = new Float32Array(count).fill(1);
  const reach = options.occlusion ?? cell * 5;
  const e = cell * 0.5;
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z);
    let gy = sdf(x, y + e, z) - sdf(x, y - e, z);
    let gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const length = Math.hypot(gx, gy, gz) || 1;
    gx /= length;
    gy /= length;
    gz /= length;
    normals[i * 3] = gx;
    normals[i * 3 + 1] = gy;
    normals[i * 3 + 2] = gz;
    if (reach > 0) {
      let blocked = 0;
      let weight = 0.5;
      for (let s = 1; s <= 3; s++) {
        const d = (reach * s) / 3;
        blocked += Math.max(0, d - sdf(x + gx * d, y + gy * d, z + gz * d)) / d * weight;
        weight *= 0.6;
      }
      occlusion[i] = Math.max(0.15, 1 - blocked);
    }
    surfaces[i] = typeof options.paint === 'function' ? options.paint(x, y, z, gx, gy, gz) : options.paint;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return { geometry, surfaces, occlusion };
}
