import { BufferAttribute, BufferGeometry, Color, Quaternion, Vector3 } from 'three';
import { cylinder, Detail, noise3, type ModelBuilder, type Sculpt, type Surface, type Vec3 } from '../../kit';

/** Scenery helpers: faceted rocks, crystals and leaves with colour painted per vertex. */

type P3 = [number, number, number];

/** Collects painted triangles; `sculpt()` hands them to ModelBuilder.addSculpt. */
export class Facets {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly surfaces: Surface[] = [];
  private readonly shade: number[] = [];

  get triangles(): number { return this.position.length / 9; }

  /** One triangle; colours per corner. Normal comes from the winding unless given. */
  tri(a: Vec3, b: Vec3, c: Vec3, pa: Surface, pb: Surface, pc: Surface, n?: Vec3, shade: Vec3 = [1, 1, 1]): void {
    let nx: number; let ny: number; let nz: number;
    if (n) [nx, ny, nz] = n;
    else {
      nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
      ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return;
      nx /= l; ny /= l; nz /= l;
    }
    this.position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.normal.push(nx, ny, nz);
    this.surfaces.push(pa, pb, pc);
    this.shade.push(...shade);
  }

  sculpt(): Sculpt {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    return { geometry, surfaces: this.surfaces, occlusion: new Float32Array(this.shade) };
  }
}

const mixA = new Color();
const mixB = new Color();
export function blendColor(a: number, b: number, t: number): number {
  return mixA.setHex(a).lerp(mixB.setHex(b), Math.max(0, Math.min(1, t))).getHex();
}
export function shadeColor(a: number, k: number): number {
  return k < 1 ? blendColor(0x000000, a, k) : blendColor(a, 0xffffff, k - 1);
}

/** Small deterministic random stream. */
export function random(seed: number): () => number {
  let s = Math.floor(seed * 7919 + 13) % 2147483647;
  const next = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  next(); next(); next();
  return next;
}

/** Plane n.x <= d. */
export type Plane = readonly [number, number, number, number];

/** Planes of a chunky boulder: a chamfered box cut by random slants. */
export function boulderPlanes(at: Vec3, rx: number, ry: number, rz: number, seed: number, cuts = 9): Plane[] {
  const rnd = random(seed);
  const yaw = rnd() * 6.28;
  const planes: Plane[] = [];
  const add = (x: number, y: number, z: number, k: number): void => {
    // Support distance of the ellipsoid-box hybrid in that direction
    const l = Math.hypot(x, y, z);
    const nx = x / l; const ny = y / l; const nz = z / l;
    const c = Math.cos(yaw); const s = Math.sin(yaw);
    const wx = nx * c + nz * s; const wz = -nx * s + nz * c;
    const d = Math.hypot(nx * rx, ny * ry, nz * rz) * k;
    planes.push([wx, ny, wz, d + wx * at[0] + ny * at[1] + wz * at[2]]);
  };
  const j = (): number => (rnd() - 0.5) * 0.5;
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) add(x + j() * 0.7, y + j() * 0.6, z + j() * 0.7, 0.9 + rnd() * 0.12);
  for (let i = 0; i < cuts; i++) {
    const a = ((i + rnd() * 0.8) / cuts) * Math.PI * 2;
    const h = -0.25 + rnd() * 1.35;
    add(Math.cos(a), h, Math.sin(a), 0.82 + rnd() * 0.2);
  }
  return planes;
}

/** Faces of the convex solid bounded by planes, optionally keeping only y >= floor. */
export function solid(planes: ReadonlyArray<Plane>, visit: (polygon: P3[], n: Vec3) => void): void {
  for (let i = 0; i < planes.length; i++) {
    const [nx, ny, nz, d] = planes[i];
    // Basis on the plane
    const up: Vec3 = Math.abs(ny) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let ux = up[1] * nz - up[2] * ny; let uy = up[2] * nx - up[0] * nz; let uz = up[0] * ny - up[1] * nx;
    const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    const vx = ny * uz - nz * uy; const vy = nz * ux - nx * uz; const vz = nx * uy - ny * ux;
    const R = 6;
    const corner = (a: number, b: number): P3 => [nx * d + ux * a * R + vx * b * R, ny * d + uy * a * R + vy * b * R, nz * d + uz * a * R + vz * b * R];
    let polygon: P3[] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let k = 0; k < planes.length && polygon.length > 2; k++) {
      if (k === i) continue;
      const q = planes[k];
      const side = (p: P3): number => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3];
      const next: P3[] = [];
      for (let m = 0; m < polygon.length; m++) {
        const a = polygon[m]; const b = polygon[(m + 1) % polygon.length];
        const sa = side(a); const sb = side(b);
        if (sa <= 0) next.push(a);
        if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) {
          const t = sa / (sa - sb);
          next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        }
      }
      polygon = next;
    }
    if (polygon.length > 2) visit(polygon, [nx, ny, nz]);
  }
}

export interface RockPaint {
  base: number;
  /** Colour of sunlit, dusty upward faces and of worn edges. */
  top: number;
  edge?: number;
  rough?: number;
  metal?: number;
  glow?: number;
  detail?: Detail;
}

/** Add a faceted solid: each face shades from a dark middle to worn, lighter edges. */
export function addSolid(out: Facets, planes: ReadonlyArray<Plane>, paint: RockPaint, seed = 1, chamfer = 0.05): void {
  const surface = (color: number): Surface => ({ color, metal: paint.metal ?? 0.02, rough: paint.rough ?? 0.88, glow: paint.glow, detail: paint.detail ?? Detail.Stone });
  let face = 0;
  solid(planes, (polygon, n) => {
    face++;
    // Skip undersides resting on the ground
    if (n[1] < -0.75 && polygon.every((p) => p[1] < 0.06)) return;
    let cx = 0; let cy = 0; let cz = 0;
    for (const p of polygon) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= polygon.length; cy /= polygon.length; cz /= polygon.length;
    const vary = 0.88 + noise3(face * 3.7 + seed, seed * 1.3, face * 1.1) * 0.22;
    const lift = Math.max(0, n[1]) ** 1.5;
    const mid = surface(shadeColor(blendColor(paint.base, paint.top, lift * 0.8), Math.min(1, vary)));
    const rim = surface(blendColor(blendColor(paint.base, paint.top, 0.35 + lift * 0.65), paint.edge ?? paint.top, 0.12 + lift * 0.3));
    // Rounded arris: pull the outline in and drop it slightly, with normals leaning outward
    const inner: P3[] = polygon.map((p, i) => {
      // Uneven width, so the wear does not look machined
      const k = chamfer * (1.1 + noise3(p[0] * 9 + i, p[1] * 9, p[2] * 9 + seed) * 1.0);
      return [p[0] + (cx - p[0]) * k, p[1] + (cy - p[1]) * k, p[2] + (cz - p[2]) * k];
    });
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      if (chamfer > 0) {
        const mx = (polygon[i][0] + polygon[j][0]) / 2 - cx;
        const my = (polygon[i][1] + polygon[j][1]) / 2 - cy;
        const mz = (polygon[i][2] + polygon[j][2]) / 2 - cz;
        const ml = Math.hypot(mx, my, mz) || 1;
        let ex = n[0] + (mx / ml) * 0.55; let ey = n[1] + (my / ml) * 0.55; let ez = n[2] + (mz / ml) * 0.55;
        const el = Math.hypot(ex, ey, ez); ex /= el; ey /= el; ez /= el;
        out.tri(inner[i], polygon[i], polygon[j], rim, rim, rim, [ex, ey, ez]);
        out.tri(inner[i], polygon[j], inner[j], rim, rim, rim, [ex, ey, ez]);
      }
      const a = chamfer > 0 ? inner[i] : polygon[i];
      const b = chamfer > 0 ? inner[j] : polygon[j];
      if (i > 0 && i < polygon.length - 1) out.tri(chamfer > 0 ? inner[0] : polygon[0], a, b, mid, mid, mid, n);
    }
  });
}

export function addBoulder(out: Facets, at: Vec3, rx: number, ry: number, rz: number, seed: number, paint: RockPaint, cuts = 9, chamfer = 0.05): void {
  addSolid(out, boulderPlanes(at, rx, ry, rz, seed, cuts), paint, seed, chamfer);
}

/** Split a solid along planes, leaving open cracks of width `gap`. */
export function fracture(planes: ReadonlyArray<Plane>, cuts: ReadonlyArray<Plane>, gap: number): Plane[][] {
  let pieces: Plane[][] = [[...planes]];
  for (const [x, y, z, d] of cuts) {
    const next: Plane[][] = [];
    for (const piece of pieces) next.push([...piece, [x, y, z, d - gap / 2]], [...piece, [-x, -y, -z, -d - gap / 2]]);
    pieces = next;
  }
  return pieces;
}

export interface CrystalPaint {
  /** Deep interior, lit body, bright rim. */
  deep: number; body: number; rim: number;
  glow: number; rimGlow: number;
}

/**
 * Prism crystal from `base` to `tip` with an off-centre point. Faces are dark in the middle and bright
 * at the edges, which reads as light carried inside glass.
 */
export function addCrystal(out: Facets, base: Vec3, tip: Vec3, r: number, seed: number, paint: CrystalPaint, sides = 6): void {
  const rnd = random(seed);
  let ax = tip[0] - base[0]; let ay = tip[1] - base[1]; let az = tip[2] - base[2];
  const length = Math.hypot(ax, ay, az); ax /= length; ay /= length; az /= length;
  let ux = ay; let uy = -ax; let uz = 0;
  if (Math.hypot(ux, uy) < 0.05) { ux = 1; uy = 0; }
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = ay * uz - az * uy; const vy = az * ux - ax * uz; const vz = ax * uy - ay * ux;
  const turn = rnd() * 6;
  const radii = Array.from({ length: sides }, () => 0.8 + rnd() * 0.4);
  const angles = Array.from({ length: sides }, (_, i) => turn + ((i + rnd() * 0.5) / sides) * Math.PI * 2);
  const shoulder = Array.from({ length: sides }, () => 0.62 + rnd() * 0.2);
  const point = (i: number, t: number, k: number): P3 => {
    const c = Math.cos(angles[i]) * r * radii[i] * k;
    const s = Math.sin(angles[i]) * r * radii[i] * k;
    const h = length * t;
    return [base[0] + ax * h + ux * c + vx * s, base[1] + ay * h + uy * c + vy * s, base[2] + az * h + uz * c + vz * s];
  };
  const apex: P3 = [tip[0] + ux * r * 0.15, tip[1], tip[2] + vz * r * 0.15];
  const glass = (color: number, glow: number): Surface => ({ color, metal: 0.25, rough: 0.12, glow });
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const vary = 0.75 + rnd() * 0.5;
    const deep = glass(shadeColor(paint.deep, Math.min(1, vary)), paint.glow * vary * 0.8);
    const body = glass(blendColor(paint.body, paint.rim, (vary - 0.75) * 0.5), paint.glow * vary);
    const rim = glass(paint.rim, paint.rimGlow);
    const foot = glass(shadeColor(paint.deep, 0.7), paint.glow * 0.5);
    const a = point(i, 0, 0.72); const b = point(j, 0, 0.72);
    const c = point(j, shoulder[j], 1); const d = point(i, shoulder[i], 1);
    const m: P3 = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
    const face = (p: P3, q: P3, s: P3, pp: Surface, pq: Surface, ps: Surface): void => {
      // Keep the winding outward whatever the axis basis handedness
      const ox = (p[0] + q[0] + s[0]) / 3; const oy = (p[1] + q[1] + s[1]) / 3; const oz = (p[2] + q[2] + s[2]) / 3;
      const h = (ox - base[0]) * ax + (oy - base[1]) * ay + (oz - base[2]) * az;
      const rx = ox - base[0] - ax * h; const ry = oy - base[1] - ay * h; const rz = oz - base[2] - az * h;
      const nx = (q[1] - p[1]) * (s[2] - p[2]) - (q[2] - p[2]) * (s[1] - p[1]);
      const ny = (q[2] - p[2]) * (s[0] - p[0]) - (q[0] - p[0]) * (s[2] - p[2]);
      const nz = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
      if (nx * rx + ny * ry + nz * rz >= 0) out.tri(p, q, s, pp, pq, ps); else out.tri(p, s, q, pp, ps, pq);
    };
    face(a, b, m, foot, foot, deep);
    face(b, c, m, foot, rim, deep);
    face(c, d, m, rim, rim, deep);
    face(d, a, m, rim, foot, deep);
    const e: P3 = [(c[0] + d[0]) / 2 * 0.62 + apex[0] * 0.38, (c[1] + d[1]) / 2 * 0.62 + apex[1] * 0.38, (c[2] + d[2]) / 2 * 0.62 + apex[2] * 0.38];
    face(d, c, e, rim, rim, body);
    face(c, apex, e, rim, rim, body);
    face(apex, d, e, rim, rim, body);
  }
}

export interface LeafPaint { root: number; tip: number; rough?: number; glow?: number }

/**
 * Folded leaf blade: leaves `at` along yaw/pitch and bends down by `droop` radians over its length.
 * Two-sided. Normals lean to the sky so foliage shades softly.
 */
export function addLeaf(out: Facets, at: Vec3, yaw: number, pitch: number, length: number, width: number, droop: number, paint: LeafPaint, segments = 3, fold = 0.25, widest = 0.4): void {
  const sy = Math.sin(yaw); const cy = Math.cos(yaw);
  let y = at[1]; let reach = 0;
  const spine: P3[] = [[at[0], y, at[2]]];
  const angles: number[] = [pitch];
  for (let i = 1; i <= segments; i++) {
    const angle = pitch - droop * ((i - 0.5) / segments);
    reach += (Math.cos(angle) * length) / segments;
    y += (Math.sin(angle) * length) / segments;
    spine.push([at[0] + sy * reach, y, at[2] + cy * reach]);
    angles.push(angle);
  }
  const half = (t: number): number => (t < widest ? 0.25 + 0.75 * (t / widest) : Math.sqrt(Math.max(0, 1 - ((t - widest) / (1 - widest)) ** 1.6))) * width * 0.5;
  const surface = (t: number, k: number): Surface => ({ color: shadeColor(blendColor(paint.root, paint.tip, t), k), metal: 0, rough: paint.rough ?? 0.7, glow: paint.glow });
  const edge = (i: number, side: number): P3 => {
    const w = half(i / segments);
    return [spine[i][0] + cy * w * side, spine[i][1] + w * fold, spine[i][2] - sy * w * side];
  };
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments; const t1 = (i + 1) / segments;
    const lean = Math.cos(angles[i + 1]);
    for (const side of [1, -1]) {
      const a = spine[i]; const b = edge(i, side); const c = edge(i + 1, side); const d = spine[i + 1];
      const nx0 = -Math.sin(angles[i + 1]) * sy + cy * side * -fold * 0.8; const nz0 = -Math.sin(angles[i + 1]) * cy + sy * side * fold * 0.8;
      const l = Math.hypot(nx0, lean + 0.7, nz0);
      const n: Vec3 = [nx0 / l, (lean + 0.7) / l, nz0 / l];
      const p0 = surface(t0, 0.8); const e0 = surface(t0, 1); const e1 = surface(t1, 1.06); const p1 = surface(t1, 0.85);
      const dark: Vec3 = [0.55, 0.55, 0.55];
      const quad = (p: P3, q: P3, r: P3, sp: Surface, sq: Surface, sr: Surface): void => {
        if (Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) < 1e-5 || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-5) return;
        // Top side must wind counter-clockwise seen from above
        const gx = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]);
        const gz = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        const upward = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) >= 0;
        // Underside: face outward but keep some sky, light passes through leaves
        const flip = upward ? -1 : 1;
        const g = Math.hypot(gx, gz) || 1;
        const under: Vec3 = [(gx * flip / g) * 0.86, 0.5, (gz * flip / g) * 0.86];
        if (upward) { out.tri(p, q, r, sp, sq, sr, n); out.tri(p, r, q, sp, sr, sq, under, dark); }
        else { out.tri(p, r, q, sp, sr, sq, n); out.tri(p, q, r, sp, sq, sr, under, dark); }
      };
      quad(a, b, c, p0, e0, e1);
      quad(a, c, d, p0, e1, p1);
    }
  }
}

/** Facets on one part, optionally bending toward `top` with height (sway). */
export function addFacets(b: ModelBuilder, part: string, facets: Facets, top?: { part: string; from: number; to: number }): void {
  b.addSculpt(part, facets.sculpt(), {}, top ? { skin: { part: top.part, weight: (_x, y) => ((y - top.from) / (top.to - top.from)) } } : {});
}

export const ROCK: RockPaint = { base: 0x4a4744, top: 0x7d7870, edge: 0xa39c90 };
export const BASALT: RockPaint = { base: 0x26262b, top: 0x44444c, edge: 0x6a6a74, rough: 0.8 };

/** Thin straight bar between two points. */
export function rod(a: Vec3, c: Vec3, r: number, segments = 5): BufferGeometry {
  const from = new Vector3(...a);
  const to = new Vector3(...c);
  const axis = to.clone().sub(from);
  const length = axis.length();
  const mid = from.add(to).multiplyScalar(0.5);
  return cylinder(r, r, length, segments, 0).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize())).translate(mid.x, mid.y, mid.z);
}
