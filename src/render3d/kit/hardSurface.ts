import type { BufferGeometry } from 'three';

/**
 * Reads the form of a mesh once, so the unit shader can follow it: where each flat plate begins and ends,
 * which edges are exposed, which creases collect dirt. Works on any geometry, no hints needed.
 */
export interface FormData {
  /** Normals with softened chamfers, one per source vertex. */
  normals: Float32Array;
  /** Per vertex: position on its plate (-1..1 twice), then half width and half height in tiles. Zero size = no plate. */
  face: Float32Array;
  /** Exposed convex edge 0..1. */
  edge: Float32Array;
  /** Crease 0..1. */
  crease: Float32Array;
}

const cache = new WeakMap<BufferGeometry, FormData>();

export function readForm(geometry: BufferGeometry): FormData {
  let form = cache.get(geometry);
  if (!form) cache.set(geometry, form = geometry.getIndex() ? readSmooth(geometry) : readFaceted(geometry));
  return form;
}

const SIDE_FROM = [0, 1, 2, 1, 2, 0];
const SIDE_TO = [1, 2, 0, 0, 1, 2];

/** Curvature of a shared-vertex mesh: how far the neighbours fall below or rise above the tangent plane. */
function readSmooth(geometry: BufferGeometry): FormData {
  const position = geometry.getAttribute('position').array;
  const normals = new Float32Array(geometry.getAttribute('normal').array);
  const given = geometry.getAttribute('edge');
  const index = geometry.getIndex()!.array;
  const count = position.length / 3;
  const bend = new Float32Array(count);
  const weight = new Float32Array(count);
  for (let i = 0; i < index.length; i += 3) {
    // Both ends of each side in turn
    for (let side = 0; side < 6; side++) {
      const a = index[i + SIDE_FROM[side]] * 3;
      const b = index[i + SIDE_TO[side]] * 3;
      const dx = position[b] - position[a];
      const dy = position[b + 1] - position[a + 1];
      const dz = position[b + 2] - position[a + 2];
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (length < 1e-7) continue;
      // Sine of the angle to the tangent plane; a flat neighbourhood gives 0
      bend[a / 3] -= (dx * normals[a] + dy * normals[a + 1] + dz * normals[a + 2]) / length;
      weight[a / 3]++;
    }
  }
  const edge = new Float32Array(count);
  const crease = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const v = weight[i] ? bend[i] / weight[i] : 0;
    edge[i] = given ? given.getX(i) : Math.max(0, Math.min(1, (v - 0.12) * 2.6));
    crease[i] = Math.max(0, Math.min(1, -v * 3.2));
  }
  return { normals, face: new Float32Array(count * 4), edge, crease };
}

function find(parent: Int32Array, i: number): number {
  let root = i;
  while (parent[root] !== root) root = parent[root];
  while (parent[i] !== root) { const next = parent[i]; parent[i] = root; i = next; }
  return root;
}

const MAX_CORNERS = 48;

/** Flat-shaded and hard-edged shapes, three vertices per triangle. */
function readFaceted(geometry: BufferGeometry): FormData {
  const p = geometry.getAttribute('position').array;
  const n = geometry.getAttribute('normal').array;
  const given = geometry.getAttribute('edge');
  const count = p.length / 3;
  const triangles = count / 3;
  const normals = new Float32Array(n);
  const edge = new Float32Array(count);
  if (given) for (let i = 0; i < count; i++) edge[i] = given.getX(i);
  const face = new Float32Array(count * 4);
  const form: FormData = { normals, face, edge, crease: new Float32Array(count) };

  // Weld corners by position
  const ids = new Map<number, number>();
  const id = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const key = (Math.round(p[i * 3] * 4000) + 65536) * 17179869184 + (Math.round(p[i * 3 + 1] * 4000) + 65536) * 131072 + (Math.round(p[i * 3 + 2] * 4000) + 65536);
    let at = ids.get(key);
    if (at === undefined) ids.set(key, at = ids.size);
    id[i] = at;
  }

  const same = (a: number, b: number): boolean => n[a * 3] * n[b * 3] + n[a * 3 + 1] * n[b * 3 + 1] + n[a * 3 + 2] * n[b * 3 + 2] > 0.9992;
  // Triangles whose normals agree along a shared side belong to one plate
  const parent = new Int32Array(triangles);
  for (let t = 0; t < triangles; t++) parent[t] = t;
  const sides = new Map<number, number>();
  const joined = new Uint8Array(count);
  const stride = ids.size;
  for (let i = 0; i < count; i++) {
    const t = (i / 3) | 0;
    const j = t * 3 + ((i + 1) % 3);
    const key = Math.min(id[i], id[j]) * stride + Math.max(id[i], id[j]);
    const other = sides.get(key);
    if (other === undefined) { sides.set(key, i); continue; }
    const u = (other / 3) | 0;
    const otherNext = u * 3 + ((other + 1) % 3);
    const [a, b] = id[other] === id[i] ? [other, otherNext] : [otherNext, other];
    if (same(i, a) && same(j, b) && edge[i] === edge[other]) {
      parent[find(parent, t)] = find(parent, u);
      joined[i] = joined[other] = 1;
    }
  }
  const plates = new Map<number, number[]>();
  for (let t = 0; t < triangles; t++) {
    const root = find(parent, t);
    const list = plates.get(root);
    if (list) list.push(t); else plates.set(root, [t]);
  }
  for (const list of plates.values()) measurePlate(list, p, n, id, joined, face);
  softenChamfers(p, n, edge, id, ids.size, normals);
  return form;
}

type Numbers = ArrayLike<number>;

function measurePlate(list: number[], p: Numbers, n: Numbers, id: Int32Array, joined: Uint8Array, face: Float32Array): void {
  const first = list[0] * 3;
  // Border sides as corner -> next corner
  const next = new Map<number, number>();
  const place = new Map<number, number>();
  let area = 0;
  let flat = true;
  for (const t of list) {
    const a = t * 3;
    const ux = p[a * 3 + 3] - p[a * 3]; const uy = p[a * 3 + 4] - p[a * 3 + 1]; const uz = p[a * 3 + 5] - p[a * 3 + 2];
    const vx = p[a * 3 + 6] - p[a * 3]; const vy = p[a * 3 + 7] - p[a * 3 + 1]; const vz = p[a * 3 + 8] - p[a * 3 + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    for (let k = 0; k < 3; k++) {
      const i = a + k;
      if (n[i * 3] * n[first * 3] + n[i * 3 + 1] * n[first * 3 + 1] + n[i * 3 + 2] * n[first * 3 + 2] < 0.999) flat = false;
      if (!joined[i]) {
        const j = a + ((k + 1) % 3);
        next.set(id[i], id[j]);
        if (!place.has(id[i])) place.set(id[i], i);
        if (!place.has(id[j])) place.set(id[j], j);
      }
    }
  }
  if (next.size < 3 || area < 1e-6) return;
  const loops: number[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: number[] = [];
    for (let at: number | undefined = start; at !== undefined && !seen.has(at); at = next.get(at)) { seen.add(at); loop.push(at); }
    if (loop.length > 2) loops.push(loop);
  }
  const write = (at: Map<number, readonly [number, number]>, hw: number, hh: number): void => {
    for (const t of list) {
      for (let i = t * 3; i < t * 3 + 3; i++) {
        const [s, v] = at.get(id[i]) ?? [0, 0];
        face[i * 4] = s; face[i * 4 + 1] = v; face[i * 4 + 2] = hw; face[i * 4 + 3] = hh;
      }
    }
  };
  const point = (corner: number): [number, number, number] => {
    const i = place.get(corner)! * 3;
    return [p[i], p[i + 1], p[i + 2]];
  };
  const params = new Map<number, readonly [number, number]>();

  if (loops.length === 2) {
    // A band around an axis: only its two rims are borders
    const [a, b] = loops;
    let gap = Infinity;
    const [x, y, z] = point(a[0]);
    for (const corner of b) { const q = point(corner); gap = Math.min(gap, Math.hypot(q[0] - x, q[1] - y, q[2] - z)); }
    for (const corner of a) params.set(corner, [0, -1]);
    for (const corner of b) params.set(corner, [0, 1]);
    write(params, 4, gap / 2);
    return;
  }
  if (!flat || loops.length !== 1) return;

  // Plane frame
  const nx = n[first * 3]; const ny = n[first * 3 + 1]; const nz = n[first * 3 + 2];
  let ax = Math.abs(ny) > 0.9 ? 1 : nz; let ay = 0; let az = Math.abs(ny) > 0.9 ? 0 : -nx;
  const length = Math.hypot(ax, ay, az) || 1;
  ax /= length; az /= length;
  const d = ax * nx + ay * ny + az * nz;
  ax -= d * nx; ay -= d * ny; az -= d * nz;
  const l2 = Math.hypot(ax, ay, az) || 1;
  ax /= l2; ay /= l2; az /= l2;
  const bx = ny * az - nz * ay; const by = nz * ax - nx * az; const bz = nx * ay - ny * ax;
  const flatLoop = loops[0].map((corner) => {
    const [x, y, z] = point(corner);
    return [x * ax + y * ay + z * az, x * bx + y * by + z * bz] as const;
  });
  // Drop corners that lie on a straight side
  const real = flatLoop.map((_, i) => i).filter((i) => {
    const a = flatLoop[(i + flatLoop.length - 1) % flatLoop.length];
    const b = flatLoop[i];
    const c = flatLoop[(i + 1) % flatLoop.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    return Math.abs(cross) > 0.02 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
  });
  if (real.length === 4 && flatLoop.length === 4) {
    const q = real.map((i) => flatLoop[i]);
    const side = (i: number): number => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]);
    // Keep the long axis on s so patterns run the same way on every plate
    const w = (side(0) + side(2)) / 4;
    const h = (side(1) + side(3)) / 4;
    const corners = w >= h ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const : [[-1, 1], [-1, -1], [1, -1], [1, 1]] as const;
    real.forEach((i, k) => params.set(loops[0][i], corners[k]));
    write(params, Math.max(w, h), Math.min(w, h));
    return;
  }
  // Tightest box around the outline, tried along each side
  let best = Infinity;
  let bc = 1; let bs = 0; let u0 = 0; let u1 = 1; let v0 = 0; let v1 = 1;
  for (let k = 0; k < Math.min(real.length, MAX_CORNERS); k++) {
    const a = flatLoop[real[k]];
    const b = flatLoop[real[(k + 1) % real.length]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-5) continue;
    const c = (b[0] - a[0]) / l;
    const s = (b[1] - a[1]) / l;
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    for (const [x, y] of flatLoop) {
      const u = x * c + y * s;
      const v = -x * s + y * c;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
    }
    const box = (x1 - x0) * (y1 - y0);
    if (box < best) { best = box; bc = c; bs = s; u0 = x0; u1 = x1; v0 = y0; v1 = y1; }
  }
  if (!Number.isFinite(best)) return;
  const turn = v1 - v0 > u1 - u0;
  flatLoop.forEach(([x, y], i) => {
    const u = ((x * bc + y * bs - u0) / (u1 - u0 || 1)) * 2 - 1;
    const v = ((-x * bs + y * bc - v0) / (v1 - v0 || 1)) * 2 - 1;
    params.set(loops[0][i], turn ? [v, u] : [u, v]);
  });
  // A negative width tells the shader that the outline is not a rectangle
  const exact = area / best > 0.94 ? 1 : -1;
  const hw = (u1 - u0) / 2;
  const hh = (v1 - v0) / 2;
  write(params, Math.max(hw, hh) * exact, Math.min(hw, hh));
}

/** Let chamfers borrow the normals of the faces beside them, so an edge shades round and catches one clean highlight. */
function softenChamfers(p: Numbers, n: Numbers, edge: Float32Array, id: Int32Array, corners: number, normals: Float32Array): void {
  const count = id.length;
  const heads = new Int32Array(corners).fill(-1);
  const links = new Int32Array(count);
  let chamfers = 0;
  for (let i = 0; i < count; i++) {
    if (edge[i] > 0.5) { chamfers++; continue; }
    links[i] = heads[id[i]];
    heads[id[i]] = i;
  }
  if (chamfers === 0) return;
  for (let i = 0; i < count; i++) {
    if (edge[i] < 0.5) continue;
    let best = -1;
    let fit = 0.3;
    for (let j = heads[id[i]]; j >= 0; j = links[j]) {
      const dot = n[i * 3] * n[j * 3] + n[i * 3 + 1] * n[j * 3 + 1] + n[i * 3 + 2] * n[j * 3 + 2];
      if (dot > fit) { fit = dot; best = j; }
    }
    if (best < 0) continue;
    // A little of the chamfer's own facing keeps the edge crisp
    let sum = 0;
    for (let k = 0; k < 3; k++) { const v = n[best * 3 + k] * 0.8 + n[i * 3 + k] * 0.2; normals[i * 3 + k] = v; sum += v * v; }
    for (let k = 0; k < 3; k++) normals[i * 3 + k] /= Math.sqrt(sum);
  }
}
