import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { clamp01, footAhead, footLift, noise3, smooth, type AnimState, type PartPose, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';

/** Shapes and motion shared by the infestor and the swarm host. */

/** Collects shaded triangles. Vertices are only shared inside one patch, so separate patches keep a crisp edge. */
export class Patchwork {
  private readonly positions: number[] = [];
  private readonly surfaces: Surface[] = [];
  private readonly indices: number[] = [];

  vertex(p: Vec3, surface: Surface): number {
    this.positions.push(p[0], p[1], p[2]);
    return this.surfaces.push(surface) - 1;
  }

  triangle(a: number, b: number, c: number): void { this.indices.push(a, b, c); }

  /** Connect two equally long rows of vertices. */
  strip(a: ReadonlyArray<number>, b: ReadonlyArray<number>, closed = false): void {
    const n = a.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.indices.push(a[i], a[j], b[i], a[j], b[j], b[i]);
    }
  }

  build(): Sculpt {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return { geometry, surfaces: this.surfaces, occlusion: new Float32Array(this.surfaces.length).fill(1) };
  }
}

export interface SlabOptions {
  /** Subdivisions across (u) and along (v). */
  grid: readonly [number, number];
  thickness: number;
  paint: (u: number, v: number) => Surface;
  /** Cut edge and inner face. */
  edge: Surface;
  under: Surface;
}

/**
 * Curved plate with real thickness. `at` maps u in -1..1 (left to right seen from outside, with v pointing
 * away from the viewer's top) and v in 0..1 to a point; the inner face is pushed back along the normal.
 */
export function slab(at: (u: number, v: number) => Vec3, o: SlabOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const work = new Patchwork();
  const outer: Vector3[][] = [];
  const inner: Vector3[][] = [];
  const du = new Vector3();
  const dv = new Vector3();
  for (let j = 0; j <= nv; j++) outer.push(Array.from({ length: nu + 1 }, (_, i) => new Vector3(...at((i / nu) * 2 - 1, j / nv))));
  for (let j = 0; j <= nv; j++) {
    inner.push(outer[j].map((p, i) => {
      du.subVectors(outer[j][Math.min(nu, i + 1)], outer[j][Math.max(0, i - 1)]);
      dv.subVectors(outer[Math.min(nv, j + 1)][i], outer[Math.max(0, j - 1)][i]);
      const taper = 0.35 + 0.65 * Math.min(1, (nu / 2 - Math.abs(i - nu / 2)) / 2);
      return p.clone().addScaledVector(du.cross(dv).normalize(), -o.thickness * taper);
    }));
  }
  const list = (p: Vector3): Vec3 => [p.x, p.y, p.z];
  const top = outer.map((row, j) => row.map((p, i) => work.vertex(list(p), o.paint((i / nu) * 2 - 1, j / nv))));
  const low = inner.map((row) => row.map((p) => work.vertex(list(p), o.under)));
  for (let j = 0; j < nv; j++) { work.strip(top[j], top[j + 1]); work.strip(low[j + 1], low[j]); }
  const border: Array<readonly [number, number]> = [];
  for (let j = 0; j <= nv; j++) border.push([j, 0]);
  for (let i = 1; i <= nu; i++) border.push([nv, i]);
  for (let j = nv - 1; j >= 0; j--) border.push([j, nu]);
  work.strip(border.map(([j, i]) => work.vertex(list(outer[j][i]), o.edge)), border.map(([j, i]) => work.vertex(list(inner[j][i]), o.under)));
  return work.build();
}

/** Ridge line of a back, front to rear: z, y, half width and depth of the arch at each stop. */
export type Ridge = ReadonlyArray<readonly [z: number, y: number, width: number, depth: number]>;

export interface RidgePlateOptions {
  /** Where the plate starts and ends along the ridge, 0..1. */
  from: number;
  to: number;
  /** Height of the peak in the middle of the free edge. */
  tip: number;
  /** Lift of the free edge at the sides. */
  flare?: number;
  /** How far the sides trail behind the middle. */
  trail?: number;
  wrap?: number;
  ribs?: number;
  ribDepth?: number;
  thickness?: number;
  steps?: number;
  edge: Surface;
  under: Surface;
  /** `groove` is 1 between ribs. */
  paint: (u: number, v: number, groove: number) => Surface;
}

/** Ribbed plate that saddles a ridge and flares up to a peak at its rear edge. */
export function ridgePlate(ridge: Ridge, o: RidgePlateOptions): Sculpt {
  const nu = (o.ribs ?? 11) * 2;
  const { flare = 0.028, trail = 0.05, wrap = 1.3, ribDepth = 0.015 } = o;
  const last = ridge.length - 1;
  const stop = (i: number, c: number): number => ridge[Math.max(0, Math.min(last, i))][c];
  const groove = (u: number): number => Math.round(((u + 1) / 2) * nu) % 2;
  return slab((u, v) => {
    const f = clamp01(o.from + (o.to - o.from) * v) * last;
    const k = Math.min(last - 1, Math.floor(f));
    const t = f - k;
    const spline = (c: number): number => {
      const p = stop(k - 1, c); const q = stop(k, c); const r = stop(k + 1, c); const e = stop(k + 2, c);
      return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - e + t * (3 * (q - r) + e - p)));
    };
    const dz = stop(k + 1, 0) - stop(k, 0);
    const dy = stop(k + 1, 1) - stop(k, 1);
    const length = Math.hypot(dz, dy);
    const depth = spline(3);
    const away = Math.abs(u);
    const lift = 0.012 + v * v * (flare + o.tip * (1 - away) ** 1.7) + o.tip * 0.5 * v ** 3 * Math.max(0, 1 - away * 4.5)
      - groove(u) * ribDepth * v * (1 - away * 0.6) + noise3(u * 3.5, v * 4, o.from * 23) * 0.014 * (0.3 + v);
    const back = v * v * trail * away - groove(u) * ribDepth * v ** 4;
    const up = Math.cos(u * wrap) * (depth + lift) - depth;
    return [Math.sin(u * wrap) * (spline(2) + lift), spline(1) + (-dz * up + dy * back) / length, spline(0) + (dy * up + dz * back) / length];
  }, { grid: [nu, o.steps ?? 8], thickness: o.thickness ?? 0.045, edge: o.edge, under: o.under, paint: (u, v) => o.paint(u, v, groove(u)) });
}

export interface FluteOptions {
  flutes?: number;
  /** Depth of the grooves as a share of the radius. */
  depth?: number;
  steps?: number;
  /** Squash the section along this axis. */
  flat?: { axis: Vec3; amount: number };
}

/** Horn, claw or blade with grooves along its length. `paint` gets the length 0..1 and how deep in a groove it is. */
export function fluted(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, paint: (t: number, groove: number) => Surface, o: FluteOptions = {}): Sculpt {
  if (skeleton.on) return stubSculpt();
  const segments = (o.flutes ?? 5) * 2;
  const depth = o.depth ?? 0.16;
  const steps = o.steps ?? (points.length - 1) * 3;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const first = curve.points[0];
  const last = curve.points[curve.points.length - 1];
  const axis = o.flat ? new Vector3(...o.flat.axis) : curve.points[1].clone().sub(first).cross(last.clone().sub(first));
  if (axis.lengthSq() < 1e-7) axis.set(1, 0.13, 0.07);
  const squash = o.flat?.amount ?? 1;
  const work = new Patchwork();
  let previous: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const b = axis.clone().addScaledVector(tangent, -tangent.dot(axis)).normalize();
    const n = tangent.clone().cross(b);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = Math.max(0.0008, radii[k] + (radii[k + 1] - radii[k]) * (f - k));
    const ring: number[] = [];
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const groove = s % 2;
      const q = r * (1 - depth * groove);
      const x = Math.cos(a) * q;
      const y = Math.sin(a) * q * squash;
      ring.push(work.vertex([c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y], paint(t, groove)));
    }
    if (i > 0) work.strip(ring, previous, true);
    previous = ring;
  }
  const cap = work.vertex([last.x, last.y, last.z], paint(1, 0));
  for (let s = 0; s < segments; s++) work.triangle(cap, previous[(s + 1) % segments], previous[s]);
  return work.build();
}

/** Knee position at height `y`, `along` of the way from hip to foot. */
export function kneeAt(hip: Vec3, foot: Vec3, along: number, y: number): Vec3 {
  return [hip[0] + (foot[0] - hip[0]) * along, y, hip[2] + (foot[2] - hip[2]) * along];
}

/** Where a foot goes, relative to its resting place; filled by `footing`. One is reused by all models: fill, use, forget. */
export const step = { ahead: 0, up: 0, out: 0 };

/**
 * One foot of a walking cycle `length` tiles long. Planted while the body passes over it, and stepping round the body when that turns
 * on the spot; `radius` is the ground the renderer covers per radian of such a turn (the collision radius).
 */
export function footing(foot: Vec3, s: AnimState, length: number, offset: number, stance: number, height: number, radius: number): void {
  const at = s.stride + s.seed * length;
  const ahead = footAhead(at, length, offset, stance);
  const lift = Math.sqrt(footLift(at, length, offset, stance));
  const spin = (1 - s.move) * Math.max(-1, Math.min(1, s.turn * 0.5));
  const angle = (ahead / radius) * spin;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  step.out = foot[0] * cos + foot[2] * sin - foot[0];
  step.ahead = foot[2] * cos - foot[0] * sin - foot[2] + ahead * s.move;
  step.up = lift * height * Math.max(s.move, smooth(Math.abs(spin)));
}

/** Turn a foot back so that its sole lies flat on the ground, whatever the leg and body above it do. Pass their poses, outermost first. */
export function level(foot: PartPose, body: PartPose, upper: PartPose, lower: PartPose): void {
  whole.fill(0);
  whole[0] = whole[4] = whole[8] = 1;
  turnBy(body); turnBy(upper); turnBy(lower);
  // The inverse of a rotation is its transpose, read out as yaw, pitch, roll
  foot.rx = -Math.asin(Math.max(-1, Math.min(1, whole[7])));
  foot.ry = Math.atan2(whole[6], whole[8]);
  foot.rz = Math.atan2(whole[1], whole[4]);
}
const whole = new Float64Array(9);
function turnBy(pose: PartPose): void {
  const cx = Math.cos(pose.rx); const sx = Math.sin(pose.rx);
  const cy = Math.cos(pose.ry); const sy = Math.sin(pose.ry);
  const cz = Math.cos(pose.rz); const sz = Math.sin(pose.rz);
  for (let r = 0; r < 9; r += 3) {
    const a = whole[r]; const b = whole[r + 1]; const c = whole[r + 2];
    // Row times Ry * Rx * Rz
    const x = a * cy - c * sy;
    const z = a * sy + c * cy;
    const y = b * cx + z * sx;
    whole[r + 2] = z * cx - b * sx;
    whole[r] = x * cz + y * sz;
    whole[r + 1] = y * cz - x * sz;
  }
}

/** Seconds until a spell or a brood leaves the body. Works without a target, which casters do not have. */
const windup = (s: AnimState): number => Math.max(0.04, s.contactAt);
/** 0..1: drawn up for a cast; peaks when it leaves, holds for `hold` seconds and settles over `settle`. */
export function rearUp(s: AnimState, hold: number, settle: number): number {
  const t = s.sinceAttack - windup(s);
  return t < 0 ? smooth(1 + t / windup(s)) : 1 - smooth((t - hold) / settle);
}
/** 0..1: empties within a moment of the cast and fills again over `refill` seconds. */
export function emptied(s: AnimState, refill: number): number {
  const t = s.sinceAttack - windup(s);
  return t < 0 ? 0 : t < 0.07 ? smooth(t / 0.07) : 1 - smooth((t - 0.07) / refill);
}

/** 0..1..0 once in every `every` seconds, taking `share` of that time. For habits that come now and then. */
export function nowAndThen(time: number, every: number, share: number): number {
  const c = time / every;
  const t = (c - Math.floor(c)) / share;
  return t < 1 ? Math.sin(t * Math.PI) ** 2 : 0;
}
