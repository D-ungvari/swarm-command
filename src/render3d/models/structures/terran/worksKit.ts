import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { block, cylinder, horn, smooth, S, TAU, type ModelBuilder, type PartPose, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';
import { chip, radial, Rig, rod, T } from './parts';

/** Extra construction helpers for the industrial buildings (Refinery, Engineering Bay). */

function matrix(at: Vec3, rot: Vec3, scale: Vec3 | number = 1): Matrix4 {
  const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2], 'YXZ')), s);
}

/** A `Rig` that may be tilted or mirrored, so the flat helpers (vents, stripes, digits) work on sloping walls too. */
export class Frame extends Rig {
  constructor(b: ModelBuilder, part: string, readonly m: Matrix4 = new Matrix4()) { super(b, part); }

  override on(part: string): Frame { return new Frame(this.b, part, this.m); }

  override frame(at: Vec3, yaw = 0): Frame { return this.sub(at, [0, yaw, 0]); }

  sub(at: Vec3, rot: Vec3 = [0, 0, 0]): Frame { return new Frame(this.b, this.part, this.m.clone().multiply(matrix(at, rot))); }

  /** The same frame reflected across its local X = 0 plane. */
  flip(): Frame { return new Frame(this.b, this.part, this.m.clone().multiply(new Matrix4().makeScale(-1, 1, 1))); }

  override place(at: Vec3): [number, number, number] {
    const v = new Vector3(...at).applyMatrix4(this.m);
    return [v.x, v.y, v.z];
  }

  override add(geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], mirror = false, scale: Vec3 | number = 1): this {
    const p = new Vector3();
    const q = new Quaternion();
    const s = new Vector3();
    this.m.clone().multiply(matrix(at, rot, scale)).decompose(p, q, s);
    const e = new Euler().setFromQuaternion(q, 'YXZ');
    this.b.add(this.part, geometry, surface, { at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], scale: [s.x, s.y, s.z] });
    if (mirror) this.flip().add(geometry, surface, at, rot, false, scale);
    return this;
  }
}

/** Triangle soup that turns every face toward a hint direction. */
class Soup {
  private readonly out: number[] = [];
  private readonly edge: number[] = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();

  tri(p: Vector3, q: Vector3, r: Vector3, hint: Vector3, edge = 0): void {
    this.a.subVectors(q, p);
    this.b.subVectors(r, p);
    this.a.cross(this.b);
    if (this.a.lengthSq() < 1e-14) return;
    const ok = this.a.dot(hint) >= 0;
    for (const v of ok ? [p, q, r] : [p, r, q]) this.out.push(v.x, v.y, v.z);
    this.edge.push(edge, edge, edge);
  }

  quad(p: Vector3, q: Vector3, r: Vector3, s: Vector3, hint: Vector3, edge = 0): void {
    this.tri(p, q, r, hint, edge);
    this.tri(p, r, s, hint, edge);
  }

  build(normals?: (geometry: BufferGeometry) => void): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.out), 3));
    if (normals) normals(geometry);
    else geometry.computeVertexNormals();
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(this.edge), 1));
    return geometry;
  }
}

type Outline = ReadonlyArray<readonly [number, number]>;

/** Moves an outline inward (positive) or outward along the averaged edge normals. */
export function offsetOutline(points: Outline, by: number): [number, number][] {
  const n = points.length;
  let area = 0;
  points.forEach(([x, y], i) => { const [u, v] = points[(i + 1) % n]; area += x * v - u * y; });
  const sign = area > 0 ? 1 : -1;
  return points.map(([x, y], i) => {
    const [px, py] = points[(i + n - 1) % n];
    const [qx, qy] = points[(i + 1) % n];
    const l0 = Math.hypot(x - px, y - py) || 1;
    const l1 = Math.hypot(qx - x, qy - y) || 1;
    const n0 = [-(y - py) / l0, (x - px) / l0];
    const n1 = [-(qy - y) / l1, (qx - x) / l1];
    const k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [x + (sign * by * (n0[0] + n1[0])) / k, y + (sign * by * (n0[1] + n1[1])) / k];
  });
}

/**
 * Extruded outline with a hole: window frames, portals, tunnels. Outlines need equal point counts.
 * `lean` tips the front face back with height.
 */
export function rim(outer: Outline, inner: Outline, depth: number, bevel = 0.012, lean = 0): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const soup = new Soup();
  const h = depth / 2;
  const outIn = offsetOutline(outer, bevel);
  const inOut = offsetOutline(inner, -bevel);
  const v = (p: readonly [number, number], z: number): Vector3 => new Vector3(p[0], p[1], z - (z > 0 ? lean * p[1] : 0));
  const front = new Vector3(0, 0, 1);
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const centre = new Vector3(0, 0, 0);
    for (const p of outer) centre.add(new Vector3(p[0] / n, p[1] / n, 0));
    const out = new Vector3((outer[i][0] + outer[j][0]) / 2, (outer[i][1] + outer[j][1]) / 2, 0).sub(centre);
    const into = out.clone().negate();
    soup.quad(v(inOut[i], h), v(inOut[j], h), v(outIn[j], h), v(outIn[i], h), front);
    soup.quad(v(outIn[i], h), v(outIn[j], h), v(outer[j], h - bevel), v(outer[i], h - bevel), out.clone().add(front), 1);
    soup.quad(v(outer[i], h - bevel), v(outer[j], h - bevel), v(outer[j], -h), v(outer[i], -h), out);
    soup.quad(v(inOut[i], h), v(inOut[j], h), v(inner[j], h - bevel), v(inner[i], h - bevel), into.clone().add(front), 1);
    soup.quad(v(inner[i], h - bevel), v(inner[j], h - bevel), v(inner[j], -h), v(inner[i], -h), into);
  }
  return soup.build();
}

/** Rectangle with cut corners as an outline, counter-clockwise. */
export function cutRect(w: number, h: number, c: number): [number, number][] {
  const x = w / 2;
  const y = h / 2;
  return [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
}

/** Closed [radius, y] section of a chamfered band. */
export function band(r0: number, r1: number, y0: number, y1: number, b = 0.015): [number, number][] {
  return [[r0, y0], [r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0, y1]];
}

/** Convex section (counter-clockwise in [radius, y]) swept over part of a turn, with flat ends. Smooth around, crisp across. */
export function arc(section: Outline, a0: number, a1: number, steps: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const pos: number[] = [];
  const nor: number[] = [];
  const edge: number[] = [];
  const n = section.length;
  let longest = 0;
  for (let i = 0; i < n; i++) longest = Math.max(longest, Math.hypot(section[(i + 1) % n][0] - section[i][0], section[(i + 1) % n][1] - section[i][1]));
  for (let i = 0; i < n; i++) {
    const [r0, y0] = section[i];
    const [r1, y1] = section[(i + 1) % n];
    const l = Math.hypot(r1 - r0, y1 - y0);
    if (l < 1e-6) continue;
    const nr = (y1 - y0) / l;
    const ny = (r0 - r1) / l;
    const e = l < longest * 0.4 && Math.abs(nr) > 0.25 && Math.abs(ny) > 0.25 ? 1 : 0;
    for (let s = 0; s < steps; s++) {
      const b0 = a0 + ((a1 - a0) * s) / steps;
      const b1 = a0 + ((a1 - a0) * (s + 1)) / steps;
      const put = (r: number, y: number, a: number): void => {
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
        nor.push(Math.sin(a) * nr, ny, Math.cos(a) * nr);
        edge.push(e);
      };
      put(r0, y0, b0); put(r0, y0, b1); put(r1, y1, b1);
      put(r0, y0, b0); put(r1, y1, b1); put(r1, y1, b0);
    }
  }
  if (a1 - a0 < TAU - 1e-4) {
    for (const [a, side] of [[a0, -1], [a1, 1]] as const) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (let i = 1; i < n - 1; i++) {
        for (const k of side < 0 ? [0, i, i + 1] : [0, i + 1, i]) {
          pos.push(s * section[k][0], section[k][1], c * section[k][0]);
          nor.push(c * side, 0, -s * side);
          edge.push(0);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/** Ring made of equal clamps with open joints between them. */
export function segments(f: Frame, section: Outline, count: number, gap: number, surface: Surface, at: Vec3 = [0, 0, 0], offset = 0, steps = 5): void {
  const each = TAU / count;
  const geometry = arc(section, -each / 2 + gap / 2, each / 2 - gap / 2, steps);
  radial(count, offset, (a) => f.add(geometry, surface, at, [0, a, 0]));
}

/** Circle of bolt heads facing local +Y. */
export function boltCircle(f: Frame, at: Vec3, r: number, count: number, size = 0.014, surface: Surface = T.pale, offset = 0): void {
  const head = rod(size, size * 1.3, 6, size * 0.75);
  radial(count, offset, (a) => f.add(head, surface, [at[0] + Math.sin(a) * r, at[1], at[2] + Math.cos(a) * r]));
}

/** Rotation that points local +Y along `d`. */
export function along(d: Vec3): [number, number, number] {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return [Math.acos(Math.max(-1, Math.min(1, d[1] / l))), Math.atan2(d[0], d[2]), 0];
}

export interface DuctOptions {
  segments?: number;
  steps?: number;
  /** Positions of cuffs along the duct, 0..1. */
  cuffs?: ReadonlyArray<number>;
  cuff?: Surface;
  cuffWidth?: number;
  bolts?: number;
}

/** Fat pipe with bolted cuffs that follow its bends. */
export function duct(f: Frame, points: ReadonlyArray<Vec3>, r: number, surface: Surface, options: DuctOptions = {}): void {
  const { segments: around = 14, steps = points.length * 5, cuffs = [], cuff = S.gunmetal, cuffWidth = r * 0.45, bolts = 0 } = options;
  f.add(horn(points, r, r, around, steps), surface);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  for (const t of cuffs) {
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    const c = f.sub([p.x, p.y, p.z], along([d.x, d.y, d.z]));
    c.add(cylinder(r * 1.22, r * 1.22, cuffWidth, around, cuffWidth * 0.22), cuff);
    if (bolts) boltCircle(c, [0, cuffWidth / 2, 0], r * 1.1, bolts, r * 0.1);
  }
}

/** Square beam from one point to another. */
export function strut(f: Frame, from: Vec3, to: Vec3, w: number, d: number, surface: Surface, bevel = 0.008): void {
  const way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  f.add(block(w, Math.hypot(...way), d, { bevel }), surface, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], along(way));
}

/** Raised frame around a sunk panel lying flat, facing local +Y. */
export function inset(f: Frame, at: Vec3, w: number, d: number, frame: Surface, panel: Surface, lip = 0.025, h = 0.03, corner = Math.min(w, d) * 0.18): void {
  const outer = cutRect(w, d, corner);
  f.add(rim(outer, offsetOutline(outer, lip), h, Math.min(0.008, lip * 0.3)), frame, [at[0], at[1], at[2]], [-Math.PI / 2, 0, 0]);
  f.add(chip(w - lip * 1.6, h * 0.5, d - lip * 1.6), panel, [at[0], at[1] - h * 0.2, at[2]]);
}

/** Bent grab handle standing on a surface, running along local X. */
export function grab(f: Frame, at: Vec3, w: number, h = 0.035, surface: Surface = T.pale, rot: Vec3 = [0, 0, 0]): void {
  const g = f.sub(at, rot);
  g.add(horn([[-w / 2, -0.005, 0], [-w / 2, h * 0.8, 0], [-w * 0.32, h, 0], [w * 0.32, h, 0], [w / 2, h * 0.8, 0], [w / 2, -0.005, 0]], 0.008, 0.008, 5, 12), surface);
}

/** Louvre slots cut into a wall: dark backing with raised fins. Faces local +Y, fins along X. */
export function louvre(f: Frame, at: Vec3, w: number, d: number, fins: number, surface: Surface = S.gunmetal): void {
  f.add(chip(w, 0.012, d), T.black, at);
  const fin = block(w, 0.022, (d / fins) * 0.5, { bevel: 0.005 });
  for (let i = 0; i < fins; i++) f.add(fin, surface, [at[0], at[1] + 0.01, at[2] + ((i + 0.5) / fins - 0.5) * d], [0.35, 0, 0]);
}

// ---- Motion. Rates stay fixed and only amplitudes follow `busy`, so nothing jumps late in a match. ----

export function fract(v: number): number { return v - Math.floor(v); }

/** Between two turning motions by the nearest way. `fold` is the symmetry of the wheel: turning by one part of it changes nothing. */
export function blendTurn(calm: number, fast: number, busy: number, fold = 1): number {
  const turn = TAU / fold;
  const ahead = fast - calm;
  return calm + (ahead - turn * Math.round(ahead / turn)) * busy;
}

/** Angle of a wheel that idles at one speed and runs at another. */
export function spin(time: number, slow: number, fast: number, busy: number, fold = 1): number {
  return blendTurn((time * slow) % TAU, time * fast, busy, fold);
}

/** Turns by one step, then rests: counts up by 1 per `period`, moving during `share` of it. */
export function indexed(time: number, period: number, share: number): number {
  const c = time / period;
  const n = Math.floor(c);
  return n + smooth((c - n) / share);
}

export function resize(p: PartPose, k: number): void { p.sx = p.sy = p.sz = Math.max(0.001, k); }

/** 0..1: does the building have power? Off while it is built, sags with heavy damage, dies early in the collapse. */
export function power(time: number, build: number, health: number, death: number): number {
  if (build < 1) return 0;
  const sag = health < 0.4 && Math.sin(time * 23) * Math.sin(time * 6.7) > 0.35 ? 0.001 : 1;
  return death > 0 ? sag * (1 - smooth(death * 4 - 0.4)) : sag;
}
